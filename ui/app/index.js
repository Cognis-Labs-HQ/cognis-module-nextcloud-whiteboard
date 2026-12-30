import { normalizeTranslationResolver } from "../reuse/translation-resolver.js";
import { reuse, uiCtx } from "../reuse/host-resources.js";
import { createWhiteboardCanvas } from "../canvas/index.js";
import { bindWhiteboardCanvasToolbar } from "./toolbar.js";
import { createDisposableSaveControls } from "./save.js";
import { createWhiteboardSearchCollector } from "./search.js";
import { createWhiteboardStatusController } from "./status.js";
import { openWhiteboardSharePopup } from "./sharing.js";
import { bindOverlayBoardSelection, setOverlayVisible } from "./overlay.js";
import { renderCanvasElement as renderWhiteboardCanvasElement } from "../templates/canvas.js";
import {
    API_BASE,
    apiFetchJson,
    createRandomWhiteboardTitle,
    fetchWhiteboardList,
    fetchWhiteboardSession,
    renameWhiteboard,
    saveWhiteboardElements,
    spawnWhiteboard,
    uploadWhiteboardImage,
} from "./api.js";
import {
    debounce,
    decodeSceneMessage,
    encodeSceneMessage,
    encodeSyncMessage,
    loadSocketLibrary,
    throttleLatest,
} from "./realtime.js";
import { applyRemoteSceneUpdate } from "./reuse/updates.js";
import {
    applyRemotePresenceSelections,
    getPointerOffset,
    getSelectionPayload,
    hydratePresenceAvatars,
    renderWhiteboardPresenceEntry,
} from "./presence.js";
import { syncBoardUrl } from "../reuse/navigation.js";
import { createWhiteboardPreflightController } from "./preflight.js";

const [
    { applyDocumentTitle, createI18n },
    { createPageComposer },
    { mountWhenDirect },
    { registerSearchIndex },
    { showToast },
    { escapeHtml },
] = await Promise.all([
    reuse.importModule("i18n.js"),
    reuse.importModule("page-composer/index.js"),
    reuse.importModule("page-entry.js"),
    reuse.importModule("search-util/popup.js"),
    reuse.importModule("toast.js"),
    reuse.importModule("escape-html.js"),
]);
await reuse.loadStylesheets(["page-sections.css"]);
const log = uiCtx.capabilities.bind("ui:log");

const EMIT_DEBOUNCE_MS = 80;
const RECONNECT_MAX_DELAY_MS = 30000;
const SYNC_MESSAGE_SCENE_INITIALIZATION = "SCENE_INIT";
const SYNC_MESSAGE_SCENE_UPDATE = "SCENE_UPDATE";
const SYNC_MESSAGE_SCENE_REQUEST = "SCENE_REQUEST";
const SYNC_MESSAGE_BOARD_RENAMED = "BOARD_RENAMED";
const CANVAS_ELEMENT_ID = "whiteboard-canvas";
const DIRECT_WHITEBOARD_PATHS = new Set(["/whiteboard", "/whiteboards"]);
let i18n = null;
let composer = null;
let boards = [];
let activeBoard = null;
let activeSession = null;
let activeShareContext = null;
let canvasInstance = null;
let socketInstance = null;
let savedElements = [];
let lastConnectionToast = "";
let imageUploadMaxBytes = 1048576;
let integrationCanvasMode = false;
let disposableCanvasMode = false;
let embeddedComponentMode = false;
let hostNavigationAllowed = true;
/** @type {Element | null} */
let pageMountRoot = null;
let runtimeDispose = null;
let boardController = null;
let mountSequence = 0;
let shareControlDispose = null;
const withinMount = (selector) =>
    pageMountRoot?.querySelector(selector) ?? null;
const {
    buildConnectionErrorMessage,
    canManageShares,
    getSyncStatus,
    reportClientError,
    setSyncStatus,
    setSyncStatusMessage,
    sharePageFlag,
    translate: translateModuleString,
} = createWhiteboardStatusController({
    log,
    getI18n: () => i18n,
    getIntegrationCanvasMode: () => integrationCanvasMode,
    getShareContext: () => activeShareContext,
    showToast,
});
const preflightController = createWhiteboardPreflightController({
    log,
    fetchPreflight: ({ signal } = {}) =>
        apiFetchJson("/whiteboards/preflight", { method: "POST", signal }),
    getMountRoot: () => pageMountRoot,
    getResourceLoader: () => uiCtx.capabilities.get("ui:resourceLoader"),
    loadSocketLibrary: loadSocketLibrary,
    setOverlayVisible,
    showToast,
    translate: translateModuleString,
});
const { bindDisposableSaveButton, setDisposableSaveDirty } =
    createDisposableSaveControls({
        escapeHtml,
        onSaved: (elements) => {
            savedElements = elements;
        },
        reportClientError,
        saveWhiteboardElements,
        setSyncStatus,
        translate: translateModuleString,
        withinMount,
    });
const collectWhiteboardSearchGroups = createWhiteboardSearchCollector({
    getActiveBoard: () => activeBoard,
    getBoards: () => boards,
    getSavedElements: () => savedElements,
    translate: translateModuleString,
});

function reportCanvasLoadError(error, boardId, stage) {
    log("error", "whiteboard.canvas.load_failed", {
        boardId: String(boardId ?? ""),
        stage,
        errorName: error?.name,
    });
    const message = translateModuleString(
        "module.nextcloud.whiteboard.canvas.load.failed",
    );
    setOverlayVisible(pageMountRoot, true, message);
    showToast(message, { variant: "error" });
}

function teardownCanvas() {
    boardController?.abort();
    boardController = null;
    preflightController.setStatus("idle");
    shareControlDispose?.();
    shareControlDispose = null;
    if (socketInstance) {
        try {
            socketInstance.cognisCleanup?.();
            socketInstance.removeAllListeners();
            socketInstance.disconnect();
        } catch (error) {
            log("error", "whiteboard.socket.disconnect_failed", {
                errorName: error?.name,
            });
        }
        socketInstance = null;
    }
    if (canvasInstance) {
        try {
            canvasInstance.destroy();
        } catch (error) {
            log("error", "whiteboard.canvas.destroy_failed", {
                errorName: error?.name,
            });
        }
        canvasInstance = null;
    }
    activeSession = null;
    runtimeDispose?.();
    runtimeDispose = null;
}

function canRenameActiveBoard() {
    return Boolean(
        !integrationCanvasMode && activeSession?.canRename && activeBoard?.id,
    );
}

function applyBoardTitle(title) {
    const normalizedTitle = String(title ?? "").trim();
    if (!normalizedTitle) return;
    activeBoard = {
        ...(activeBoard ?? {}),
        title: normalizedTitle,
    };
    if (activeSession) activeSession.title = normalizedTitle;
    const titleElement = withinMount("#whiteboard-board-title");
    if (titleElement && titleElement.dataset.renaming !== "true") {
        titleElement.textContent = normalizedTitle;
    }
}

function emitBoardRenamed(title) {
    if (!socketInstance?.connected || !activeSession?.roomId) return;
    socketInstance.emit(
        "server-broadcast",
        activeSession.roomId,
        encodeSyncMessage(SYNC_MESSAGE_BOARD_RENAMED, { title }),
        [],
    );
}

function connectSocket(io, session, canvas) {
    const { serverUrl, roomId, token } = session;
    const canWrite = session.canWrite === true;
    const socket = io(serverUrl, {
        auth: { token },
        transports: ["websocket"],
        reconnectionDelay: 1000,
        reconnectionDelayMax: RECONNECT_MAX_DELAY_MS,
        closeOnBeforeunload: true,
    });
    const handleVisibilityChange = () => {
        if (document.hidden) {
            socket.disconnect();
        } else if (!socket.connected) {
            socket.connect();
        }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    socket.cognisCleanup = () =>
        document.removeEventListener(
            "visibilitychange",
            handleVisibilityChange,
        );
    let joinedRoom = false;
    let isDedicatedSyncer = false;
    const emitSceneSnapshot = () => {
        if (!socket.connected || !joinedRoom) return;
        socket.emit(
            "server-broadcast",
            roomId,
            encodeSceneMessage(
                SYNC_MESSAGE_SCENE_INITIALIZATION,
                canvas.getElements(),
            ),
            [],
        );
    };
    const requestScene = () => {
        if (!socket.connected || !joinedRoom) return;
        socket.emit(
            "server-broadcast",
            roomId,
            encodeSyncMessage(SYNC_MESSAGE_SCENE_REQUEST),
            [],
        );
    };
    const persistChanges = debounce(async (elements) => {
        if (session.disposable) return;
        try {
            const saved = await saveWhiteboardElements(roomId, elements);
            if (disposed || socketInstance !== socket) return;
            if (Array.isArray(saved?.elements)) {
                canvas.applyElements(saved.elements);
            }
            savedElements = canvas.getElements();
            setSyncStatus(
                "synced",
                "module.nextcloud.whiteboard.status.synced",
            );
        } catch (error) {
            if (disposed || socketInstance !== socket) return;
            reportClientError(
                error,
                "module.nextcloud.whiteboard.status.sync.failed",
            );
        }
    }, EMIT_DEBOUNCE_MS);
    const emitChanges = throttleLatest(
        (
            elements,
            type = SYNC_MESSAGE_SCENE_INITIALIZATION,
            transient = false,
        ) => {
            if (!canWrite) return;
            if (!socket.connected || !joinedRoom) {
                setSyncStatus(
                    "error",
                    "module.nextcloud.whiteboard.status.sync.failed",
                );
                return;
            }
            setSyncStatus(
                "syncing",
                "module.nextcloud.whiteboard.status.syncing",
            );
            socket.emit(
                "server-broadcast",
                roomId,
                encodeSceneMessage(type, elements, { transient }),
                [],
            );
            if (session.disposable) {
                setSyncStatus(
                    "idle",
                    "module.nextcloud.whiteboard.status.unsaved",
                );
            }
        },
        EMIT_DEBOUNCE_MS,
    );
    const removeVisibilityListener = socket.cognisCleanup;
    let disposed = false;
    socket.cognisCleanup = () => {
        disposed = true;
        persistChanges.cancel();
        emitChanges.cancel();
        removeVisibilityListener();
    };
    canvas.onChange((elements, meta) => {
        if (disposed) return;
        if (meta?.type === "image_rejected") {
            showToast(
                translateModuleString(
                    "module.nextcloud.whiteboard.image.too.large",
                ).replace("{limit}", String(meta.limit)),
                { variant: "error" },
            );
            return;
        }
        if (meta?.transient !== true) savedElements = elements;
        composer?.refreshPresence?.();
        if (meta?.transient !== true) setDisposableSaveDirty(session, true);
        if (canWrite && meta?.transient !== true) persistChanges(elements);
        if (canWrite) {
            emitChanges(
                elements,
                SYNC_MESSAGE_SCENE_UPDATE,
                meta?.transient === true,
            );
        }
    });
    socket.on("connect", () => {
        lastConnectionToast = "";
        joinedRoom = false;
    });
    socket.on("init-room", () => {
        socket.emit("join-room", roomId);
    });
    socket.on("room-user-change", () => {
        joinedRoom = true;
        setSyncStatus(
            session.disposable && !session.saved ? "idle" : "synced",
            session.disposable && !session.saved
                ? "module.nextcloud.whiteboard.status.unsaved"
                : "module.nextcloud.whiteboard.status.synced",
        );
        if (isDedicatedSyncer) emitSceneSnapshot();
        requestScene();
    });
    socket.on("sync-designate", ({ isSyncer } = {}) => {
        isDedicatedSyncer = Boolean(isSyncer);
        if (joinedRoom && isDedicatedSyncer) {
            emitSceneSnapshot();
        } else if (joinedRoom) {
            setSyncStatus(
                session.disposable && !session.saved ? "idle" : "synced",
                session.disposable && !session.saved
                    ? "module.nextcloud.whiteboard.status.unsaved"
                    : "module.nextcloud.whiteboard.status.synced",
            );
        }
    });
    socket.on("user-joined", () => {
        if (joinedRoom) emitSceneSnapshot();
    });
    socket.on("connect_error", (error) => {
        const message = buildConnectionErrorMessage(error, serverUrl);
        setSyncStatusMessage("error", message);
        if (message !== lastConnectionToast) {
            lastConnectionToast = message;
            showToast(message, { variant: "error" });
        }
    });
    socket.on("client-broadcast", (payload) => {
        try {
            const message = decodeSceneMessage(payload);
            if (message.type === SYNC_MESSAGE_BOARD_RENAMED) {
                applyBoardTitle(message.payload?.title);
                return;
            }
            if (message.type === SYNC_MESSAGE_SCENE_REQUEST) {
                emitSceneSnapshot();
                return;
            }
            if (
                (message.type === SYNC_MESSAGE_SCENE_INITIALIZATION ||
                    message.type === SYNC_MESSAGE_SCENE_UPDATE) &&
                applyRemoteSceneUpdate({
                    message,
                    canvas,
                    session,
                    canWrite,
                    persistChanges,
                    setDisposableSaveDirty,
                })
            ) {
                savedElements = canvas.getElements();
            }
        } catch (error) {
            log("error", "whiteboard.sync.payload_rejected", {
                errorName: error?.name,
            });
        }
    });
    return socket;
}

async function createAndOpenBoard() {
    const passed = await runPreflightCheck();
    if (!passed) return;
    let spawnResult;
    try {
        spawnResult = await spawnWhiteboard({
            title: createRandomWhiteboardTitle(),
        });
    } catch (error) {
        reportClientError(error, "module.nextcloud.whiteboard.spawn.failed");
        return;
    }
    savedElements = [];
    showToast(
        translateModuleString("module.nextcloud.whiteboard.created.success"),
        {
            variant: "success",
        },
    );
    await openBoard(spawnResult.whiteboard);
}

function bindCanvasToolbar(canvas) {
    bindWhiteboardCanvasToolbar({
        canvas,
        canRename: canRenameActiveBoard,
        escapeHtml,
        mountRoot: pageMountRoot,
        onBindShareButton: bindShareButton,
        onClear: () => {
            savedElements = [];
        },
        onCreateBoard: createAndOpenBoard,
        onRename: renameActiveBoard,
        onSelectionChange: () => composer?.refreshPresence?.(),
        translate: translateModuleString,
        withinMount,
    });
}

async function bindShareButton(toolbar) {
    const slot = toolbar.querySelector("#whiteboard-share-slot");
    if (!(slot instanceof HTMLElement) || !activeBoard?.id) return;
    const shareGateway = uiCtx.capabilities.get("share:uiGateway");
    if (typeof shareGateway?.mountTrigger !== "function") return;
    shareControlDispose?.();
    const mounted = await shareGateway.mountTrigger(slot, {
        onActivate: openSharePopup,
        variant: "toolbar",
    });
    shareControlDispose = () => mounted?.destroy?.();
}

function openSharePopup() {
    return openWhiteboardSharePopup({
        board: activeBoard,
        canManageShares,
        openPopup: uiCtx.capabilities.get("share:openPopup"),
        reportError: reportClientError,
        translate: translateModuleString,
    });
}

async function renameActiveBoard() {
    if (!activeBoard || !canRenameActiveBoard()) return;
    const titleElement = withinMount("#whiteboard-board-title");
    if (!titleElement || titleElement.dataset.renaming === "true") return;
    titleElement.dataset.renaming = "true";
    titleElement.contentEditable = "true";
    titleElement.focus();
    document.getSelection()?.selectAllChildren(titleElement);
    let finishing = false;
    const cleanup = () => {
        titleElement.contentEditable = "false";
        delete titleElement.dataset.renaming;
        titleElement.removeEventListener("blur", finish);
        titleElement.removeEventListener("keydown", onKeydown);
    };
    const finish = async () => {
        if (finishing) return;
        finishing = true;
        const nextTitle = titleElement.textContent?.trim() || activeBoard.title;
        cleanup();
        if (nextTitle === activeBoard.title) {
            titleElement.textContent = activeBoard.title;
            return;
        }
        try {
            const boardId =
                activeBoard.id ||
                activeSession?.roomId ||
                new URLSearchParams(window.location.search).get("id");
            const renamed = await renameWhiteboard(boardId, nextTitle);
            activeBoard = {
                ...activeBoard,
                ...renamed,
                id: renamed.id || boardId,
            };
            applyBoardTitle(activeBoard.title);
            emitBoardRenamed(activeBoard.title);
            showToast(
                translateModuleString(
                    "module.nextcloud.whiteboard.rename.success",
                ),
                {
                    variant: "success",
                },
            );
        } catch (error) {
            reportClientError(
                error,
                "module.nextcloud.whiteboard.rename.failed",
            );
            titleElement.textContent = activeBoard.title;
        }
    };
    const onKeydown = (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            titleElement.blur();
        } else if (event.key === "Escape") {
            event.preventDefault();
            cleanup();
            titleElement.textContent = activeBoard.title;
        }
    };
    titleElement.addEventListener("blur", finish);
    titleElement.addEventListener("keydown", onKeydown);
}

async function runPreflightCheck(signal, session) {
    return preflightController.run({ signal, session });
}

async function openBoard(board) {
    activeBoard = board;
    syncBoardUrl({
        boardId: board?.id,
        hostNavigationAllowed,
        integrationCanvasMode,
        shareContext: activeShareContext,
    });
    teardownCanvas();
    const controller = new AbortController();
    boardController = controller;
    const isCurrent = () =>
        boardController === controller && !controller.signal.aborted;
    composer.refreshElements([CANVAS_ELEMENT_ID]);
    if (!activeShareContext) {
        const passed = await runPreflightCheck(controller.signal);
        if (!isCurrent() || !passed) return;
    }
    setOverlayVisible(
        pageMountRoot,
        true,
        translateModuleString("module.nextcloud.whiteboard.connecting"),
    );
    let session;
    try {
        session = await fetchWhiteboardSession(board.id, {
            signal: controller.signal,
            recoverMissing: hostNavigationAllowed && !activeShareContext,
            title: board.title,
        });
        if (!isCurrent()) return;
        if (session.recreated) {
            activeBoard = {
                ...board,
                id: session.roomId,
                title: session.title,
            };
            boards = [
                ...boards.filter((entry) => entry.id !== board.id),
                activeBoard,
            ];
            syncBoardUrl({
                boardId: session.roomId,
                hostNavigationAllowed,
                integrationCanvasMode,
                shareContext: activeShareContext,
            });
            showToast(
                translateModuleString(
                    "module.nextcloud.whiteboard.canvas.recreated",
                ),
                { variant: "success" },
            );
        }
    } catch (error) {
        if (!isCurrent()) return;
        reportCanvasLoadError(error, board.id, "session");
        return;
    }
    if (activeShareContext) {
        const passed = await runPreflightCheck(controller.signal, session);
        if (!isCurrent() || !passed) return;
    }
    activeSession = session;
    disposableCanvasMode = session.disposable === true;
    imageUploadMaxBytes = Number(
        session.imageUploadMaxBytes ?? imageUploadMaxBytes,
    );
    applyBoardTitle(session.title);
    preflightController.setStatus("rendering");
    composer.refreshElements([CANVAS_ELEMENT_ID]);
    preflightController.setStatus("passed");
    let io;
    try {
        const runtime = await loadSocketLibrary(
            session.serverUrl,
            uiCtx.capabilities.get("ui:resourceLoader"),
        );
        if (!isCurrent()) {
            runtime.dispose();
            return;
        }
        io = runtime.io;
        runtimeDispose?.();
        runtimeDispose = runtime.dispose;
    } catch (error) {
        if (!isCurrent()) return;
        reportCanvasLoadError(error, board.id, "realtime-runtime");
        return;
    }
    const canvasElement = withinMount("#whiteboard-canvas");
    if (!canvasElement) return;
    try {
        canvasInstance = createWhiteboardCanvas(canvasElement, {
            readOnly: session.canWrite !== true,
        });
        if (session.canWrite === true) {
            canvasInstance.setImageUploader((dataUrl) =>
                uploadWhiteboardImage(session.roomId, dataUrl),
            );
        }
        canvasInstance.setImageUploadMaxBytes(imageUploadMaxBytes);
        savedElements = Array.isArray(session.elements) ? session.elements : [];
        if (savedElements.length > 0) {
            canvasInstance.applyElements(savedElements);
        }
    } catch (error) {
        reportCanvasLoadError(error, board.id, "canvas-render");
        teardownCanvas();
        return;
    }
    setSyncStatus("syncing", "module.nextcloud.whiteboard.status.syncing");
    socketInstance = connectSocket(io, session, canvasInstance);
    composer?.refreshPresence?.();
    bindCanvasToolbar(canvasInstance);
    bindDisposableSaveButton(session, canvasInstance);
    if (session.canWrite !== true) {
        pageMountRoot
            .querySelectorAll(
                "#whiteboard-toolbar button, #whiteboard-toolbar select, #whiteboard-toolbar input",
            )
            .forEach((control) => {
                if (control.closest("#whiteboard-share-slot")) return;
                control.disabled = true;
            });
    }
    setOverlayVisible(pageMountRoot, false);
}

function renderCanvasElement() {
    const syncState = getSyncStatus();
    return renderWhiteboardCanvasElement({
        activeBoard,
        activeSession,
        boards,
        canRenameActiveBoard,
        preflightStatus: preflightController.getStatus(),
        syncStatus: syncState.status,
        syncStatusMessage: syncState.message,
        translate: translateModuleString,
        integrationCanvasMode,
        disposable: disposableCanvasMode || activeSession?.disposable === true,
        embedded: embeddedComponentMode,
        showShare: !embeddedComponentMode,
        saved: activeSession?.saved === true,
    });
}

function onCanvasRender() {
    withinMount("#whiteboard-start-new")?.addEventListener(
        "click",
        () => void createAndOpenBoard(),
    );
    bindOverlayBoardSelection(pageMountRoot, boards, (board) => {
        void openBoard(board);
    });
    const canvasElement = withinMount("#whiteboard-canvas");
    if (!canvasElement || canvasInstance || !activeBoard || !activeSession)
        return;
    if (preflightController.getStatus() !== "passed") return;
    canvasInstance = createWhiteboardCanvas(canvasElement, {
        readOnly: activeSession.canWrite !== true,
    });
    if (activeSession.canWrite === true) {
        canvasInstance.setImageUploader((dataUrl) =>
            uploadWhiteboardImage(activeSession.roomId, dataUrl),
        );
    }
    canvasInstance.setImageUploadMaxBytes(imageUploadMaxBytes);
    if (savedElements.length > 0) {
        canvasInstance.applyElements(savedElements);
    }
    canvasInstance.onChange((elements, meta) => {
        if (meta?.transient !== true) savedElements = elements;
        composer?.refreshPresence?.();
    });
    bindCanvasToolbar(canvasInstance);
}

function buildElements() {
    return [
        {
            id: CANVAS_ELEMENT_ID,
            label: translateModuleString(
                "module.nextcloud.whiteboard.canvas.window",
            ),
            pinned: true,
            gridSize: { default: [12, 5], min: [4, 4], max: "full" },
            render: renderCanvasElement,
            onRender: onCanvasRender,
            onUnmount: teardownCanvas,
        },
    ];
}

let releasePageSearch;

export async function mount(
    root,
    {
        signal,
        shareContext,
        focusState,
        navigationAllowed: allowNavigation = true,
        layout: mountLayout,
    } = {},
) {
    if (!(root instanceof Element)) {
        throw new TypeError("Whiteboard mount root must be an Element");
    }
    if (signal?.aborted) return;
    const sequence = ++mountSequence;
    pageMountRoot = root;
    const isCurrentMount = () =>
        !signal?.aborted &&
        sequence === mountSequence &&
        pageMountRoot === root;
    releasePageSearch?.();
    const removeSearch = registerSearchIndex(
        "nextcloud-whiteboard",
        collectWhiteboardSearchGroups,
    );
    let searchReleased = false;
    const releaseSearch = () => {
        if (searchReleased) return;
        searchReleased = true;
        signal?.removeEventListener("abort", releaseSearch);
        removeSearch();
        if (releasePageSearch === releaseSearch) releasePageSearch = undefined;
    };
    releasePageSearch = releaseSearch;
    signal?.addEventListener("abort", releaseSearch, { once: true });
    const mountedI18n = normalizeTranslationResolver(
        await createI18n({
            componentStringBaseUrls: [
                "/static/modules/nextcloud-whiteboard/languages",
            ],
        }),
    );
    if (!isCurrentMount()) return;
    i18n = mountedI18n;
    applyDocumentTitle(i18n, "module.nextcloud.whiteboard.page.title");
    activeShareContext =
        shareContext?.directAccess === true ? null : (shareContext ?? null);
    const componentFocusState = focusState?.context ?? focusState ?? null;
    embeddedComponentMode =
        mountLayout?.fillParent === true ||
        allowNavigation === false ||
        Boolean(componentFocusState);
    hostNavigationAllowed = allowNavigation && !embeddedComponentMode;
    integrationCanvasMode =
        Boolean(
            componentFocusState?.instantCanvas ||
            componentFocusState?.disposable,
        ) ||
        Boolean(shareContext?.page?.instantCanvas) ||
        new URLSearchParams(window.location.search).get("instantCanvas") ===
            "1";
    disposableCanvasMode = Boolean(componentFocusState?.disposable);
    if (!activeShareContext) {
        try {
            const loadedBoards = await fetchWhiteboardList();
            if (!isCurrentMount()) return;
            boards = loadedBoards;
        } catch (error) {
            if (!isCurrentMount()) return;
            reportClientError(
                error,
                "module.nextcloud.whiteboard.load.boards.failed",
            );
        }
    }
    if (!isCurrentMount()) return;
    const initialBoardId =
        String(componentFocusState?.whiteboardId ?? "").trim() ||
        activeShareContext?.payload?.whiteboardId ||
        new URLSearchParams(window.location.search).get("id");
    if (initialBoardId) {
        activeBoard = {
            id: initialBoardId,
            title: translateModuleString(
                "module.nextcloud.whiteboard.canvas.window",
            ),
        };
    }
    const mountedComposer = createPageComposer(root, {
        allowCustomization: false,
        borderless: embeddedComponentMode,
        contentScrolling: !embeddedComponentMode,
        elements: buildElements(),
        frameless: embeddedComponentMode,
        preferenceKey: "nextcloud-whiteboard-layout",
        persistLayoutPreferences: false,
        presenceTracker: {
            endpoint: `${API_BASE}/whiteboards/presence`,
            trackOpenSession: true,
            pointerThrottleMs: 16,
            refreshIntervalMs: 250,
            pageId: () => activeBoard?.id ?? "",
            storageKey: "nextcloud_whiteboard_presence_session",
            getSelectionPayload: () => getSelectionPayload(canvasInstance),
            getPointerOffset: () => getPointerOffset(canvasInstance),
            onPresenceUpdate: (entries, sessionId) =>
                applyRemotePresenceSelections({
                    canvasInstance,
                    entries,
                    sessionId,
                }),
            renderPresenceEntry: renderWhiteboardPresenceEntry,
            hydratePresenceEntries: hydratePresenceAvatars,
        },
        pageManifest: {
            features: {
                pointerTracking: true,
            },
        },
        i18n,
        pageContext: {
            title: translateModuleString(
                "module.nextcloud.whiteboard.page.title",
            ),
            subtitle: translateModuleString(
                "module.nextcloud.whiteboard.page.subtitle",
            ),
        },
        showNavbar: !embeddedComponentMode && sharePageFlag("showNavbar", true),
        showTopbar: !embeddedComponentMode && sharePageFlag("showTopbar", true),
        showFooter: !embeddedComponentMode && sharePageFlag("showFooter", true),
        showThemeToggle:
            !embeddedComponentMode && sharePageFlag("showThemeToggle", true),
        requireAccountSession: !activeShareContext,
        signal,
    });
    composer = mountedComposer;
    let destroyed = false;
    const destroy = () => {
        if (destroyed) return;
        destroyed = true;
        releaseSearch();
        signal?.removeEventListener("abort", destroy);
        mountedComposer.destroy();
        if (composer !== mountedComposer) return;
        composer = null;
        teardownCanvas();
        activeBoard = null;
        activeShareContext = null;
        savedElements = [];
        preflightController.setStatus("idle");
        integrationCanvasMode = false;
        disposableCanvasMode = false;
        embeddedComponentMode = false;
        hostNavigationAllowed = true;
        if (pageMountRoot === root) pageMountRoot = null;
    };
    signal?.addEventListener("abort", destroy, { once: true });
    try {
        await mountedComposer.init();
    } catch (error) {
        destroy();
        throw error;
    }
    if (!isCurrentMount()) {
        destroy();
        return;
    }

    if (activeBoard) {
        await openBoard(activeBoard);
        if (isCurrentMount()) mountedComposer.refreshPresence?.();
    } else if (integrationCanvasMode) {
        void createAndOpenBoard();
    }
    return { destroy };
}

if (
    typeof window !== "undefined" &&
    DIRECT_WHITEBOARD_PATHS.has(window.location.pathname)
) {
    await mountWhenDirect(mount);
}
