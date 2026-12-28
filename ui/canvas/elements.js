import { textLayout } from "./text-layout.js";
export const SESSION_VERSION_NONCE_MAX = 2 ** 31;

const imageElementCache = new Map();

function generateElementId() {
    return typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `element-${randomNonce().toString(36)}-${randomNonce().toString(36)}`;
}

function randomNonce() {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0] % SESSION_VERSION_NONCE_MAX;
}

export function bumpElementVersion(element, patch = {}) {
    return {
        ...element,
        ...patch,
        version: (element.version ?? 1) + 1,
        versionNonce: randomNonce(),
    };
}

export function bumpElementVersionPast(element, comparison, patch = {}) {
    return bumpElementVersion(
        {
            ...element,
            version: Math.max(
                Number(element?.version) || 0,
                Number(comparison?.version) || 0,
            ),
        },
        patch,
    );
}

export function buildFreedrawElement(
    points,
    strokeColor = "auto",
    strokeWidth,
) {
    if (!points.length) return null;
    let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
    for (const [horizontalCoordinate, verticalCoordinate] of points) {
        if (horizontalCoordinate < minX) minX = horizontalCoordinate;
        if (verticalCoordinate < minY) minY = verticalCoordinate;
        if (horizontalCoordinate > maxX) maxX = horizontalCoordinate;
        if (verticalCoordinate > maxY) maxY = verticalCoordinate;
    }
    return {
        id: generateElementId(),
        type: "freedraw",
        x: minX,
        y: minY,
        width: maxX - minX || 1,
        height: maxY - minY || 1,
        strokeColor,
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth,
        roughness: 1,
        opacity: 100,
        points: points.map(([horizontalCoordinate, verticalCoordinate]) => [
            horizontalCoordinate - minX,
            verticalCoordinate - minY,
        ]),
        pressures: [],
        simulatePressure: true,
        isDeleted: false,
        groupIds: [],
        seed: randomNonce(),
        version: 1,
        versionNonce: randomNonce(),
        angle: 0,
    };
}

export function buildShapeElement(
    type,
    startPoint,
    endPoint,
    strokeColor,
    strokeWidth,
    extra = {},
) {
    const [startX, startY] = startPoint;
    const [endX, endY] = endPoint;
    const horizontalCoordinate = Math.min(startX, endX);
    const verticalCoordinate = Math.min(startY, endY);
    const width = Math.max(1, Math.abs(endX - startX));
    const height = Math.max(1, Math.abs(endY - startY));
    return {
        id: generateElementId(),
        type,
        x: horizontalCoordinate,
        y: verticalCoordinate,
        width,
        height,
        strokeColor,
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth,
        roughness: 1,
        opacity: 100,
        points:
            type === "line" || type === "arrow"
                ? [
                      [
                          startX - horizontalCoordinate,
                          startY - verticalCoordinate,
                      ],
                      [endX - horizontalCoordinate, endY - verticalCoordinate],
                  ]
                : undefined,
        isDeleted: false,
        groupIds: [],
        seed: randomNonce(),
        version: 1,
        versionNonce: randomNonce(),
        angle: 0,
        ...extra,
    };
}

export function buildTextElement(point, text, strokeColor) {
    return buildShapeElement(
        "text",
        point,
        [point[0] + 240, point[1] + 72],
        strokeColor,
        1,
        {
            text,
            autoSize: true,
            fontSize: 28,
            fontFamily: "sans-serif",
            fontWeight: "400",
            fontStyle: "normal",
            textDecoration: "none",
        },
    );
}

export function getTextBoxDimensions(text, fontSize, measureWidth) {
    const lines = String(text).split("\n");
    return {
        width: Math.max(
            1,
            ...lines.map((line) => Math.ceil(measureWidth(line))),
        ),
        height: Math.max(1, lines.length * fontSize),
    };
}

export function buildImageElement(point, dataUrl, dimensions = {}) {
    const width = Math.max(1, Number(dimensions.width) || 240);
    const height = Math.max(1, Number(dimensions.height) || 180);
    return buildShapeElement(
        "image",
        point,
        [point[0] + width, point[1] + height],
        "#000000",
        1,
        {
            dataUrl,
        },
    );
}

export function resolvedStrokeColor(context, element) {
    const strokeColor =
        element.strokeColor === "auto"
            ? getComputedStyle(context.canvas)
                  .getPropertyValue("--whiteboard-auto-stroke")
                  .trim() || "#111827"
            : (element.strokeColor ?? "#000000");
    const canvasColor =
        getComputedStyle(context.canvas)
            .getPropertyValue("--whiteboard-canvas-bg")
            .trim() || "#ffffff";
    return ensureVisibleStrokeColor(strokeColor, canvasColor);
}

function ensureVisibleStrokeColor(strokeColor, canvasColor) {
    const stroke = parseHexColor(strokeColor);
    const canvas = parseHexColor(canvasColor);
    if (!stroke || !canvas) return strokeColor;
    const contrast = contrastRatio(stroke, canvas);
    if (contrast >= 3) return strokeColor;
    return relativeLuminance(canvas) > 0.5 ? "#0f172a" : "#f8fafc";
}

function parseHexColor(value) {
    const match = String(value ?? "").match(/^#([a-f\d]{6})$/i);
    if (!match) return null;
    const valueNumber = Number.parseInt(match[1], 16);
    return [valueNumber >> 16, (valueNumber >> 8) & 255, valueNumber & 255];
}

function relativeLuminance(color) {
    const channels = color.map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045
            ? normalized / 12.92
            : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(left, right) {
    const lighter = Math.max(relativeLuminance(left), relativeLuminance(right));
    const darker = Math.min(relativeLuminance(left), relativeLuminance(right));
    return (lighter + 0.05) / (darker + 0.05);
}
function renderFreedraw(context, element) {
    const rawPoints = element.points ?? [];
    if (rawPoints.length < 2) return;
    context.save();
    context.strokeStyle = resolvedStrokeColor(context, element);
    context.lineWidth = element.strokeWidth ?? 2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.globalAlpha = (element.opacity ?? 100) / 100;
    context.beginPath();
    context.moveTo(element.x + rawPoints[0][0], element.y + rawPoints[0][1]);
    for (let i = 1; i < rawPoints.length; i++) {
        context.lineTo(
            element.x + rawPoints[i][0],
            element.y + rawPoints[i][1],
        );
    }
    context.stroke();
    context.restore();
}

function renderRectangle(context, element) {
    context.save();
    context.strokeStyle = resolvedStrokeColor(context, element);
    context.lineWidth = element.strokeWidth ?? 2;
    context.globalAlpha = (element.opacity ?? 100) / 100;
    if (element.backgroundColor && element.backgroundColor !== "transparent") {
        context.fillStyle = element.backgroundColor;
        context.fillRect(element.x, element.y, element.width, element.height);
    }
    context.strokeRect(element.x, element.y, element.width, element.height);
    context.restore();
}

function renderDiamond(context, element) {
    context.save();
    context.strokeStyle = resolvedStrokeColor(context, element);
    context.lineWidth = element.strokeWidth ?? 2;
    context.globalAlpha = (element.opacity ?? 100) / 100;
    context.beginPath();
    context.moveTo(element.x + element.width / 2, element.y);
    context.lineTo(element.x + element.width, element.y + element.height / 2);
    context.lineTo(element.x + element.width / 2, element.y + element.height);
    context.lineTo(element.x, element.y + element.height / 2);
    context.closePath();
    context.stroke();
    context.restore();
}

function renderEllipse(context, element) {
    context.save();
    context.strokeStyle = resolvedStrokeColor(context, element);
    context.lineWidth = element.strokeWidth ?? 2;
    context.globalAlpha = (element.opacity ?? 100) / 100;
    context.beginPath();
    context.ellipse(
        element.x + element.width / 2,
        element.y + element.height / 2,
        Math.abs(element.width / 2),
        Math.abs(element.height / 2),
        0,
        0,
        Math.PI * 2,
    );
    if (element.backgroundColor && element.backgroundColor !== "transparent") {
        context.fillStyle = element.backgroundColor;
        context.fill();
    }
    context.stroke();
    context.restore();
}

export function measureTextBox(context, element, oversizedWords) {
    context.save();
    const { dimensions } = textLayout(context, element, oversizedWords);
    context.restore();
    return dimensions;
}

function renderText(context, element) {
    if (!element.text) return;
    context.save();
    context.fillStyle = resolvedStrokeColor(context, element);
    const fontSize = element.fontSize ?? 16;
    const { dimensions, lines, ascent, descent } = textLayout(context, element);
    context.globalAlpha = (element.opacity ?? 100) / 100;
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    // Previously saved boxes and fallback fonts may have different metrics.
    const lineHeight = Math.max(fontSize, ascent + descent);
    const scale = Math.min(
        1,
        (element.width ?? dimensions.width) / dimensions.width,
        (element.height ?? dimensions.height) / (lines.length * lineHeight),
    );
    if (scale < 1) {
        context.translate(element.x, element.y);
        context.scale(scale, scale);
        context.translate(-element.x, -element.y);
    }
    const baseline = Math.min(
        lineHeight - descent,
        Math.max(ascent, fontSize * 0.8),
    );
    const thickness = Math.min(2, fontSize / 8);
    let top = element.y;
    for (const line of lines) {
        for (const part of line) {
            const { width, decoration } = part;
            const left = element.x + part.left;
            context.font = part.font;
            context.fillText(part.text, left, top + baseline);
            if (decoration.includes("underline"))
                context.fillRect(
                    left,
                    top + Math.min(lineHeight - thickness, baseline + 2),
                    width,
                    thickness,
                );
            if (decoration.includes("line-through"))
                context.fillRect(
                    left,
                    top + baseline - fontSize * 0.35,
                    width,
                    thickness,
                );
        }
        top += lineHeight;
    }
    context.restore();
}

function renderImage(context, element) {
    if (!element.dataUrl) return;
    const cachedImage = imageElementCache.get(element.dataUrl);
    if (cachedImage?.complete && cachedImage.naturalWidth > 0) {
        context.drawImage(
            cachedImage,
            element.x,
            element.y,
            element.width,
            element.height,
        );
        return;
    }
    if (cachedImage) return;
    const image = new Image();
    imageElementCache.set(element.dataUrl, image);
    image.onload = () => {
        context.drawImage(
            image,
            element.x,
            element.y,
            element.width,
            element.height,
        );
        context.canvas.dispatchEvent(
            new CustomEvent("whiteboard:image-loaded"),
        );
    };
    image.onerror = () => imageElementCache.delete(element.dataUrl);
    image.src = element.dataUrl;
}

export function getElementBounds(element) {
    if (element.type === "line" || element.type === "arrow") {
        const points = element.points ?? [
            [0, 0],
            [element.width ?? 1, element.height ?? 1],
        ];
        const horizontalCoordinates = points.map(
            ([pointX]) => element.x + pointX,
        );
        const verticalCoordinates = points.map(
            ([, pointY]) => element.y + pointY,
        );
        return {
            x: Math.min(...horizontalCoordinates),
            y: Math.min(...verticalCoordinates),
            width: Math.max(
                1,
                Math.max(...horizontalCoordinates) -
                    Math.min(...horizontalCoordinates),
            ),
            height: Math.max(
                1,
                Math.max(...verticalCoordinates) -
                    Math.min(...verticalCoordinates),
            ),
        };
    }
    return {
        x: element.x,
        y: element.y,
        width: element.width ?? 1,
        height: element.height ?? 1,
    };
}

export function resizeFromAnchor(
    element,
    originalElement,
    activeAnchorIndex,
    deltaX,
    deltaY,
    context,
) {
    if (element.type === "line" || element.type === "arrow") {
        const points = (originalElement.points ?? []).map((point) => [
            ...point,
        ]);
        points[activeAnchorIndex] = [
            (points[activeAnchorIndex]?.[0] ?? 0) + deltaX,
            (points[activeAnchorIndex]?.[1] ?? 0) + deltaY,
        ];
        const absolutePoints = points.map(([pointX, pointY]) => [
            originalElement.x + pointX,
            originalElement.y + pointY,
        ]);
        const minX = Math.min(...absolutePoints.map(([pointX]) => pointX));
        const minY = Math.min(...absolutePoints.map(([, pointY]) => pointY));
        const maxX = Math.max(...absolutePoints.map(([pointX]) => pointX));
        const maxY = Math.max(...absolutePoints.map(([, pointY]) => pointY));
        return bumpElementVersion(element, {
            x: minX,
            y: minY,
            width: Math.max(1, maxX - minX),
            height: Math.max(1, maxY - minY),
            points: absolutePoints.map(([pointX, pointY]) => [
                pointX - minX,
                pointY - minY,
            ]),
        });
    }
    const leftAnchors = new Set([0, 3, 4]);
    const topAnchors = new Set([0, 1]);
    const right = originalElement.x + originalElement.width;
    const bottom = originalElement.y + originalElement.height;
    const nextX = leftAnchors.has(activeAnchorIndex)
        ? originalElement.x + deltaX
        : originalElement.x;
    const nextY = topAnchors.has(activeAnchorIndex)
        ? originalElement.y + deltaY
        : originalElement.y;
    const nextRight = leftAnchors.has(activeAnchorIndex)
        ? right
        : right + deltaX;
    const nextBottom = topAnchors.has(activeAnchorIndex)
        ? bottom
        : bottom + deltaY;
    return scaleElementToBounds(
        element,
        {
            x: Math.min(nextX, nextRight),
            y: Math.min(nextY, nextBottom),
            width: Math.max(1, Math.abs(nextRight - nextX)),
            height: Math.max(1, Math.abs(nextBottom - nextY)),
            flipX: nextRight < nextX,
            flipY: nextBottom < nextY,
        },
        {
            original: originalElement,
            anchorIndex: activeAnchorIndex,
            context,
        },
    );
}

export function scaleElementToBounds(
    element,
    nextBounds,
    { original = element, anchorIndex, context } = {},
) {
    if (original.type === "text") {
        const { width, height, fontSize = 16 } = original;
        if (anchorIndex === 4 || anchorIndex === 5) {
            const nextWidth = Math.max(
                fontSize,
                nextBounds.flipX ? 0 : nextBounds.width,
            );
            const patch = {
                width: nextWidth,
                autoSize: false,
                x: original.x + (anchorIndex === 4 ? width - nextWidth : 0),
                y: original.y,
            };
            const measured = measureTextBox(context, { ...original, ...patch });
            return bumpElementVersion(element, {
                ...patch,
                height: measured.height,
            });
        }
        // Project the signed drag onto the original diagonal to keep one scale
        // even after the pointer crosses the opposite corner.
        const horizontal = nextBounds.flipX
            ? -nextBounds.width
            : nextBounds.width;
        const vertical = nextBounds.flipY
            ? -nextBounds.height
            : nextBounds.height;
        const scale =
            (width * horizontal + height * vertical) /
            Math.max(1, width * width + height * height);
        const size = Math.max(8, Math.min(96, Math.round(fontSize * scale)));
        const ratio = size / Math.max(1, fontSize);
        const measured =
            context &&
            measureTextBox(context, {
                ...original,
                width: width * ratio,
                fontSize: size,
            });
        const nextWidth = Math.max(1, width * ratio, measured?.width ?? 0);
        const nextHeight = measured?.height ?? height * ratio;
        const left = anchorIndex === 0 || anchorIndex === 3;
        const top = anchorIndex === 0 || anchorIndex === 1;
        return bumpElementVersion(element, {
            x:
                anchorIndex === undefined
                    ? nextBounds.x
                    : original.x + (left ? width - nextWidth : 0),
            y:
                anchorIndex === undefined
                    ? nextBounds.y
                    : original.y + (top ? height - nextHeight : 0),
            width: nextWidth,
            height: nextHeight,
            fontSize: size,
            autoSize: false,
            flipX: false,
            flipY: false,
        });
    }
    const originalBounds = getElementBounds(element);
    const scaleX = nextBounds.width / Math.max(1, originalBounds.width);
    const scaleY = nextBounds.height / Math.max(1, originalBounds.height);
    const patch = {
        x: nextBounds.x,
        y: nextBounds.y,
        width: Math.max(1, nextBounds.width),
        height: Math.max(1, nextBounds.height),
    };
    if (Array.isArray(element.points)) {
        patch.points = element.points.map(([pointX, pointY]) => {
            const scaledX = (element.x + pointX - originalBounds.x) * scaleX;
            const scaledY = (element.y + pointY - originalBounds.y) * scaleY;
            return [
                nextBounds.flipX ? nextBounds.width - scaledX : scaledX,
                nextBounds.flipY ? nextBounds.height - scaledY : scaledY,
            ];
        });
    } else {
        patch.flipX = Boolean(element.flipX) !== Boolean(nextBounds.flipX);
        patch.flipY = Boolean(element.flipY) !== Boolean(nextBounds.flipY);
    }
    return bumpElementVersion(element, patch);
}

export function boxContains(container, item) {
    return (
        item.x >= container.x &&
        item.y >= container.y &&
        item.x + item.width <= container.x + container.width &&
        item.y + item.height <= container.y + container.height
    );
}

export function buildDragBox(startPoint, endPoint) {
    const [startX, startY] = startPoint;
    const [endX, endY] = endPoint;
    return {
        x: Math.min(startX, endX),
        y: Math.min(startY, endY),
        width: Math.abs(endX - startX),
        height: Math.abs(endY - startY),
    };
}
function distanceToSegment(pointX, pointY, startX, startY, endX, endY) {
    const deltaX = endX - startX;
    const deltaY = endY - startY;
    if (deltaX === 0 && deltaY === 0)
        return Math.hypot(pointX - startX, pointY - startY);
    const projection = Math.max(
        0,
        Math.min(
            1,
            ((pointX - startX) * deltaX + (pointY - startY) * deltaY) /
                (deltaX * deltaX + deltaY * deltaY),
        ),
    );
    return Math.hypot(
        pointX - (startX + projection * deltaX),
        pointY - (startY + projection * deltaY),
    );
}

function elementContentPoints(element) {
    if (Array.isArray(element.points) && element.points.length > 0) {
        return element.points.map(([pointX, pointY]) => [
            element.x + pointX,
            element.y + pointY,
        ]);
    }
    switch (element.type) {
        case "rectangle":
        case "image":
        case "text":
            return [
                [element.x, element.y],
                [element.x + (element.width ?? 1), element.y],
                [
                    element.x + (element.width ?? 1),
                    element.y + (element.height ?? 1),
                ],
                [element.x, element.y + (element.height ?? 1)],
            ];
        case "diamond":
            return [
                [element.x + (element.width ?? 1) / 2, element.y],
                [
                    element.x + (element.width ?? 1),
                    element.y + (element.height ?? 1) / 2,
                ],
                [
                    element.x + (element.width ?? 1) / 2,
                    element.y + (element.height ?? 1),
                ],
                [element.x, element.y + (element.height ?? 1) / 2],
            ];
        case "ellipse": {
            const centerX = element.x + (element.width ?? 1) / 2;
            const centerY = element.y + (element.height ?? 1) / 2;
            const radiusX = Math.abs((element.width ?? 1) / 2);
            const radiusY = Math.abs((element.height ?? 1) / 2);
            return Array.from({ length: 16 }, (_, index) => {
                const angle = (Math.PI * 2 * index) / 16;
                return [
                    centerX + Math.cos(angle) * radiusX,
                    centerY + Math.sin(angle) * radiusY,
                ];
            });
        }
        default:
            return [[element.x, element.y]];
    }
}

export function boxContainsElementContent(container, element) {
    return elementContentPoints(element).every(
        ([horizontalCoordinate, verticalCoordinate]) =>
            horizontalCoordinate >= container.x &&
            verticalCoordinate >= container.y &&
            horizontalCoordinate <= container.x + container.width &&
            verticalCoordinate <= container.y + container.height,
    );
}

export function elementContainsPoint(
    element,
    horizontalCoordinate,
    verticalCoordinate,
) {
    const tolerance = Math.max(8, (element.strokeWidth ?? 2) + 4);
    const points = elementContentPoints(element);
    if (["freedraw", "line", "arrow"].includes(element.type)) {
        return points.some((point, index) => {
            if (index === 0) return false;
            const previous = points[index - 1];
            return (
                distanceToSegment(
                    horizontalCoordinate,
                    verticalCoordinate,
                    previous[0],
                    previous[1],
                    point[0],
                    point[1],
                ) <= tolerance
            );
        });
    }
    if (element.type === "rectangle" || element.type === "image") {
        const left = element.x;
        const top = element.y;
        const right = element.x + (element.width ?? 1);
        const bottom = element.y + (element.height ?? 1);
        if (element.type === "image")
            return (
                horizontalCoordinate >= left &&
                horizontalCoordinate <= right &&
                verticalCoordinate >= top &&
                verticalCoordinate <= bottom
            );
        return (
            horizontalCoordinate >= left - tolerance &&
            horizontalCoordinate <= right + tolerance &&
            verticalCoordinate >= top - tolerance &&
            verticalCoordinate <= bottom + tolerance &&
            (Math.abs(horizontalCoordinate - left) <= tolerance ||
                Math.abs(horizontalCoordinate - right) <= tolerance ||
                Math.abs(verticalCoordinate - top) <= tolerance ||
                Math.abs(verticalCoordinate - bottom) <= tolerance)
        );
    }
    if (element.type === "text") {
        const bounds = getElementBounds(element);
        return (
            horizontalCoordinate >= bounds.x &&
            horizontalCoordinate <= bounds.x + bounds.width &&
            verticalCoordinate >= bounds.y &&
            verticalCoordinate <= bounds.y + bounds.height
        );
    }
    return points.some((point, index) => {
        const next = points[(index + 1) % points.length];
        return (
            distanceToSegment(
                horizontalCoordinate,
                verticalCoordinate,
                point[0],
                point[1],
                next[0],
                next[1],
            ) <= tolerance
        );
    });
}

export function drawAnchor(context, horizontalCoordinate, verticalCoordinate) {
    context.save();
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#2563eb";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(horizontalCoordinate, verticalCoordinate, 5, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
}

export function getElementAnchorPoints(element) {
    if (element.type === "line" || element.type === "arrow") {
        const points = element.points ?? [
            [0, 0],
            [element.width ?? 1, element.height ?? 1],
        ];
        return points
            .slice(0, 2)
            .map(([pointX, pointY]) => [
                element.x + pointX,
                element.y + pointY,
            ]);
    }
    return [
        [element.x, element.y],
        [element.x + (element.width ?? 1), element.y],
        [element.x + (element.width ?? 1), element.y + (element.height ?? 1)],
        [element.x, element.y + (element.height ?? 1)],
        ...(element.type === "text"
            ? [
                  [element.x, element.y + element.height / 2],
                  [element.x + element.width, element.y + element.height / 2],
              ]
            : []),
    ];
}

export function isStrokeWidthApplicable(element) {
    return Boolean(
        element &&
        [
            "freedraw",
            "rectangle",
            "diamond",
            "ellipse",
            "line",
            "arrow",
        ].includes(element.type),
    );
}

function renderLine(context, element) {
    const rawPoints = element.points ?? [];
    if (rawPoints.length < 2) return;
    context.save();
    context.strokeStyle = resolvedStrokeColor(context, element);
    context.lineWidth = element.strokeWidth ?? 2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.globalAlpha = (element.opacity ?? 100) / 100;
    context.beginPath();
    context.moveTo(element.x + rawPoints[0][0], element.y + rawPoints[0][1]);
    for (let i = 1; i < rawPoints.length; i++) {
        context.lineTo(
            element.x + rawPoints[i][0],
            element.y + rawPoints[i][1],
        );
    }
    context.stroke();
    if (element.type === "arrow") {
        const end = rawPoints.at(-1);
        const previous = rawPoints.at(-2);
        const endX = element.x + end[0];
        const endY = element.y + end[1];
        const angle = Math.atan2(end[1] - previous[1], end[0] - previous[0]);
        const size = Math.max(12, (element.strokeWidth ?? 2) * 4);
        context.beginPath();
        context.moveTo(endX, endY);
        context.lineTo(
            endX - size * Math.cos(angle - Math.PI / 6),
            endY - size * Math.sin(angle - Math.PI / 6),
        );
        context.moveTo(endX, endY);
        context.lineTo(
            endX - size * Math.cos(angle + Math.PI / 6),
            endY - size * Math.sin(angle + Math.PI / 6),
        );
        context.stroke();
    }
    context.restore();
}

export function renderElement(context, element) {
    if (element.isDeleted) return;
    const shouldMirror =
        element.type !== "text" &&
        !Array.isArray(element.points) &&
        (element.flipX || element.flipY);
    if (shouldMirror) {
        context.save();
        context.translate(
            element.flipX ? element.x * 2 + element.width : 0,
            element.flipY ? element.y * 2 + element.height : 0,
        );
        context.scale(element.flipX ? -1 : 1, element.flipY ? -1 : 1);
    }
    switch (element.type) {
        case "freedraw":
            renderFreedraw(context, element);
            break;
        case "rectangle":
            renderRectangle(context, element);
            break;
        case "ellipse":
            renderEllipse(context, element);
            break;
        case "diamond":
            renderDiamond(context, element);
            break;
        case "image":
            renderImage(context, element);
            break;
        case "text":
            renderText(context, element);
            break;
        case "line":
        case "arrow":
            renderLine(context, element);
            break;
        default:
            break;
    }
    if (shouldMirror) context.restore();
}
