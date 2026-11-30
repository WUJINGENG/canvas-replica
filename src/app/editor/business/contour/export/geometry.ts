/**
 * contour/export/geometry.ts —— 轮廓 → 零件真实形状（mm）的**唯一实现**
 *
 * 导出 DXF、排版送排、卡片尺寸核对三处共用这一个函数（partShapeOf），不许另写第二套。
 *
 * ══ 口径（用户 2026-11-26 定稿 · GB-16 A）══
 *   零件多大由**几何**算，行尺寸只用来**核对**：
 *     ① 先按最小外接矩形角度把轮廓**摆正**（= 用户把纸样贴着直角尺两条边放）；
 *     ② 取摆正后的外接框 = 用户直角尺量出来的「宽 × 高」；
 *     ③ 比例（mm/px，**等比**，不拉伸）：
 *          · 本图手动校准过（frame.calibration）→ 用校准，行尺寸宽高都只用来核对；
 *          · 没校准 → 用行尺寸（未绑定时用卡上手填的宽高）的**长边**定比例，再核对短边；
 *          · 两者都没有 → 不能出形状（uncalibrated），绝不把像素当毫米；
 *     ④ 核对允许宽高互换（长边对长边、短边对短边），容差 = max(±2%, ±3mm)，超出只**标出来**，几何不改。
 *   旧口径（2026-11-25「外框严格等于卡上宽×高、长短边分别缩放」）已废：那等于用行尺寸把形状拉变形。
 *
 * ══ 几何来源优先级（源项目 contourToExportPolyline，ImageProcessor.tsx:1062-1088）══
 *   ① 闭合 + 圆角半径 > 0 + ≥3 锚点 → 现算圆角命令流（与屏幕渲染同一套 Ctt）
 *   ② 有 `_pathContent` → 取**第一条子路径**（主环）
 *   ③ 兜底：锚点重建（bezierContourToPolyline）
 *   每段曲线采 20 份（源项目 samplesPerCurve = 20）。
 */
import type { ContourData } from "../algo/contourPipeline";
import { minAreaRectRefined } from "../algo/autoAlign";
import { bezierContourToPolyline, type BezierPoint } from "../algo/bezier-utils";
import { pathContentSubpaths, sampleCommands, type PathCommand } from "../algo/pathModel";
import { roundedCornerCommands } from "../../pen/corners";
import { contourIsClosed } from "../writeback";

export const EXPORT_SAMPLES_PER_CURVE = 20;

export type Pt = { x: number; y: number };

export type PartShape = {
    /** 外轮廓（mm，y 向上，外接框左下角 = (0,0)）*/
    outer: Pt[];
    /** 孔洞（同坐标系，已反转为顺时针）*/
    holes: Pt[][];
    /** 摆正后外接框（mm）—— x 方向与参考尺寸的「宽」同向（参考竖放则长边在 y）*/
    wMm: number;
    hMm: number;
    /** 外轮廓真实面积（mm²，不扣孔 —— 源项目 Area 行口径）*/
    areaMm2: number;
    /** 外轮廓形心（文字落点）*/
    centroid: Pt;
    /** 比例从哪来：calibration = 本图手动校准；row = 行尺寸长边；card = 卡上手填宽高的长边 */
    scaleFrom: ScaleFrom;
    /** 与参考尺寸（行 / 卡上）的核对；没有参考 = null */
    check: SizeCheck | null;
};

export type ShapeFailReason = "noGeometry" | "uncalibrated" | "degenerate";

const finite = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/** 外轮廓像素折线（图片坐标）—— 三级来源见文件头 */
export function outlinePixelsOf(c: ContourData, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE): Pt[] {
    const points = (c.points ?? []) as BezierPoint[];
    const closed = contourIsClosed(c);
    const r = finite(c.cornerRadius);
    if (r > 0 && closed && points.length >= 3) {
        const cmds = roundedCornerCommands(points as never, true, r);
        return sampleCommands(cmds as unknown as PathCommand[], samplesPerCurve);
    }
    const cmds = (c as { _pathContent?: PathCommand[] })._pathContent;
    if (Array.isArray(cmds) && cmds.length > 0) {
        const subs = pathContentSubpaths(cmds);
        if (subs.length > 0) return sampleCommands(cmds.slice(subs[0].start, subs[0].end + 1), samplesPerCurve);
    }
    return bezierContourToPolyline(points, samplesPerCurve);
}

/** 孔洞像素折线（点数 <3 的孔丢弃）*/
export function holePixelsOf(c: ContourData, samplesPerCurve = EXPORT_SAMPLES_PER_CURVE): Pt[][] {
    const holes = (c.holes ?? []) as BezierPoint[][];
    return holes.filter((h) => Array.isArray(h) && h.length >= 3).map((h) => bezierContourToPolyline(h, samplesPerCurve));
}

/** 多边形有符号面积（数学坐标下逆时针为正）*/
export function signedArea(pts: readonly Pt[]): number {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
}

function bbox(pts: readonly Pt[]) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** 形心（源项目 :4133-4151 公式；面积 0 时退外接框中心）*/
function centroidOf(pts: readonly Pt[]): Pt {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
        const p1 = pts[i];
        const p2 = pts[(i + 1) % pts.length];
        const cross = p1.x * p2.y - p2.x * p1.y;
        a += cross;
        cx += (p1.x + p2.x) * cross;
        cy += (p1.y + p2.y) * cross;
    }
    a /= 2;
    if (Math.abs(a) > 1e-12) return { x: cx / (6 * a), y: cy / (6 * a) };
    const b = bbox(pts);
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

/**
 * 像素折线 → 旋正函数 + 旋正后外接框（**唯一实现**：导出缩放与卡片比例对比共用）。
 * 角度取折线自身最小外接矩形 —— ★ 2026-11-25 改用**精细版**（autoAlign.minAreaRectRefined：
 *   0.25° 粗扫 + 0.01° 精修，与自动拉直同一算法）。原用 vision.getMinAreaRect（1° 步长），
 *   角度最多偏 0.5°，细长件短边多算 ≈ 长边×sin(0.5°)，比例对比会误报、导出会把形状压扁。
 *   用户口径：现实量法 = 摆正量最小外接矩形，与拍照角度无关 → 方向按最小面积，不按拉直方向。
 */
export function rectifyPixels(
    px: readonly Pt[],
): { rotate: (p: Pt) => Pt; box: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number } } | null {
    if (px.length < 3) return null;
    const rect = minAreaRectRefined(px as Pt[]);
    if (!rect) return null;
    const rad = (finite(rect.angle) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rotate = (p: Pt): Pt => {
        const dx = p.x - rect.cx;
        const dy = p.y - rect.cy;
        return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
    };
    const box = bbox(px.map(rotate));
    if (!(box.w > 0) || !(box.h > 0)) return null;
    return { rotate, box };
}

/* ══════════════ 尺寸核对 ══════════════ */

/** 容差：±2% 或 ±3mm 取大（用户 2026-11-26 定）*/
export const SIZE_TOL_RATIO = 0.02;
export const SIZE_TOL_MM = 3;
export function sizeTolMm(refMm: number): number {
    return Math.max(Math.abs(refMm) * SIZE_TOL_RATIO, SIZE_TOL_MM);
}

/** 参考尺寸 = 用户直角尺量出来的外框（mm）：绑定行的尺寸，或未绑定时卡上手填的宽高 */
export type SizeRef = { wMm: number; hMm: number; from: "row" | "card" };
export type ScaleFrom = "calibration" | SizeRef["from"];

/** 几何外框与参考尺寸的核对（长边对长边、短边对短边 = 允许宽高互换）*/
export type SizeCheck = {
    geomLong: number;
    geomShort: number;
    refLong: number;
    refShort: number;
    /** 几何 − 参考（mm，带符号）*/
    diffLong: number;
    diffShort: number;
    longOk: boolean;
    shortOk: boolean;
    ok: boolean;
    from: SizeRef["from"];
};

export function checkSize(wMm: number, hMm: number, ref: SizeRef): SizeCheck {
    const geomLong = Math.max(wMm, hMm);
    const geomShort = Math.min(wMm, hMm);
    const refLong = Math.max(ref.wMm, ref.hMm);
    const refShort = Math.min(ref.wMm, ref.hMm);
    const diffLong = geomLong - refLong;
    const diffShort = geomShort - refShort;
    const longOk = Math.abs(diffLong) <= sizeTolMm(refLong) + 1e-9;
    const shortOk = Math.abs(diffShort) <= sizeTolMm(refShort) + 1e-9;
    return { geomLong, geomShort, refLong, refShort, diffLong, diffShort, longOk, shortOk, ok: longOk && shortOk, from: ref.from };
}

/** 卡上手填的宽高 → 参考尺寸（两边都 >0 才算量过）*/
export function cardSizeRefOf(c: Pick<ContourData, "physicalWidth" | "physicalHeight">): SizeRef | null {
    const w = finite(c.physicalWidth);
    const h = finite(c.physicalHeight);
    return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "card" } : null;
}

/** 核对结果的一句话（卡片 / 排版卡 / 导出提示共用）*/
export function sizeCheckText(chk: SizeCheck): string {
    const r = (v: number) => Math.round(v * 10) / 10;
    const head = `几何 ${r(chk.geomLong)}×${r(chk.geomShort)} · ${chk.from === "row" ? "行" : "卡上"} ${r(chk.refLong)}×${r(chk.refShort)}`;
    if (chk.ok) return `${head} ✓`;
    const bad: string[] = [];
    if (!chk.longOk) bad.push(`长边差 ${r(chk.diffLong)}`);
    if (!chk.shortOk) bad.push(`短边差 ${r(chk.diffShort)}`);
    return `${head} ⚠ ${bad.join("、")} mm`;
}

/* ══════════════ 零件形状 ══════════════ */

export type PartShapeOptions = {
    /** 本图手动校准（mm/px）；有它就以它为准 */
    mmPerPx?: number | null;
    /** 参考尺寸；undefined = 用卡上宽高（cardSizeRefOf），null = 明确没有参考 */
    ref?: SizeRef | null;
    samplesPerCurve?: number;
};

/**
 * 一条轮廓 → 零件真实形状（口径见文件头）。
 * 失败原因：noGeometry（点 <3）/ uncalibrated（既没校准也没有参考尺寸）/ degenerate（外接框退化）。
 */
/** 本图 mm/px：校准优先；否则参考尺寸长边除以几何长边（pxLong）。 */
export function scaleMmPerPxOf(
    opts: { mmPerPx?: number | null; ref?: SizeRef | null },
    pxLong?: number,
): { k: number; from: ScaleFrom } | null {
    const mmPerPx = finite(opts.mmPerPx);
    if (mmPerPx > 0) return { k: mmPerPx, from: "calibration" };
    const ref = opts.ref ?? null;
    if (!ref || !(typeof pxLong === "number" && pxLong > 0)) return null;
    const k = Math.max(ref.wMm, ref.hMm) / pxLong;
    return k > 0 ? { k, from: ref.from } : null;
}

/** 从一条已有轮廓推断本图比例（给画形状输入 mm 用）。 */
export function inferMmPerPx(c: ContourData, opts: PartShapeOptions = {}): number | null {
    if (finite(opts.mmPerPx) > 0) return finite(opts.mmPerPx);
    const outerPx = outlinePixelsOf(c, opts.samplesPerCurve ?? EXPORT_SAMPLES_PER_CURVE);
    if (outerPx.length < 3) return null;
    const rectified = rectifyPixels(outerPx);
    if (!rectified) return null;
    const pxLong = Math.max(rectified.box.w, rectified.box.h);
    const ref = opts.ref === undefined ? cardSizeRefOf(c) : opts.ref;
    return scaleMmPerPxOf({ mmPerPx: opts.mmPerPx, ref }, pxLong)?.k ?? null;
}

export function partShapeOf(
    c: ContourData,
    opts: PartShapeOptions = {},
): { ok: true; shape: PartShape } | { ok: false; reason: ShapeFailReason } {
    const samplesPerCurve = opts.samplesPerCurve ?? EXPORT_SAMPLES_PER_CURVE;
    const outerPx = outlinePixelsOf(c, samplesPerCurve);
    if (outerPx.length < 3) return { ok: false, reason: "noGeometry" };

    const ref = opts.ref === undefined ? cardSizeRefOf(c) : opts.ref;
    if (!(finite(opts.mmPerPx) > 0) && !ref) return { ok: false, reason: "uncalibrated" };

    /* ① 摆正 + 量摆正后外接框 */
    const rectified = rectifyPixels(outerPx);
    if (!rectified) return { ok: false, reason: "degenerate" };
    const { rotate, box: rb } = rectified;

    /* ② 等比比例：校准优先，否则参考尺寸长边 ÷ 几何长边 */
    const scaled = scaleMmPerPxOf({ mmPerPx: opts.mmPerPx, ref }, Math.max(rb.w, rb.h));
    if (!scaled) return { ok: false, reason: "uncalibrated" };
    const { k, from: scaleFrom } = scaled;

    /* ③ 朝向：长边沿 x；参考竖放（高 > 宽）则长边沿 y —— 只旋转 90°，不镜像 */
    const longAlongX = !(ref && ref.hMm > ref.wMm);
    const rectWLonger = rb.w >= rb.h;
    const ccx = (rb.minX + rb.maxX) / 2;
    const ccy = (rb.minY + rb.maxY) / 2;
    const map = (p: Pt): Pt => {
        const q = rotate(p);
        const rx = (q.x - ccx) * k;
        const ry = (q.y - ccy) * k;
        const [fx, fy] = rectWLonger === longAlongX ? [rx, ry] : [-ry, rx];
        return { x: fx, y: -fy }; // 图片 y 向下 → 数学 y 向上
    };

    const outerMm = outerPx.map(map);
    const ob = bbox(outerMm);
    const shift = (p: Pt): Pt => ({ x: p.x - ob.minX, y: p.y - ob.minY });
    const outer = outerMm.map(shift);
    // 外轮廓统一成逆时针（数学坐标）；孔统一成顺时针（源项目：CAM 按绕向认孔）
    if (signedArea(outer) < 0) outer.reverse();

    const holes = holePixelsOf(c, samplesPerCurve).map((h) => {
        const pts = h.map((p) => shift(map(p)));
        if (signedArea(pts) > 0) pts.reverse();
        return pts;
    });

    return {
        ok: true,
        shape: {
            outer,
            holes,
            wMm: ob.w,
            hMm: ob.h,
            areaMm2: Math.abs(signedArea(outer)),
            centroid: centroidOf(outer),
            scaleFrom,
            check: ref ? checkSize(ob.w, ob.h, ref) : null,
        },
    };
}

/**
 * 本图手动校准：用户指定某条轮廓摆正后的**长边**实际是多少 mm → 整张图的 mm/px。
 * 一张图一个比例（用户 2026-11-26 定）；结果存帧上（BusinessContourFrame.calibration）。
 */
export function calibrationOf(c: ContourData, longMm: number): number | null {
    if (!(finite(longMm) > 0)) return null;
    const r = rectifyPixels(outlinePixelsOf(c));
    if (!r) return null;
    const pxLong = Math.max(r.box.w, r.box.h);
    return pxLong > 0 ? longMm / pxLong : null;
}
