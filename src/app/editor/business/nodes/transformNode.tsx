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
import { BizPanelShell } from "../panel/BizPanelShell";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { sourcesOfNode } from "../flow/queries";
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
        const sources = sourcesOfNode(doc.allNodes(), conns, node.id);
        const first = sources.find((s) => s.sourceKind === "rows");
        if (!first) return [];
        return sources
            .filter((s) => s.sourceKind === "rows" && s.fromNodeId === first.fromNodeId)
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
        const sources = sourcesOfNode(doc.allNodes(), conns, node.id);
        return layoutUtilOpsOf(sources);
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

    const summary = (
        <div className="transform-summary" {...V}>
            <div className="transform-stat" {...V}>
                <b {...V}>{srcCount}</b>
                <small {...V}>上游行</small>
            </div>
            <div className="transform-stat" {...V}>
                <b {...V}>{outCount}</b>
                <small {...V}>变换后</small>
            </div>
            <div className="transform-stat" {...V}>
                <b {...V}>{ops.length}</b>
                <small {...V}>操作</small>
            </div>
            {/* 直接露出"收到了几类排版利用率"—— 没有这一格分不清是
                「排版没算出利用率」「线没连上」还是「合并没生效」*/}
            <div className="transform-stat" {...V}>
                <b {...V}>{layoutUtils.length}</b>
                <small {...V}>{layoutUtils.length ? "排版利用率" : "无排版利用率"}</small>
            </div>
            <div className="transform-stat wide" {...V}>
                <b {...V}>{String(review?.productSpec || "—")}</b>
                <small {...V}>{String(review?.productSize || "规格 / 尺寸")}</small>
            </div>
        </div>
    );

    /*
     * 胶囊：手工操作可删（×），排版自动的不给 ×。
     * 为什么要区分：自动那几条是「排版算出利用率」派生的，删了也没用
     * （下次渲染又合并回来），应当去排版那边重排 —— 所以不给删除键，避免误导。
     */
    const chips = hasOps ? (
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
    ) : (
        <div className="transform-note" {...V}>还没有变换操作。</div>
    );

    return (
        <BizPanelShell
            className="transform-card"
            icon={QUICK_MENU_ICONS.GROUP}
            title="变换"
            status={status}
            statusTone={statusTone}
            media={
                <div className="transform-panel" {...V}>
                    {connected ? (
                        <>
                            {summary}
                            <TransformControls
                                node={node}
                                rows={upstream.map((r) => r.c)}
                                onAdd={addOp}
                                editable={doc.editable(node.id)}
                            />
                            {chips}
                            {/* 有利用率但没行数据 → 说清还差什么，别让人以为"没生效" */}
                            {!hasRows ? (
                                <div className="transform-note" {...V}>
                                    已收到排版利用率 {utilCount} 类（见上方胶囊）。还要把「用料表」或「核对表」连到左边「数据」输入口，才能改这些行。
                                </div>
                            ) : null}
                        </>
                    ) : (
                        <div className="transform-note" {...V}>
                            把「用料表」或「核对表」连到左边「数据」输入口（改行数据），把「排版」连到「利用率」输入口（带材料利用率）。
                        </div>
                    )}
                </div>
            }
        />
    );
}
