export function createWhiteboardStatusController({
    log,
    getI18n,
    getIntegrationCanvasMode,
    getShareContext,
    showToast,
}) {
    let syncStatus = "idle";
    let syncStatusMessage = "";

    function translate(key) {
        const i18n = getI18n();
        if (!i18n) throw new Error("whiteboard_translations_unavailable");
        return i18n.translate(key);
    }

    function reportClientError(error, fallbackKey) {
        log("error", "whiteboard.client.failed", { errorName: error?.name });
        showToast(translate(fallbackKey), {
            variant: "error",
        });
    }

    function sharePageFlag(name, fallback) {
        const shareContext = getShareContext();
        if (!shareContext?.page) return fallback;
        return shareContext.page[name] !== undefined
            ? Boolean(shareContext.page[name])
            : fallback;
    }

    function canManageShares() {
        return (
            !getIntegrationCanvasMode() &&
            sharePageFlag("showShareControls", !getShareContext())
        );
    }

    function updateSyncStatusBox() {
        const statusBox = document.getElementById("whiteboard-sync-status");
        if (!statusBox) return;
        statusBox.dataset.status = syncStatus;
        statusBox.title =
            syncStatusMessage ||
            translate("module.nextcloud.whiteboard.status.idle");
        if (syncStatus === "synced") {
            statusBox.classList.remove("whiteboard-save-confirmed");
            void statusBox.offsetWidth;
            statusBox.classList.add("whiteboard-save-confirmed");
            statusBox.addEventListener?.(
                "animationend",
                () => statusBox.classList.remove("whiteboard-save-confirmed"),
                { once: true },
            );
        }
    }

    function setSyncStatus(status, messageKey) {
        syncStatus = status;
        syncStatusMessage = translate(messageKey);
        updateSyncStatusBox();
    }

    function setSyncStatusMessage(status, message) {
        syncStatus = status;
        syncStatusMessage = message;
        updateSyncStatusBox();
    }

    function getSyncStatus() {
        return {
            status: syncStatus,
            message: syncStatusMessage,
        };
    }

    function buildConnectionErrorMessage(error, serverUrl) {
        const rawMessage = String(error?.message ?? "").trim();
        const genericSocketFailure = /^(websocket error|xhr poll error)$/i.test(
            rawMessage,
        );
        if (!rawMessage || genericSocketFailure) {
            return translate(
                "module.nextcloud.whiteboard.connection.failed",
            ).replace("{server_url}", serverUrl);
        }
        return `${translate("module.nextcloud.whiteboard.connect.error")}: ${rawMessage}`;
    }

    return {
        buildConnectionErrorMessage,
        canManageShares,
        getSyncStatus,
        reportClientError,
        setSyncStatus,
        setSyncStatusMessage,
        sharePageFlag,
        translate,
        updateSyncStatusBox,
    };
}
