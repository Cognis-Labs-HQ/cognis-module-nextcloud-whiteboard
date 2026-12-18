import assert from "node:assert/strict";
import test from "node:test";
import { renderElement, getTextBoxDimensions } from "../canvas/elements.js";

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
            ["Long", 10, 25],
            ["Hi", 10, 65],
        ],
    );
    assert.deepEqual(
        decorations.filter((rectangle) => rectangle[2]),
        [
            [10, 28, 40, 2],
            [10, 16, 40, 2],
            [10, 68, 20, 2],
            [10, 56, 20, 2],
        ],
    );
});
