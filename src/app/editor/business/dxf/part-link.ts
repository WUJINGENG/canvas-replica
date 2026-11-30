import type { DxfPart } from "./parts.js";

/**
 * part-link.ts —— 核对表的"行" → DXF 画布里的"裁片"（跨节点联动的唯一映射）
 *
 * 为什么需要：核对表节点里的行是从 DXF 节点复制过去的（rid 相同），点行要能在 DXF 卡片里
 * 高亮那片轮廓。但两边数据不同：
 *   · 核对表节点：只有行（含 rid）
 *   · DXF 节点：只有 path + 行 + pieceKeys（几何不在文档里，卡片自己按 path 重解析）
 * 所以映射必须靠「行下标 → 裁片身份」：优先用**几何身份** pieceKeys（解析器升级/顺序变化都不变），
 * 拿不到再回退本轮序号 partIds（同一次解析内两者等价）。
 *
 * 认不回就返回 null —— 不猜（猜错会高亮到别的片上，比不高亮更糟）。
 *
 * ★ 2026-11-25 接线（用户需求：核对表选中行 → DXF 卡对应轮廓选中）。
 *   源项目的 meta 把 rows / partIds / pieceKeys 放在同一个对象里（metadata.dxf）；
 *   我们的存储拆成了两处：行在 `business.rows`，索引在 `business.dxf`（见 types.ts BusinessDxf）。
 *   所以入参改为显式的三列对齐结构，调用方从两处取，映射逻辑逐字不变。
 */
export type PartLinkIndex = {
    /** 与 partIds / pieceKeys 下标一一对齐的行（只用 rid）*/
    rows: ReadonlyArray<{ rid: string }> | undefined;
    partIds?: readonly number[];
    pieceKeys?: readonly string[];
};

export function partIdForRow(
    meta: PartLinkIndex | undefined,
    parts: DxfPart[],
    rid: string,
): number | null {
    if (!meta || !rid) return null;
    const rows = Array.isArray(meta.rows) ? meta.rows : [];
    const index = rows.findIndex((row) => row.rid === rid);
    if (index < 0) return null;
    return partIdAtIndex(meta, parts, index);
}

/**
 * 第 index 行 → 本轮解析的裁片 id —— DXF「行 ↔ 裁片」的**唯一**映射（★ 2026-11-26 从 partIdForRow 拆出）。
 *   · partIdForRow（核对表选中行 → DXF 卡高亮）：按 rid 找到下标后走它
 *   · flow/producers.ts dxfPartsByRowOf（几何随行身份发给排版）：逐行走它
 * 规则不变：先认几何身份 pieceKeys（解析器升级/顺序变化都不变），再回退本轮序号 partIds；认不回 = null，不猜。
 */
export function partIdAtIndex(
    meta: { partIds?: readonly number[]; pieceKeys?: readonly string[] } | undefined,
    parts: readonly DxfPart[],
    index: number,
): number | null {
    if (!meta || index < 0) return null;

    // ① 几何身份（首选）：pieceId 或 pieceId#出现序号
    const key = meta.pieceKeys?.[index];
    if (key) {
        const hit = parts.find((part) => {
            const id = String(part.pieceId || "");
            if (!id) return false;
            const occurrence = Number(part.pieceOccurrence) || 1;
            return (occurrence > 1 ? `${id}#${occurrence}` : id) === key;
        });
        if (hit) return hit.id;
    }

    // ② 回退：本轮解析的轮廓序号（同一次解析内一定对得上）
    const fallback = meta.partIds?.[index];
    return typeof fallback === "number" && parts.some((part) => part.id === fallback) ? fallback : null;
}

/**
 * 裁片的显示名（★ 2026-11-26：实际业务里 DXF 不一定有片名）。
 * 有片名用片名；没有 = 「DXF 卡名 #行号」（行号从 1 起，与这份 DXF 解析出的行序一致）。
 * **只给显示**：配对一律按行身份，不按它。
 */
export function dxfPieceLabelOf(pieceName: string | undefined, cardName: string, index: number): string {
    const name = String(pieceName ?? "").trim();
    return name || `${cardName} #${index + 1}`;
}
