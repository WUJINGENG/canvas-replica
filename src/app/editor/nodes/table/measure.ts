/**
 * 表格文本/行高测量 —— 等价源码 VX(L31179) + C1(L58333) + ac(L58254)。
 *
 * VX 参数默认：charactersPerLine 18 / lineHeight 15 / verticalPadding 24 /
 *              textMinHeight 44 / mediaMinHeight 84 / maxHeight 160
 * 有 columnWidths + measureText 时按字符逐个测量折行（源码同款）。
 * C1 调用：textMinHeight=ac(l).min、mediaMinHeight=144、maxHeight=ac(l).max、verticalPadding=26
 */
import { autoRowHeightLimits, columnWidth, inputChannelsOf, isMediaCell, tableConfigOf } from "./tableModel";
import type { NodeModel } from "../nodeModel";

export type MeasureOpts = {
    charactersPerLine?: number;
    lineHeight?: number;
    verticalPadding?: number;
    textMinHeight?: number;
    mediaMinHeight?: number;
    maxHeight?: number;
    columnWidths?: number[];
    measureText?: (s: string) => number;
};

let ctx: CanvasRenderingContext2D | null = null;
/** 等价源码 measureText：用 canvas 2D 测量字符串宽度（字体可传，默认 500 10px sans-serif） */
export function makeMeasureText(font = "500 10px sans-serif"): (s: string) => number {
    if (typeof document !== "undefined") {
        if (!ctx) ctx = document.createElement("canvas").getContext("2d");
        if (ctx) ctx.font = font;
    }
    return (s: string) => {
        if (ctx) return ctx.measureText(s).width;
        // 无 DOM（SSR/测试）兜底：按字符类型估算，与源码折行语义一致
        let w = 0;
        for (const ch of s) w += /[\x00-\x7f]/.test(ch) ? 5 : 10;
        return w;
    };
}

/** 等价 VX：多行文本折行后的高度（取所有单元格最高） */
export function wrapHeight(texts: string[], opts: MeasureOpts = {}): number {
    const cpl = Math.max(1, opts.charactersPerLine ?? 18);
    const lineHeight = Math.max(1, opts.lineHeight ?? 15);
    const padding = Math.max(0, opts.verticalPadding ?? 24);
    const textMin = Math.max(1, opts.textMinHeight ?? 44);
    const mediaMin = Math.max(textMin, opts.mediaMinHeight ?? 84);
    const maxH = Math.max(textMin, opts.maxHeight ?? 160);
    const perCell = texts.map((text, idx) => {
        const colW = opts.columnWidths?.[idx];
        const measure = opts.measureText;
        const lines = String(text ?? "").split("\n").reduce((acc, line) => {
            if (colW && measure) {
                const limit = Math.max(1, colW - padding - 7);
                let cur = 0;
                let n = 1;
                for (const token of line.match(/[\t ]+|[\x21-\x7e]+|[^\x00-\x7f]|./gu) ?? []) {
                    const w = measure(token);
                    if (w <= limit) {
                        if (cur && cur + w > limit) { n++; cur = 0; }
                        cur += w;
                    } else {
                        for (const ch of token) {
                            const cw = measure(ch);
                            if (cur && cur + cw > limit) { n++; cur = 0; }
                            cur += cw;
                        }
                    }
                }
                return acc + n;
            }
            return acc + Math.max(1, Math.ceil(line.length / cpl));
        }, 0);
        return Math.min(maxH, Math.max(textMin, lines * lineHeight + padding));
    });
    return Math.max(mediaMin, ...perCell);
}

/** 等价 C1(l,row,index)：单行高（含媒体行 144 最低、padding 26、自动行高上下限） */
export function rowHeight(node: NodeModel, row: string[], rowIndex: number): number {
    const limits = autoRowHeightLimits(node);
    const texts = [...row, ...inputChannelsOf(node).map(() => "")];
    const widths = [
        ...row.map((_c, i) => columnWidth(node, i, false)),
        ...inputChannelsOf(node).map((_c, i) => columnWidth(node, i, true)),
    ];
    // 等价 Eu(l, ch, row) 检测：任一输入列为媒体格 → 该行有媒体（源码媒体行最低 144）
    const hasMedia = inputChannelsOf(node).some((_c, ci) => isMediaCell(node, ci, rowIndex));
    const h = wrapHeight(texts, {
        textMinHeight: limits.min,
        maxHeight: limits.max,
        verticalPadding: 26,
        mediaMinHeight: hasMedia ? 144 : limits.min,
        columnWidths: widths,
        measureText: makeMeasureText("500 13px sans-serif"),
    });
    const stored = Number(tableConfigOf(node).rowHeights?.[rowIndex]);
    return Number.isFinite(stored) && stored >= 32 ? Math.min(1200, stored) : h;
}
