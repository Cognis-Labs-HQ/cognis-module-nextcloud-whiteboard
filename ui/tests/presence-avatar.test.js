import test from "node:test";
import assert from "node:assert/strict";

test("presence keeps the accessible handle out of the avatar initials", async () => {
    const key = Symbol.for("cognis.uiCtx");
    const capabilities = new Map([
        ["ui:reuse", { importModule() {}, loadStylesheets() {} }],
        ["ui:profileAvatarRenderer", { buildMarkup: (options) => options }],
    ]);
    globalThis[key] = { capabilities };
    try {
        const { renderWhiteboardPresenceEntry } =
            await import("../app/presence.js");
        const account = renderWhiteboardPresenceEntry({
            displayName: "admin",
            handle: "@admin",
        });
        assert.equal(account.label, "admin");
        assert.equal(account.colorSeed, "admin");
        assert.equal(account.accessibleLabel, "admin (@admin)");
        assert.equal(account.profileHandle, "admin");
        const guest = renderWhiteboardPresenceEntry({
            guest: true,
            displayName: "Ada Lovelace",
        });
        assert.equal(guest.label, guest.accessibleLabel);
        assert.equal(guest.profileHandle, null);
    } finally {
        delete globalThis[key];
    }
});
