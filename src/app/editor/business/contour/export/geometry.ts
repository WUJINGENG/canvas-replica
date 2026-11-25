/**
 * contour/export/geometry.ts —— 轮廓 → 导出用 mm 折线（外轮廓 + 孔洞）
 *
 * ══ 口径（用户 2026-11-25 定：「缩放那种更科学，外框矩形是一致的」）══
 *   导出件的**最小外接矩形**严格等于卡上的「宽 × 高 mm」（physicalWidth × physicalHeight）：
 *     ① 按最小外接矩形角度把轮廓**旋正**；
 *     ② 旋正后量实际外接框 w×h，**长边→物理长边、短边→物理短边，分别缩放**；
 *     ③ 输出 x 方向 = 物理宽、y 方向 = 物理高（y 翻成数学坐标）。
 *   这是源项目 ImageProcessor.tsx:4017-4064 的同一套变换。
 *   与源项目唯一不同：缩放分母用**旋正后实测外接框**，而不是 `c.rect` 的宽高 ——
 *     源项目 rect 由锚点算（曲线段的鼓出部分不在锚点里），分母偏小会让导出件比标注大；
 *     用采样后的折线实测，外框才能"严格一致"（断言守护：误差 < 1e-6 mm）。
 *
 * ══ 与排版口径的区别（如实登记，故意不合并）══
 *   layout/contourParts.ts：贝塞尔 4 段、只按宽度等比缩放、不旋正、不处理孔/圆角。
 *   那是排样碰撞的口径，牵涉已落库的利用率与用量账本，不动。导出给 CAD/开料机，要高保真。
 *
 * ══ 几何来源优先级（源项目 contourToExportPolyline，ImageProcessor.tsx:1062-1088）══
 *   ① 闭合 + 圆角半径 > 0 + ≥3 锚点 → 现算圆角命令流（与屏幕渲染同一套 Ctt）
 *   ② 有 `_pathContent` → 取**第一条子路径**（主环）
 *   ③ 兜底：锚点重建（bezierContourToPolyline）
 *   每段曲线采 20 份（源项目 samplesPerCurve = 20）。
 */
import type { ContourData } from "../algo/contourPipeline";
import { getMinAreaRect } from "../algo/vision";
import { bezierContourToPolyline, type BezierPoint } from "../algo/bezier-utils";
import { pathContentSubpaths, sampleCommands, type PathCommand } from "../algo/pathModel";
import { roundedCornerCommands } from "../../pen/corners";
import { contourIsClosed } from "../writeback";

export const EXPORT_SAMPLES_PER_CURVE = 20;

export type Pt = { x: number; y: number };

export type ExportShape = {
    /** 外轮廓（mm，y 向上，外接框左下角 = (0,0)）*/
    outer: Pt[];
    /** 孔洞（同坐标系，已反转为顺时针）*/
    holes: Pt[][];
    /** 外接框 = 物理宽高（mm）*/
    wMm: number;
    hMm: number;
    /** 外轮廓真实面积（mm²，不扣孔 —— 源项目 Area 行口径）*/
    areaMm2: number;
    /** 外轮廓形心（文字落点）*/
    centroid: Pt;
    /**
     * 长短边缩放比的偏差：|scaleLong / scaleShort − 1|（0 = 等比，0.05 = 一个方向多拉了 5%）。
     * 来源：卡上宽高比 ≠ 图形自身宽高比（多见于手改「宽/高 mm」且没锁比例）。
     * 只用于导出提示，不改变几何（外框一致是用户定的硬口径）。
     */
    stretch: number;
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
 * 角度取折线自身最小外接矩形（与 writeback 派生 rect 同一函数 getMinAreaRect）。
 */
export function rectifyPixels(
    px: readonly Pt[],
): { rotate: (p: Pt) => Pt; box: { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number } } | null {
    if (px.length < 3) return null;
    const rect = getMinAreaRect(px as Pt[]);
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

/**
 * 拉伸量 = |长边缩放比 ÷ 短边缩放比 − 1|（只看长短比，不看谁叫宽谁叫高）。
 * 等价于「卡上长短比 ÷ 图形长短比 − 1」的绝对值。导出 stretch 与卡片比例对比都调它。
 */
export function stretchOf(pxW: number, pxH: number, physW: number, physH: number): number {
    const pxLong = Math.max(pxW, pxH);
    const pxShort = Math.min(pxW, pxH);
    const phLong = Math.max(physW, physH);
    const phShort = Math.min(physW, physH);
    if (!(pxShort > 0) || !(phShort > 0)) return 0;
    return Math.abs(phLong / pxLong / (phShort / pxShort) - 1);
}

/** 卡片「外接矩形」行用的比例对比（长:短，≥1）*/
export type AspectCheck = {
    pxW: number;
    pxH: number;
    /** 图形长短比 */
    shapeRatio: number;
    /** 卡上长短比；未填宽/高 → null */
    cardRatio: number | null;
    /** 拉伸量（同导出口径）；未填 → null */
    stretch: number | null;
};

/**
 * 一条轮廓的比例对比 —— **与导出同一套几何**（同一折线、同一旋正、同一外接框），
 * 所以卡上看到的 ⚠ 与导出提示里点名的拉伸**必然一致**。
 * 用实测外接框而不是 c.rect：rect 只按锚点算，曲线鼓出部分不在内。
 */
export function aspectCheckOf(c: ContourData): AspectCheck | null {
    const px = outlinePixelsOf(c);
    const r = rectifyPixels(px);
    if (!r) return null;
    const { w, h } = r.box;
    const shapeRatio = Math.max(w, h) / Math.min(w, h);
    const physW = finite(c.physicalWidth);
    const physH = finite(c.physicalHeight);
    const calibrated = physW > 0 && physH > 0;
    return {
        pxW: w,
        pxH: h,
        shapeRatio,
        cardRatio: calibrated ? Math.max(physW, physH) / Math.min(physW, physH) : null,
        stretch: calibrated ? stretchOf(w, h, physW, physH) : null,
    };
}

/**
 * 一条轮廓 → 导出形状。
 * 失败原因：noGeometry（点 <3）/ uncalibrated（物理宽或高 ≤0）/ degenerate（外接框退化）。
 */
export function contourToExportShape(
    c: ContourData,
    samplesPerCurve = EXPORT_SAMPLES_PER_CURVE,
): { ok: true; shape: ExportShape } | { ok: false; reason: ShapeFailReason } {
    const outerPx = outlinePixelsOf(c, samplesPerCurve);
    if (outerPx.length < 3) return { ok: false, reason: "noGeometry" };

    const physW = finite(c.physicalWidth);
    const physH = finite(c.physicalHeight);
    if (!(physW > 0) || !(physH > 0)) return { ok: false, reason: "uncalibrated" };

    /* ① 旋正 + 量旋正后外接框（与卡片「外接矩形」比例对比同一函数）*/
    const rectified = rectifyPixels(outerPx);
    if (!rectified) return { ok: false, reason: "degenerate" };
    const { rotate, box: rb } = rectified;
    const outerRot = outerPx.map(rotate);

    /* ② 长短边分别缩放（源项目 :4020-4064 同分支）；分母 = 旋正后实测外接框 */
    const isRectWLarger = rb.w >= rb.h;
    const longRect = isRectWLarger ? rb.w : rb.h;
    const shortRect = isRectWLarger ? rb.h : rb.w;
    const isPhysWLarger = physW >= physH;
    const longPhys = isPhysWLarger ? physW : physH;
    const shortPhys = isPhysWLarger ? physH : physW;
    const scaleLong = longPhys / longRect;
    const scaleShort = shortPhys / shortRect;
    const stretch = stretchOf(rb.w, rb.h, physW, physH);
    const ccx = (rb.minX + rb.maxX) / 2;
    const ccy = (rb.minY + rb.maxY) / 2;

    const map = (pRot: Pt): Pt => {
        const rx = pRot.x - ccx;
        const ry = pRot.y - ccy;
        let fx: number;
        let fy: number;
        if (isRectWLarger) {
            if (isPhysWLarger) { fx = rx * scaleLong; fy = ry * scaleShort; }
            else { fx = -ry * scaleShort; fy = rx * scaleLong; }
        } else if (isPhysWLarger) { fx = ry * scaleLong; fy = -rx * scaleShort; }
        else { fx = rx * scaleShort; fy = ry * scaleLong; }
        return { x: fx, y: -fy }; // ③ y 翻转（图片 y 向下 → 数学 y 向上）
    };

    const outerMm = outerRot.map(map);
    const ob = bbox(outerMm);
    const shift = (p: Pt): Pt => ({ x: p.x - ob.minX, y: p.y - ob.minY });
    const outer = outerMm.map(shift);
    // 外轮廓统一成逆时针（数学坐标）；孔统一成顺时针（源项目：CAM 按绕向认孔）
    if (signedArea(outer) < 0) outer.reverse();

    const holes = holePixelsOf(c, samplesPerCurve).map((h) => {
        const pts = h.map((p) => shift(map(rotate(p))));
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
            stretch,
        },
    };
}
