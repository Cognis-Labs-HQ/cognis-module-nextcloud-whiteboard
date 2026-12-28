import { canvasTutorialPaths } from "./canvas-access.browser.js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

export async function checkTextEditing(page, styles, markup) {
    const server = createServer(async (request, response) => {
        const { pathname } = new URL(request.url, "http://fixture");
        if (pathname === "/whiteboard") {
            response.setHeader("Content-Type", "text/html");
            response.end(
                `<!doctype html><style>main{height:500px}${styles}</style><main></main>`,
            );
            return;
        }
        if (pathname === "/") {
            response.setHeader("Content-Type", "text/html");
            response.end(
                `<!doctype html><style>body{height:500px}${styles}</style>${markup}`,
            );
            return;
        }
        if (
            !/^\/(app|canvas|reuse|templates|tutorials)\/(reuse\/)?[a-z-]+\.js$/.test(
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
        await exerciseEditor(page);
        await checkBidirectionalText(page);
        await checkFormattingAndColor(page);
        await page.goto(`http://127.0.0.1:${server.address().port}/whiteboard`);
        const editing = ["canvas-ready", "drawing-tools", "canvas-and-history"];
        assert.deepEqual(await page.evaluate(canvasTutorialPaths), {
            picker: ["choose-a-board"],
            created: [...editing, "rename-board"],
            editor: editing,
            viewer: ["canvas-ready", "read-only-navigation"],
        });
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
        page.evaluate(
            () => document.querySelector(".wb-text-editor").offsetHeight,
        );
    await page.evaluate(() => {
        document.querySelector('[data-text-toggle="italic"]').click();
        document.querySelector(".wb-text-editor").focus();
    });
    await press("Escape");
    assert.deepEqual(
        await page.evaluate(() => [
            window.view.canUndo(),
            window.view.getElements().length,
            document.querySelector(".whiteboard-text-menu") === null,
        ]),
        [false, 0, true],
    );
    await page.evaluate(() => window.view.setTool("text"));
    await click(1);
    await page.evaluate(() => {
        document.querySelector('[data-text-toggle="underline"]').click();
        document.querySelector('[data-text-toggle="line-through"]').click();
        document.querySelector(".wb-text-editor").focus();
    });
    await page.command("Input.insertText", { text: "First" });
    assert.equal(
        await page.evaluate(() => {
            const editor = document.querySelector(".wb-text-editor");
            return getComputedStyle(editor.querySelector("span") ?? editor)
                .textDecorationLine;
        }),
        "underline line-through",
    );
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
            const editor = document.querySelector(".wb-text-editor");
            document.querySelector('[data-text-toggle="bold"]').click();
            const size = document.querySelector("[data-text-size]");
            size.value = "36";
            size.dispatchEvent(new Event("change"));
            editor.focus();
            return [
                window.commits.length,
                window.view.getElements().length,
                window.view.canUndo(),
                editor.style.fontWeight,
                editor.style.fontSize,
                editor.offsetHeight,
                editor.innerText,
            ];
        }),
        [0, 0, false, "700", "36px", 108, "First\n\nLast"],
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
                element.fontWeight,
                element.fontSize,
                element.textDecoration,
            ];
        }),
        [1, "First\n\nLast", 108, true, "700", 36, "underline line-through"],
    );
    const savedLineHeight = 36;
    await click(2);
    assert.equal(await height(), savedLineHeight * 3);
    await page.command("Input.insertText", { text: "Draft" });
    assert.equal(await height(), savedLineHeight);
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
    assert.equal(await height(), savedLineHeight * 2);
    await press("Backspace");
    assert.equal(await height(), savedLineHeight);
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
        const editor = document.querySelector(".wb-text-editor");
        editor.focus();
        return [
            editor.style.fontSize,
            editor.offsetHeight,
            editor.innerText,
            window.view.getElements()[0].text,
        ];
    });
    assert.deepEqual(preview, ["42px", 84, "One\nTwo", "First\n\nLast"]);
    await press("Enter", 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const [saved] = window.view.getElements();
            return [saved.fontSize, saved.height, saved.width, saved.text];
        }),
        [42, 84, 280, "One\nTwo"],
    );
    await checkCornerResize(page, point);
    await page.evaluate(() => {
        const [element] = window.view.getElements();
        window.view.applyElements(
            [{ ...element, text: "Hi", fontSize: 8, width: 12, height: 8 }],
            { replace: true },
        );
    });
    const menuBottom = await page.evaluate(
        () =>
            document
                .querySelector(".whiteboard-text-menu")
                .getBoundingClientRect().bottom,
    );
    assert.ok(menuBottom <= point.y - 10);
    await checkSmallHandle(page, point);
    await checkMenuEdges(page);
    const styled = await page.evaluate(() => {
        const [before] = window.view.getElements();
        window.view.setTextStyle({ fontSize: 48 });
        const [after] = window.view.getElements();
        window.view.destroy();
        return [
            after.version - before.version,
            after.fontSize,
            after.height,
            after.width >= before.width * 2,
        ];
    });
    assert.deepEqual(styled, [1, 48, 48, true]);
}

async function checkSmallHandle(page, point) {
    for (const [type, offset] of [
        ["mousePressed", 1],
        ["mouseMoved", 3],
        ["mouseReleased", 3],
    ]) {
        await page.command("Input.dispatchMouseEvent", {
            type,
            button: "left",
            buttons: type === "mouseReleased" ? 0 : 1,
            x: point.x + 12 * offset,
            y: point.y + 8 * offset,
            clickCount: 1,
        });
    }
    const resized = await page.evaluate(() => window.view.getElements()[0]);
    assert.equal(resized.fontSize, 24);
    assert.equal(resized.height, 24);
}

async function checkCornerResize(page, point) {
    const selected = () => page.evaluate(() => window.view.getElements()[0]);
    const original = await selected();
    const drag = (type, horizontal, vertical) =>
        page.command("Input.dispatchMouseEvent", {
            type,
            button: "left",
            buttons: type === "mouseReleased" ? 0 : 1,
            x: point.x + horizontal,
            y: point.y + vertical,
            clickCount: 1,
        });
    await drag("mousePressed", 0, original.height);
    await drag("mouseMoved", original.width + 16, -12);
    const crossed = await selected();
    assert.equal(crossed.fontSize, 8);
    assert.ok(!crossed.flipX && !crossed.flipY);
    assert.equal(crossed.x + crossed.width, original.x + original.width);
    assert.equal(crossed.y, original.y);
    await drag("mouseMoved", original.width / 2, original.height / 2);
    const half = await selected();
    assert.equal(half.fontSize, 21);
    assert.equal(half.height, 42);
    assert.equal(half.width, 140);
    await drag("mouseMoved", original.width - 10, original.height);
    const narrow = await selected();
    assert.ok(!narrow.flipX && !narrow.flipY);
    assert.ok(
        await page.evaluate(async () => {
            const { renderElement } = await import("/canvas/elements.js");
            const [item] = window.view.getElements();
            const canvas = document.createElement("canvas");
            canvas.width = 600;
            canvas.height = 200;
            const context = canvas.getContext("2d");
            renderElement(context, {
                ...item,
                text: "Hello there!\nHow are you doing?",
                fontStyle: "italic",
                textDecoration: "underline",
                x: 40,
                y: 40,
                strokeColor: "#000",
            });
            const pixels = context.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
            ).data;
            let painted = false;
            for (let index = 3; index < pixels.length; index += 4) {
                if (!pixels[index]) continue;
                painted = true;
                const pixelX = Math.floor(index / 4) % canvas.width;
                const pixelY = Math.floor(index / 4 / canvas.width);
                if (
                    pixelX < 40 ||
                    pixelX >= 40 + item.width ||
                    pixelY < 40 ||
                    pixelY >= 40 + item.height
                )
                    return false;
            }
            return painted;
        }),
    );
    await drag("mouseMoved", 0, original.height);
    await drag("mouseReleased", 0, original.height);
    const restored = await selected();
    for (const key of ["fontSize", "width", "height", "x", "y"]) {
        assert.equal(restored[key], original[key]);
    }
}

async function checkMenuEdges(page) {
    const placements = await page.evaluate(async () => {
        const stage = document.querySelector(".whiteboard-canvas-stage");
        const menu = stage.querySelector(".whiteboard-text-menu");
        const [element] = window.view.getElements();
        function measure() {
            const bounds = stage.getBoundingClientRect();
            const menuBounds = menu.getBoundingClientRect();
            return {
                contained:
                    menuBounds.top >= bounds.top &&
                    menuBounds.bottom <= bounds.bottom &&
                    menuBounds.left >= bounds.left &&
                    menuBounds.right <= bounds.right,
                below: menuBounds.top >= bounds.top + 4 + element.height,
                controlsVisible: [...menu.children].every((control) => {
                    const box = control.getBoundingClientRect();
                    return (
                        box.left >= menuBounds.left &&
                        box.right <= menuBounds.right &&
                        box.top >= menuBounds.top &&
                        box.bottom <= menuBounds.bottom
                    );
                }),
            };
        }
        window.view.applyElements(
            [{ ...element, x: stage.clientWidth - element.width, y: 4 }],
            { replace: true },
        );
        const corner = measure();
        stage.style.width = "300px";
        await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const narrow = measure();
        stage.style.width = "";
        return [corner, narrow];
    });
    for (const placement of placements)
        assert.deepEqual(placement, {
            contained: true,
            below: true,
            controlsVisible: true,
        });
}

async function checkFormattingAndColor(page) {
    const origin = await page.evaluate(async () => {
        const { createWhiteboardCanvas } = await import("/canvas/index.js");
        const { bindWhiteboardCanvasToolbar } = await import("/app/toolbar.js");
        const canvas = document.querySelector("canvas");
        const view = createWhiteboardCanvas(canvas);
        window.view = view;
        bindWhiteboardCanvasToolbar({
            canvas: view,
            canRename: () => false,
            mountRoot: document.body,
            withinMount: (selector) => document.querySelector(selector),
            onBindShareButton() {},
            onSelectionChange() {},
        });
        const color = document.querySelector("#whiteboard-color");
        color.value = "#0000cc";
        color.dispatchEvent(new Event("input"));
        view.applyElements(
            [
                {
                    id: "label",
                    version: 1,
                    type: "text",
                    x: 60,
                    y: 100,
                    width: 240,
                    height: 24,
                    fontSize: 24,
                    autoSize: false,
                    strokeColor: "#990000",
                    text: "Alpha Beta",
                    fontFamily: "sans-serif",
                },
            ],
            { replace: true },
        );
        const bounds = canvas.getBoundingClientRect();
        return { x: bounds.left + 60, y: bounds.top + 100 };
    });
    async function mouse(type, horizontal, vertical, clickCount = 1) {
        await page.command("Input.dispatchMouseEvent", {
            type,
            button: "left",
            buttons: type === "mouseReleased" ? 0 : 1,
            x: origin.x + horizontal,
            y: origin.y + vertical,
            clickCount,
        });
    }
    async function click(horizontal, vertical, count = 1) {
        await mouse("mousePressed", horizontal, vertical, count);
        await mouse("mouseReleased", horizontal, vertical, count);
    }
    await click(30, 10, 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const editor = document.querySelector(".wb-text-editor");
            const range = document.createRange();
            range.setStart(editor.firstChild.firstChild, 6);
            range.setEnd(editor.firstChild.firstChild, 10);
            getSelection().removeAllRanges();
            getSelection().addRange(range);
            return [
                getComputedStyle(editor).color,
                document.querySelector("#whiteboard-color").value,
            ];
        }),
        ["rgb(153, 0, 0)", "#990000"],
    );
    for (const effect of ["bold", "italic", "underline", "line-through"]) {
        const button = await page.evaluate(
            `(()=>{const rect=document.querySelector('[data-text-toggle="${effect}"]').getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2}})`,
        );
        await click(button.x - origin.x, button.y - origin.y);
    }
    await click(280, 20);
    const saved = await page.evaluate(() => window.view.getElements()[0]);
    assert.equal(saved.text, "Alpha Beta");
    assert.equal(saved.strokeColor, "#990000");
    assert.deepEqual(saved.textRuns, [
        {
            start: 6,
            end: 10,
            fontWeight: "700",
            fontStyle: "italic",
            textDecoration: "underline line-through",
        },
    ]);
    assert.deepEqual(
        await page.evaluate(() => {
            window.view.undo();
            const previous = window.view.getElements()[0];
            window.view.redo();
            return [
                previous.textRuns ?? [],
                window.view.getElements()[0].textRuns,
            ];
        }),
        [[], saved.textRuns],
    );
    await click(30, 10, 2);
    assert.deepEqual(
        await page.evaluate(() => {
            const editor = document.querySelector(".wb-text-editor");
            return [...editor.children].map((span) => [
                span.textContent,
                span.style.fontWeight,
            ]);
        }),
        [
            ["Alpha ", "400"],
            ["Beta", "700"],
        ],
    );
    await page.command("Input.insertText", { text: "One two three four" });
    await click(280, 20);
    assert.equal(
        await page.evaluate(() => window.view.getElements()[0].text),
        "One two three four",
    );
    await click(20, 10);
    await mouse("mousePressed", 240, 12);
    await mouse("mouseMoved", 100, 12);
    await mouse("mouseReleased", 100, 12);
    const wrapped = await page.evaluate(() => window.view.getElements()[0]);
    assert.equal(wrapped.fontSize, 24);
    assert.equal(wrapped.width, 100);
    assert.ok(wrapped.height > 24);
    await page.evaluate(() => {
        const [label] = window.view.getElements();
        window.view.applyElements(
            [label, { ...label, id: "sample", x: 210, strokeColor: "#009900" }],
            { replace: true },
        );
    });
    const color = () =>
        page.evaluate(() => document.querySelector("#whiteboard-color").value);
    async function sample(horizontal) {
        await page.evaluate(() =>
            document.querySelector('[data-tool="eyedropper"]').click(),
        );
        await click(horizontal, 10);
    }
    await click(20, 10);
    assert.equal(await color(), "#990000");
    await click(180, 10);
    assert.equal(await color(), "#009900");
    await click(280, 20);
    assert.equal(await color(), "#0000cc");
    await click(20, 10);
    await sample(180);
    assert.deepEqual(
        await page.evaluate(() => window.view.getSelectedElementIds()),
        ["label"],
    );
    assert.equal(await color(), "#009900");
    assert.deepEqual(
        await page.evaluate(() =>
            window.view.getElements().map((element) => element.strokeColor),
        ),
        ["#009900", "#009900"],
    );
    await page.evaluate(() => window.view.undo());
    assert.equal(await color(), "#990000");
    await page.evaluate(() => window.view.redo());
    assert.equal(await color(), "#009900");
    await click(280, 20);
    assert.equal(await color(), "#0000cc");
    await sample(180);
    assert.equal(await color(), "#009900");
    await page.evaluate(() => {
        const [label] = window.view.getElements();
        window.view.applyElements(
            [
                {
                    ...label,
                    x: 60,
                    fontFamily: "monospace",
                    fontSize: 20,
                    width: 98,
                    text: "Hi abcdefghij",
                    textRuns: [],
                },
            ],
            { replace: true },
        );
    });
    await click(30, 10, 2);
    const editorLines = () =>
        page.evaluate(() => {
            const editor = document.querySelector(".wb-text-editor");
            const range = document.createRange();
            const walker = document.createTreeWalker(
                editor,
                NodeFilter.SHOW_TEXT,
            );
            const rows = new Map();
            while (walker.nextNode()) {
                const node = walker.currentNode;
                for (let offset = 0; offset < node.length; offset++) {
                    range.setStart(node, offset);
                    range.setEnd(node, offset + 1);
                    const top = range.getBoundingClientRect().top;
                    rows.set(top, (rows.get(top) ?? "") + node.data[offset]);
                }
            }
            return [...rows.values()];
        });
    assert.deepEqual(await editorLines(), ["Hi abcde", "fghij"]);
    await page.command("Input.insertText", { text: "Hi abc-def" });
    assert.deepEqual(await editorLines(), ["Hi abc-", "def"]);
    await page.evaluate(() =>
        getSelection().selectAllChildren(
            document.querySelector(".wb-text-editor"),
        ),
    );
    await page.command("Input.insertText", { text: "Hi abcdefghi" });
    await page.command("Input.insertText", { text: "j" });
    assert.deepEqual(await editorLines(), ["Hi abcde", "fghij"]);
    await click(280, 20);
    const savedLong = await page.evaluate(() => window.view.getElements()[0]);
    assert.equal(savedLong.text, "Hi abcdefghij");
    assert.equal(savedLong.height, 40);
    await page.evaluate(() => window.view.destroy());
}

async function checkBidirectionalText(page) {
    const result = await page.evaluate(async () => {
        const { renderElement } = await import("/canvas/elements.js");
        const { toggleTextEffect } = await import("/canvas/text-layout.js");
        const canvas = document.querySelector("canvas");
        const context = canvas.getContext("2d");
        const element = {
            type: "text",
            text: "ABC אבג דהו XYZ",
            fontSize: 20,
            x: 0,
            y: 0,
            width: 400,
            height: 40,
            autoSize: false,
        };
        const drawn = [];
        const original = context.fillText;
        context.fillText = function (text, left) {
            if (text.trim())
                drawn.push([text.trim(), left, /bold|700/.test(this.font)]);
        };
        try {
            renderElement(context, {
                ...element,
                ...toggleTextEffect(element, "bold", 4, 7),
            });
        } finally {
            context.fillText = original;
        }
        return drawn
            .sort((first, second) => first[1] - second[1])
            .map(([text, , bold]) => [text, bold]);
    });
    assert.deepEqual(result, [
        ["ABC", false],
        ["דהו", false],
        ["אבג", true],
        ["XYZ", false],
    ]);
}
