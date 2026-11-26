/**
 * stageSelection.ts —— 画布选择的纯规则（轮廓全屏与排版画布共用，零 React）。
 *
 * 单击 / Shift 加选 / 框选 / 点空白清空，只在这里判定一次，两端的 hook 都读它。
 * 框选命中「哪些对象」由调用方按自己的几何算好再传进来（排版用零件外接框，
 * 轮廓用 hitTest.contoursInRect），这里不绑某一种坐标系。
 */
export type StageRect = { x0: number; y0: number; x1: number; y1: number };

/** 单击对象：Shift = 追加或移除；否则单选。已在选中集合里且 keepIfAlreadySelected 时维持多选（给随后拖动用）。 */
export function applyItemClick(
    selected: ReadonlySet<string>,
    id: string,
    additive: boolean,
    keepIfAlreadySelected = false,
): Set<string> {
    if (additive) {
        const next = new Set(selected);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
    }
    if (keepIfAlreadySelected && selected.has(id)) return new Set(selected);
    return new Set([id]);
}

/** 点空白（或框选位移不够算一次点击）→ 清空 */
export function applyBlankClick(): Set<string> {
    return new Set();
}

export function normalizeRect(rect: StageRect): { x: number; y: number; w: number; h: number } {
    const x = Math.min(rect.x0, rect.x1);
    const y = Math.min(rect.y0, rect.y1);
    return { x, y, w: Math.abs(rect.x1 - rect.x0), h: Math.abs(rect.y1 - rect.y0) };
}

/** 内框是否完全落在外框里（框选「包含」判据，与排版画布原口径一致） */
export function rectContainsRect(
    outer: { x: number; y: number; w: number; h: number },
    inner: { x: number; y: number; w: number; h: number },
): boolean {
    return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/**
 * 松开框选：位移不足视为点空白（清空）；否则把命中的 id 写入集合。
 * additive 时在原选中上追加，否则替换。
 */
export function applyMarquee(
    selected: ReadonlySet<string>,
    hitIds: readonly string[],
    additive: boolean,
    moved: number,
    threshold = 3,
): Set<string> {
    if (!(moved >= threshold)) return applyBlankClick();
    const next = additive ? new Set(selected) : new Set<string>();
    for (const id of hitIds) next.add(id);
    return next;
}

/** 多选时的主对象：优先还在集合里的 preferred，否则取集合里的最后一个 */
export function primaryIdOf(selected: ReadonlySet<string>, preferred?: string | null): string | null {
    if (preferred && selected.has(preferred)) return preferred;
    let last: string | null = null;
    for (const id of selected) last = id;
    return last;
}
