import { randomUUID } from "node:crypto";
import { signJwtHs256 } from "./reuse/jwt.js";
import { createUrlSafeRandomToken } from "./reuse/random-token.js";
import {
    normalizeCollapsedText,
    normalizeLeadingSlashPath,
} from "./reuse/text-normalizers.js";
import { normalizeHttpUrl } from "./reuse/url-parts.js";
import { mergeElementsSnapshots } from "./canvas/snapshot.js";

const WHITEBOARD_TABLES = [
    "nextcloud_whiteboard_presence",
    "nextcloud_whiteboard_snapshots",
    "nextcloud_whiteboard_user_copies",
    "nextcloud_whiteboard_access",
    "nextcloud_whiteboards",
];

function normalizeSelectionElementIds(selection) {
    return Array.isArray(selection?.elementIds)
        ? selection.elementIds
              .slice(0, 100)
              .map((id) => String(id ?? "").trim())
              .filter(Boolean)
        : [];
}

function normalizeSelectionItems(selection) {
    const items = Array.isArray(selection?.items) ? selection.items : [];
    return items
        .slice(0, 24)
        .map((item) => {
            const horizontalCoordinate = Number(item?.x);
            const verticalCoordinate = Number(item?.y);
            const width = Number(item?.width);
            const height = Number(item?.height);
            if (
                !Number.isFinite(horizontalCoordinate) ||
                !Number.isFinite(verticalCoordinate) ||
                !Number.isFinite(width) ||
                !Number.isFinite(height) ||
                width <= 0 ||
                height <= 0
            )
                return null;
            return {
                x: horizontalCoordinate,
                y: verticalCoordinate,
                width,
                height,
            };
        })
        .filter(Boolean);
}

function normalizePresenceInteraction(selection) {
    return ["drawing", "idle", "pressing", "typing"].includes(
        selection?.interaction,
    )
        ? selection.interaction
        : "idle";
}

function serializePresenceSelection(selection) {
    const normalizedItems = normalizeSelectionItems(selection);
    const elementIds = normalizeSelectionElementIds(selection);
    const interaction = normalizePresenceInteraction(selection);
    if (
        normalizedItems.length === 0 &&
        elementIds.length === 0 &&
        interaction === "idle"
    )
        return null;
    return JSON.stringify({
        ...(normalizedItems.length ? { items: normalizedItems } : {}),
        ...(elementIds.length ? { elementIds } : {}),
        interaction,
        updatedAt: new Date().toISOString(),
    });
}

function parsePresenceSelection(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        const items = normalizeSelectionItems(parsed);
        const elementIds = normalizeSelectionElementIds(parsed);
        const interaction = normalizePresenceInteraction(parsed);
        if (
            items.length === 0 &&
            elementIds.length === 0 &&
            interaction === "idle"
        )
            return null;
        return {
            ...(items.length ? { items } : {}),
            ...(elementIds.length ? { elementIds } : {}),
            interaction,
            updatedAt: String(parsed.updatedAt ?? ""),
        };
    } catch {
        return null;
    }
}

export class NextcloudWhiteboardStore {
    constructor({ db: db, log, profileIdentity }) {
        this.db = db;
        this.log = log;
        this.profileIdentity = profileIdentity;
        this.schemaPromise = null;
    }

    ensureSchema() {
        if (!this.schemaPromise) {
            this.schemaPromise = this.createSchema().catch((error) => {
                this.schemaPromise = null;
                throw error;
            });
        }
        return this.schemaPromise;
    }

    async createSchema() {
        await this.db.ensureTable({
            name: "nextcloud_whiteboard_config",
            columns: [
                { name: "id", type: "text", primaryKey: true },
                {
                    name: "server_url",
                    type: "text",
                    notNull: true,
                    default: "",
                },
                { name: "api_key", type: "text", notNull: true },
                {
                    name: "image_upload_max_bytes",
                    type: "integer",
                    notNull: true,
                    default: 1048576,
                },
                {
                    name: "updated_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
            ],
        });
        await this.db.ensureTable({
            name: "nextcloud_whiteboards",
            columns: [
                { name: "id", type: "text", primaryKey: true },
                { name: "title", type: "text", notNull: true },
                { name: "external_path", type: "text", notNull: true },
                { name: "reference_key", type: "text", unique: true },
                { name: "source_type", type: "text" },
                { name: "source_id", type: "text" },
                {
                    name: "access_token",
                    type: "text",
                    unique: true,
                    notNull: true,
                },
                { name: "created_by", type: "text", notNull: true },
                {
                    name: "disposable",
                    type: "integer",
                    notNull: true,
                    default: 0,
                },
                {
                    name: "created_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
                {
                    name: "updated_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
            ],
        });
        await this.db.ensureTable({
            name: "nextcloud_whiteboard_access",
            columns: [
                { name: "whiteboard_id", type: "text", notNull: true },
                { name: "username", type: "text", notNull: true },
                { name: "role", type: "text", notNull: true },
                {
                    name: "granted_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
            ],
            primaryKey: ["whiteboard_id", "username"],
        });
        await this.db.ensureTable({
            name: "nextcloud_whiteboard_presence",
            columns: [
                { name: "whiteboard_id", type: "text", notNull: true },
                { name: "username", type: "text", notNull: true },
                { name: "session_id", type: "text", notNull: true },
                { name: "display_name", type: "text", notNull: true },
                { name: "guest", type: "integer", notNull: true, default: 0 },
                { name: "active", type: "integer", notNull: true, default: 1 },
                { name: "pointer_x", type: "text" },
                { name: "pointer_y", type: "text" },
                { name: "pointer_style", type: "text" },
                { name: "pointer_updated_at", type: "timestamp" },
                { name: "selection_payload", type: "text" },
                {
                    name: "last_seen_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
            ],
            primaryKey: ["whiteboard_id", "username", "session_id"],
        });
        await this.db.ensureTable({
            name: "nextcloud_whiteboard_snapshots",
            columns: [
                { name: "whiteboard_id", type: "text", primaryKey: true },
                {
                    name: "elements_json",
                    type: "text",
                    notNull: true,
                    default: "[]",
                },
                {
                    name: "updated_at",
                    type: "timestamp",
                    notNull: true,
                    default: "now",
                },
            ],
        });
        await this.db.ensureTable({
            name: "nextcloud_whiteboard_user_copies",
            columns: [
                { name: "whiteboard_id", type: "text", notNull: true },
                { name: "username", type: "text", notNull: true },
                { name: "elements_json", type: "text", notNull: true },
                { name: "saved_at", type: "timestamp", notNull: true },
            ],
            primaryKey: ["whiteboard_id", "username"],
        });
    }

    async getConfig() {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_config",
            where: [{ column: "id", value: "default" }],
            limit: 1,
        });
        const row = result.rows?.[0];
        return {
            serverUrl: row?.server_url ? String(row.server_url) : "",
            apiKeyConfigured: Boolean(row?.api_key),
            apiKey: row?.api_key ? String(row.api_key) : "",
            imageUploadMaxBytes: Number(row?.image_upload_max_bytes ?? 1048576),
            updatedAt: row?.updated_at ? String(row.updated_at) : null,
        };
    }

    async saveConfig({ serverUrl, apiKey, imageUploadMaxBytes }) {
        const normalizedServerUrl = normalizeHttpUrl(serverUrl);
        const normalizedApiKey = String(apiKey ?? "").trim();
        const normalizedImageUploadMaxBytes = Math.max(
            0,
            Number(imageUploadMaxBytes ?? 1048576),
        );
        if (normalizedApiKey && normalizedApiKey.length < 16) {
            throw new Error(
                "API key must be at least 16 characters for sufficient security.",
            );
        }
        const updatedAt = new Date().toISOString();
        await this.db.executeCommand({
            option: "INSERT",
            table: "nextcloud_whiteboard_config",
            values: {
                id: "default",
                server_url: normalizedServerUrl,
                api_key: normalizedApiKey,
                image_upload_max_bytes: normalizedImageUploadMaxBytes,
                updated_at: updatedAt,
            },
            conflict: {
                action: "update",
                target: ["id"],
                update: {
                    server_url: normalizedServerUrl,
                    api_key: normalizedApiKey,
                    image_upload_max_bytes: normalizedImageUploadMaxBytes,
                    updated_at: updatedAt,
                },
            },
        });
        return this.getConfig();
    }

    async deleteConfig() {
        await this.db.executeCommand({
            option: "DELETE",
            table: "nextcloud_whiteboard_config",
            where: [{ column: "id", value: "default" }],
        });
    }

    async deleteAllData() {
        await this.db.transaction(async (executor) => {
            for (const table of [
                ...WHITEBOARD_TABLES,
                "nextcloud_whiteboard_config",
            ]) {
                await executor.executeCommand({ option: "DELETE", table });
            }
        });
    }

    async deleteWhiteboard(id) {
        const whiteboardId = String(id ?? "").trim();
        if (!whiteboardId) return;
        await this.db.transaction(async (executor) => {
            for (const table of WHITEBOARD_TABLES) {
                await executor.executeCommand({
                    option: "DELETE",
                    table,
                    where: [
                        {
                            column:
                                table === "nextcloud_whiteboards"
                                    ? "id"
                                    : "whiteboard_id",
                            value: whiteboardId,
                        },
                    ],
                });
            }
        });
    }

    async createWhiteboard({
        title,
        createdBy,
        participants,
        externalPath,
        referenceKey,
        disposable = false,
    }) {
        const id = randomUUID();
        const normalizedCreator =
            this.profileIdentity.normalizeHandleKey(createdBy);
        const normalizedParticipants = this.profileIdentity.normalizeHandleKeys(
            [
                normalizedCreator,
                ...(Array.isArray(participants) ? participants : []),
            ],
        );
        const accessToken = createUrlSafeRandomToken(18);
        const resolvedPath = normalizeLeadingSlashPath(
            externalPath || `/apps/whiteboard/${id}.whiteboard`,
        );
        const now = new Date().toISOString();
        let resolvedId = id;
        await this.db.transaction(async (executor) => {
            await executor.executeCommand({
                option: "INSERT",
                table: "nextcloud_whiteboards",
                values: {
                    id,
                    title: normalizeCollapsedText(title, "Cognis Whiteboard"),
                    external_path: resolvedPath,
                    reference_key: referenceKey ?? null,
                    access_token: accessToken,
                    created_by: normalizedCreator,
                    disposable: disposable ? 1 : 0,
                    created_at: now,
                    updated_at: now,
                },
                ...(referenceKey
                    ? {
                          conflict: {
                              action: "ignore",
                              target: ["reference_key"],
                          },
                      }
                    : {}),
            });
            if (referenceKey) {
                const result = await executor.executeCommand({
                    option: "SELECT",
                    table: "nextcloud_whiteboards",
                    columns: ["id"],
                    where: [{ column: "reference_key", value: referenceKey }],
                });
                resolvedId = result.rows?.[0]?.id;
                if (!resolvedId)
                    throw new Error("Canvas reference could not be resolved.");
                if (resolvedId !== id) return;
            }
            for (const username of normalizedParticipants) {
                await executor.executeCommand({
                    option: "INSERT",
                    table: "nextcloud_whiteboard_access",
                    values: {
                        whiteboard_id: id,
                        username,
                        role:
                            username === normalizedCreator ? "owner" : "editor",
                        granted_at: now,
                    },
                    conflict: {
                        action: "update",
                        target: ["whiteboard_id", "username"],
                        update: {
                            role:
                                username === normalizedCreator
                                    ? "owner"
                                    : "editor",
                            granted_at: now,
                        },
                    },
                });
            }
        });
        if (!disposable && resolvedId === id) {
            await this.saveUserCopies(id, [], normalizedParticipants);
        }
        return this.getWhiteboardById(resolvedId);
    }

    async getWhiteboardById(id) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboards",
            where: [{ column: "id", value: String(id ?? "") }],
            limit: 1,
        });
        return this.mapBoard(result.rows?.[0]);
    }

    async getWhiteboardByExternalPath(externalPath) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboards",
            where: [
                {
                    column: "external_path",
                    value: normalizeLeadingSlashPath(externalPath),
                },
            ],
            limit: 1,
        });
        return this.mapBoard(result.rows?.[0]);
    }

    async getWhiteboardByReferenceKey(referenceKey) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboards",
            where: [{ column: "reference_key", value: referenceKey }],
        });
        return this.mapBoard(result.rows?.[0]);
    }

    async listWhiteboardsByExternalPath(externalPath) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboards",
            where: [{ column: "external_path", value: externalPath }],
        });
        return (result.rows ?? []).map((row) => this.mapBoard(row));
    }

    async assignWhiteboardReference(whiteboardId, referenceKey) {
        await this.db.executeCommand({
            option: "UPDATE",
            table: "nextcloud_whiteboards",
            set: { reference_key: referenceKey },
            where: [
                { column: "id", value: whiteboardId },
                { column: "reference_key", operator: "IS NULL" },
            ],
        });
        const board = await this.getWhiteboardByReferenceKey(referenceKey);
        if (board?.id !== whiteboardId)
            throw Object.assign(
                new Error("Canvas reference is already assigned."),
                { status: 409, code: "resource_conflict" },
            );
        return board;
    }

    async bindWhiteboardSource({ whiteboardId, sourceType, sourceId }) {
        if (
            !/^[a-z][a-z0-9:-]{0,99}$/.test(sourceType ?? "") ||
            typeof sourceId !== "string" ||
            !sourceId.trim() ||
            sourceId.length > 200
        )
            throw new Error("Invalid canvas source binding.");
        await this.db.executeCommand({
            option: "UPDATE",
            table: "nextcloud_whiteboards",
            set: { source_type: sourceType, source_id: sourceId },
            where: [
                { column: "id", value: whiteboardId },
                { column: "source_type", operator: "IS NULL" },
                { column: "source_id", operator: "IS NULL" },
            ],
        });
        const board = await this.getWhiteboardById(whiteboardId);
        if (
            !board ||
            board.sourceType !== sourceType ||
            board.sourceId !== sourceId
        )
            throw Object.assign(
                new Error("Canvas is already bound to a different source."),
                { status: 409, code: "source_conflict" },
            );
    }

    async releaseWhiteboardSource({ whiteboardId, sourceType, sourceId }) {
        await this.db.executeCommand({
            option: "UPDATE",
            table: "nextcloud_whiteboards",
            set: { source_type: null, source_id: null },
            where: [
                { column: "id", value: whiteboardId },
                { column: "source_type", value: sourceType },
                { column: "source_id", value: sourceId },
            ],
        });
    }

    async listWhiteboards() {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboards",
            orderBy: [{ column: "updated_at", direction: "DESC" }],
        });
        const boards = (result.rows ?? [])
            .map((row) => this.mapBoard(row))
            .filter(Boolean);
        return boards.sort((left, right) =>
            right.updatedAt.localeCompare(left.updatedAt),
        );
    }

    async listAccessibleWhiteboards(username) {
        const normalizedUsername =
            this.profileIdentity.normalizeHandleKey(username);
        const access = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_access",
            where: [{ column: "username", value: normalizedUsername }],
        });
        const boards = [];
        for (const row of access.rows ?? []) {
            const board = await this.getWhiteboardById(row.whiteboard_id);
            if (
                board &&
                (!board.disposable ||
                    (await this.hasUserCopy(board.id, normalizedUsername)))
            )
                boards.push({ ...board, role: String(row.role ?? "viewer") });
        }
        return boards.sort((left, right) =>
            right.updatedAt.localeCompare(left.updatedAt),
        );
    }

    async renameWhiteboard(id, title) {
        const normalizedTitle = normalizeCollapsedText(
            title,
            "Cognis Whiteboard",
        );
        const updatedAt = new Date().toISOString();
        await this.db.executeCommand({
            option: "UPDATE",
            table: "nextcloud_whiteboards",
            set: { title: normalizedTitle, updated_at: updatedAt },
            where: [{ column: "id", value: String(id ?? "") }],
        });
        return this.getWhiteboardById(id);
    }

    async listParticipants(id) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_access",
            where: [{ column: "whiteboard_id", value: String(id ?? "") }],
        });
        return this.profileIdentity.normalizeHandleKeys(
            (result.rows ?? []).map((row) => row.username),
        );
    }

    async addWhiteboardMember(id, username) {
        const whiteboardId = String(id ?? "").trim();
        const normalizedUsername =
            this.profileIdentity.normalizeHandleKey(username);
        if (!whiteboardId || !normalizedUsername) return;
        if (await this.canAccessWhiteboard(whiteboardId, normalizedUsername))
            return;
        const grantedAt = new Date().toISOString();
        await this.db.executeCommand({
            option: "INSERT",
            table: "nextcloud_whiteboard_access",
            values: {
                whiteboard_id: whiteboardId,
                username: normalizedUsername,
                role: "editor",
                granted_at: grantedAt,
            },
            conflict: { action: "ignore" },
        });
        const elements = await this.getElementsSnapshot(whiteboardId);
        await this.saveUserCopies(whiteboardId, elements, [normalizedUsername]);
    }

    async removeWhiteboardMember(id, username) {
        const whiteboardId = String(id ?? "").trim();
        const normalizedUsername =
            this.profileIdentity.normalizeHandleKey(username);
        if (!whiteboardId || !normalizedUsername) return;
        await this.db.executeCommand({
            option: "DELETE",
            table: "nextcloud_whiteboard_access",
            where: [
                { column: "whiteboard_id", value: whiteboardId },
                { column: "username", value: normalizedUsername },
            ],
        });
    }

    async canAccessWhiteboard(id, username) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_access",
            where: [
                { column: "whiteboard_id", value: String(id ?? "") },
                {
                    column: "username",
                    value: this.profileIdentity.normalizeHandleKey(username),
                },
            ],
            limit: 1,
        });
        return Boolean(result.rows?.[0]);
    }

    async upsertPresence({
        whiteboardId,
        username,
        sessionId,
        displayName,
        guest,
        active = true,
        sessionOpen = false,
        pointer = null,
        selection = null,
    }) {
        const timestamp = new Date().toISOString();
        const pointerX = Number(pointer?.x);
        const pointerY = Number(pointer?.y);
        const pointerUpdatedAt = String(pointer?.updatedAt ?? "").trim();
        const hasPointer =
            Number.isFinite(pointerX) &&
            Number.isFinite(pointerY) &&
            !Number.isNaN(Date.parse(pointerUpdatedAt));
        const selectionPayload = serializePresenceSelection(selection);
        await this.db.executeCommand({
            option: "INSERT",
            table: "nextcloud_whiteboard_presence",
            values: {
                whiteboard_id: String(whiteboardId ?? ""),
                username: String(username ?? ""),
                session_id: String(sessionId ?? ""),
                display_name: String(displayName || username || "Guest"),
                guest: guest ? 1 : 0,
                active: active ? 1 : sessionOpen ? 2 : 0,
                pointer_x: hasPointer ? String(pointerX) : null,
                pointer_y: hasPointer ? String(pointerY) : null,
                pointer_style: hasPointer
                    ? String(pointer?.style || "mouse").trim() || "mouse"
                    : null,
                pointer_updated_at: hasPointer ? pointerUpdatedAt : null,
                selection_payload: selectionPayload,
                last_seen_at: timestamp,
            },
            conflict: {
                action: "update",
                target: ["whiteboard_id", "username", "session_id"],
            },
        });
        return timestamp;
    }

    async listPresence(whiteboardId) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_presence",
            where: [
                { column: "whiteboard_id", value: String(whiteboardId ?? "") },
            ],
            orderBy: [{ column: "last_seen_at", direction: "DESC" }],
        });
        return (result.rows ?? []).map((row) => ({
            whiteboardId: String(row.whiteboard_id),
            username: String(row.username),
            sessionId: String(row.session_id),
            displayName: String(row.display_name || row.username),
            guest: Number(row.guest ?? 0) === 1,
            active: Number(row.active ?? 0) === 1,
            idleSession: Number(row.active ?? 0) === 2,
            pointer:
                Number.isFinite(Number(row.pointer_x)) &&
                Number.isFinite(Number(row.pointer_y)) &&
                String(row.pointer_updated_at ?? "").trim()
                    ? {
                          x: Number(row.pointer_x),
                          y: Number(row.pointer_y),
                          style: String(row.pointer_style ?? "mouse"),
                          updatedAt: String(row.pointer_updated_at),
                      }
                    : null,
            selection: parsePresenceSelection(row.selection_payload),
            lastSeenAt: String(row.last_seen_at),
        }));
    }

    async getElementsSnapshot(id, executor = this.db) {
        const result = await executor.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_snapshots",
            where: [{ column: "whiteboard_id", value: String(id ?? "") }],
            limit: 1,
        });
        const raw = result.rows?.[0]?.elements_json;
        if (!raw) return [];
        try {
            const parsed = JSON.parse(String(raw));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    async saveElementsSnapshot(id, elements, executor = this.db) {
        const safeElements = Array.isArray(elements) ? elements : [];
        const updatedAt = new Date().toISOString();
        await executor.executeCommand({
            option: "INSERT",
            table: "nextcloud_whiteboard_snapshots",
            values: {
                whiteboard_id: String(id ?? ""),
                elements_json: JSON.stringify(safeElements),
                updated_at: updatedAt,
            },
            conflict: {
                action: "update",
                target: ["whiteboard_id"],
                update: {
                    elements_json: JSON.stringify(safeElements),
                    updated_at: updatedAt,
                },
            },
        });
        await executor.executeCommand({
            option: "UPDATE",
            table: "nextcloud_whiteboards",
            set: { updated_at: updatedAt },
            where: [{ column: "id", value: String(id ?? "") }],
        });
        return { elements: safeElements, updatedAt };
    }

    async saveMergedElementsSnapshot(id, elements) {
        let saved;
        await this.db.transaction(async (executor) => {
            const currentElements = await this.getElementsSnapshot(
                id,
                executor,
            );
            saved = await this.saveElementsSnapshot(
                id,
                mergeElementsSnapshots(currentElements, elements),
                executor,
            );
        });
        return saved;
    }

    async saveUserCopies(id, elements, usernames) {
        const safeElements = Array.isArray(elements) ? elements : [];
        const savedAt = new Date().toISOString();
        for (const username of this.profileIdentity.normalizeHandleKeys(
            usernames,
        )) {
            await this.db.executeCommand({
                option: "INSERT",
                table: "nextcloud_whiteboard_user_copies",
                values: {
                    whiteboard_id: String(id ?? ""),
                    username,
                    elements_json: JSON.stringify(safeElements),
                    saved_at: savedAt,
                },
                conflict: {
                    action: "update",
                    target: ["whiteboard_id", "username"],
                    update: {
                        elements_json: JSON.stringify(safeElements),
                        saved_at: savedAt,
                    },
                },
            });
        }
        return { savedAt };
    }

    async listUserCopyOwners(id) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_user_copies",
            columns: ["username"],
            where: [{ column: "whiteboard_id", value: String(id ?? "") }],
        });
        return this.profileIdentity.normalizeHandleKeys(
            (result.rows ?? []).map((row) => row.username),
        );
    }

    async hasUserCopy(id, username) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_user_copies",
            where: [
                { column: "whiteboard_id", value: String(id ?? "") },
                {
                    column: "username",
                    value: this.profileIdentity.normalizeHandleKey(username),
                },
            ],
            limit: 1,
        });
        return Boolean(result.rows?.[0]);
    }

    async getUserCopy(id, username) {
        const result = await this.db.executeCommand({
            option: "SELECT",
            table: "nextcloud_whiteboard_user_copies",
            where: [
                { column: "whiteboard_id", value: String(id ?? "") },
                {
                    column: "username",
                    value: this.profileIdentity.normalizeHandleKey(username),
                },
            ],
            limit: 1,
        });
        const raw = result.rows?.[0]?.elements_json;
        if (!raw) return [];
        try {
            const parsed = JSON.parse(String(raw));
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    async deleteUserCopy(id, username) {
        await this.db.executeCommand({
            option: "DELETE",
            table: "nextcloud_whiteboard_user_copies",
            where: [
                { column: "whiteboard_id", value: String(id ?? "") },
                {
                    column: "username",
                    value: this.profileIdentity.normalizeHandleKey(username),
                },
            ],
        });
    }

    mintSessionToken(config, board, user) {
        const now = Math.floor(Date.now() / 1000);
        return signJwtHs256(
            {
                fileId: board.id,
                user: {
                    id: String(user.id),
                    name: String(user.name || user.id),
                },
                isFileReadOnly: Boolean(user.readOnly),
                iat: now,
                exp: now + 3600,
            },
            config.apiKey,
        );
    }

    mapBoard(row) {
        if (!row) return null;
        const [resourceType, resourceId] = row.reference_key
            ? JSON.parse(String(row.reference_key))
            : [];
        return {
            id: String(row.id),
            title: String(row.title),
            externalPath: String(row.external_path),
            resourceReference:
                resourceType && resourceId
                    ? { resourceType, resourceId }
                    : null,
            sourceType: row.source_type ?? null,
            sourceId: row.source_id ?? null,
            accessToken: String(row.access_token),
            createdBy: String(row.created_by),
            disposable: Number(row.disposable ?? 0) === 1,
            createdAt: String(row.created_at),
            updatedAt: String(row.updated_at),
        };
    }
}
