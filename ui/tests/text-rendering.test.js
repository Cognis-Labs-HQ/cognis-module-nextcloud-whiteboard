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
