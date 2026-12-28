/** Text ranges use UTF-16 offsets, matching DOM selection offsets. */
export function effects(value) {
    const decorations = String(value.textDecoration ?? "").split(" ");
    return {
        fontWeight: value.fontWeight === "700" ? "700" : "400",
        fontStyle: value.fontStyle === "italic" ? "italic" : "normal",
        textDecoration:
            ["underline", "line-through"]
                .filter((effect) => decorations.includes(effect))
                .join(" ") || "none",
    };
}

function sameEffects(first, second) {
    return (
        first.fontWeight === second.fontWeight &&
        first.fontStyle === second.fontStyle &&
        first.textDecoration === second.textDecoration
    );
}

export function appendRun(runs, start, end, style) {
    if (end <= start) return;
    const previous = runs.at(-1);
    if (previous?.end === start && sameEffects(previous, style))
        previous.end = end;
    else runs.push({ start, end, ...effects(style) });
}

export function textRuns(element) {
    const length = element.text?.length ?? 0;
    const runs = [];
    let cursor = 0;
    for (const run of Array.isArray(element.textRuns) ? element.textRuns : []) {
        if (
            !Number.isInteger(run?.start) ||
            !Number.isInteger(run.end) ||
            run.start < cursor ||
            run.end > length ||
            run.end <= run.start
        )
            continue;
        appendRun(runs, cursor, run.start, element);
        appendRun(runs, run.start, run.end, run);
        cursor = run.end;
    }
    appendRun(runs, cursor, length, element);
    return runs;
}

function toggleEffect(style, toggle, enabled) {
    const next = effects(style);
    if (toggle === "bold") next.fontWeight = enabled ? "700" : "400";
    else if (toggle === "italic")
        next.fontStyle = enabled ? "italic" : "normal";
    else {
        const decorations = new Set(next.textDecoration.split(" "));
        decorations.delete("none");
        if (enabled) decorations.add(toggle);
        else decorations.delete(toggle);
        next.textDecoration = [...decorations].join(" ") || "none";
    }
    return effects(next);
}

export function toggleTextEffect(element, toggle, start = 0, end = 0) {
    const runs = textRuns(element);
    end = Math.min(element.text.length, end);
    start = Math.min(start, end);
    const whole = start === end || (start === 0 && end === element.text.length);
    const selected = whole
        ? runs
        : runs.filter((run) => run.end > start && run.start < end);
    const enabled = !(selected.length ? selected : [effects(element)]).every(
        (run) => sameEffects(run, toggleEffect(run, toggle, true)),
    );
    const base = whole
        ? toggleEffect(element, toggle, enabled)
        : effects(element);
    const result = [];
    for (const run of runs) {
        if (whole)
            appendRun(
                result,
                run.start,
                run.end,
                toggleEffect(run, toggle, enabled),
            );
        else if (run.end <= start || run.start >= end)
            appendRun(result, run.start, run.end, run);
        else {
            appendRun(result, run.start, start, run);
            appendRun(
                result,
                Math.max(start, run.start),
                Math.min(end, run.end),
                toggleEffect(run, toggle, enabled),
            );
            appendRun(result, end, run.end, run);
        }
    }
    return {
        ...base,
        textRuns: result.filter((run) => !sameEffects(run, base)),
    };
}

const graphemes =
    Intl.Segmenter &&
    new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function textLayout(context, element) {
    const size = element.fontSize ?? 16;
    const limit =
        element.autoSize === false && element.width > 0
            ? element.width
            : Infinity;
    const lines = [];
    let line = [];
    let width = 0;
    let widest = 0;
    let ascent = 0;
    let descent = 0;
    function finish() {
        lines.push(line);
        widest = Math.max(widest, width);
        line = [];
        width = 0;
    }
    function add(text, style) {
        if (!text) return;
        const metrics = context.measureText(text);
        const inset = Math.max(0, metrics.actualBoundingBoxLeft ?? 0);
        const advance =
            inset +
            Math.max(metrics.width, metrics.actualBoundingBoxRight ?? 0);
        if (width && width + advance > limit) {
            // Trailing spaces end a soft line without creating an empty line.
            if (!text.trim()) {
                width = limit;
                return;
            }
            finish();
        }
        if (advance > limit && text.length > 1) {
            const letters = graphemes
                ? Array.from(graphemes.segment(text), (part) => part.segment)
                : Array.from(text);
            if (letters.length > 1) {
                for (const letter of letters) add(letter, style);
                return;
            }
        }
        ascent = Math.max(ascent, metrics.actualBoundingBoxAscent ?? 0);
        descent = Math.max(descent, metrics.actualBoundingBoxDescent ?? 0);
        line.push({
            text,
            font: context.font,
            left: width + inset,
            width: metrics.width,
            decoration: style.textDecoration,
        });
        width += advance;
    }
    for (const run of textRuns(element)) {
        context.font = `${run.fontStyle} ${run.fontWeight} ${size}px ${element.fontFamily ?? "sans-serif"}`;
        const parts = element.text.slice(run.start, run.end).split("\n");
        for (const [index, part] of parts.entries()) {
            if (index) finish();
            if (limit === Infinity) add(part, run);
            else
                for (const word of part.match(/\S+|\s+/gu) ?? [])
                    add(word, run);
        }
    }
    finish();
    const dimensions = {
        width: limit === Infinity ? Math.max(1, Math.ceil(widest)) : limit,
        height: lines.length * size,
    };
    return { dimensions, lines, ascent, descent };
}
