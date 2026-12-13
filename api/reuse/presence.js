const PRESENCE_ACTIVE_WINDOW_MS = 15_000;
const PRESENCE_IDLE_WINDOW_MS = 5 * 60_000;

export function isCurrentPresence(entry, now) {
    return (
        entry.active &&
        Date.parse(entry.lastSeenAt) >= now - PRESENCE_ACTIVE_WINDOW_MS
    );
}

export function isGuestPresence(entry) {
    return entry.guest || entry.username.startsWith("guest:");
}

export function isOpenPresence(entry, now) {
    if (entry.idleSession)
        return Date.parse(entry.lastSeenAt) >= now - PRESENCE_IDLE_WINDOW_MS;
    return isCurrentPresence(entry, now);
}
