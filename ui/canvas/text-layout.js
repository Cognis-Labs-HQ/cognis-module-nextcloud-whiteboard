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

// Canvas handles a complete line natively. For mixed styles, let the browser
// resolve the line as one paragraph before painting its individual runs.
const directionalText =
    /[\u0590-\u08ff\u200f\u202a-\u202e\u2066-\u2069\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
const orders = new WeakMap();

function visualOrder(canvas, element, line, index) {
    const parent = canvas?.parentElement;
    if (!parent) return line;
    let cache = orders.get(element);
    if (!cache) {
        cache = [];
        orders.set(element, cache);
    }
    const texts = line.map((fragment) => fragment.text);
    const previous = cache[index];
    if (
        previous?.texts.length === texts.length &&
        texts.every((text, position) => text === previous.texts[position])
    )
        return previous.positions.map((position) => line[position]);

    const probe = canvas.ownerDocument.createElement("div");
    probe.className = "whiteboard-text-order";
    probe.setAttribute("aria-hidden", "true");
    const spans = texts.map((text) => {
        const span = canvas.ownerDocument.createElement("span");
        span.textContent = text;
        probe.append(span);
        return span;
    });
    parent.append(probe);
    try {
        const offsets = spans.map((span) => span.getBoundingClientRect().left);
        const positions = offsets
            .map((_, position) => position)
            .sort((first, second) => offsets[first] - offsets[second]);
        cache[index] = { texts, positions };
        return positions.map((position) => line[position]);
    } finally {
        probe.remove();
    }
}

export function textLayout(context, element, oversizedWords) {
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
        if (
            line.length > 1 &&
            line.some((part) => directionalText.test(part.text))
        ) {
            const first = line[0];
            const uniform = line.every((part) =>
                sameEffects(first.style, part.style),
            );
            line = uniform
                ? [measure(line.map((part) => part.text).join(""), first.style)]
                : visualOrder(context.canvas, element, line, lines.length);
        }
        let left = 0;
        lines.push(
            line.map(({ text, style, font, metrics, inset, advance }) => {
                const part = {
                    text,
                    font,
                    left: left + inset,
                    width: metrics.width,
                    decoration: style.textDecoration,
                };
                left += advance;
                return part;
            }),
        );
        widest = Math.max(widest, left);
        line = [];
        width = 0;
    }
    function measure(text, style) {
        const font = `${style.fontStyle} ${style.fontWeight} ${size}px ${element.fontFamily ?? "sans-serif"}`;
        context.font = font;
        const metrics = context.measureText(text);
        const inset = Math.max(0, metrics.actualBoundingBoxLeft ?? 0);
        const advance =
            inset +
            Math.max(metrics.width, metrics.actualBoundingBoxRight ?? 0);
        return { text, style, font, metrics, inset, advance };
    }
    function place(fragment) {
        const { metrics, advance } = fragment;
        ascent = Math.max(ascent, metrics.actualBoundingBoxAscent ?? 0);
        descent = Math.max(descent, metrics.actualBoundingBoxDescent ?? 0);
        line.push(fragment);
        width += advance;
    }
    // A change of style can split a word into fragments, but never creates a break.
    const runs = textRuns(element);
    let runIndex = 0;
    // Keep breakable hyphens with the preceding word. A non-breaking
    // hyphen (U+2011) stays inside the token, even across style changes.
    const tokens =
        limit === Infinity && !directionalText.test(element.text)
            ? /[^\n]+|\n/gu
            : /\S*?[-\u2010\u2013\u200b]|\S+|[^\S\n]+|\n/gu;
    for (const match of (element.text ?? "").matchAll(tokens)) {
        const token = match[0];
        if (token === "\n") {
            finish();
            continue;
        }
        const end = match.index + token.length;
        const fragments = [];
        let advance = 0;
        for (let start = match.index; start < end;) {
            while (runs[runIndex].end <= start) runIndex++;
            const run = runs[runIndex];
            const stop = Math.min(end, run.end);
            const fragment = measure(element.text.slice(start, stop), run);
            fragments.push(fragment);
            advance += fragment.advance;
            start = stop;
        }
        if (width && width + advance > limit) {
            if (!token.trim()) {
                width = limit;
                continue;
            }
            if (advance <= limit) finish();
        }
        if (advance <= limit) {
            fragments.forEach(place);
            continue;
        }
        if (token.trim()) oversizedWords?.push({ start: match.index, end });
        for (const { text, style } of fragments) {
            const letters = graphemes
                ? Array.from(graphemes.segment(text), (part) => part.segment)
                : Array.from(text);
            for (const letter of letters) {
                const fragment = measure(letter, style);
                if (width && width + fragment.advance > limit) finish();
                place(fragment);
            }
        }
    }
    finish();
    const dimensions = {
        width: limit === Infinity ? Math.max(1, Math.ceil(widest)) : limit,
        height: lines.length * size,
    };
    return { dimensions, lines, ascent, descent };
}
