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
import type { ReviewRow } from "../reviewRows";
import { table1Of } from "../bom/table1";
import { applyTransforms, applyReviewTransforms, type TransformOp } from "../transform/transformModel";
import { transformOpsOf, setTransformOps } from "../transform/transformParams";
import { TransformControls } from "../transform/transformControls";
import { transformLabel } from "../transform/transformOps";
import { layoutUtilOpsOf, mergeLayoutUtils } from "../transform/transformLayoutUtil";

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
     * 排版算出的材料利用率（来自上游排版节点的 layoutUtil 源）。
     * 它是**派生数据**：节点里不存，断线就自然没有 —— 与项目既有原则一致。
     */
    const layoutUtils = useMemo(() => {
        /* 利用率口 ← 排版（只有这个口上的源才算利用率，不会和数据口串味）*/
        return layoutUtilOpsOf(sourcesAtPortOf(doc.allNodes(), conns, node.id, "util"));
    }, [doc, conns, node.id]);

    /**
     * 已保存的变换操作（节点参数，顺序即执行顺序）
     * + **自动合并**排版利用率。
     *
     * ⚠ 合并结果只用于「显示与计算」，**不写回节点**：
     *   渲染期间写节点会触发重渲染 → 可能死循环。
     *   写回由阶段 4 的用户交互触发（那时才有"应用"这个动作）。
     *   规则见 transformLayoutUtil.mergeLayoutUtils：排版重跑只刷新自动那几条，
     *   手工设过的类别以手工为准。
     */
    const ops = useMemo<TransformOp[]>(
        () => mergeLayoutUtils(transformOpsOf(node), layoutUtils),
        [node, layoutUtils],
    );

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

    const srcCount = upstream.length;
    const outCount = transformed ? Math.max(0, transformed.length - 1) : 0;
    const hasOps = ops.length > 0;
    const utilCount = layoutUtils.length;

    /*
     * 「已接上游」= 行数据 **或** 排版利用率，任一有就算接了。
     * 之前只看 srcCount → 只连排版时判成"未接上游"，整块摘要不渲染，
     * 于是用户看到"排版结果没传过来"（其实传了，只是没显示）。
     */
    const hasRows = srcCount > 0;
    const connected = hasRows || utilCount > 0;

    const status = !connected
        ? "未接上游"
        : !hasRows
          ? `已接排版 · ${utilCount} 类利用率`
          : hasOps
            ? `${srcCount} → ${outCount} 行`
            : `${srcCount} 行 · 未变换`;
    const statusTone: "warn" | "ok" | "muted" = !connected ? "warn" : hasRows && hasOps ? "ok" : "muted";

/*
     * 胶囊：手工操作可删（×），排版自动的不给 ×。
     * 为什么要区分：自动那几条是「排版算出利用率」派生的，删了也没用
     * （下次渲染又合并回来），应当去排版那边重排 —— 所以不给删除键，避免误导。
     */
    const chips = hasOps ? (
        <div className="tf-actions" {...V}>
            <div className="tf-actions-title" {...V}>
                <span {...V}>已应用操作</span>
            </div>
            <div className="transform-chips" {...V}>
            {ops.map((t, i) => {
                const fromLayout = t.type === "setUtil" && t.fromLayout === true;
                return (
                    <span
                        className={`transform-chip${fromLayout ? " auto" : ""}`}
                        key={`${t.type}-${i}`}
                        title={fromLayout ? "来自排版节点（在排版那边重排即可更新）" : "点 × 撤销这条操作"}
                        {...V}
                    >
                        {transformLabel(t)}
                        {fromLayout ? null : (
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
                        )}
                    </span>
                );
            })}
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
                    <small {...V}>{utilCount ? "排版利用率" : "无排版利用率"}</small>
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
                    {chips}
                    {/* 有利用率但没行数据 → 说清还差什么，别让人以为"没生效" */}
                    {!hasRows ? (
                        <div className="tf-note" {...V}>
                            已收到排版利用率 {utilCount} 类（见上方清单）。还要把「用料表」或「核对表」连到左边「数据」输入口，才能改这些行。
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
