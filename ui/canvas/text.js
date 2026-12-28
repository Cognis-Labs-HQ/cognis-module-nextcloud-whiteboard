import {
    loadFontsCatalog,
    parseSavedFont,
    toFontFamilyValue,
} from "../reuse/font-resources.js";
import { bumpElementVersion, measureTextBox } from "./elements.js";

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
        const draft = activeEditor?.draft?.();
        if (draft?.id === elementId) {
            activeEditor.syncStyle({ ...draft, ...patch });
            syncTextFormatMenu();
            return;
        }
        commitElements(
            getElements().map((item) => {
                if (item.id !== elementId) return item;
                const nextItem = bumpElementVersion(item, patch);
                const dimensions = measureTextBox(
                    canvasElement.getContext("2d"),
                    nextItem,
                );
                const scale =
                    (nextItem.fontSize ?? 28) /
                    Math.max(1, item.fontSize ?? 28);
                nextItem.width =
                    item.autoSize === false
                        ? Math.max(dimensions.width, item.width * scale)
                        : dimensions.width;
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
        activeEditor?.syncStyle(element);
        const parent = canvasElement.parentElement;
        if (!parent) return;
        let textFormatMenu = getTextFormatMenu();
        if (!textFormatMenu?.isConnected) {
            textFormatMenu = document.createElement("div");
            textFormatMenu.className = "whiteboard-text-menu";
            textFormatMenu.innerHTML = `
        <button type="button" data-text-toggle="bold" aria-label="Bold">B</button>
        <button type="button" data-text-toggle="italic" aria-label="Italic"><em>I</em></button>
        <button type="button" data-text-toggle="underline" aria-label="Underline"><u>U</u></button>
        <button type="button" data-text-toggle="line-through" aria-label="Strikethrough"><s>S</s></button>
        <input type="number" min="8" max="96" step="1" data-text-size aria-label="Font size" />
        <select data-text-font aria-label="Font family"></select>
      `;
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
        const editor = document.createElement("textarea");
        editor.className = "wb-text-editor whiteboard-text-editor";
        editor.wrap = "off";
        editor.value = element.text ?? "";
        editor.setAttribute("aria-describedby", "whiteboard-text-shortcuts");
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

        const styleKeys = [
            "fontSize",
            "fontFamily",
            "fontStyle",
            "fontWeight",
            "textDecoration",
        ];

        function syncStyle(current) {
            if (current.id !== element.id) return;
            const changed = styleKeys.some(
                (key) => current[key] !== element[key],
            );
            if (current.fontSize !== element.fontSize) {
                const nextSize = current.fontSize ?? 28;
                manualWidth *= nextSize / Math.max(1, fontSize);
                fontSize = nextSize;
            }
            element = current;
            if (!changed) return;
            applyFont();
            fitEditorToText();
        }

        function applyFont() {
            editor.style.fontSize = `${fontSize}px`;
            editor.style.fontFamily = `${element.fontFamily || toFontFamilyValue(currentAppFont())}, Arial, sans-serif`;
            editor.style.fontWeight =
                element.fontWeight === "700" ? "700" : "400";
            editor.style.fontStyle =
                element.fontStyle === "italic" ? "italic" : "normal";
            editor.style.textDecoration = element.textDecoration ?? "none";
        }

        function currentText() {
            return {
                text: editor.value,
                width: expectedWidth,
                height: expectedHeight,
                fontSize,
                autoSize: automaticallySized,
            };
        }

        function fitEditorToText() {
            const dimensions = measureTextBox(measurementContext, {
                ...element,
                text: editor.value,
                fontSize,
                fontFamily: editor.style.fontFamily,
            });
            expectedWidth = automaticallySized
                ? dimensions.width
                : Math.max(manualWidth, dimensions.width);
            expectedHeight = Math.ceil(dimensions.height);
            editor.style.width = `${Math.max(expectedWidth, fontSize)}px`;
            editor.style.height = `${expectedHeight}px`;
            positionMenu();
            previewText({ ...element, ...currentText() });
        }

        const editorResizeObserver = new ResizeObserver(() => {
            const width = editor.offsetWidth;
            const height = editor.offsetHeight;
            if (
                width === Math.round(Math.max(expectedWidth, fontSize)) &&
                height === expectedHeight
            )
                return;
            automaticallySized = false;
            manualWidth = width;
            const lineCount = editor.value.split("\n").length;
            fontSize = Math.max(
                8,
                Math.min(96, Math.round(height / lineCount)),
            );
            editor.style.fontSize = `${fontSize}px`;
            fitEditorToText();
        });

        function dispose() {
            editorResizeObserver.disconnect();
            editor.parentNode?.removeChild(editor);
            activeEditor = null;
        }

        activeEditor = {
            syncStyle,
            dispose,
            height: () => expectedHeight,
            draft: create ? () => element : null,
        };
        applyFont();
        fitEditorToText();
        editorResizeObserver.observe(editor);
        if (create) syncTextFormatMenu();
        editor.focus();
        editor.select();
        editor.addEventListener("input", fitEditorToText);
        editor.addEventListener("keydown", (event) => {
            if (event.isComposing || !editor.isConnected) return;
            const commit = event.key === "Enter" && event.ctrlKey;
            if (!commit && event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            dispose();
            previewText(null);
            const save = commit && editor.value.trim().length > 0;
            if (save) {
                const patch = currentText();
                const elements = getElements();
                if (create) {
                    commitElements([...elements, { ...element, ...patch }]);
                } else {
                    commitElements(
                        elements.map((item) =>
                            item.id === element.id
                                ? bumpElementVersion(item, patch)
                                : item,
                        ),
                    );
                }
            }
            selectOnlyElement(create && !save ? null : element.id);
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
        const toggle = button.dataset.textToggle;
        if (toggle === "bold") {
            updateTextStyle(target.id, {
                fontWeight: target.fontWeight === "700" ? "400" : "700",
            });
        } else if (toggle === "italic") {
            updateTextStyle(target.id, {
                fontStyle: target.fontStyle === "italic" ? "normal" : "italic",
            });
        } else {
            const parts = new Set(
                String(target.textDecoration ?? "none")
                    .split(" ")
                    .filter((item) => item && item !== "none"),
            );
            if (parts.has(toggle)) parts.delete(toggle);
            else parts.add(toggle);
            updateTextStyle(target.id, {
                textDecoration: parts.size ? [...parts].join(" ") : "none",
            });
        }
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
