/**
 * flow/derivers/review.ts —— 核对表：把**任何形态**的原始数据统一成 12 列表格。
 *
 * ══════════ 它接什么（用户口径 A2/A3）══════════
 *   rows（图片识别出来的行 / 别的表的行）→ 同步铺成表格行
 *   dxf（图纸解析出的行）                → 同步铺成表格行
 *   image（图片本体）                    → 本表**不需要**（识别由图片节点自己做，
 *                                          结果以 rows 形态流下来）；这里只用于判断"上游还在"
 *
 *   「来源数据类型不一样，由接收方角色定义接受什么，最后用一样数据结构呈现」
 *
 * ══════════ 两种行，同一个来源模型 ══════════
 *   · 投影行：src = { nodeId: 上游节点, identity: "<上游节点id>|<上游行id>" }
 *             来源在 → 在；来源断 → 自然消失（不写任何清理代码）
 *   · 自有行：src = { nodeId: **本节点**, identity: "<本节点id>|<行id>" }
 *             **它是真身**（用户手输/导入/复制），任何重算都不会删它
 *
 *   ★ 所以"人工行"不是没有来源的孤儿，而是"以自己为源头的行"。
 */
import { REVIEW_HEADERS } from "../../reviewRows";
import {
    rowIdOf,
    rowKeyOf,
    tableConfigOf,
    type TableRowCard,
    type TableRowSrc,
} from "../../../nodes/table/tableModel";
import { dxfRowIdOf } from "../../dxf/rowId";
import { setTableShape } from "../../../nodes/table/tableOps";
import { registerDeriver, type Deriver } from "../derive";
import { businessOf } from "../../types";
import type { NodeModel } from "../../../nodes/nodeModel";

/**
 * ★ 2026-11-15：从 `src` 取出**语义 rowId**（判据用它，不再比拼好的字符串）。
 *
 * 三种情况，全部确定性，没有一处是猜：
 *   ① 新数据：`src.rowId` 已在 → 直接用
 *   ② 老数据（11-14 之后）：`identity = "<node>|<rid>"` → 取尾段即 rid
 *   ③ 老数据（11-14 之前）：`identity = "<node>|dxf-<序号>"`
 *      → 用**上游 DXF 节点的 sourceSha256 + 那个序号**算回 rid：
 *        `ridOfTaskRow(sha, 序号)` —— 与 producer 生成时同一条公式，所以是同一把尺子。
 *      拿不到 sha（上游已删）→ 返回原尾段，判据自然不匹配 → 该行按"来源断了"消失，
 *      这是**如实反映上游不存在**，不是误删。
 */
function rowIdOfSrc(src: TableRowSrc, nodes: readonly NodeModel[]): string {
    if (src.rowId) return src.rowId;
    const ident = String(src.identity ?? "");
    const tail = ident.startsWith(`${src.nodeId}|`) ? ident.slice(src.nodeId.length + 1) : ident;
    const legacy = /^dxf-(\d+)$/.exec(tail);
    if (!legacy) return tail;
    const sha = String(businessOf(nodes.find((n) => n.id === src.nodeId) ?? ({} as never))?.dxf?.sourceSha256 ?? "").trim();
    if (!sha) return tail;
    /* 与 DXF 真身发号同一个生成器（dxf/rowId.ts），不再各自调 ridOfTaskRow */
    return dxfRowIdOf(sha, Number(legacy[1]));
}

/** 来自各形态原始数据的行（统一成卡片）*/
/**
 * 来自各形态原始数据的行（统一成卡片）。
 * ★ box 必须带：它是"这一行在图片上的位置"，点行高亮图片文字框全靠它；
 *   以前投影时把它丢了 → 核对表行永远没有框 → 点了没反应（2026-11-09 修）。
 */
type RowBox4 = [number, number, number, number];
type RowSeed = { rid: string; c: string[]; fromNodeId: string; rowId: string; box?: RowBox4; touched?: number[]; splitOf?: string };

function sameRows(a: readonly TableRowCard[], b: readonly TableRowCard[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
        const x = a[i];
        const y = b[i];
        if (x.rid !== y.rid) return false;
        if (x.src?.nodeId !== y.src?.nodeId || rowIdOf(x.src) !== rowIdOf(y.src)) return false;
        if (x.c.join("\u0001") !== y.c.join("\u0001")) return false;
        if (!!x.box !== !!y.box) return false;
        if ((x.splitOf ?? "") !== (y.splitOf ?? "")) return false;
    }
    return true;
}

const derive: Deriver = (node, sources, ctx) => {
    const columns = REVIEW_HEADERS.slice();
    const existing = tableConfigOf(node).rowCards;
    const selfId = node.id;

    /* ① 当前来源集合（用 "<节点id>|<行id>" 作为投影行身份）*/
    const live = new Set<string>();
    const seeds: RowSeed[] = [];
    for (const source of sources) {
        if (source.sourceKind === "rows") {
            live.add(rowKeyOf(source.fromNodeId, source.identity));
            const payload = source.payload as { rid?: string; c?: string[]; box?: number[]; touched?: number[]; splitOf?: string };
            seeds.push({
                rid: String(payload.rid ?? source.identity),
                c: (payload.c ?? []).map((x) => String(x ?? "")),
                fromNodeId: source.fromNodeId,
                rowId: String(payload.rid ?? source.identity),
                ...(Array.isArray(payload.box) && payload.box.length === 4
                    ? { box: [payload.box[0], payload.box[1], payload.box[2], payload.box[3]] as RowBox4 }
                    : {}),
                /* ★ 手改列标记随行流动：丢了它，核对表重建后手改会被材料补全覆盖 */
                ...(Array.isArray(payload.touched) && payload.touched.length
                    ? { touched: payload.touched.map((n) => Number(n)).filter((n) => Number.isFinite(n)) }
                    : {}),
                /* ★ 2026-11-24 拆分来源随行流动（核对表与真身同一个 rid 空间，原样带）*/
                ...(payload.splitOf ? { splitOf: String(payload.splitOf) } : {}),
            });
        }
        /*
         * ★2026-11-14 删掉了原来的 `else if (source.sourceKind === "dxf")` 整段分支
         *   （用户裁定 C 的关联改动）。
         *
         * 为什么能删：DXF 的行现在由 dxfProducer 直接产成**标准 rows 形态**
         *   （payload = {rid, c}，identity = ridOfTaskRow(sha, index)），
         *   走上面同一个 rows 分支就够了 —— 不再需要为 DXF 开特例。
         *   这正是拆分的目的：**同一件事只留一条处理路径**。
         *
         * 影响面（已核实）：
         *   · 行 rid 不变（仍是 ridOfTaskRow(sha,index)）→ 轮廓绑定 partRowId、
         *     利用率反写都不受影响
         *   · 来源身份 src.identity 从 `<节点>|dxf-<序号>` 变成 `<节点>|<rid>`
         *     → 老核对表里的 DXF 派生行会被判"来源已变"而重建一次
     *   ★ 2026-11-15 补：判据已改为语义 rowId（见 rowIdOfSrc），老 `<node>|dxf-<序号>`
     *     行会用 `ridOfTaskRow(上游sha, 序号)` **确定性归位**，不再被误删。
     *     当时"老数据不管"的代价是用户手改内容丢失（昨天数据今天打开没了）。
         *   · DXF 的**几何**仍然走 sourceKind:"dxf"（layout.ts / queries.ts 那两处不动）
         */
    }

    /* ② 保留：自有行（真身）+ 来源仍存在的投影行；**顺序沿用原有顺序** */
    const next: TableRowCard[] = [];
    const usedRids = new Set<string>();
    for (const card of existing) {
        const src = card.src;
        /* 没有来源身份的行（旧数据）→ 视为**自有行**并补上来源（以本节点为真身）*/
        if (!src) {
            next.push({ ...card, src: { nodeId: selfId, rowId: card.rid, identity: rowKeyOf(selfId, card.rid) } });
            usedRids.add(card.rid);
            continue;
        }
        const isOwn = src.nodeId === selfId;
        /*
         * ★ 判据用**语义 rowId**（老数据在这里被确定性归位），不再比 src.identity 整串。
         *   归位结果顺手写回 src.rowId → 下次直接走 ①，不再需要换算。
         */
        const rowId = isOwn ? (src.rowId ?? card.rid) : rowIdOfSrc(src, ctx.nodes);
        if (!isOwn && !live.has(rowKeyOf(src.nodeId, rowId))) continue; // 来源真不在 → 投影消失
        next.push({ ...card, src: { ...src, rowId, identity: rowKeyOf(src.nodeId, rowId) } });
        usedRids.add(card.rid);
    }

    /* ③ 铺来源行（已有同 rid 的原位更新内容与来源，没有的追加末尾）*/
    for (const seed of seeds) {
        const src = { nodeId: seed.fromNodeId, rowId: seed.rowId, identity: rowKeyOf(seed.fromNodeId, seed.rowId) };
        const at = next.findIndex((x) => x.rid === seed.rid);
        if (at >= 0) {
            /*
             * ★ 2026-11-11 定稿：核对表"**只认行**"（用户口径）。
             *
             *   上游（DXF / 图片识别）只提供 **行身份 + 绑定关系**：有哪些行、对应哪条上游数据。
             *   **内容不归上游管** —— 这两类结果都必须人工核对，内容是人定的。
             *   所以行已存在时：**不覆盖单元格内容**，只确保来源标记正确、
             *   并在还缺 box 时补上（box 是"这行在原图哪里"，属于绑定关系）。
             *
             *   后果（都是要的）：
             *     · 用户填的备注/利用率，刷新、上游变化都不会被打回
             *     · 上游断线 → 这行照旧消失（因为它仍只是"存不存在"的投影）
             *     · 上游新增一行 → 第一次出现时才灌内容（下面 else 分支）
             */
            const cur = next[at];
            const nextCard = {
                ...cur,
                src,
                ...(cur.box ? {} : seed.box ? { box: seed.box } : {}),
                /* 拆分来源与 box 同属"绑定关系"：本行还没有时从真身补上 */
                ...(cur.splitOf ? {} : seed.splitOf ? { splitOf: seed.splitOf } : {}),
            };
            next[at] = nextCard;
            usedRids.add(seed.rid);
        } else {
            next.push({
                rid: seed.rid,
                c: columns.map((_c, i) => String(seed.c[i] ?? "")),
                src,
                ...(seed.box ? { box: seed.box } : {}),
                /* ★ 手改列标记来自真身（图片/图纸节点），新表第一次铺行时一并带到行上 */
                ...(seed.touched && seed.touched.length ? { touched: seed.touched } : {}),
                ...(seed.splitOf ? { splitOf: seed.splitOf } : {}),
            });
        }
        usedRids.add(seed.rid);
    }

    /* ④ 无变化 → 返回同一引用（引擎据此跳过写入，避免自激）*/
    if (sameRows(existing, next) && existing.length === next.length) return { node };

    /**
     * ⑤ 本 deriver **不发生产请求**（纯函数）。
     *
     *   为什么：识别是**图片节点自己的生产行为**（上传/换图时触发，结果写图片节点的 business.rows）。
     *   核对表只做一件事：把上游已经产出的行搬成 12 列表格。
     *   所以"识别什么时候跑"跟本表无关 —— 也就没有"要不要去重"这类问题。
     *   （需要重新识别时，用户点卡片上的重新识别按钮，走图片节点自己的动作。）
     */
    return { node: setTableShape(node, columns, next) };
};

registerDeriver("review", derive);

export { derive as deriveReview };
