export async function canvasTutorialPaths() {
    const root = document.querySelector("main");
    const board = { id: "created", title: "Notes" };
    const serverUrl = "https://whiteboard.example.test";
    let session;
    const resources = {
        async apiFetch(path) {
            const endpoint = new URL(path, location.origin).pathname
                .split("/")
                .at(-1);
            const responses = {
                whiteboards: [],
                preflight: { alive: true, serverUrl },
                spawn: { whiteboard: board },
                session: {
                    ...session,
                    serverUrl,
                    roomId: board.id,
                    title: board.title,
                    elements: [],
                },
            };
            return Response.json({ data: responses[endpoint] });
        },
        createPageComposer(host, { elements: [canvas] }) {
            const render = () => {
                host.innerHTML = canvas.render();
                canvas.onRender();
            };
            return {
                init: render,
                // A layout refresh retains existing cards.
                refresh: () => canvas.onRender(),
                refreshElements(ids) {
                    if (ids.includes(canvas.id)) render();
                },
                refreshPresence() {},
                destroy: () => host.replaceChildren(),
            };
        },
        mountWhenDirect() {},
        registerSearchIndex: () => () => {},
        createI18n: async () => ({ translate: String }),
        applyDocumentTitle() {},
        showToast() {},
        escapeHtml: String,
        formatDateTime: String,
        parseSavedFont: String,
        toFontFamilyValue: String,
        loadFontsCatalog: async () => [],
    };
    const capabilities = new Map([
        [
            "ui:reuse",
            { importModule: async () => resources, loadStylesheets() {} },
        ],
        [
            "ui:resourceLoader",
            {
                loadScript: async () => ({
                    value: () => ({
                        on(event, handler) {
                            if (event === "connect") queueMicrotask(handler);
                        },
                        removeAllListeners() {},
                        disconnect() {},
                    }),
                    dispose() {},
                }),
            },
        ],
    ]);
    globalThis[Symbol.for("cognis.uiCtx")] = {
        capabilities: {
            get: (name) => capabilities.get(name),
            bind: () => () => {},
        },
    };
    const { mount } = await import("/app/index.js");
    const { guides } = await import("/tutorials/guides.js");
    const [guide] = guides[0].definitions;
    const path = () => {
        const completed = [];
        for (const step of guide.steps) {
            const targetAvailable = Boolean(
                root.querySelector(step.selector)?.getClientRects().length,
            );
            if (step.dependsOn?.some((id) => !completed.includes(id))) continue;
            if (step.when && !step.when({ completed, targetAvailable }))
                continue;
            if (!targetAvailable) throw new Error(step.id);
            completed.push(step.id);
            if (step.advance) break;
        }
        return completed;
    };
    session = { canWrite: true, canRename: true };
    const mounted = await mount(root);
    const picker = path();
    root.querySelector("#whiteboard-start-new").click();
    for (
        let attempt = 0;
        attempt < 60 && !root.querySelector('[data-canvas-ready="true"]');
        attempt++
    ) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    const created = path();
    mounted.destroy();
    const paths = { picker, created };
    for (const [role, canWrite] of [
        ["editor", true],
        ["viewer", false],
    ]) {
        session = { canWrite, canRename: false };
        const reopened = await mount(root);
        paths[role] = path();
        reopened.destroy();
    }
    return paths;
}
