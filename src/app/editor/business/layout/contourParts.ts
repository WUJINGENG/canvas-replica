/**
 * layout/contourParts.ts —— 轮廓 → 排样零件（**逐条搬源项目 `src/wood-layout/contourParts.js`**）
 *
 * ══════════ 为什么必须有这一层 ══════════
 *   轮廓节点产出的几何是**贝塞尔锚点 + 图片坐标（y 向下）+ 像素单位**，
 *   而排样算法要的是**折线 + 数学坐标（y 向上）+ mm**。
 *   以前 queries.ts 只记了 `sawContour = true` 就没了 —— 轮廓的零件永远匹配不到几何，
 *   点「开始排样」只会提示"全部零件都缺几何"。这就是轮廓 → 排版这条链断掉的那一环。
 *
 * ══════════ 源项目原文的三条要点（contourParts.js 文件头，逐字依据）══════════
 *   ① **贝塞尔要离散**：points 是贝塞尔**锚点**，相邻锚点之间的形状由 handleIn/handleOut 决定。
 *      只取锚点 = 把所有曲线拉成直线 —— 圆弧、沙发弧面这类形状全丢（源项目 2026-10-07 实测）。
 *   ② **y 轴要翻**：Contour 的点串是**图片坐标（y 向下）**；排样按 y 向上做 Bottom-Left-Fill。
 *      不翻的话形状上下镜像、零件还会从顶部开始堆。
 *   ③ **单位是 mm**：physicalWidth 是物理宽（mm），点串是像素 → 按「physicalWidth ÷ 外接框宽」缩放。
 *
 * ══════════ 与源项目的差异（如实登记）══════════
 *   · 源项目 `jobToParts` 一次处理"作业 → 多状态 → 多轮廓"；我们一次只接收一个轮廓数组，
 *     作业/帧的层级在我们的数据里已经由调用方摊平（contourNode 的 frames）。
 *   · 源项目把 `material`（9MM 这类）当**分组键**；我们的分组键是用户定的「类别+名称+描述」，
 *     所以这里产出的 `partName` 只用于**匹配核对表「子部件名称」列**，不参与分桶。
 */

/** 我们的轮廓点（贝塞尔锚点；与 contourPipeline.ts 的 BezierPoint 同形）*/
export type BezierLike = {
    x: number;
    y: number;
    /** 相对锚点的控制柄（源项目同名字段）*/
    handleIn?: { x?: number; y?: number } | null;
    handleOut?: { x?: number; y?: number } | null;
    type?: string;
};

/** 一条轮廓（我们 ContourData 的结构子集，避免依赖整个类型）*/
export type ContourLike = {
    id: string;
    label?: string;
    points?: BezierLike[];
    /** 孔（源项目也有；排样只吃外轮廓，孔目前不参与——如实记录，不假装支持）*/
    holes?: BezierLike[][];
    /** 物理宽/高（mm）—— 像素→mm 的**唯一标定来源**（源项目同名字段）*/
    physicalWidth?: number;
    physicalHeight?: number;
    /** 件数（同一条轮廓要几个）*/
    copyCount?: number;
    /** 物料名称（用料表「名称」列）*/
    partName?: string;
    /** 核对表行身份（轮廓绑定的行；断线时会被 deriver 清掉）*/
    partRowId?: string;
    /** 物料类别（用料表「类别」列）*/
    partCategory?: string;
    /** 常规尺寸文案 */
    sizeText?: string;
    /** 页面上被隐藏的轮廓不参与排样（源项目 :118 同口径）*/
    visible?: boolean;
};

/** 一个可直接排样的零件（字段名与 DXF 那条路保持一致，合并/匹配才对得上）*/
export type NestingPart = {
    /** 零件名（匹配核对表「子部件名称」列；DXF 那条路叫 pieceName）*/
    pieceName: string;
    /**
     * 核对表**行身份**（contour.partRowId）—— 比名称可靠的匹配键。
     *
     * 为什么需要它：轮廓的 `label` 默认是"轮廓 1/2/…"，`partName` 常常是空的
     * （要用户手填或 DXF 文字回填），按名称根本对不上核对表的「子部件名称」。
     * 而 partRowId 是轮廓**绑定的那一行**（flow/derivers/contour.ts 维护，断线会自动清），
     * 属于既有数据，直接用它匹配最准。
     */
    partRowId: string;
    sizeCm: string;
    material: string;
    spec: string;
    qty: number;
    /** 折线点，**mm、y 向上、左上角归一化到 (0,0)** */
    points: Array<[number, number]>;
    wMm: number;
    hMm: number;
    /** 外接矩形面积 m²（与 DXF 同口径）*/
    areaM2: number;
};

/** 每段曲线采样几段（源项目取值，权衡形状保真与碰撞检测耗时）*/
const CURVE_STEPS = 4;

const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/** 外接框 */
function bboxOf(points: ReadonlyArray<readonly [number, number]>): { minX: number; minY: number; w: number; h: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of points) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, w: 0, h: 0 };
    return { minX, minY, w: maxX - minX, h: maxY - minY };
}

/** 一段三次贝塞尔的中间采样点（两端点由调用方负责收）——源项目 sampleSegment 逐字 */
function sampleSegment(
    a: { x: number; y: number; handleOut?: { x?: number; y?: number } | null },
    b: { x: number; y: number; handleIn?: { x?: number; y?: number } | null },
    steps: number,
): Array<[number, number]> {
    const hox = num(a.handleOut?.x);
    const hoy = num(a.handleOut?.y);
    const hix = num(b.handleIn?.x);
    const hiy = num(b.handleIn?.y);
    const hasCp1 = hox !== 0 || hoy !== 0;
    const hasCp2 = hix !== 0 || hiy !== 0;
    if (!hasCp1 && !hasCp2) return []; // 直线段：不加点
    const cp1 = hasCp1 ? { x: a.x + hox, y: a.y + hoy } : { x: a.x, y: a.y };
    const cp2 = hasCp2 ? { x: b.x + hix, y: b.y + hiy } : { x: b.x, y: b.y };
    const out: Array<[number, number]> = [];
    for (let i = 1; i < steps; i += 1) {
        const t = i / steps;
        const mt = 1 - t;
        out.push([
            mt * mt * mt * a.x + 3 * mt * mt * t * cp1.x + 3 * mt * t * t * cp2.x + t * t * t * b.x,
            mt * mt * mt * a.y + 3 * mt * mt * t * cp1.y + 3 * mt * t * t * cp2.y + t * t * t * b.y,
        ]);
    }
    return out;
}

/**
 * 贝塞尔锚点串 → 折线点串（**仍是图片坐标**）。
 * 直线段不加点；有手柄的段按 CURVE_STEPS 采样。少于 3 个锚点 → 空（构不成面）。
 */
export function flattenContour(points: readonly BezierLike[] | undefined | null): Array<[number, number]> {
    const list = Array.isArray(points) ? points : [];
    const n = list.length;
    if (n < 3) return [];
    const out: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        const a = list[i];
        const b = list[(i + 1) % n];
        if (!a || !b) continue;
        out.push([num(a.x), num(a.y)]);
        out.push(...sampleSegment({ x: num(a.x), y: num(a.y), handleOut: a.handleOut }, { x: num(b.x), y: num(b.y), handleIn: b.handleIn }, CURVE_STEPS));
    }
    return out;
}

/**
 * 一条轮廓 → 排样零件。
 *
 * 三步（严格照源项目 :121-149）：
 *   ① 贝塞尔离散
 *   ② y 翻转（图片坐标 → 数学坐标）并归一化到左下角 (0,0)
 *   ③ 按 physicalWidth 缩放到 mm
 *
 * 没有 physicalWidth（=0）时 **不缩放**（k=1）—— 这是源项目的行为（`:131` `: 1`），
 *   但这种情况下点串仍是像素，排出来的尺寸没有物理意义。所以调用方要能知道"这条没标定"。
 */
export function contourToPart(c: ContourLike | null | undefined): NestingPart | null {
    if (!c) return null;
    if (c.visible === false) return null; // 页面上隐藏的不参与排样

    /* ① 贝塞尔 → 折线 */
    const flat = flattenContour(c.points);
    if (flat.length < 3) return null;

    /* ② y 翻转（y 向下 → y 向上）*/
    const raw = flat.map(([x, y]) => [x, -y] as [number, number]);
    const rbb = bboxOf(raw);
    if (!(rbb.w > 0) || !(rbb.h > 0)) return null;

    /* ③ 像素 → mm（按 physicalWidth；mm 就是 mm，不做单位换算）*/
    const targetWmm = num(c.physicalWidth);
    const k = targetWmm > 0 ? targetWmm / rbb.w : 1;
    const scaled = raw.map(([x, y]) => [(x - rbb.minX) * k, (y - rbb.minY) * k] as [number, number]);
    const sbb = bboxOf(scaled);
    if (!(sbb.w > 0) || !(sbb.h > 0)) return null;

    return {
        /* 匹配核对表「子部件名称」列（DXF 那条路用的是 pieceName，同名同口径）*/
        pieceName: String(c.partName || c.label || "").trim(),
        partRowId: String(c.partRowId ?? "").trim(),
        sizeCm: String(c.sizeText ?? ""),
        /* 材质标记：源项目从 partName/label 取 "9MM" 这类；我们只作参考，不参与分桶 */
        material: String(c.partCategory ?? "").trim(),
        spec: String(c.partCategory ?? "").trim(),
        qty: Math.max(1, Math.round(num(c.copyCount) || 1)),
        points: scaled,
        wMm: sbb.w,
        hMm: sbb.h,
        /* 外接矩形面积（与 DXF 同口径，源项目 :148）*/
        areaM2: (sbb.w * sbb.h) / 1e6,
    };
}

/** 一批轮廓 → 零件列表（隐藏的、点数不足的自动跳过）*/
export function contoursToParts(list: readonly ContourLike[] | undefined | null): NestingPart[] {
    const arr = Array.isArray(list) ? list : [];
    const out: NestingPart[] = [];
    for (const c of arr) {
        const p = contourToPart(c);
        if (p) out.push(p);
    }
    return out;
}
