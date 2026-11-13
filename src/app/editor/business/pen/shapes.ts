/**
 * shapes.ts —— 形状几何（层 L4，纯函数）
 *
 * ⚠ 纯函数层：不许 import React / 不许碰 DOM。
 *
 * 来源：board.js
 *   va  形状分派（9 种）        L29349
 *   P0  弧形（ellipse 扇形/环） L29377
 *   ret 多边形（带圆角）        L29652
 *   iet 星形（带圆角）          L29693
 *   O0  正多边形顶点            L29432
 *   Nu  星形顶点                L29470
 *   Att 圆角矩形                L26743
 *   buildShapeLayer 形状落库   InfiniteBoardPage L10834
 *
 * ★9 种形状是源码实证结果（最初统计的 6 种不全）：
 *   rect / ellipse / line / triangle / polygon / star / bubble / arrow-left / arrow-right
 *
 * ⚠ 精度：path d 里各形状自己的小数位不一致（源码如此），
 *   多边形/星形用 toFixed(4)，弧形用 toFixed(2)，bubble/arrow 直接插值不取整。
 *   **照抄，不要统一**，否则渲染会有细微差异。
 */

/** 9 种形状类型 */
export const SHAPE_TYPES = [
    "rect",
    "ellipse",
    "line",
    "triangle",
    "polygon",
    "star",
    "bubble",
    "arrow-left",
    "arrow-right",
] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];

/** 形状参数（与研森图层字段同名，便于对照）*/
export type ShapeOptions = {
    /** 圆角半径（rect / polygon / star 用）*/
    cornerRadius?: number;
    /** 边数（triangle 固定 3、polygon 默认 5，夹到 3-30）*/
    sides?: number;
    /** 星形内径比（默认 0.45，夹到 0.01-1）*/
    starInnerRatio?: number;
    /** 弧形扫过角度（ellipse 用，默认 360）*/
    arcSweep?: number;
    /** 弧形内径比（0 = 实心，>0 = 环）*/
    arcInnerRatio?: number;
    /** 弧形起始角（默认 -90，即从正上方开始）*/
    arcStartAngle?: number;
};

/** 源码 L29350-29351：宽高下限 1 */
const atLeast1 = (v: number) => Math.max(1, v);

/** 源码 L29356：边数夹到 3-30 */
const clampSides = (v: number | undefined, dflt: number) => Math.max(3, Math.min(30, v ?? dflt));

/**
 * 圆角矩形 path d。
 * 源码：L26743 `function Att(width, height, n)`
 * 用 4 段二次贝塞尔（Q）做四角。
 */
export function roundedRectPathD(width: number, height: number, radius: number): string {
    const w = width;
    const h = height;
    const n = radius;
    return [
        `M ${n} 0`,
        `L ${w - n} 0`,
        `Q ${w} 0 ${w} ${n}`,
        `L ${w} ${h - n}`,
        `Q ${w} ${h} ${w - n} ${h}`,
        `L ${n} ${h}`,
        `Q 0 ${h} 0 ${h - n}`,
        `L 0 ${n}`,
        `Q 0 0 ${n} 0`,
        "Z",
    ].join(" ");
}

/**
 * 正多边形顶点（未加圆角）。
 * 源码：L29432 `const O0 = (t, e, n)`
 * 从 -π/2（正上方）开始，共 n 个点，再等比缩放进 w×h 并居中。
 */
export function polygonVertices(width: number, height: number, sides: number): { x: number; y: number }[] {
    const n = sides;
    const raw: { x: number; y: number }[] = [];
    for (let i = 0; i < n; i += 1) {
        const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
        raw.push({ x: Math.cos(ang), y: Math.sin(ang) });
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of raw) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const scale = Math.min(width / spanX, height / spanY);
    const offX = (width - spanX * scale) / 2;
    const offY = (height - spanY * scale) / 2;
    return raw.map((p) => ({ x: (p.x - minX) * scale + offX, y: (p.y - minY) * scale + offY }));
}

/**
 * 星形顶点。
 * 源码：L29470 `const Nu = (t, e, n, r)`
 * 共 `sides*2` 个点，奇数位半径 1、偶数位半径 innerRatio，从 -π/2 开始。
 */
export function starVertices(width: number, height: number, points: number, innerRatio: number): { x: number; y: number }[] {
    const ratio = 1 * innerRatio;
    const raw: { x: number; y: number }[] = [];
    for (let i = 0; i < points * 2; i += 1) {
        const ang = -Math.PI / 2 + (Math.PI * i) / points;
        const r = i % 2 === 0 ? 1 : ratio;
        raw.push({ x: r * Math.cos(ang), y: r * Math.sin(ang) });
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of raw) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const scale = Math.min(width / spanX, height / spanY);
    const offX = (width - spanX * scale) / 2;
    const offY = (height - spanY * scale) / 2;
    return raw.map((p) => ({ x: (p.x - minX) * scale + offX, y: (p.y - minY) * scale + offY }));
}

/**
 * 多边形 path d（可带圆角）。
 * 源码：L29652 `const ret = (t, e, n, r)`
 *
 * 圆角上限推导（源码 L29654-29658）：
 *   edgeLen = 相邻两顶点距离
 *   halfInner = π(n-2)/n/2（内角一半）
 *   maxR = min(edgeLen/2 × tan(halfInner), min(w,h)/2)
 */
export function roundedPolygonPathD(width: number, height: number, sides: number, radius: number): string {
    const verts = polygonVertices(width, height, sides);
    if (radius <= 0) {
        return `${verts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join(" ")} Z`;
    }
    const edgeLen = Math.hypot(verts[1].x - verts[0].x, verts[1].y - verts[0].y);
    const halfInner = (Math.PI * (sides - 2)) / sides / 2;
    const tanHalf = Math.tan(halfInner) || 1;
    const maxR = Math.min((edgeLen / 2) * tanHalf, Math.min(width, height) / 2);
    const r = Math.max(0, Math.min(radius, maxR));
    if (r <= 0) {
        return `${verts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join(" ")} Z`;
    }
    const out: string[] = [];
    for (let i = 0; i < verts.length; i += 1) {
        const prev = verts[(i - 1 + verts.length) % verts.length];
        const cur = verts[i];
        const next = verts[(i + 1) % verts.length];
        const ax = cur.x - prev.x;
        const ay = cur.y - prev.y;
        const lenA = Math.sqrt(ax * ax + ay * ay) || 1;
        const bx = next.x - cur.x;
        const by = next.y - cur.y;
        const lenB = Math.sqrt(bx * bx + by * by) || 1;
        const dot = (ax * bx + ay * by) / (lenA * lenB);
        const halfAng = Math.acos(Math.max(-1, Math.min(1, -dot))) / 2;
        const tanT = Math.tan(halfAng) || 0.01;
        const tangent = r / tanT;
        const tA = tangent / lenA;
        const tB = tangent / lenB;
        const sx = cur.x - ax * tA;
        const sy = cur.y - ay * tA;
        const ex = cur.x + bx * tB;
        const ey = cur.y + by * tB;
        out.push(`${i === 0 ? "M" : "L"} ${sx.toFixed(4)} ${sy.toFixed(4)}`);
        out.push(`A ${r.toFixed(4)} ${r.toFixed(4)} 0 0 1 ${ex.toFixed(4)} ${ey.toFixed(4)}`);
    }
    out.push("Z");
    return out.join(" ");
}

/**
 * 星形 path d（可带圆角）。
 * 源码：L29693 `const iet = (t, e, n, r, s)`
 * 圆角用三次贝塞尔（C）近似圆弧，系数 `4·t·tan/3·sin/(√2+cos)`（L29745）。
 */
export function roundedStarPathD(
    width: number,
    height: number,
    points: number,
    innerRatio: number,
    radius: number,
): string {
    const verts = starVertices(width, height, points, innerRatio);
    if (radius <= 0) {
        return `${verts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join(" ")} Z`;
    }
    const n = verts.length;
    /* 每个顶点的 tan(半角)（源码 L29697-29709）*/
    const tans: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const prev = verts[(i - 1 + n) % n];
        const cur = verts[i];
        const next = verts[(i + 1) % n];
        const ax = cur.x - prev.x;
        const ay = cur.y - prev.y;
        const lenA = Math.sqrt(ax * ax + ay * ay) || 1;
        const bx = next.x - cur.x;
        const by = next.y - cur.y;
        const lenB = Math.sqrt(bx * bx + by * by) || 1;
        const dot = (ax * bx + ay * by) / (lenA * lenB);
        tans.push(Math.tan(Math.acos(Math.max(-1, Math.min(1, -dot))) / 2) || 0.01);
    }
    /* 半径上限（源码 L29710-29715）*/
    let maxR = Math.min(width, height) / 2;
    for (let i = 0; i < n; i += 1) {
        const next = (i + 1) % n;
        const dist = Math.sqrt((verts[next].x - verts[i].x) ** 2 + (verts[next].y - verts[i].y) ** 2);
        maxR = Math.min(maxR, dist / (1 / tans[i] + 1 / tans[next]));
    }
    const r = Math.max(0, Math.min(radius, maxR));
    if (r <= 0) {
        return `${verts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join(" ")} Z`;
    }
    const d: string[] = [];
    for (let i = 0; i < n; i += 1) {
        const prev = verts[(i - 1 + n) % n];
        const cur = verts[i];
        const next = verts[(i + 1) % n];
        const ax = cur.x - prev.x;
        const ay = cur.y - prev.y;
        const lenA = Math.sqrt(ax * ax + ay * ay) || 1;
        const bx = next.x - cur.x;
        const by = next.y - cur.y;
        const lenB = Math.sqrt(bx * bx + by * by) || 1;
        const dot = (ax * bx + ay * by) / (lenA * lenB);
        const tanHalf = tans[i];
        const halfLen = Math.min(lenA / 2, lenB / 2);
        const tangent = Math.min(r / tanHalf, halfLen);
        const ux = ax / lenA;
        const uy = ay / lenA;
        const vx = bx / lenB;
        const vy = by / lenB;
        const sx = cur.x - ux * tangent;
        const sy = cur.y - uy * tangent;
        const ex = cur.x + vx * tangent;
        const ey = cur.y + vy * tangent;
        const sinHalf = Math.sqrt(Math.max(0, 1 - dot));
        const cosHalf = Math.sqrt(Math.max(0, 1 + dot));
        const k = ((4 * tangent * tanHalf) / 3) * (sinHalf / (Math.SQRT2 + cosHalf));
        const c1x = sx + ux * k;
        const c1y = sy + uy * k;
        const c2x = ex - vx * k;
        const c2y = ey - vy * k;
        d.push(`${i === 0 ? "M" : "L"} ${sx.toFixed(4)} ${sy.toFixed(4)}`);
        d.push(`C ${c1x.toFixed(4)} ${c1y.toFixed(4)} ${c2x.toFixed(4)} ${c2y.toFixed(4)} ${ex.toFixed(4)} ${ey.toFixed(4)}`);
    }
    d.push("Z");
    return d.join(" ");
}

/**
 * 弧形 path d（椭圆整圆 / 扇形 / 圆环）。
 * 源码：L29377 `function P0(t, e, n, r, s = -90)`
 *   n = 扫过角度（1-360），r = 内径比（0-0.99），s = 起始角（度，默认 -90）
 */
export function arcPathD(width: number, height: number, sweep = 360, innerRatio = 0, startAngle = -90): string {
    const rx = width / 2;
    const ry = height / 2;
    const cx = rx;
    const cy = ry;
    const sw = Math.max(1, Math.min(360, sweep));
    const ir = Math.max(0, Math.min(0.99, innerRatio));
    const start = (startAngle * Math.PI) / 180;
    const end = start + (sw * Math.PI) / 180;
    const largeArc = sw > 180 ? 1 : 0;
    const outer = (ang: number) => ({ x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) });
    const inner = (ang: number) => ({ x: cx + rx * ir * Math.cos(ang), y: cy + ry * ir * Math.sin(ang) });
    const pStart = outer(start);
    const pEnd = outer(end);

    /* 实心（内径 0）*/
    if (ir <= 0.001) {
        if (sw >= 359.5) {
            return `M ${cx} 0 A ${rx} ${ry} 0 1 1 ${cx} ${height} A ${rx} ${ry} 0 1 1 ${cx} 0 Z`;
        }
        return `M ${cx} ${cy} L ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)} A ${rx} ${ry} 0 ${largeArc} 1 ${pEnd.x.toFixed(2)} ${pEnd.y.toFixed(2)} Z`;
    }

    /* 环形 */
    const iStart = inner(start);
    const iEnd = inner(end);
    if (sw >= 359.5) {
        return [
            `M ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)}`,
            `A ${rx} ${ry} 0 1 1 ${cx} ${height}`,
            `A ${rx} ${ry} 0 1 1 ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)}`,
            `M ${iStart.x.toFixed(2)} ${iStart.y.toFixed(2)}`,
            `A ${rx * ir} ${ry * ir} 0 1 0 ${cx} ${cy + ry * ir}`,
            `A ${rx * ir} ${ry * ir} 0 1 0 ${iStart.x.toFixed(2)} ${iStart.y.toFixed(2)}`,
            "Z",
        ].join(" ");
    }
    return [
        `M ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)}`,
        `A ${rx} ${ry} 0 ${largeArc} 1 ${pEnd.x.toFixed(2)} ${pEnd.y.toFixed(2)}`,
        `L ${iEnd.x.toFixed(2)} ${iEnd.y.toFixed(2)}`,
        `A ${rx * ir} ${ry * ir} 0 ${largeArc} 0 ${iStart.x.toFixed(2)} ${iStart.y.toFixed(2)}`,
        "Z",
    ].join(" ");
}

/**
 * 形状 → path d（9 种分派）。
 * 源码：L29349 `const va = (t, e, n, r, s, o)`  + L26719 `tO` 的 rect/ellipse 分支
 *
 * ⚠ 精度照抄：多边形/星形 toFixed(4)、弧形 toFixed(2)、bubble/arrow 不取整。
 */
export function shapePathD(type: ShapeType, width: number, height: number, opts: ShapeOptions = {}): string {
    const a = atLeast1(width);
    const c = atLeast1(height);

    switch (type) {
        case "rect": {
            const r = Math.min(opts.cornerRadius ?? 0, a / 2, c / 2);
            if (r > 0) return roundedRectPathD(a, c, r);
            return `M 0 0 L ${a} 0 L ${a} ${c} L 0 ${c} Z`;
        }
        case "ellipse": {
            const hasArc = (opts.arcSweep ?? 360) < 359.5 || (opts.arcInnerRatio ?? 0) > 0.001;
            if (hasArc) return arcPathD(a, c, opts.arcSweep ?? 360, opts.arcInnerRatio ?? 0, opts.arcStartAngle ?? -90);
            const rx = a / 2;
            const ry = c / 2;
            return `M ${rx} 0 A ${rx} ${ry} 0 1 1 ${rx} ${c} A ${rx} ${ry} 0 1 1 ${rx} 0 Z`;
        }
        case "line":
            /* 源码 L29352-29353：两点直线（两端各留 8px）*/
            return `M 8 ${c / 2} L ${a - 8} ${c / 2}`;
        case "triangle":
            return roundedPolygonPathD(a, c, clampSides(opts.sides, 3), opts.cornerRadius ?? 0);
        case "polygon":
            return roundedPolygonPathD(a, c, clampSides(opts.sides, 5), opts.cornerRadius ?? 0);
        case "star": {
            const sides = clampSides(opts.sides, 5);
            const ratio = Math.max(0.01, Math.min(1, opts.starInnerRatio ?? 0.45));
            return roundedStarPathD(a, c, sides, ratio, opts.cornerRadius ?? 0);
        }
        case "bubble": {
            /* 源码 L29364-29366：圆角对话气泡，左下有尾巴 */
            const l = Math.min(24, Math.min(a, c) * 0.16);
            return `M ${l} 8 H ${a - l} Q ${a - 8} 8 ${a - 8} ${l} V ${c - 30} Q ${a - 8} ${c - 14} ${a - l} ${c - 14} H ${a * 0.58} L ${a * 0.45} ${c - 4} L ${a * 0.48} ${c - 14} H ${l} Q 8 ${c - 14} 8 ${c - 30} V ${l} Q 8 8 ${l} 8 Z`;
        }
        case "arrow-left":
            /* 源码 L29370 */
            return `M 8 ${c / 2} L ${a * 0.38} 10 V ${c * 0.33} H ${a - 8} V ${c * 0.67} H ${a * 0.38} V ${c - 10} Z`;
        case "arrow-right":
            /* 源码 L29372 */
            return `M ${a - 8} ${c / 2} L ${a * 0.62} 10 V ${c * 0.33} H 8 V ${c * 0.67} H ${a * 0.62} V ${c - 10} Z`;
        default:
            return "";
    }
}

/** 形状落库快照（对应研森 `buildShapeLayer` 的输出，Page L10834）*/
export type ShapeSnapshot = {
    kind: "shape";
    shapeType: ShapeType;
    x: number;
    y: number;
    width: number;
    height: number;
    cornerRadius: number;
    /** 只有 triangle / polygon / star 才有 */
    sides?: number;
    /** 只有 star 才有 */
    starInnerRatio?: number;
    /** 只有 ellipse 才有 */
    arcSweep?: number;
    arcInnerRatio?: number;
};

/**
 * 形状落库。
 * 源码：InfiniteBoardPage L10834 `const buildShapeLayer = (shapeType, e, n)`
 *
 * ⚠ 关键：形状落库**默认 `kind:"shape"`**，不是 brush。
 *    只有 line 会预置两个 `_penPoints`（源码 L10873-10903）。
 *    形状转路径是**另一个动作**（双击进编辑态时才转），不在这里。
 */
export function buildShapeSnapshot(type: ShapeType, rect: { x: number; y: number; width: number; height: number }): ShapeSnapshot {
    const snap: ShapeSnapshot = {
        kind: "shape",
        shapeType: type,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        cornerRadius: 0,
    };
    if (type === "triangle") snap.sides = 3;
    if (type === "polygon") snap.sides = 5;
    if (type === "star") {
        snap.sides = 5;
        snap.starInnerRatio = 0.45;
    }
    if (type === "ellipse") {
        snap.arcSweep = 360;
        snap.arcInnerRatio = 0;
    }
    return snap;
}
