import {
    loadFontsCatalog,
    parseSavedFont,
    toFontFamilyValue,
} from "../reuse/font-resources.js";
import { readEditor, readSelection, writeEditor } from "./text-editor.js";
import { effects, toggleTextEffect, textRuns } from "./text-layout.js";
import {
    bumpElementVersion,
    measureTextBox,
    resolvedStrokeColor,
} from "./elements.js";

export function getCurrentAppFont() {
    const value = getComputedStyle(document.documentElement)
        .getPropertyValue("--app-font")
        .trim();
    return parseSavedFont(value);
}

export function createWhiteboardTextTools({
    canvasElement,
    commitElements,
    currentAppFont,
    getElements,
    getTextFormatMenu,
    getTextElement,
    textOverlayPoint,
    selectOnlyElement,
    setTextFormatMenu,
    previewText,
}) {
    let fontCatalogPromise = null;
    let activeEditor = null;

    function formattingTarget() {
        return activeEditor?.draft?.() ?? getTextElement();
    }

    function updateTextStyle(elementId, patch) {
        const draft = activeEditor?.draft();
        if (patch.toggle) {
            if (draft) return activeEditor.toggle(patch.toggle);
            const selected = getTextElement();
            if (!selected) return;
            patch = toggleTextEffect(selected, patch.toggle);
        }
        if (draft?.id === elementId) {
            activeEditor.syncStyle({ ...draft, ...patch });
            syncTextFormatMenu();
            return;
        }
        commitElements(
            getElements().map((item) => {
                if (item.id !== elementId) return item;
                const nextItem = bumpElementVersion(item, patch);

                const scale =
                    (nextItem.fontSize ?? 28) /
                    Math.max(1, item.fontSize ?? 28);
                if (item.autoSize === false)
                    nextItem.width = item.width * scale;
                const dimensions = measureTextBox(
                    canvasElement.getContext("2d"),
                    nextItem,
                );
                nextItem.width = dimensions.width;
                nextItem.height = dimensions.height;
                return nextItem;
            }),
        );
        syncTextFormatMenu();
    }

    function loadTextMenuFonts(select, selectedFont) {
        if (!fontCatalogPromise) {
            fontCatalogPromise = loadFontsCatalog().catch(() => [
                currentAppFont(),
                "Inter",
                "Arial",
                "sans-serif",
            ]);
        }
        void fontCatalogPromise.then((fonts) => {
            if (!select.isConnected) return;
            const options = Array.from(
                new Set([selectedFont, ...fonts]),
            ).filter(Boolean);
            select.replaceChildren(
                ...options.map((font) => {
                    const option = document.createElement("option");
                    option.value = font;
                    option.textContent = font;
                    option.style.fontFamily = `${toFontFamilyValue(font)}, Arial, sans-serif`;
                    if (font === selectedFont) option.selected = true;
                    return option;
                }),
            );
        });
    }

    function positionMenu() {
        const menu = getTextFormatMenu();
        const stage = menu?.parentElement;
        const target = formattingTarget();
        if (!stage || !target) return;
        const { left, top } = textOverlayPoint(target);
        const { width, height } = menu.getBoundingClientRect();
        const gap = 12;
        const above = top - height - gap;
        const below = top + (activeEditor?.height() ?? target.height) + gap;
        const preferred = above >= 0 ? above : below;
        menu.style.left = `${Math.max(0, Math.min(left, stage.clientWidth - width))}px`;
        menu.style.top = `${Math.max(0, Math.min(preferred, stage.clientHeight - height))}px`;
    }

    const menuObserver = new ResizeObserver(positionMenu);

    function syncTextFormatMenu() {
        const element = formattingTarget();
        if (!element) {
            menuObserver.disconnect();
            getTextFormatMenu()?.remove();
            setTextFormatMenu(null);
            return;
        }

        const parent = canvasElement.parentElement;
        if (!parent) return;
        let textFormatMenu = getTextFormatMenu();
        if (!textFormatMenu?.isConnected) {
            textFormatMenu = document.createElement("div");
            textFormatMenu.className = "whiteboard-text-menu";
            const template = parent.querySelector(
                "[data-text-format-template]",
            );
            if (!template) return;
            textFormatMenu.append(template.content.cloneNode(true));
            parent.appendChild(textFormatMenu);
            bindTextMenuEvents(
                textFormatMenu,
                updateTextStyle,
                formattingTarget,
            );
            setTextFormatMenu(textFormatMenu);
            menuObserver.observe(textFormatMenu);
        }
        positionMenu();
        const sizeInput = textFormatMenu.querySelector("[data-text-size]");
        if (sizeInput) sizeInput.value = String(element.fontSize ?? 28);
        const fontSelect = textFormatMenu.querySelector("[data-text-font]");
        const selectedFont = parseSavedFont(
            element.fontFamily || currentAppFont(),
        );
        if (fontSelect) loadTextMenuFonts(fontSelect, selectedFont);
        syncTextMenuToggleStates(textFormatMenu, element);
    }

    function openTextEditor(element, { create = false } = {}) {
        const parent = canvasElement.parentElement;
        if (!parent || activeEditor) return;
        const editor = document.createElement("div");
        editor.className = "wb-text-editor whiteboard-text-editor";
        editor.contentEditable = "plaintext-only";
        editor.setAttribute("role", "textbox");
        editor.setAttribute("aria-multiline", "true");
        editor.setAttribute("aria-describedby", "whiteboard-text-shortcuts");
        let changed = false;
        element = { ...element, text: element.text ?? "" };
        const { left, top } = textOverlayPoint(element);
        editor.style.left = `${left}px`;
        editor.style.top = `${top}px`;
        parent.appendChild(editor);
        const measurementContext = canvasElement.getContext("2d");
        let fontSize = element.fontSize ?? 28;
        let automaticallySized = element.autoSize !== false;
        let manualWidth = element.width ?? 1;
        let expectedWidth;
        let expectedHeight;

        function syncStyle(current, selection) {
            if (current.id !== element.id) return;
            if (current.fontSize !== element.fontSize) {
                const nextSize = current.fontSize ?? 28;
                manualWidth *= nextSize / Math.max(1, fontSize);
                fontSize = nextSize;
            }
            element = current;
            changed = true;
            applyFont();
            fitEditorToText(false, selection);
        }

        function applyFont() {
            editor.style.fontSize = `${fontSize}px`;
            editor.style.fontFamily =
                element.fontFamily || toFontFamilyValue(currentAppFont());
            editor.style.fontWeight = effects(element).fontWeight;
            editor.style.fontStyle = effects(element).fontStyle;
            editor.style.color = resolvedStrokeColor(
                measurementContext,
                element,
            );
        }

        function currentText() {
            return {
                ...effects(element),
                textRuns: element.textRuns ?? [],
                fontFamily: element.fontFamily,
                text: element.text,
                width: expectedWidth,
                height: expectedHeight,
                fontSize,
                autoSize: automaticallySized,
            };
        }

        let oversizedWords = [];
        function fitEditorToText(composing = false, selection) {
            const words = [];
            const dimensions = measureTextBox(
                measurementContext,
                {
                    ...element,
                    fontSize,
                    autoSize: automaticallySized,
                    width: manualWidth,
                    fontFamily: editor.style.fontFamily,
                },
                words,
            );
            if (
                !composing &&
                (selection || words.length || oversizedWords.length)
            ) {
                selection ??= editor.matches(":focus")
                    ? readSelection(editor)
                    : undefined;
                writeEditor(editor, element, selection, words);
                oversizedWords = words;
            }
            // A new or cleared plaintext editor has no runs to decorate.
            // Parent decorations would also paint through undecorated spans.
            editor.style.textDecoration = editor.querySelector("span")
                ? "none"
                : effects(element).textDecoration;
            expectedWidth = automaticallySized ? dimensions.width : manualWidth;
            expectedHeight = Math.ceil(dimensions.height);
            editor.style.width = `${Math.max(expectedWidth, fontSize)}px`;
            editor.style.height = `${expectedHeight}px`;
            editor.style.whiteSpace = automaticallySized ? "pre" : "pre-wrap";
            positionMenu();
            previewText({ ...element, ...currentText() });
        }

        const editorResizeObserver = new ResizeObserver(() => {
            const width = editor.offsetWidth;
            if (width === Math.round(Math.max(expectedWidth, fontSize))) return;
            automaticallySized = false;
            changed = true;
            manualWidth = Math.max(width, fontSize);
            fitEditorToText();
        });

        function dispose() {
            document.removeEventListener("pointerdown", clickAway, true);
            document.removeEventListener("selectionchange", showSelection);
            editorResizeObserver.disconnect();
            editor.parentNode?.removeChild(editor);
            activeEditor = null;
        }

        function finish(commit) {
            dispose();
            previewText(null);
            const save = commit && changed && element.text.trim().length > 0;
            if (save) {
                const patch = currentText();
                const elements = getElements();
                if (create)
                    commitElements([...elements, { ...element, ...patch }]);
                else
                    commitElements(
                        elements.map((item) =>
                            item.id === element.id
                                ? bumpElementVersion(item, patch)
                                : item,
                        ),
                    );
            }
            selectOnlyElement(create && !save ? null : element.id);
        }

        function clickAway(event) {
            if (
                editor.contains(event.target) ||
                getTextFormatMenu()?.contains(event.target)
            )
                return;
            finish(true);
        }

        function showSelection() {
            const menu = getTextFormatMenu();
            if (!menu) return;
            const [start, end] = readSelection(editor);
            const selected =
                start !== end &&
                textRuns(element).find(
                    (run) => run.start <= start && run.end > start,
                );
            syncTextMenuToggleStates(menu, selected || element);
        }

        activeEditor = {
            syncStyle,
            dispose,
            height: () => expectedHeight,
            draft: () => element,
            toggle(toggle) {
                const selection = readSelection(editor);
                const patch = toggleTextEffect(element, toggle, ...selection);
                editor.focus({ preventScroll: true });
                syncStyle({ ...element, ...patch }, selection);
                showSelection();
            },
        };
        applyFont();
        writeEditor(editor, element);
        fitEditorToText();
        editorResizeObserver.observe(editor);
        syncTextFormatMenu();
        editor.focus();
        editor.ownerDocument.getSelection().selectAllChildren(editor);
        document.addEventListener("pointerdown", clickAway, true);
        document.addEventListener("selectionchange", showSelection);
        editor.addEventListener("input", (event) => {
            changed = true;
            Object.assign(element, readEditor(editor, element));
            fitEditorToText(event.isComposing);
        });
        editor.addEventListener("compositionend", () => fitEditorToText());
        editor.addEventListener("keydown", (event) => {
            if (event.isComposing || !editor.isConnected) return;
            const commit =
                event.key === "Enter" && (event.ctrlKey || event.metaKey);
            if (!commit && event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            finish(commit);
            canvasElement.focus({ preventScroll: true });
        });
    }

    return {
        openTextEditor,
        updateTextStyle,
        syncTextFormatMenu,
        positionMenu,
        disposeEditor() {
            menuObserver.disconnect();
            activeEditor?.dispose();
        },
    };
}

function bindTextMenuEvents(textFormatMenu, updateTextStyle, getTextElement) {
    textFormatMenu.addEventListener("click", (event) => {
        const button = event.target.closest("[data-text-toggle]");
        const target = getTextElement();
        if (!button || !target) return;
        updateTextStyle(target.id, { toggle: button.dataset.textToggle });
    });
    textFormatMenu.addEventListener("mousedown", (event) => {
        if (event.target.closest("[data-text-toggle]")) event.preventDefault();
    });
    textFormatMenu
        .querySelector("[data-text-size]")
        ?.addEventListener("change", (event) => {
            const target = getTextElement();
            if (!target) return;
            updateTextStyle(target.id, {
                fontSize: Math.max(
                    8,
                    Math.min(96, Number(event.target.value) || 28),
                ),
            });
        });
    textFormatMenu
        .querySelector("[data-text-font]")
        ?.addEventListener("change", (event) => {
            const target = getTextElement();
            if (!target) return;
            updateTextStyle(target.id, {
                fontFamily: `${toFontFamilyValue(event.target.value)}, Arial, sans-serif`,
            });
        });
}

function syncTextMenuToggleStates(textFormatMenu, element) {
    textFormatMenu
        .querySelector('[data-text-toggle="bold"]')
        ?.classList.toggle("active", element.fontWeight === "700");
    textFormatMenu
        .querySelector('[data-text-toggle="italic"]')
        ?.classList.toggle("active", element.fontStyle === "italic");
    const decoration = String(element.textDecoration ?? "none");
    textFormatMenu
        .querySelector('[data-text-toggle="underline"]')
        ?.classList.toggle("active", decoration.includes("underline"));
    textFormatMenu
        .querySelector('[data-text-toggle="line-through"]')
        ?.classList.toggle("active", decoration.includes("line-through"));
}
