/**
 * transformNode.tsx —— 「变换」业务节点卡片（阶段 3：骨架）
 *
 * 本阶段做什么（用户选的「甲」= 阶段 1-3）：
 *   · 卡能建、能连（用料表 → 变换 → BOM）
 *   · 读上游 12 列行、算变换结果、显示规模变化
 *   · 把已保存的操作列成只读胶囊（证明「参数能存、能读」这条链通了）
 *
 * 本阶段**不做**（阶段 4-7）：6 组操作控件、合并弹层、应用/撤销手势。
 *   理由：控件一旦出现用户就会点，点了不生效比没有更糟 ——
 *   先把「数据进得来、参数存得住、下游取得到」跑通，控件下一阶段再上。
 *
 * 尺寸 760×420：中间工序卡，比 BOM 卡（760×560）矮一档。
 */
import { useCallback, useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { WELCOME as WELCOME_ICON } from "../../nodes/agentIcons";
import { sourcesAtPortOf } from "../flow/queries";
import { productSpecOf } from "../productSpecOf";
import { COL, type ReviewRow } from "../reviewRows";
/**
 * 桶键三件套（2026-11-15）：给"缺利用率按桶提示"用。
 * 用生产同一把尺子（materialRules.bucketKeyOf = 类别|名称|描述），不另造分组规则。
 */
import { bucketKeyOf, materialDescOf, materialKindOf, parseRemarkParams } from "../layout/materialRules";
/** 读上游排版节点的 business.layout.results（判"排版数据有没有过来"）*/
import { businessOf } from "../types";
import { table1Of } from "../bom/table1";
import { diagnoseTransforms, applyReviewTransforms, type TransformOp, type OpReport } from "../transform/transformModel";
import { transformOpsOf, setTransformOps } from "../transform/transformParams";
import { TransformControls } from "../transform/transformControls";
import { BizBlock } from "./BizBlock";
import { opKey, mergeTransformOpWithOutcome, mergeNotice } from "../transform/transformOps";
import { readLayoutUtil, suggestionToOp, usageText } from "../transform/transformLayoutUtil";
import { useDxfPartsVersion } from "../dxf/use-dxf-parts";

export function TransformNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();

    /** 连线快照 —— 逐字照 BomNode L70-79 的构造（ConnectionModel 需要 id / fromPort）*/
    const conns = useMemo(
        () =>
            doc.connections().map((c, i) => ({
                id: `c-${i}`,
                from: c.from,
                to: c.to,
                fromPort: "",
                toPort: c.toPort ?? "",
                kind: (c.kind === "ref" ? "ref" : "flow") as "ref" | "flow",
            })),
        [doc],
    );

    /**
     * 上游 12 列行 —— 与 BomNode **同一套读法**（sourcesOfNode 取 sourceKind === "rows"）。
     * 用料表与核对表的输出同构，所以这里不区分是谁。
     */
    const upstream = useMemo<ReviewRow[]>(() => {
        /* 数据口 ← 用料表（唯一读法 sourcesAtPortOf；不判重、不取舍）*/
        return sourcesAtPortOf(doc.allNodes(), conns, node.id, "rows")
            .filter((s) => s.sourceKind === "rows")
            .map((s) => {
                const payload = s.payload as { rid?: string; c?: string[] };
                return { rid: String(payload.rid ?? s.identity), c: (payload.c ?? []).slice() };
            });
    }, [doc, conns, node.id]);

    /**
     * 排版传来的利用率「建议」（上游 layoutUtil 源）。
     * ★ 2026-11-12 用户定稿①：**只展示，不自动生效** —— 用户点「采用」才变成操作。
     * 仍是派生数据：节点里不存，断线就自然没有 —— 与项目既有原则一致。
     * ★ 2026-11-24：同一次读取还拿到「算不出的桶 + 原因」（issues），下面逐桶显示，不再静默。
     */
    /* ★ 2026-11-27 DXF 几何到了（刷新后异步解析）要重判排版结果是否新鲜 → 跟着几何缓存版本重读 */
    const dxfVersion = useDxfPartsVersion();
    const { suggestions, issues: layoutIssues } = useMemo(
        () => readLayoutUtil(sourcesAtPortOf(doc.allNodes(), conns, node.id, "util")),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [doc, conns, node.id, dxfVersion],
    );

    /**
     * ★ 2026-12-09 产品规格（唯一入口：只读 `product` 口，来自产品主图卡的 spec 出口）。
     *
     * 口径改写（用户定稿）：原来读画布级 `doc.canvasIdentity.productSpec/productSize`
     *   —— 全局单份，多规格时必串。现在读**连到本卡的那条线**。
     *   没连 = 没有规格（显示"未接产品规格"），不回退画布级 meta。
     */
    const specRead = useMemo(
        () => productSpecOf(sourcesAtPortOf(doc.allNodes(), conns, node.id, "product")),
        [doc, conns, node.id],
    );

    /**
     * 已保存的变换操作（节点参数，顺序即执行顺序）。
     *
     * ★ 2026-11-12 用户定稿①：不再自动合并排版利用率 ——
     *   ops 只包含用户亲手加的操作（含点「采用」生成的 setUtil）。
     */
    const ops = useMemo<TransformOp[]>(() => transformOpsOf(node), [node]);

    /**
     * 上游建议区块的折叠状态（2026-12-10 用户要求：用开关控件收起来）。
     *
     * 默认展开：这是排版的建议，用户需要先看见才知道要不要采用。
     * 收起后卡片能把空间让给操作列表与添加器。
     */
    const [openSuggest, setOpenSuggest] = useState(true);

    /**
     * 追加一个操作（控件的唯一写入口）。
     *
     * 为什么写进节点而不是只存内存：ops 是**用户参数**，要存盘、要能撤销、要能被下游读到。
     * 为什么不清排版自动合并的那几条：它们本来就不在节点里（是派生的），
     *   写节点时只写手工操作，派生部分下次渲染再合并上来 —— 结构上不会互相冲掉。
     */
    /*
     * ★ 2026-12-11 走 transformOps 的合并规则（原来是无条件 push）：
     *   同条件的 删规格 / ×N / 改价 / 改率 → 原位覆盖；只留部件重复 → 跳过；
     *   加减尺寸 → 允许累加；空操作 → 不加。返回一句反馈给控件显示。
     *   列表没变（跳过 / 空操作）就不写节点 —— 否则会白刷一次 at、白触发下游重算。
     */
    const addOp = useCallback(
        (op: TransformOp): string => {
            const merged = mergeTransformOpWithOutcome(transformOpsOf(node), op);
            if (merged.kind === "added" || merged.kind === "replaced") {
                doc.updateNode(node.id, (cur) => setTransformOps(cur, mergeTransformOpWithOutcome(transformOpsOf(cur), op).list));
            }
            return mergeNotice(merged.kind, merged.index, op);
        },
        [doc, node],
    );

    /** 删掉第 i 条手工操作（胶囊上的 ×）。索引基于"节点里存的"，不是合并后的视图。*/
    const removeOp = useCallback(
        (index: number) => {
            doc.updateNode(node.id, (cur) => {
                const list = [...transformOpsOf(cur)];
                if (index < 0 || index >= list.length) return cur;
                list.splice(index, 1);
                return setTransformOps(cur, list);
            });
        },
        [doc, node.id],
    );

    /**
     * 变换结果 + 逐条报告（派生，不落库：同一输入 + 同一 ops 必然同一结果）。
     * ★ 2026-12-11：逐条执行并记录"这条有没有起作用"，没起作用的操作在列表里标警告
     *   （原先上游改名后，操作静默失效，界面毫无提示）。
     */
    const diagnosis = useMemo(() => {
        if (!upstream.length) return null;
        return diagnoseTransforms(table1Of(upstream), ops);
    }, [upstream, ops]);
    const transformed = diagnosis?.data ?? null;
    /** 没接行数据时不判（不然每条都会被报"没命中"）*/
    const reports: OpReport[] | null = diagnosis?.reports ?? null;
    const idleCount = reports ? reports.filter((r) => !r.effective).length : 0;

    /**
     * 变换后的规格/尺寸（会随变换变化）。
     *
     * ★ 2026-12-09 来源改写：输入来自**连到本卡的主图卡规格**（specRead），
     *   不再读画布级 doc.canvasIdentity（全局单份，多规格必串）。
     *   没连 product 口 → 空串（卡片显示"未接产品规格"），不猜、不回退。
     */
    const review = useMemo(() => {
        const spec = specRead?.spec ?? null;
        return applyReviewTransforms(
            { productSpec: String(spec?.productSpec ?? ""), productSize: String(spec?.productSize ?? "") },
            ops,
        );
    }, [specRead, ops]);

    /*
     * ★ 2026-11-15 新增：**反写缺依据时明确提醒**（用户实测暴露的逻辑 bug）。
     *
     * 场景：只有核对表、利用率列全空 → 反写没有依据 → 不产出建议。
     *   如果卡上什么都不说，用户只会看到"排版排完了但没建议"，以为是连接坏了。
     *   → 这里直接查上游行数据里「利用率」列，缺就给出可操作提示（去哪补、补什么）。
     *
     * 为什么在渲染层判断而不是 producer 上报：`SourceProducer` 的契约是
     *   `(node, ctx) => FlowSource[]`（source.ts:98），**没有上报原因的通道**；
     *   为一句提示改整个 producer 契约不值得，而这里拿得到上游行（rowSources），
     *   判断成本只有一次遍历。
     */
    /**
     * ★ 2026-11-15（用户口径修正）：缺「利用率」的提示**按桶分组**。
     *
     * 用户原话："是按桶分类有空就提示，但是别的桶没有，就不影响本桶"
     *   → 稀缺的利用率只**拦住它自己那个桶**的反写；
     *     别的桶（同类别不同规格/不同名称）该出建议照出，不被牵连。
     *
     * 【第一版错在哪】我把上游**所有行**扫了一遍（不分桶），
     *   于是 A 桶缺利用率 → B 桶也一起不显示建议/一起报警 —— 那就是"牵连别的桶"。
     *
     * 【桶怎么分】与排版卡/反写完全同一把尺子：`bucketKeyOf`
     *   （= 类别|名称|物料描述，materialRules.ts:205），一次遍历分组，不另造规则。
     *   行号用 1-based，方便对着核对表找。
     */
    /**
     * ★ 2026-11-15（用户口径）：**提示时机** —— 只有"排版数据已经过来"时才提示缺利用率。
     *
     * 用户原话："如果排版用量都没有过来，就不要提示了，一定是拿到排版数据发现没有利用率才计算"
     *   → 判定顺序必须是：① 上游排版**排过版（有 results）** → ② 才谈反写 → ③ 缺利用率才提示。
     *   否则用户刚连线、还没排版，就被红字催"补利用率"，既误导又烦人。
     *
     * 【怎么判"排版数据过来了"】直接看上游排版节点的 business.layout.results 是否有内容
     *   —— 那是排版结果的唯一落点（EditorStage.persistOutcome 写入）。
     *   ⚠ 不能用 `suggestions.length > 0` 反推：缺利用率时 producer 本来就不产出建议，
     *     拿它判就会把"没排过"和"排了但缺利用率"混成一件事（第一版就是这个错）。
     */
    const hasLayoutResult = useMemo(() => {
        const byId = new Map(doc.allNodes().map((n) => [n.id, n]));
        for (const c of conns) {
            if (c.to !== node.id) continue;
            const up = byId.get(c.from);
            if (!up) continue;
            const results = businessOf(up as never)?.layout?.results;
            if (results && Object.keys(results).length > 0) return true;
        }
        return false;
    }, [doc, conns, node.id]);

    const utilGapByBucket = useMemo(() => {
        /* 排版用量还没过来 → 不判定、不提示（用户口径：先有排版数据才谈反写）*/
        if (!hasLayoutResult) return new Map<string, { key: string; label: string; rows: number[] }>();
        if (!upstream.length) return new Map<string, { key: string; label: string; rows: number[] }>();
        const groups = new Map<string, { key: string; label: string; rows: number[] }>();
        upstream.forEach((r, i) => {
            const cells = r.c ?? [];
            const category = String(cells[COL.category] ?? "").trim();
            const name = String(cells[COL.name] ?? "").trim();
            /* 桶键 = 类别|名称|物料描述 —— 与排版卡/反写同一把尺子（materialRules.bucketKeyOf）*/
            const rp = parseRemarkParams(String(cells[COL.remark] ?? ""), category);
            const desc = materialDescOf(materialKindOf(category), cells, rp);
            const key = bucketKeyOf(category, name, desc);
            const g = groups.get(key) ?? {
                key,
                label: `${category}${name ? " / " + name : ""}${desc ? " / " + desc : ""}`,
                rows: [] as number[],
            };
            const v = parseFloat(String(cells[COL.utilization] ?? ""));
            if (!(Number.isFinite(v) && v > 0)) g.rows.push(i + 1);
            groups.set(key, g);
        });
        /* 只保留"真的有空行"的那些桶 */
        const gaps = new Map<string, { key: string; label: string; rows: number[] }>();
        for (const [k, g] of groups) if (g.rows.length) gaps.set(k, g);
        return gaps;
    }, [upstream, hasLayoutResult]);
    const utilGapBuckets = utilGapByBucket.size;

    /*
     * 上游报来的「算不出」原因（2026-11-24）。缺利用率那类，本卡已按自己的行号逐桶提示
     * （utilGapByBucket，更可操作）→ 同一桶不重复说；本卡没判出来的（行来源不同）才用上游这条。
     */
    const shownIssues = layoutIssues.filter(
        (i) => !(i.code === "needsUtilInput" && utilGapByBucket.has(bucketKeyOf(i.category, i.name, i.desc))),
    );

    const srcCount = upstream.length;
    const outCount = transformed ? Math.max(0, transformed.length - 1) : 0;
    const hasOps = ops.length > 0;
    const utilCount = suggestions.length;
    const issueCount = layoutIssues.length;

    /*
     * 「已接上游」= 行数据 **或** 利用率建议，任一有就算接了。
     * 之前只看 srcCount → 只连排版时判成"未接上游"，整块摘要不渲染，
     * 于是用户看到"排版结果没传过来"（其实传了，只是没显示）。
     */
    const hasRows = srcCount > 0;
    const connected = hasRows || utilCount > 0 || issueCount > 0;

    const status = !connected
        ? "未接上游"
        : !hasRows
          ? `已接排版 · ${utilCount} 条利用率建议${issueCount ? ` · ${issueCount} 条算不出` : ""}`
          : hasOps
            ? `${srcCount} → ${outCount} 行${idleCount ? ` · ${idleCount} 条未生效` : ""}`
            : `${srcCount} 行 · 未变换`;
    const statusTone: "warn" | "ok" | "muted" = !connected || idleCount ? "warn" : hasRows && hasOps ? "ok" : "muted";

    /*
     * ★ 2026-12-10 顶部胶囊区**已删除**（用户口径：「没什么用」）。
     *
     * 原因：TransformControls 里现在有「已应用操作」列表，按执行顺序列出全部操作、
     *   每行可直接删。原来那排胶囊与它内容重复，两个列表反而让人分不清哪个是准的。
     *   删除后只有一个 owner：控件里的列表（数据仍来自本文的 ops）。
     */

    /*
     * 外形照标的 Midjourney 卡（用户 2026-11-12：「变换卡完全按标的 MJ 卡 UI」）：
     *   标题栏（图标 + 标题 + 副标题 + 状态胶囊）→ 统计双列 → 操作控件 → 已应用操作。
     * 数值全部来自标的 CSS（.midjourney-card-body / .mj-head / .mj-engine-row /
     *   .mj-actions），见 canvas-app.css 末尾那段注释。
     *
     * 为什么不再用 BizPanelShell：那个壳子被 6 张业务卡共用（BOM/轮廓/DXF/图片/排版/变换），
     *   改它等于改全部；而 MJ 卡在标的里本就是**独立正文**（不走通用 node-visual），
     *   所以这里照 MJ 独立写，壳子一行不动。
     *
     * 功能零改动：控件仍是 TransformControls，写入口仍是 addOp / removeOp。
     */
    const statusCls = statusTone === "ok" ? "tf-ok" : statusTone === "warn" ? "tf-warn" : "";

    return (
        <div className="transform-card-body" {...V}>
            {/* 标题栏（照 .mj-head）：图标 22 + 标题 12 + 副题 8.5 + 状态胶囊 8 */}
            <header className="tf-head" title="拖动变换卡片" {...V}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS.GROUP }} {...V} />
                <div {...V}>
                    <b {...V}>变换</b>
                    <small {...V}>子部件 / 规格 / 尺寸 / 利用率</small>
                </div>
                <i className={statusCls} {...V}>
                    {status}
                </i>
            </header>

            {/* 统计（照 .mj-engine-row 的双列）：上游行 / 变换后 / 操作 / 排版利用率 */}
            <div className="tf-stats" {...V}>
                <div className="tf-stat" {...V}>
                    <b {...V}>{srcCount}</b>
                    <small {...V}>上游行</small>
                </div>
                <div className="tf-stat" {...V}>
                    <b {...V}>{outCount}</b>
                    <small {...V}>变换后</small>
                </div>
                <div className="tf-stat" {...V}>
                    <b {...V}>{ops.length}</b>
                    <small {...V}>操作</small>
                </div>
                <div className="tf-stat" {...V}>
                    <b {...V}>{utilCount}</b>
                    <small {...V}>{utilCount ? "利用率建议" : "无利用率建议"}</small>
                </div>
            </div>

            {/* 变换后的规格 / 尺寸（review 是 BOM 抬头的将来数据源，不能只算不显示）*/}
            <div className="tf-note" {...V}>
                规格 {String(review?.productSpec || "—")} · 尺寸 {String(review?.productSize || "—")}
            </div>

            {connected ? (
                <>
                    <TransformControls
                        node={node}
                        rows={upstream.map((r) => r.c)}
                        onAdd={addOp}
                        /* ★ 2026-12-10 删除操作改由控件内的列表负责（原来在顶部胶囊上）*/
                        onRemove={removeOp}
                        reports={reports}
                        editable={doc.canEdit}
                    />
                    {/*
                     * 上游建议（排版利用率）：只展示，点「采用」才生效（2026-11-12 定稿①）。
                     * 每条 = 类别 / 名称 / 描述 = 百分比；三段身份与分桶键一致（定稿②）。
                     * 采用 = 造一条普通手工 setUtil 写进节点（同一三段身份已存在 → 显示"已采用"）。
                     *
                     * ★ 2026-12-10 用 BizBlock 折叠（用户要求：与「已应用操作」一样用开关控件收起来）。
                     *   建议条数可能很多（实测 5 条以上），全部铺开会把卡片塞满、把添加器挤到看不见。
                     */}
                    {suggestions.length ? (
                        <BizBlock
                            icon={WELCOME_ICON}
                            title="上游建议"
                            extra={`${suggestions.length} 条 · 点「采用」才生效`}
                            open={openSuggest}
                            onToggle={() => setOpenSuggest((v) => !v)}
                        >
                            {suggestions.map((g) => {
                                const op = suggestionToOp(g);
                                const adopted = ops.some((t) => opKey(t) === opKey(op));
                                return (
                                    <div className="transform-row" key={`${g.category}|${g.name}|${g.desc}`} {...V}>
                                        <div className="transform-group" {...V}>
                                            <span className="transform-label" {...V}>
                                                {g.category}{g.name ? " / " + g.name : ""}{g.desc ? " / " + g.desc : ""}
                                            </span>
                                            {/*
                                             * 用量在前、利用率在后（用户 2026-11-12：
                                             * 「利用率百分比前加用量，只要数值，不要单位」）。
                                             * 单位随口径变（一维=条、二维=张/米/SF），所以不写单位，
                                             * 改成悬停给出完整算式 —— 想知道是什么单位把鼠标放上去。
                                             * 拿不到用量（旧数据）时只显百分比，不显示 0 或空占位。
                                             */}
                                            <span
                                                className="transform-delta"
                                                title={g.formula || (g.usage ? `排版用量 ${usageText(g.usage)}（暂无算式）` : "这条建议没带排版用量")}
                                                {...V}
                                            >
                                                {g.usage ? `${usageText(g.usage)} · ` : ""}
                                                {/*
                                                 * ★ 2026-11-14 去掉四舍五入（用户要求）：
                                                 *   原来 `Math.round(g.util * 100)` 会把 75.52% 显示成 75%，
                                                 *   与排版图上的 75.52% 对不上，用户拿它对账会以为算错。
                                                 *   现在原样显示（最多两位小数，去掉末尾多余的 0）——
                                                 *   只裁掉浮点尾巴，不改变数值。
                                                 */}
                                                {`${Number((g.util * 100).toFixed(2))}%`}
                                            </span>
                                            <button
                                                type="button"
                                                className="transform-btn"
                                                disabled={!doc.canEdit || adopted}
                                                title={adopted ? "这条建议已经是操作了（在下方胶囊里撤销）" : "采用这条建议 = 加一条改利用率操作"}
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onClick={() => addOp(op)}
                                                {...V}
                                            >
                                                {adopted ? "已采用" : "采用"}
                                            </button>
                                        </div>
                                        {/* 备注板规格 ≠ 排版板：采用后 BOM 会与排版用量对不上（只提示，不拦采用）*/}
                                        {g.specWarning ? (
                                            <div className="tf-note" style={{ color: "var(--warning, #b7791f)" }} {...V}>
                                                ⚠ {g.specWarning}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </BizBlock>
                    ) : null}
                    {/* ★ 2026-12-10 顶部胶囊已删：操作列表由 TransformControls 内的「已应用操作」承担 */}
                    {/*
                     * ★ 2026-11-15（按桶提示）：只对"自己有缺行"的桶报警。
                     *   别的桶没缺 → 它们的建议照常显示，不被这条提示牵连（用户口径）。
                     *   每条都点名是哪个桶、缺第几行 —— 用户能直接定位去补。
                     */}
                    {utilGapBuckets ? (
                        <div className="tf-note" style={{ color: "var(--danger)" }} {...V}>
                            {[...utilGapByBucket.values()].map((g) => (
                                <div key={g.key} {...V}>
                                    「{g.label}」有 <b>{g.rows.length}</b> 行没填「利用率」（
                                    {g.rows.length <= 6 ? `第 ${g.rows.join("、")} 行` : `第 ${g.rows.slice(0, 6).join("、")} 行等`}
                                    ）—— 这个桶要先有原利用率才能反写；其它桶不受影响。
                                </div>
                            ))}
                        </div>
                    ) : null}
                    {/*
                     * ★ 2026-11-24：排版算不出 / 算出离谱值的桶，逐桶写明原因（修前静默丢掉，只剩"0 条建议"）。
                     */}
                    {shownIssues.length ? (
                        <div className="tf-note" style={{ color: "var(--danger)" }} {...V}>
                            {shownIssues.map((i) => (
                                <div key={`${i.category}|${i.name}|${i.desc}`} {...V}>
                                    「{i.category}{i.name ? " / " + i.name : ""}{i.desc ? " / " + i.desc : ""}」没有利用率建议：{i.reason}
                                </div>
                            ))}
                        </div>
                    ) : null}
                    {/* 有建议但没行数据 → 说清还差什么，别让人以为"没生效" */}
                    {!hasRows ? (
                        <div className="tf-note" {...V}>
                            已收到 {utilCount} 条排版利用率建议（见上方，点「采用」才生效）。还要把「用料表」或「核对表」连到左边「数据」输入口，才能改这些行。
                        </div>
                    ) : null}
                </>
            ) : (
                <div className="tf-note" {...V}>
                    把「用料表」或「核对表」连到左边「数据」输入口（改行数据），把「排版」连到「利用率」输入口（带材料利用率）。
                </div>
            )}
        </div>
    );
}
