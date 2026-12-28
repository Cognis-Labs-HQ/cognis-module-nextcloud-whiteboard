export function renderCanvasRows(
    rows,
    filter,
    label,
    escapeHtml,
    formatDateTime,
) {
    return (
        rows
            .filter(
                (row) =>
                    filter === "all" ||
                    (filter === "active"
                        ? row.activeUsers.length
                        : row.issues?.length),
            )
            .map(
                (row) =>
                    `<tr><td class="whiteboard-admin-cell whiteboard-admin-wide">${escapeHtml(row.title)}<br><code>${escapeHtml(row.id)}</code></td><td class="whiteboard-admin-cell whiteboard-admin-compact">${escapeHtml(row.createdBy)}</td><td class="whiteboard-admin-cell whiteboard-admin-wide">${escapeHtml([row.sourceType, row.sourceId].filter(Boolean).join(": "))}</td><td class="whiteboard-admin-cell whiteboard-admin-compact">${escapeHtml(row.activeUsers.join(", "))}</td><td class="whiteboard-admin-cell whiteboard-admin-date">${escapeHtml(formatDateTime(row.updatedAt))}</td><td class="whiteboard-admin-cell whiteboard-admin-compact"><div class="whiteboard-admin-issues">${(row.issues ?? []).map((issue) => `<span class="whiteboard-admin-issue-pill">${escapeHtml(label(`issue.${issue.toLowerCase()}`))}</span>`).join("")}</div></td><td class="whiteboard-admin-cell"><button type="button" class="btn-cancel whiteboard-admin-delete" data-delete-canvas="${escapeHtml(row.id)}">${escapeHtml(label("delete"))}</button></td></tr>`,
            )
            .join("") ||
        `<tr><td class="whiteboard-admin-cell" colspan="7">${escapeHtml(label(`empty.${filter}`))}</td></tr>`
    );
}

export function renderCanvasTable(filter, label, escapeHtml) {
    return `<div id="whiteboard-admin-canvases"><div class="whiteboard-admin-filters">${["all", "active", "troubled"].map((value) => `<button type="button" class="btn-neutral whiteboard-admin-filter-button" data-canvas-filter="${value}" aria-pressed="${value === filter}">${escapeHtml(label(value))}</button>`).join("")}</div><div class="users-table-wrap whiteboard-admin-scroll"><table class="users-table whiteboard-admin-table"><thead><tr>${["canvas", "owner", "source", "participants", "updated", "issues", "actions"].map((key) => `<th class="whiteboard-admin-cell whiteboard-admin-heading" scope="col">${escapeHtml(label(key))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`;
}
