/**
 * @param {Element} root
 * @param {boolean} visible
 * @param {string} message
 */
export function setOverlayVisible(root, visible, message = "") {
    const overlay = root.querySelector("#whiteboard-canvas-overlay");
    if (!overlay) return;
    overlay.hidden = !visible;
    const surface = root.querySelector(".whiteboard-canvas-wrap");
    if (surface) surface.dataset.canvasReady = String(!visible);
    const messageElement = overlay.querySelector(".whiteboard-overlay-message");
    if (messageElement) messageElement.textContent = message;
}

/**
 * @param {Element} root
 * @param {Array<{ id: string }>} boards
 * @param {(board: { id: string }) => void} selectBoard
 */
export function bindOverlayBoardSelection(root, boards, selectBoard) {
    const buttons = root.querySelectorAll(".whiteboard-overlay-board");
    const filter = root.querySelector("#whiteboard-filter");
    const noMatches = root.querySelector("#whiteboard-no-matches");
    filter?.addEventListener("input", () => {
        const query = filter.value.trim().normalize().toLowerCase();
        let hasMatches = false;
        buttons.forEach((button) => {
            const title = button.querySelector(
                ".whiteboard-overlay-board-title",
            ).textContent;
            button.hidden = !title.normalize().toLowerCase().includes(query);
            if (!button.hidden) hasMatches = true;
        });
        noMatches.hidden = hasMatches;
    });

    buttons.forEach((button) => {
        button.addEventListener("click", () => {
            const board = boards.find(
                (item) => item.id === button.dataset.boardId,
            );
            if (board) selectBoard(board);
        });
    });
}
