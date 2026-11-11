/**
 * layout/useWood1D.ts —— 一维排版的「参数 + 计算」唯一持有处
 *
 * ══════════ 为什么要有这个 hook（用户 2026-11-11 要求上下两处）══════════
 *   排版卡现在是「上面设置区 + 下面排版图」：
 *     · 上面（Wood1DPanel）：套数、刀口、逐规格明细、写回按钮
 *     · 下面（Wood1DStage）：切割图
 *   这两处**必须显示同一份结果**。如果各自 useState + 各自计算：
 *     上面把套数从 1 改成 3，下面还画着 1 套的方案 —— 数据打脸。
 *   所以参数 state 与计算**只在父级算一次**（本 hook 在 layoutNode 调用），
 *   上下两个组件都只接收结果、只负责显示。
 *
 * ══════════ 数据来源 ══════════
 *   上游「rows」源（用料表/核对表 12 列）→ buildWoodGroups 只留「类别=木方」。
 *   与二维排版读同一批 rows（同一个 sourcesOfNode 入口），不另开数据通道。
 *
 * ══════════ enabled 为什么存在 ══════════
 *   二维模式下不需要算一维（白算一遍纯函数）。但 hooks 不能条件调用，
 *   所以用参数控制：enabled=false 时不读行、不计算，返回空 plan。
 */
import { useMemo, useState } from "react";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeModel } from "../../nodes/nodeModel";
import { sourcesOfNode } from "../flow/queries";
import { COL } from "../reviewRows";
import { buildOneDPlan, DEFAULT_KERF_MM, type OneDPlan } from "./wood1d";

export type Wood1DState = {
    /** 排出来的方案（没有木方行时 null）*/
    plan: OneDPlan | null;
    /** 套数输入（空串 = 用拐点建议值）*/
    sets: number | "";
    setSets: (v: number | "") => void;
    /** 刀口输入（mm，字符串便于输入框空值）*/
    kerfMm: string;
    setKerfMm: (v: string) => void;
    /** 上游有没有「木方」行 */
    hasWood: boolean;
    editable: boolean;
};

/** 上游行里有没有木方（只读一次，别处不要重复扫）*/
function hasWoodRow(rows: readonly string[][]): boolean {
    for (let i = 0; i < rows.length; i += 1) {
        if (String(rows[i]?.[COL.category] ?? "").trim() === "木方") return true;
    }
    return false;
}

/**
 * 一维排版的全部状态与结果。
 *
 * @param node    排版节点（读上游连线用）
 * @param enabled 当前是否处于「一维排版」标签（false 时不算）
 */
export function useWood1D(node: NodeModel, enabled: boolean): Wood1DState {
    const doc = useBodyDoc();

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

    /** 上游 12 列行（与二维排版同一读法：同一来源节点的全部 rows）*/
    const rows = useMemo<string[][]>(() => {
        if (!enabled) return [];
        const sources = sourcesOfNode(doc.allNodes(), conns, node.id);
        const first = sources.find((s) => s.sourceKind === "rows");
        if (!first) return [];
        return sources
            .filter((s) => s.sourceKind === "rows" && s.fromNodeId === first.fromNodeId)
            .map((s) => {
                const payload = s.payload as { c?: string[] };
                return (payload.c ?? []).slice();
            });
    }, [doc, conns, node.id, enabled]);

    const [sets, setSets] = useState<number | "">("");
    const [kerfMm, setKerfMm] = useState(String(DEFAULT_KERF_MM));

    const hasWood = useMemo(() => enabled && hasWoodRow(rows), [rows, enabled]);

    /** 唯一的一次计算（上下两处共用这一份）*/
    const plan = useMemo<OneDPlan | null>(() => {
        if (!hasWood) return null;
        return buildOneDPlan(rows, {
            kerfMm: Number(kerfMm) || DEFAULT_KERF_MM,
            sets: sets === "" ? null : Number(sets),
        });
    }, [rows, hasWood, kerfMm, sets]);

    return {
        plan,
        sets,
        setSets,
        kerfMm,
        setKerfMm,
        hasWood,
        editable: doc.editable(node.id),
    };
}
