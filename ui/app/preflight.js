import { probeWebsocketAuthorization } from "./reuse/websocket-probe.js";

export function createWhiteboardPreflightController({
    log,
    fetchPreflight,
    getMountRoot,
    getResourceLoader,
    loadSocketLibrary,
    setOverlayVisible,
    showToast,
    translate,
}) {
    let status = "idle";
    let requestSequence = 0;

    async function run({ signal, session } = {}) {
        if (status === "running") return false;
        if (signal?.aborted) return false;
        const sequence = ++requestSequence;
        const root = getMountRoot();
        const isCurrent = () =>
            !signal?.aborted &&
            sequence === requestSequence &&
            getMountRoot() === root;
        status = "running";
        setOverlayVisible(
            getMountRoot(),
            true,
            translate("module.nextcloud.whiteboard.preflight.checking"),
        );
        let result;
        try {
            result = session
                ? {
                      alive: true,
                      serverUrl: session.serverUrl,
                      websocketAuthToken: session.token,
                  }
                : await fetchPreflight({ signal });
            if (!isCurrent()) return false;
        } catch (error) {
            if (!isCurrent()) return false;
            status = "failed";
            log("error", "whiteboard.preflight.request_failed", {
                errorName: error?.name,
            });
            const message =
                error.code === "config_required"
                    ? translate(
                          "module.nextcloud.whiteboard.preflight.config.required",
                      )
                    : translate("module.nextcloud.whiteboard.preflight.failed");
            setOverlayVisible(getMountRoot(), true, message);
            showToast(message, { variant: "error" });
            return false;
        }
        if (!result?.alive) {
            status = "failed";
            const message = translate(
                "module.nextcloud.whiteboard.preflight.unreachable",
            );
            setOverlayVisible(getMountRoot(), true, message);
            showToast(message, { variant: "error" });
            return false;
        }
        let websocketAuthorized = false;
        try {
            const runtime = await loadSocketLibrary(
                result.serverUrl,
                getResourceLoader(),
            );
            if (!isCurrent()) {
                runtime.dispose();
                return false;
            }
            websocketAuthorized = await probeWebsocketAuthorization(
                runtime,
                result,
                { signal },
            );
        } catch (error) {
            if (!isCurrent()) return false;
            log("error", "whiteboard.websocket.preflight_failed", {
                errorName: error?.name,
            });
        }
        if (!isCurrent()) return false;
        if (!websocketAuthorized) {
            status = "failed";
            const message = translate(
                "module.nextcloud.whiteboard.preflight.websocket.failed",
            );
            setOverlayVisible(getMountRoot(), true, message);
            showToast(message, { variant: "error" });
            return false;
        }
        status = "passed";
        return true;
    }

    return {
        getStatus: () => status,
        run,
        setStatus: (nextStatus) => {
            status = nextStatus;
            if (nextStatus === "idle") requestSequence += 1;
        },
    };
}
