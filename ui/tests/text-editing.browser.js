import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

export async function checkTextEditing(page, styles, renderBoard) {
    const server = createServer(async (request, response) => {
        const { pathname } = new URL(request.url, "http://fixture");
        if (pathname === "/") {
            response.setHeader("Content-Type", "text/html");
            response.end(
                `<!doctype html><style>body{height:500px}${styles}</style>${renderBoard(true)}`,
            );
            return;
        }
        if (
            !/^\/(canvas|reuse|tutorials)\/(reuse\/)?[a-z-]+\.js$/.test(
                pathname,
            )
        ) {
            response.writeHead(404).end();
            return;
        }
        const source = await readFile(
            new URL(`..${pathname}`, import.meta.url),
        );
        response.setHeader("Content-Type", "text/javascript");
        response.end(source);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        const rename = await page.evaluate(async (participantMarkup) => {
            const { guides } = await import("/tutorials/guides.js");
            const step = guides[0].definitions[0].steps.find(
                (step) => step.id === "rename-board",
            );
            const offered = (root) =>
                step.when({
                    targetAvailable: Boolean(root.querySelector(step.selector)),
                });
            const owner = document.querySelector(".whiteboard-canvas-wrap");
            const loading = offered(document);
            owner.dataset.canvasReady = "true";
            const participant = new DOMParser().parseFromString(
                participantMarkup,
                "text/html",
            );
            participant.querySelector(
                ".whiteboard-canvas-wrap",
            ).dataset.canvasReady = "true";
            return [loading, offered(document), offered(participant)];
        }, renderBoard(false));
        assert.deepEqual(rename, [false, true, false]);
        await exerciseEditor(page);
    } finally {
        server.close();
    }
}

async function exerciseEditor(page) {
    const point = await page.evaluate(async () => {
        globalThis[Symbol.for("cognis.uiCtx")] = {
            capabilities: {
                get: () => ({
                    loadStylesheets() {},
                    importModule: async () => ({
                        parseSavedFont: () => "sans-serif",
                        toFontFamilyValue: () => "sans-serif",
                        loadFontsCatalog: async () => [],
                    }),
                }),
            },
        };
        const { createWhiteboardCanvas } = await import("/canvas/index.js");
        const canvas = document.querySelector("canvas");
        const view = createWhiteboardCanvas(canvas);
        window.view = view;
        window.commits = [];
        view.onChange((elements, metadata) => {
            if (!metadata?.transient) window.commits.push(elements);
        });
        view.setTool("text");
        const bounds = canvas.getBoundingClientRect();
        return { x: bounds.left + 50, y: bounds.top + 100 };
    });
    const click = async (clickCount) => {
        for (const type of ["mousePressed", "mouseReleased"]) {
            await page.command("Input.dispatchMouseEvent", {
                type,
                button: "left",
                ...point,
                clickCount,
            });
        }
    };
    await click(1);
    const press = async (key, modifiers = 0) => {
        const text = key === "Enter" ? "\r" : "";
        await page.command("Input.dispatchKeyEvent", {
            type: "keyDown",
            key,
            modifiers,
            text,
            windowsVirtualKeyCode: { Enter: 13, Backspace: 8, Escape: 27 }[key],
        });
        await page.command("Input.dispatchKeyEvent", {
            type: "keyUp",
            key,
            modifiers,
        });
    };
    const height = () =>
        page.evaluate(() => document.querySelector("textarea").offsetHeight);
    await page.command("Input.insertText", { text: "First" });
    const single = await height();
    assert.ok(single > 0);
    await press("Enter");
    assert.equal(await height(), single * 2);
    await press("Backspace");
    assert.equal(await height(), single);
    await press("Enter");
    await press("Enter");
    await page.command("Input.insertText", { text: "Last" });
    assert.equal(await height(), single * 3);
    assert.deepEqual(
        await page.evaluate(() => {
            const editor = document.querySelector("textarea");
            editor.blur();
            editor.focus();
            return [
                window.commits.length,
                window.view.getElements().length,
                editor.value,
            ];
        }),
        [0, 0, "First\n\nLast"],
    );
    await press("Enter", 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const [element] = window.view.getElements();
            return [
                window.commits.length,
                element.text,
                element.height,
                element.autoSize,
            ];
        }),
        [1, "First\n\nLast", single * 3, true],
    );
    await click(2);
    assert.equal(await height(), single * 3);
    await page.command("Input.insertText", { text: "Draft" });
    assert.equal(await height(), single);
    await press("Escape");
    assert.deepEqual(
        await page.evaluate(() => {
            const [element] = window.view.getElements();
            window.view.applyElements(
                [{ ...element, width: 240, autoSize: false }],
                { replace: true },
            );
            return [window.commits.length, element.text];
        }),
        [1, "First\n\nLast"],
    );
    await click(2);
    await page.command("Input.insertText", { text: "Changed" });
    await press("Enter");
    assert.equal(await height(), single * 2);
    await press("Backspace");
    assert.equal(await height(), single);
    await press("Enter", 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const [edited] = window.view.getElements();
            window.view.undo();
            const [previous] = window.view.getElements();
            return [edited.width, edited.text, previous.text];
        }),
        [240, "Changed", "First\n\nLast"],
    );

    await click(2);
    await page.command("Input.insertText", { text: "One\nTwo" });
    await page.evaluate(() => {
        const size = document.querySelector("[data-text-size]");
        size.focus();
        size.select();
    });
    await page.command("Input.insertText", { text: "42" });
    const preview = await page.evaluate(() => {
        const editor = document.querySelector("textarea");
        editor.focus();
        return [
            editor.style.fontSize,
            editor.offsetHeight,
            editor.value,
            window.view.getElements()[0].text,
        ];
    });
    assert.deepEqual(preview, ["42px", 84, "One\nTwo", "First\n\nLast"]);
    await press("Enter", 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const [saved] = window.view.getElements();
            window.view.destroy();
            return [saved.fontSize, saved.height, saved.width, saved.text];
        }),
        [42, 84, 360, "One\nTwo"],
    );
}
