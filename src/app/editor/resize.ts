/**
 * 卡片缩放 —— 逐行对应反编译源码 L46746、L46975-47037。
 *
 * 【手柄】`o6 = ["nw","ne","sw","se"]`（L46746）
 *   DOM（L71484-71510）：仅当 `je && 选中数===1 && kind !== "junction" && 不在编辑态` 时渲染
 *   `<div class="node-resize resize-<corner> [group-resize]" title="拖拽调整卡片大小">`
 *   CSS：12×12、`-6px` 贴角、cursor nwse/nesw、`--resize-accent:#2698ff`
 *
 * 【起点】f_（L46975）：记录 { id, corner, startX, startY, x, y, w, h, freeform }
 *   freeform = Gi(e) || Nt(e) || kind ∈ {group,prompt,sticky,llm,table} || Ii(e)
 *   （Nt=生成类、Ii=图像对比；Gi 未展开 → 未定位）
 *
 * 【移动】v_（L46998-47029）：
 *   const e = ri(startX,startY) → 起点世界坐标
 *   const o = ri(clientX,clientY) → 当前世界坐标
 *   s = o.x-e.x; u = o.y-e.y;  c = corner含"w";  g = corner含"n";
 *   y = 起始w + (c ? -s : s);
 *   freeform:
 *     T = clamp(y, Gi?320 : (Nt||sticky)?160 : 280, 2400)
 *     E = clamp(起始h + (g ? -u : u), Gi?360 : Nt?120 : llm?260 : 180, 1800)
 *     w=T; h=E; x = c ? 起始x+起始w-T : 起始x; y = g ? 起始y+起始h-E : 起始y
 *   等比:
 *     T = (起始h + (g ? -u : u)) / 起始h
 *     E = y / 起始w
 *     W = |T-1| > |E-1| ? T : E
 *     w' = clamp(起始w*W, 160, 2400)
 *     h' = 媒体原始比 ? Pl(w', srcW, srcH) : 起始h * (w'/起始w)
 *     x/y 同 freeform 的规则
 *
 * 【结束】l6：提交（wy(e)；table 同步尺寸；result-group 重排）
 *
 * 【未定位】
 *   · Gi(e) 的具体含义（影响 freeform 判定与最小尺寸）
 *   · zi(k) 媒体原始尺寸（我们的模型里没有，等比时退回"保持当前比例"）
 */

export const RESIZE_CORNERS = ["nw", "ne", "sw", "se"] as const;
export type Corner = (typeof RESIZE_CORNERS)[number];

/** 该 kind 是否 freeform（源码条件里能确认的部分） */
/** 源码谓词（L52712 / L56492 / L58427） */
const isColorRestore = (t: { nodeType?: string }) => t.nodeType === "builtin.color-restore"; // Gi
const isGenerator = (t: { kind: string }) => t.kind === "generator"; // Nt（appId 变体未建模）
const isImageCompare = (t: { kind: string }) => t.kind === "image-compare"; // Ii

const FREEFORM_KINDS = new Set(["group", "prompt", "sticky", "llm", "table"]);

/** freeform = Gi || Nt || kind∈{group,prompt,sticky,llm,table} || Ii（源码 L46993 原文） */
export function isFreeform(t: { kind: string; nodeType?: string }): boolean {
    return isColorRestore(t) || isGenerator(t) || FREEFORM_KINDS.has(t.kind) || isImageCompare(t);
}

/** 是否需要显示缩放手柄（源码：单选 且 kind !== "junction"） */
export function showsResizeHandles(selectionCount: number, kind: string): boolean {
    return selectionCount === 1 && kind !== "junction";
}

/** 手柄 class（源码 `node-resize resize-<corner>` + group 时加 group-resize） */
export function resizeHandleClass(kind: string, corner: Corner): string {
    return ["node-resize", `resize-${corner}`, kind === "group" ? "group-resize" : ""].filter(Boolean).join(" ");
}

/** 源码 Pl(w,sw,sh)（L46188）：缺参返回 340，否则 clamp(64,2400, round(w*sh/sw)) */
export function Pl(w: number, srcW?: number, srcH?: number): number {
    if (!srcW || !srcH) return 340;
    return Math.max(64, Math.min(2400, Math.round((w * srcH) / srcW)));
}

export type ResizeStart = {
    id: string;
    kind: string;
    nodeType?: string;
    /** 媒体原始尺寸（等比时喂给 Pl） */
    mediaSize?: { w: number; h: number };
    corner: Corner;
    /** 起始世界坐标（ri(startX,startY)） */
    startWorldX: number;
    startWorldY: number;
    /** 起始几何 */
    x: number;
    y: number;
    w: number;
    h: number;
    freeform: boolean;
};

export type ResizePatch = { x: number; y: number; w: number; h: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 最小宽高（源码 freeform 分支） */
/** 最小尺寸：源码 L47012-47013 的三元链，逐字对应 */
function minSize(t: { kind: string; nodeType?: string }): { minW: number; minH: number } {
    const Gi = isColorRestore(t);
    const Nt = isGenerator(t);
    return {
        minW: Gi ? 320 : Nt || t.kind === "sticky" ? 160 : 280,
        minH: Gi ? 360 : Nt ? 120 : t.kind === "llm" ? 260 : 180,
    };
}

/**
 * 计算缩放后的几何。
 * @param dx 当前世界坐标 - 起始世界坐标（x 方向）
 * @param dy 同上（y 方向）
 */
export function resizeTo(start: ResizeStart, dx: number, dy: number): ResizePatch {
    const c = start.corner.includes("w");
    const g = start.corner.includes("n");
    const y = start.w + (c ? -dx : dx);

    if (start.freeform) {
        const { minW, minH } = minSize(start);
        const w = Math.round(clamp(y, minW, 2400));
        const h = Math.round(clamp(start.h + (g ? -dy : dy), minH, 1800));
        return {
            w,
            h,
            x: Math.round(c ? start.x + start.w - w : start.x),
            y: Math.round(g ? start.y + start.h - h : start.y),
        };
    }

    // 等比：取变化更大的那个比例（源码 L47019-47022）
    const t = (start.h + (g ? -dy : dy)) / start.h;
    const e = y / start.w;
    const factor = Math.abs(t - 1) > Math.abs(e - 1) ? t : e;
    // 源码 L47023-47024：de/se 都保留小数，最后才 round（先 round 再算 h 会差 1px）
    const de = clamp(start.w * factor, 160, 2400);
    // 媒体原始比缺失 → 保持当前比例（源码用 Pl(de, srcW, srcH)）
    // 源码 L47024：L?.w && L?.h ? Pl(de, L.w, L.h) : 起始h * (de/起始w)
    const se = start.mediaSize ? Pl(de, start.mediaSize.w, start.mediaSize.h) : start.h * (de / start.w);
    const w = Math.round(de);
    const h = Math.round(se);
    return {
        w,
        h,
        x: Math.round(c ? start.x + start.w - de : start.x),
        y: Math.round(g ? start.y + start.h - se : start.y),
    };
}

/** 便于 hook 用：id 显式传入（hook 只有几何，不带完整 NodeModel） */
export type ResizeNodeGeom = {
    kind: string;
    nodeType?: string;
    mediaSize?: { w: number; h: number };
    x: number;
    y: number;
    w: number;
    h: number;
    /** 视觉高度 rn(t)：缩放起点用它，不是模型 height */
    visualH: number;
};
export function makeResizeStart(id: string, node: ResizeNodeGeom, corner: Corner, startWorldX: number, startWorldY: number): ResizeStart {
    return {
        id,
        kind: node.kind,
        nodeType: node.nodeType,
        mediaSize: node.mediaSize,
        corner,
        startWorldX,
        startWorldY,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.visualH,
        freeform: isFreeform(node),
    };
}
