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
import { useCallback, useMemo } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { sourcesAtPortOf } from "../flow/queries";
import { COL, type ReviewRow } from "../reviewRows";
import { table1Of } from "../bom/table1";
import { applyTransforms, applyReviewTransforms, type TransformOp } from "../transform/transformModel";
import { transformOpsOf, setTransformOps } from "../transform/transformParams";
import { TransformControls } from "../transform/transformControls";
import { transformLabel, opKey } from "../transform/transformOps";
import { layoutSuggestionsOf, suggestionToOp, usageText } from "../transform/transformLayoutUtil";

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
     */
    const suggestions = useMemo(
        () => layoutSuggestionsOf(sourcesAtPortOf(doc.allNodes(), conns, node.id, "util")),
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
     * 追加一个操作（控件的唯一写入口）。
     *
     * 为什么写进节点而不是只存内存：ops 是**用户参数**，要存盘、要能撤销、要能被下游读到。
     * 为什么不清排版自动合并的那几条：它们本来就不在节点里（是派生的），
     *   写节点时只写手工操作，派生部分下次渲染再合并上来 —— 结构上不会互相冲掉。
     */
    const addOp = useCallback(
        (op: TransformOp) => {
            doc.updateNode(node.id, (cur) => setTransformOps(cur, [...transformOpsOf(cur), op]));
        },
        [doc, node.id],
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

    /** 变换结果（派生，不落库：同一输入 + 同一 ops 必然同一结果）*/
    const transformed = useMemo(() => {
        if (!upstream.length) return null;
        return applyTransforms(table1Of(upstream), ops);
    }, [upstream, ops]);

    /** 变换后的规格/尺寸（会随变换变化；BOM 抬头将来从这里取）*/
    const review = useMemo(() => {
        const id = doc.canvasIdentity;
        return applyReviewTransforms(
            { productSpec: id?.productSpec ?? "", productSize: id?.productSize ?? "" },
            ops,
        );
    }, [doc.canvasIdentity, ops]);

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
    const utilGap = useMemo(() => {
        if (!upstream.length) return null;
        /*
         * 列索引用 COL.utilization（reviewRows.ts 的权威定义 = 8），不手写魔法数：
         *   列序 category0 / name1 / subPart2 / size3 / qty4 / board5 / portions6
         *       / remark7 / utilization8 / unitPrice9 / split10 / process11
         */
        const missing: number[] = [];
        upstream.forEach((r, i) => {
            const v = parseFloat(String(r.c?.[COL.utilization] ?? ""));
            if (!(Number.isFinite(v) && v > 0)) missing.push(i + 1);
        });
        return missing.length ? missing : null;
    }, [upstream]);

    const srcCount = upstream.length;
    const outCount = transformed ? Math.max(0, transformed.length - 1) : 0;
    const hasOps = ops.length > 0;
    const utilCount = suggestions.length;

    /*
     * 「已接上游」= 行数据 **或** 利用率建议，任一有就算接了。
     * 之前只看 srcCount → 只连排版时判成"未接上游"，整块摘要不渲染，
     * 于是用户看到"排版结果没传过来"（其实传了，只是没显示）。
     */
    const hasRows = srcCount > 0;
    const connected = hasRows || utilCount > 0;

    const status = !connected
        ? "未接上游"
        : !hasRows
          ? `已接排版 · ${utilCount} 条利用率建议`
          : hasOps
            ? `${srcCount} → ${outCount} 行`
            : `${srcCount} 行 · 未变换`;
    const statusTone: "warn" | "ok" | "muted" = !connected ? "warn" : hasRows && hasOps ? "ok" : "muted";

    /*
     * 胶囊：所有操作都是用户亲手加的（含点「采用」生成的 setUtil），
     * 每条都能点 × 撤销 —— 不再有"自动条目"（2026-11-12 定稿①）。
     */
    const chips = hasOps ? (
        <div className="mj-actions tf-actions" {...V}>
            <div className="tf-actions-title" {...V}>
                <span {...V}>已应用操作</span>
            </div>
            <div className="transform-chips" {...V}>
            {ops.map((t, i) => (
                <span className="transform-chip" key={`${t.type}-${i}`} title="点 × 撤销这条操作" {...V}>
                    {transformLabel(t)}
                    <button
                        type="button"
                        className="transform-chip-x"
                        title="删除这条操作"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            removeOp(i);
                        }}
                        {...V}
                    >
                        ×
                    </button>
                </span>
            ))}
            </div>
        </div>
    ) : (
        <div className="tf-note" {...V}>还没有变换操作。</div>
    );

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
                        editable={doc.editable(node.id)}
                    />
                    {/*
                     * 上游建议（排版利用率）：只展示，点「采用」才生效（2026-11-12 定稿①）。
                     * 每条 = 类别 / 名称 / 描述 = 百分比；三段身份与分桶键一致（定稿②）。
                     * 采用 = 造一条普通手工 setUtil 写进节点（同一三段身份已存在 → 显示"已采用"）。
                     */}
                    {suggestions.length ? (
                        <div className="mj-actions tf-actions" {...V}>
                            <div className="tf-actions-title" {...V}>
                                <span {...V}>上游建议（点「采用」才生效）</span>
                            </div>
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
                                                disabled={!doc.editable(node.id) || adopted}
                                                title={adopted ? "这条建议已经是操作了（在下方胶囊里撤销）" : "采用这条建议 = 加一条改利用率操作"}
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onClick={() => addOp(op)}
                                                {...V}
                                            >
                                                {adopted ? "已采用" : "采用"}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}
                    {chips}
                    {/*
                     * ★ 2026-11-15：利用率不全 → 反写没有依据，明确告诉用户缺哪些行。
                     *   排除了"无依据也算出一个数传下来"的老行为（util2d.ts 前置拦截），
                     *   这里负责让用户知道**为什么没有建议**、**去哪补**。
                     */}
                    {utilGap ? (
                        <div className="tf-note" style={{ color: "var(--danger)" }} {...V}>
                            上游核对表有 <b>{utilGap.length}</b> 行没填「利用率」（
                            {utilGap.length <= 6 ? `第 ${utilGap.join("、")} 行` : `第 ${utilGap.slice(0, 6).join("、")} 行等`}
                            ）—— 反写利用率要先有原利用率作依据，补齐后才会有建议。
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
