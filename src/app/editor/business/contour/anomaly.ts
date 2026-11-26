/**
 * anomaly.ts —— 异常轮廓判定（纯函数）。
 *
 * 自动提取时会留下小尖角、几乎铺满底图的空大框。它们和真正的零件
 * 画在一起，所以要标出来，由用户确认后再删（可撤销），不自动删除。
 * 钢笔 / 形状工具画出来的轮廓一律不标（那是用户自己画的）。
 *
 * 规则：
 *   · 只检查自动提取的轮廓（origin = extract；旧数据按默认名推断）。
 *   · 空大框：外接框宽、高都达到画幅的 85%，且锚点很少（≤8）。大张皮形
 *     即使铺得很大，通常锚点远多于此，不会被误伤。
 *   · 小尖角 / 过小件：面积小于提取下限 DEFAULT_MIN_AREA，或远小于本图
 *     典型零件（中位面积的 5%）；3 个点且面积不到典型件的 1/4 也算。
 */
import { DEFAULT_MIN_AREA } from "./algo/contourPipeline";
import { contourBounds, flattenContour, type ContourPick } from "../pen/hitTest";

export type ContourOrigin = "pen" | "extract";

/** 判定输入：只要有 id 和点；closed 缺省按闭合（提取件都是环）。 */
export type AnomalyInput = {
    id: string;
    points: ContourPick["points"];
    closed?: boolean;
    origin?: ContourOrigin;
    label?: string;
};

/**
 * 这条轮廓是手绘还是提取出来的。
 * 旧数据可能没写 origin：钢笔提交默认名叫「钢笔轮廓」，复制是「钢笔轮廓 副本」。
 */
export function contourOriginOf(contour: { origin?: ContourOrigin; label?: string }): ContourOrigin {
    if (contour.origin === "pen" || contour.origin === "extract") return contour.origin;
    const label = contour.label ?? "";
    if (label === "钢笔轮廓" || label.startsWith("钢笔轮廓 ")) return "pen";
    return "extract";
}

export type ContourAnomalyKind = "tiny" | "empty-frame";
export type ContourAnomaly = { id: string; kind: ContourAnomalyKind };

/** 多边形面积（绝对值，图像像素²） */
export function polygonArea(poly: readonly { x: number; y: number }[]): number {
    if (poly.length < 3) return 0;
    let sum = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        sum += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
    }
    return Math.abs(sum) / 2;
}

export function contourPixelArea(points: ContourPick["points"], closed: boolean): number {
    return polygonArea(flattenContour(points, closed));
}

export function anomaliesOf(contours: readonly AnomalyInput[], image: { width: number; height: number }): ContourAnomaly[] {
    const width = Number(image.width) || 0;
    const height = Number(image.height) || 0;
    if (!(width > 0 && height > 0)) return [];

    const emptyIds = new Set<string>();
    const extracted = contours.filter((contour) => contourOriginOf(contour) === "extract");
    for (const contour of extracted) {
        if (!contour.id || contour.points.length < 2) continue;
        const box = contourBounds(contour.points, (contour.closed !== false));
        if (!box) continue;
        if (box.w >= width * 0.85 && box.h >= height * 0.85 && contour.points.length <= 8) {
            emptyIds.add(contour.id);
        }
    }

    const areas = extracted
        .filter((contour) => contour.id && !emptyIds.has(contour.id))
        .map((contour) => contourPixelArea(contour.points, (contour.closed !== false)))
        .filter((area) => area > 0)
        .sort((a, b) => a - b);
    const typical = areas.length ? areas[Math.floor(areas.length / 2)] : width * height * 0.05;
    const tinyLimit = Math.max(DEFAULT_MIN_AREA, typical * 0.05);

    const out: ContourAnomaly[] = [];
    for (const contour of extracted) {
        if (!contour.id || contour.points.length < 2) continue;
        if (emptyIds.has(contour.id)) {
            out.push({ id: contour.id, kind: "empty-frame" });
            continue;
        }
        const area = contourPixelArea(contour.points, (contour.closed !== false));
        const few = contour.points.length <= 3;
        if ((few && area < typical * 0.25) || area < tinyLimit) {
            out.push({ id: contour.id, kind: "tiny" });
        }
    }
    return out;
}

export function anomalyLabel(kind: ContourAnomalyKind): string {
    return kind === "empty-frame" ? "空大框" : "过小/尖角";
}
