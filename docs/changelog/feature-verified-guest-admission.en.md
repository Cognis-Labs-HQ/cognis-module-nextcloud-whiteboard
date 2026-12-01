# Verified guest access

**Feature Branch:** `feature-verified-guest-admission`

## Verified guest access

Resource routes obtain verified guest claims through `share:getGuestClaims` before checking the exact board and read/write capability. Image, presence, session and launch requests retain these checks, including delegated access. Account and management routes require an ordinary account session. A `share:` account-name prefix does not identify a guest. Install the host Share credential-admission contract before enabling this module update.

## Read-only transport and shared readiness

Whiteboard session tokens now enforce the resolved write permission at the realtime server. Shared canvases obtain their authorized board session before probing websocket readiness with that same scoped token. They do not invoke account-only global preflight; ordinary account preflight and management restrictions remain unchanged.

## Commits

- [7d08f5e](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/7d08f5e91549c0922580d30255902ecf3cc1e0ba)
- [e48ff88](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/e48ff88c853e1d1f163842002fa29bb0c018ff0a)
