/**
 * 变换节点的数据产出（SourceProducer）
 *
 * ══════════ 为什么需要这个文件 ══════════
 *   架构：用料表 ──rows──→ 变换 ──rows──→ BOM
 *   「变换」原本只有输入口、**不产出任何数据** → 数据流断在这里，BOM 读不到变换结果。
 *   本文件补上唯一缺口：上游行 + 变换操作 → **变换后的行**。
 *
 * ══════════ 三条铁律 ══════════
 *   ① **绝不修改用料表节点**：applyTransforms 是纯函数，入参原样不动。
 *      项目既有原则：派生数据不写源节点 → 断线即失效、上游不被污染。
 *   ② **输出仍是用料表格式**（12 列行契约）→ BOM 卡一行代码都不用改。
 *   ③ **rid 尽力保留**：变换可能删行/改值，未被删的行应沿用原 rid，
 *      BOM 报错时才能高亮回用料表的正确行（bom/table1.ts:rowOfEngineRowIndex）。
 *
 * ══════════ 与源项目一致 ══════════
 *   CostingView.jsx:184-186：
 *       const transformed = applyTransforms(table1Data, tfs);           // ① 用料表 → 变换
 *       const res = await processCosting({ table1Data: transformed });  // ② → 引擎
 *   本文件做 ①；② 由 BOM 卡（已实现）做。
 *   8 种操作全部只作用于用料表 12 列，不碰核算表 —— 与"核算表不进画布"不冲突。
 */
import { applyTransformsToRows, applyReviewTransforms, type TransformOp } from "../transform/transformModel";
import type { FlowSource, SourceProducer } from "./source";
import { sourcesAtPort } from "./source";
import { transformOpsOf } from "../transform/transformParams";
import { productSpecOf } from "../productSpecOf";

/**
 * 从「数据口」来的来源里取出全部 rows → 二维数组 + rid 列表。
 *
 * ★ 2026-11-11 第 2 步：不再"只取第一个来源节点"（那是一条没写进架构的隐含规矩，
 *   且与二维排版的"全合并"口径相反）。现在调用方已经按端口取好了源，
 *   这里只做一件事：把 rows 形状的都收下（不判重、不取舍 —— 用户 D2 口径）。
 */
function rowsOf(sources: readonly FlowSource[]): { table: string[][]; rids: string[] } | null {
    const table: string[][] = [];
    const rids: string[] = [];
    for (const s of sources) {
        if (s.sourceKind !== "rows") continue;
        const payload = s.payload as { rid?: string; c?: string[] };
        table.push((payload.c ?? []).slice());
        rids.push(String(payload.rid ?? s.identity ?? ""));
    }
    if (!table.length) return null;
    return { table, rids };
}

/*
 * ★ 2026-12-11 已删除 reattachRids（事后按「类别+名称+子部件」回原表猜 rid）。
 *   缺陷：按规格拆出的 N 个子行指纹相同 → 只有第一行认回原 rid，其余是按位置编号的
 *   `t-new-k`，操作一改就漂。现在 rid 在变换过程中**跟着行走**
 *   （transformModel.applyTransformsToRows），拆出的子行 = `原rid#规格`，不再猜。
 */

/**
 * 变换节点的 producer。
 *
 * ⚠ 它需要读**上游的 rows** → 必须拿到 nodes/connections，而 SourceProducer 签名只有 node。
 *   解法：由 collectInboundSources / sourcesAtPort 在调用 producer 前注入当前快照（见 source.ts 的 withContext）。
 *   为什么不改 SourceProducer 签名：那会波及 5 个已有 producer（image/dxf/rows/contour/nesting），
 *   它们都不需要上下文 —— 为一个特例改公共契约是次优解。
 */
export const transformProducer: SourceProducer = (node, ctx) => {
    /*
     * 按**端口**取上游（2026-11-11 第 2 步）：
     *   rows 口 ← 用料表（要变换的那张表）
     *   util 口 ← 排版（利用率）
     *   product 口 ← 产品主图 / 上游变换（**规格**，2026-12-09 新增）
     * 与节点声明的 ports 契约一致；取不到就没有，不猜。
     */
    const rowSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "rows") : [];
    /* ★ 2026-12-09：规格口也按端口取（上游可能是主图，也可能还是变换 —— 支持链式）*/
    const productSources = ctx ? sourcesAtPort(ctx.nodes, ctx.connections, node.id, ctx.producers, "product") : [];

    /*
     * 操作 = 节点里存的（用户亲手加的，含在「上游建议」里点过「采用」的 setUtil）。
     * ★ 2026-11-12 用户定稿①：排版利用率**不再自动生效** ——
     *   util 口的数据只由变换卡读取展示，不参与这里的计算，所以不再取。
     */
    const ops: TransformOp[] = transformOpsOf(node);

    /**
     * ★ 2026-12-09 **规格作为"数据的一部分"随行下发**（用户口径）。
     *
     * 【为什么不再单独给一个 spec 出口】
     *   同两张卡之间（变换 → BOM）拉两根线（数据 + 规格）很别扭，而且容易漏拉。
     *   用户定的分工是：**数据口 = 明细 + 规格/尺寸**，图片单独由产品主图卡提供。
     *
     * 【怎么带】每行 payload 增加可选字段 `spec`（变换后的规格）。
     *   对既有读取方零影响：所有 rows 消费者只读 rid/c，不认识的字段自然忽略。
     *   下游 BOM 用 productSpecFromRows 从收到的行里取抬头 —— 一行都不用多连。
     *
     * 【取的是变换后的值】用 applyReviewTransforms（变换卡显示用的**同一个纯函数**），
     *   不在 producer 里另写一遍换算。
     */
    const upstreamSpec = productSpecOf(productSources)?.spec ?? null;
    let contextSpec: Record<string, unknown> | null = null;
    if (upstreamSpec) {
        const t = applyReviewTransforms(
            {
                productSpec: String(upstreamSpec.productSpec ?? ""),
                productSize: String(upstreamSpec.productSize ?? ""),
            },
            ops,
        );
        contextSpec = {
            ...upstreamSpec,
            /* 用变换后的值覆盖；算不出来（返回空）则沿用上游原值，不把规格清空 */
            productSpec: t ? String(t.productSpec ?? "") : String(upstreamSpec.productSpec ?? ""),
            productSize: t ? String(t.productSize ?? "") : String(upstreamSpec.productSize ?? ""),
        };
    }
    /* 上游没接规格 → 不带这个字段（不造空壳）*/
    const specField = contextSpec ? { spec: contextSpec } : {};


    const upstream = rowsOf(rowSources);
    if (!upstream) return [];                    // 没接行上游 → 不产出（规格随行走，没有行就没有承载）

    /*
     * 垫表头 / 剥表头 / rid 随行 —— 全部收在 applyTransformsToRows 里（唯一入口），
     * 这里不再关心"第 0 行会被当表头跳过"这件事。
     */
    const transformed = applyTransformsToRows(
        upstream.table.map((c, i) => ({ rid: upstream.rids[i], c })),
        ops,
    );

    return transformed.map((row) => ({
        fromNodeId: node.id,
        /*
         * 真身 = 变换卡自己。
         * 变换会删行/拆行（拆出的子行 rid = 原rid#规格），产出的行已经不是上游那一份了，
         * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
         */
        ownerNodeId: node.id,
        fromPort: "rows",
        sourceKind: "rows" as const,
        identity: row.rid,
        payload: { rid: row.rid, c: row.c, ...specField },
    }));
};

