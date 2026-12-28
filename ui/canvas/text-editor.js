import { appendRun, effects, textRuns } from "./text-layout.js";

export function readSelection(editor) {
    const selection = editor.ownerDocument.getSelection();
    if (
        !selection?.rangeCount ||
        !editor.contains(selection.anchorNode) ||
        !editor.contains(selection.focusNode)
    )
        return [0, 0];
    const range = selection.getRangeAt(0);
    const prefix = range.cloneRange();
    prefix.selectNodeContents(editor);
    prefix.setEnd(range.startContainer, range.startOffset);
    // Pasted lines can occupy separate blocks. Range.toString omits those breaks.
    const text = editor.innerText;
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let start = prefix.toString().length;
    let end = start + range.toString().length;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const index = text.indexOf(node.data, offset);
        if (index < 0) continue;
        if (node === range.startContainer) start = index + range.startOffset;
        if (node === range.endContainer) end = index + range.endOffset;
        offset = index + node.length;
    }
    if (
        range.endContainer === editor &&
        range.endOffset === editor.childNodes.length
    )
        end = text.length;
    return [start, range.collapsed ? start : end];
}

/** Use text nodes only. No stored canvas text or font name is parsed as markup. */
export function writeEditor(editor, element, selection, oversizedWords = []) {
    const nodes = [];
    let wordIndex = 0;
    for (const run of textRuns(element)) {
        for (let start = run.start; start < run.end;) {
            const word = oversizedWords[wordIndex];
            const breakable = word && start >= word.start;
            const stop = Math.min(
                run.end,
                breakable ? word.end : (word?.start ?? run.end),
            );
            const span = document.createElement("span");
            Object.assign(span.style, effects(run));
            if (breakable) span.style.wordBreak = "break-all";
            span.textContent = element.text.slice(start, stop);
            nodes.push(span);
            if (stop === word?.end) wordIndex++;
            start = stop;
        }
    }
    // Preserve native editing history when typing inside an already marked word.
    if (
        editor.childNodes.length === nodes.length &&
        nodes.every((node, index) => node.isEqualNode(editor.childNodes[index]))
    )
        return;
    editor.replaceChildren(...nodes);
    if (element.text.endsWith("\n")) editor.append("\n");
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(editor);
    const [start, end] = selection;
    let offset = 0;
    for (const span of nodes) {
        const next = offset + span.textContent.length;
        if (start >= offset && start < next)
            range.setStart(span.firstChild, start - offset);
        if (end > offset && end <= next)
            range.setEnd(span.firstChild, end - offset);
        offset = next;
    }
    if (start === end) range.collapse(start < element.text.length);
    const current = editor.ownerDocument.getSelection();
    current.removeAllRanges();
    current.addRange(range);
}

export function readEditor(editor, element) {
    const runs = [];
    // Plaintext hosts can represent pasted line breaks as block boundaries.
    let text = editor.innerText;
    if (text.endsWith("\n") && editor.textContent.endsWith("\n"))
        text = text.slice(0, -1);
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const start = text.indexOf(node.data, offset);
        if (start < 0) continue;
        offset = Math.min(text.length, start + node.length);
        const span = node.parentElement.closest("span");
        if (span && editor.contains(span))
            appendRun(runs, start, offset, span.style);
    }
    const base = effects(element);
    return {
        text,
        textRuns: runs.filter((run) =>
            Object.keys(base).some((key) => base[key] !== run[key]),
        ),
    };
}
