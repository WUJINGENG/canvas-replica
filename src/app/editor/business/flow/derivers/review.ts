/**
 * flow/derivers/review.ts —— 核对表：把**任何形态**的原始数据统一成 12 列表格。
 *
 * ══════════ 它接什么（用户口径 A2/A3）══════════
 *   图片（image）→ 需要后端识别 → 声明任务，结果回来时按 identity 归属到本表
 *   图纸（dxf）  → 行本来就在图纸节点上 → **同步**铺成表格行
 *   表格行（rows）→ 同行合并场景（表接表），按行铺
 *
 *   「来源数据类型不一样，由接收方角色定义接受什么，最后用一样数据结构呈现」
 *   本文件就是这句话的实现：三种来源，同一个 12 列出口。
 *
 * ══════════ 它怎么"断线清数据"（不写清理代码）══════════
 *   行带 src（来源身份）。重算时只保留：
 *     · 没有 src 的行（人工行/导入行/复制行）—— 永远保留
 *     · src.identity 仍在当前来源里的行
 *   来源没了 → identity 不在集合里 → 那行自然不在结果里 = 消失。
 *   所以本文件**没有任何 clear/remove 调用**。
 */
import { REVIEW_HEADERS } from "../../reviewRows";
import { ridOfTaskRow, tableConfigOf, type TableRowCard } from "../../../nodes/table/tableModel";
import { setTableShape } from "../../../nodes/table/tableOps";
import { registerDeriver, type Deriver } from "../derive";

/** DXF 来源的 payload 形态（与 producers.ts 的定义一致）*/
type DxfPayload = { sha256: string; rows: readonly string[][] };

/** 行内容是否与目标一致（用于判断"这次重算有没有变化"）*/
function sameRows(a: readonly TableRowCard[], b: readonly TableRowCard[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
        const x = a[i];
        const y = b[i];
        if (x.rid !== y.rid) return false;
        if (x.src?.nodeId !== y.src?.nodeId || x.src?.identity !== y.src?.identity) return false;
        if (x.c.length !== y.c.length) return false;
        for (let j = 0; j < x.c.length; j += 1) if (x.c[j] !== y.c[j]) return false;
        if (!!x.box !== !!y.box) return false;
    }
    return true;
}

const derive: Deriver = (node, sources, _ctx) => {
    const columns = REVIEW_HEADERS.slice();
    const existing = tableConfigOf(node).rowCards;

    /* ① 当前所有"能同步解释"的来源身份（图片来源靠异步识别，但身份同样在集合里）*/
    const activeIdentities = new Set(sources.map((s) => s.identity));

    /* ② 保留：人工行（无 src）+ 来源仍存在的派生行 */
    const kept = existing.filter((card) => (card.src ? activeIdentities.has(card.src.identity) : true));

    /* ③ 同步铺 DXF / 表格行来源（图片来源算不出来，交给任务）*/
    const next: TableRowCard[] = kept.slice();
    for (const source of sources) {
        if (source.sourceKind !== "dxf" && source.sourceKind !== "rows") continue;

        const rows: readonly (readonly string[] | string[])[] =
            source.sourceKind === "dxf"
                ? ((source.payload as DxfPayload).rows ?? [])
                : [((source.payload as { c?: string[] }).c ?? []) as string[]];

        rows.forEach((cells, index) => {
            /**
             * 行号由「来源身份 + 行序」确定性派生：
             *   同一份图纸/同一批行重复重算 → 行号完全一致 → 下游引用不断、也不会重复插入。
             */
            const rid =
                source.sourceKind === "dxf"
                    ? ridOfTaskRow(source.identity, index)
                    : `r${index}-p${source.identity.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}x${index}`;
            const card: TableRowCard = {
                rid,
                c: columns.map((_c, i) => String(cells[i] ?? "")),
                src: { nodeId: source.fromNodeId, identity: source.sourceKind === "dxf" ? source.identity : `${source.fromNodeId}|${source.identity}` },
            };
            const at = next.findIndex((x) => x.rid === rid);
            if (at >= 0) next[at] = card;
            else next.push(card);
        });
    }

    /* ④ 图片来源：同步算不出 → 声明生产任务（引擎执行，引擎不认识节点类型）*/
    const tasks = sources
        .filter((s) => s.sourceKind === "image")
        .map((s) => ({
            kind: "recognize-image" as const,
            fromNodeId: s.fromNodeId,
            imagePath: s.identity,
            targetNodeId: node.id,
        }));

    /* ⑤ 无变化就返回同一个引用（引擎据此跳过写入，避免自激）*/
    if (sameRows(existing, next)) return { node, ...(tasks.length ? { tasks } : {}) };
    return { node: setTableShape(node, columns, next), ...(tasks.length ? { tasks } : {}) };
};

registerDeriver("review", derive);

export { derive as deriveReview };
