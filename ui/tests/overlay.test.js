import assert from "node:assert/strict";
import test from "node:test";

class FakeElement {
    constructor(boardId = "") {
        this.dataset = { boardId };
        this.listeners = new Map();
        this.boardButtons = [];
    }

    querySelector(selector) {
        return this[selector];
    }

    querySelectorAll(selector) {
        assert.equal(selector, ".whiteboard-overlay-board");
        return this.boardButtons;
    }

    addEventListener(type, listener) {
        this.listeners.set(type, listener);
    }

    click() {
        this.listeners.get("click")?.();
    }
}

globalThis.Element = FakeElement;

const { bindOverlayBoardSelection } = await import("../app/overlay.js");

test("selects a board from the page root created by an SPA transition", () => {
    const directPageRoot = new FakeElement();
    directPageRoot.boardButtons = [new FakeElement("direct-board")];
    const transitionedPageRoot = new FakeElement();
    transitionedPageRoot.boardButtons = [new FakeElement("spa-board")];
    const boards = [{ id: "direct-board" }, { id: "spa-board" }];
    const selections = [];

    bindOverlayBoardSelection(directPageRoot, boards, (board) => {
        selections.push(board.id);
    });
    bindOverlayBoardSelection(transitionedPageRoot, boards, (board) => {
        selections.push(board.id);
    });

    transitionedPageRoot.boardButtons[0].click();

    assert.deepEqual(selections, ["spa-board"]);
});

test("filtering saved titles preserves selection, order and the full list on clear", () => {
    const root = new FakeElement();
    const filter = new FakeElement();
    const empty = new FakeElement();
    root["#whiteboard-filter"] = filter;
    root["#whiteboard-no-matches"] = empty;
    const boards = [
        { id: "one", title: "Café notes" },
        { id: "two", title: "Budget" },
    ];
    root.boardButtons = boards.map(({ id, title }) => {
        const button = new FakeElement(id);
        button[".whiteboard-overlay-board-title"] = { textContent: title };
        return button;
    });
    const selections = [];
    bindOverlayBoardSelection(root, boards, (board) => selections.push(board));
    function search(value) {
        filter.value = value;
        filter.listeners.get("input")();
        return root.boardButtons
            .filter((button) => !button.hidden)
            .map((button) => button.dataset.boardId);
    }

    assert.deepEqual(search("  AFE\u0301  "), ["one"]);
    assert.deepEqual(search("missing"), []);
    assert.equal(empty.hidden, false);
    assert.deepEqual(search("bud"), ["two"]);
    assert.equal(empty.hidden, true);
    root.boardButtons[1].click();
    assert.deepEqual(search(""), ["one", "two"]);
    assert.deepEqual(selections, [boards[1]]);
});

test("whiteboard mount validates its page root before initialization", async () => {
    const source = await import("node:fs/promises").then((fs) =>
        fs.readFile(new URL("../app/index.js", import.meta.url), "utf8"),
    );

    assert.match(
        source,
        /export async function mount\(\s*root[^]*?if \(!\(root instanceof Element\)\)/,
    );
    assert.match(source, /let pageMountRoot = null/);
    assert.doesNotMatch(source, /let mountRoot/);
});

test("canvas readiness follows the owner overlay and resets on loading or failure", async () => {
    const { setOverlayVisible } = await import("../app/overlay.js");
    const overlay = { hidden: false, querySelector: () => null };
    const surface = { dataset: { canvasReady: "false" } };
    const root = {
        querySelector: (selector) =>
            selector === "#whiteboard-canvas-overlay" ? overlay : surface,
    };
    setOverlayVisible(root, false);
    assert.equal(surface.dataset.canvasReady, "true");
    setOverlayVisible(root, true, "loading");
    assert.equal(surface.dataset.canvasReady, "false");
    assert.equal(overlay.hidden, false);
});
