import assert from "node:assert/strict";
import test from "node:test";
import {
    renderElement,
    getTextBoxDimensions,
    scaleElementToBounds,
    getElementAnchorPoints,
} from "../canvas/elements.js";

test("multiline text preserves blank lines, line spacing and each line's decoration width", () => {
    const text = "Long\n\nHi\n";
    const measureWidth = (line) => line.length * 10;
    const dimensions = getTextBoxDimensions(text, 20, measureWidth);
    assert.deepEqual(dimensions, { width: 40, height: 80 });
    const lines = [];
    const decorations = [];
    const context = {
        save() {},
        restore() {},
        fillText: (...args) => lines.push(args),
        measureText: (line) => ({ width: measureWidth(line) }),
        fillRect: (...args) => decorations.push(args),
    };
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
    renderElement(context, {
        type: "text",
        text,
        x: 10,
        y: 5,
        fontSize: 20,
        textDecoration: "underline line-through",
        ...dimensions,
    });
    assert.deepEqual(
        lines.filter(([line]) => line),
        [
            ["Long", 10, 21],
            ["Hi", 10, 61],
        ],
    );
    assert.deepEqual(
        decorations.filter((rectangle) => rectangle[2]),
        [
            [10, 23, 40, 2],
            [10, 14, 40, 2],
            [10, 63, 20, 2],
            [10, 54, 20, 2],
        ],
    );
});

test("every text corner keeps the opposite corner fixed across repeated crossings", () => {
    const original = {
        type: "text",
        x: 50,
        y: 60,
        width: 200,
        height: 40,
        fontSize: 20,
        text: "Hello\nWorld",
    };
    for (const anchorIndex of [0, 1, 2, 3]) {
        const opposite = (anchorIndex + 2) % 4;
        const fixed = getElementAnchorPoints(original)[opposite];
        let current = original;
        for (const [width, height, flipX, flipY, expected] of [
            [200, 80, false, false, 21],
            [120, 80, true, true, 8],
            [120, 80, true, true, 8],
            [100, 20, false, false, 10],
            [2000, 400, false, false, 96],
            [200, 40, false, false, 20],
        ]) {
            current = scaleElementToBounds(
                current,
                { width, height, flipX, flipY },
                { original, anchorIndex },
            );
            assert.equal(current.fontSize, expected);
            assert.equal(current.width, expected * 10);
            assert.equal(current.height, expected * 2);
            assert.deepEqual(getElementAnchorPoints(current)[opposite], fixed);
            assert.ok(!current.flipX && !current.flipY);
        }
    }
});

test("horizontal handles wrap at word boundaries and restore height without editing text", async () => {
    const { resizeFromAnchor } = await import("../canvas/elements.js");
    const original = {
        type: "text",
        x: 8,
        y: 12,
        width: 160,
        height: 20,
        fontSize: 20,
        text: "Hello world",
        autoSize: true,
    };
    const context = {
        save() {},
        restore() {},
        measureText: (text) => ({ width: text.length * 10 }),
    };
    for (const anchor of [4, 5]) {
        const direction = anchor === 4 ? 1 : -1;
        const wrapped = resizeFromAnchor(
            original,
            original,
            anchor,
            direction * 110,
            24,
            context,
        );
        assert.equal(wrapped.width, 50);
        assert.equal(wrapped.height, 40);
        assert.equal(wrapped.text, original.text);
        assert.equal(wrapped.fontSize, original.fontSize);
        assert.equal(wrapped.y, original.y);
        assert.equal(wrapped.x, anchor === 4 ? 118 : 8);
        const expanded = resizeFromAnchor(
            wrapped,
            wrapped,
            anchor,
            -direction * 110,
            -24,
            context,
        );
        assert.equal(expanded.height, 20);
        assert.equal(expanded.x, original.x);
    }
});

test("serialized partial effects survive a whole-box toggle and draw only on their ranges", async () => {
    const { toggleTextEffect } = await import("../canvas/text-layout.js");
    const original = {
        type: "text",
        x: 0,
        y: 0,
        text: "alpha beta",
        fontSize: 20,
        strokeColor: "#770000",
    };
    const selected = {
        ...original,
        ...toggleTextEffect(original, "bold", 6, 10),
    };
    const styled = {
        ...selected,
        ...toggleTextEffect(selected, "italic", 2, 2),
    };
    const saved = JSON.parse(JSON.stringify(styled));
    const painted = [];
    const context = {
        save() {},
        restore() {},
        measureText: (text) => ({ width: text.length * 10 }),
        fillText(text) {
            painted.push([text, this.font]);
        },
    };
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
    renderElement(context, saved);
    assert.deepEqual(painted, [
        ["alpha ", "italic 400 20px sans-serif"],
        ["beta", "italic 700 20px sans-serif"],
    ]);
    assert.equal(toggleTextEffect(saved, "bold", 6, 10).textRuns.length, 0);
});

test("formatting inside a word preserves its wrap point and styled fragments", async () => {
    const { textLayout, toggleTextEffect } =
        await import("../canvas/text-layout.js");
    const element = { text: "Hello world", width: 80, autoSize: false };
    const context = { measureText: (text) => ({ width: text.length * 10 }) };
    const styled = {
        ...element,
        ...toggleTextEffect(element, "underline", 8, 11),
    };
    for (const source of [element, styled]) {
        const { lines } = textLayout(context, source);
        assert.deepEqual(
            lines.map((line) => line.map((part) => part.text).join("")),
            ["Hello ", "world"],
        );
    }
    assert.deepEqual(
        textLayout(context, styled).lines[1].map((part) => [
            part.text,
            part.left,
            part.decoration,
        ]),
        [
            ["wo", 0, "none"],
            ["rld", 20, "underline"],
        ],
    );
});

test("oversized words fill the remaining line before wrapping across styled graphemes", async () => {
    const { textLayout, toggleTextEffect } =
        await import("../canvas/text-layout.js");
    const element = {
        text: "Hi abcdefghij",
        width: 80,
        autoSize: false,
        fontSize: 20,
    };
    const context = { measureText: (text) => ({ width: text.length * 10 }) };
    for (const source of [
        element,
        { ...element, ...toggleTextEffect(element, "underline", 5, 10) },
    ]) {
        const { lines, dimensions } = textLayout(context, source);
        assert.deepEqual(
            lines.map((line) => line.map((part) => part.text).join("")),
            ["Hi abcde", "fghij"],
        );
        assert.equal(dimensions.height, 40);
    }
});

test("a single-style Hebrew sentence is painted in one browser-ordered run", () => {
    const painted = [];
    const context = {
        save() {},
        restore() {},
        measureText: (text) => ({ width: text.length * 10 }),
        fillText: (text) => painted.push(text),
    };
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
    renderElement(context, {
        type: "text",
        text: "אבג דהו",
        width: 80,
        height: 20,
        autoSize: false,
        fontSize: 20,
        x: 0,
        y: 0,
    });
    assert.deepEqual(painted, ["אבג דהו"]);
});

test("manual width prefers a hyphen break across formatting runs", async () => {
    const { textLayout, toggleTextEffect } =
        await import("../canvas/text-layout.js");
    const context = { measureText: (text) => ({ width: text.length * 10 }) };
    for (const [text, expected] of [
        ["Hi abc-def", ["Hi abc-", "def"]],
        ["Hi abc‐def", ["Hi abc‐", "def"]],
        ["Hi abc‑def", ["Hi ", "abc‑def"]],
        ["Hi abc-defghi", ["Hi abc-", "defghi"]],
    ]) {
        const element = { text, width: 80, autoSize: false };
        for (const source of [
            element,
            { ...element, ...toggleTextEffect(element, "bold", 5, 8) },
        ]) {
            const words = [];
            const { lines } = textLayout(context, source, words);
            assert.deepEqual(
                lines.map((line) => line.map((part) => part.text).join("")),
                expected,
            );
            assert.deepEqual(words, []);
        }
    }
});
