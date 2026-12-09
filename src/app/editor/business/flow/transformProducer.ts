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
import { applyTransforms, applyReviewTransforms, type TransformOp } from "../transform/transformModel";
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

/**
 * 给变换后的行重新贴 rid。
 *
 * 为什么不能直接按顺序贴：deleteSpec / filterPart 会删行，删掉一行后
 *   后面所有行位置前移 → rid 全错位 → BOM 报错高亮到错误的行（最难查的一类错）。
 *
 * 做法：按**行内容指纹**回原表找，找到就沿用它的 rid（同内容多行按出现顺序消费）；
 *   找不到 = 变换新增的行（如 multiplySpec 展开），给新 rid。
 */
function reattachRids(transformed: readonly string[][], original: { table: string[][]; rids: string[] }): string[] {
    /**
     * 身份指纹 = 类别(0) + 名称(1) + 子部件名称(2)。
     *
     * 为什么只取这三列（逐个核对 8 个变换函数得来）：
     *   deleteSpec→改数量/拆分、multiplySpec→改拆分/数量、adjustSize→改尺寸、
     *   setPrice→改单价、setUtilization→改利用率、filterPart→删整行
     *   → **这三列没有任何操作会改**，所以变换前后它们不变，能稳定认出同一行。
     *
     * 为什么不用完整内容：变换本来就改内容，用它匹配等于"改过的行全部认不出"，
     *   会给出行身份丢失（BOM 报错高亮到错误的行 - 实测踩到过）。
     */
    const fp = (r: readonly string[]) => `${r[0] ?? ""}\u0000${r[1] ?? ""}\u0000${r[2] ?? ""}`;
    const pool = new Map<string, string[]>();
    for (let i = 0; i < original.table.length; i += 1) {
        const k = fp(original.table[i]);
        if (!pool.has(k)) pool.set(k, []);
        (pool.get(k) as string[]).push(original.rids[i] ?? "");
    }
    const out: string[] = [];
    let fresh = 0;
    for (const row of transformed) {
        const q = pool.get(fp(row));
        if (q && q.length) out.push(q.shift() as string);
        else { out.push(`t-new-${fresh}`); fresh += 1; }   // 变换新增的行（multiplySpec 展开）
    }
    return out;
}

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

    /**
     * ⚠ 必须垫一行表头再交给 applyTransforms。
     *
     * 依据 transformModel.ts:59-60：
     *   isPassthroughRow = (r, i) => i === 0 || ... → 它把下标 0 当表头跳过。
     * 而 flow 的 rows 源**不含表头**（每行就是数据行）→ 不垫表头，
     * 第一行数据会被静默跳过（实测：setUtil 少改一行、deleteSpec 少删一行）。
     * 出来再剥掉，保证输出仍是纯数据行。
     */
    const HEAD = new Array<string>(12).fill("");
    const transformedAll = applyTransforms([HEAD, ...upstream.table], ops);
    const transformed = transformedAll.slice(1);      // 剥掉垫的表头
    const rids = reattachRids(transformed, upstream);

    return transformed.map((cells, i) => ({
        fromNodeId: node.id,
        /*
         * 真身 = 变换卡自己。
         * 变换会删行/加行/重新贴 rid（reattachRids），产出的行已经不是上游那一份了，
         * 所以归属到变换卡；下游按真身分组时它就是独立一组（没有底图，imagePath 为空）。
         */
        ownerNodeId: node.id,
        fromPort: "rows",
        sourceKind: "rows" as const,
        identity: rids[i],
        payload: { rid: rids[i], c: cells.slice(), ...specField },
    }));
};

