/**
 * layout/useWood1D.ts —— 一维排版的「参数 + 计算」唯一持有处
 *
 * ★ 为什么参数要落节点（而不是组件 useState）：
 *   排版卡上面（设置区）、下面（排版图）、下游（nestingProducer 给变换的利用率）
 *   三处要读同一套套数/刀口。存组件内存的话：刷新就丢、producer 也拿不到 ——
 *   于是卡上显示一套、下游算另一套。所以参数进 business.layout.wood（types.ts 里注释同口径）。
 *
 * ★ 计算只做一次：本 hook 在 layoutNode 顶层调用一次，结果同时喂上面和下面。
 *   enabled=false（当前是二维标签）时不算 —— 但 hook 本身不能条件调用，
 *   所以用参数控制内部逻辑。
 *
 * ★ 拐点扫描**不自动做**（findFlattenSets 要试 1~50 套），只在用户点「智能套数」时跑，
 *   与源码 plan.worker.js:29 同一取舍（"避免每次重算都白扫 50 次"）。
 *   实测本仓数据规模：288 行指定套数 6.2ms（可留主线程）；扫拐点则随套数上限线性涨。
 */
import { useCallback, useMemo, useState } from "react";
import { useBodyDocLite } from "../../nodes/BodyContext";
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, withBusiness } from "../types";
import { buildOneDPlan, buildWoodGroups, findFlattenSets, DEFAULT_KERF_MM, type OneDPlan } from "./wood1d";
import { woodPlanRowsOf, type WoodBucket } from "./bucketing";

/** 默认参数（与源码常量一致）*/
const DEFAULT_SETS = 1;
export const DEFAULT_KERF = DEFAULT_KERF_MM;

export type Wood1DState = {
    /** 排版方案（无木方行时 null）*/
    plan: OneDPlan | null;
    sets: number;
    kerfMm: string;
    /** 改套数（落节点）*/
    setSets: (v: number) => void;
    /** 改刀口（落节点，字符串便于输入框清空）*/
    setKerfMm: (v: string) => void;
    /** 点「智能套数」：扫拐点回填 */
    smartSets: () => void;
    /** 拐点扫描进行中 */
    scanning: boolean;
    /** 扫描结果提示（一次性）*/
    notice: string;
    hasWood: boolean;
    editable: boolean;
};

/** 读节点上的一维参数（缺省用默认值）*/
function woodParamsOf(node: NodeModel): { sets: number; kerfMm: number } {
    const w = businessOf(node)?.layout?.wood;
    const sets = Math.max(1, Math.round(Number(w?.sets) || DEFAULT_SETS));
    const kerfMm = Number(w?.kerfMm) > 0 ? Number(w?.kerfMm) : DEFAULT_KERF;
    return { sets, kerfMm };
}

/**
 * @param groups  ★ GB-16 P3 一维桶（flow/queries.layoutModelOf 的 woodGroups：已按排除 + 行勾选裁过）。
 *   以前本 hook 自己从上游读行、自己算木方桶键 —— 与二维、与 producer 是三套分桶；现在只吃分好的这一份。
 * @param hasWoodBucket 上游有没有木方桶（含被排除的；全排除时面板仍显示、不当成「没有木方」）
 */
export function useWood1D(node: NodeModel, groups: readonly WoodBucket[], hasWoodBucket: boolean, enabled: boolean): Wood1DState {
    const doc = useBodyDocLite();
    /** 参与计算的行（排除 + 勾选已在分桶里裁过；producer 反写吃同一个 woodPlanRowsOf）*/
    const planRows = useMemo(() => (enabled ? woodPlanRowsOf(groups) : []), [groups, enabled]);

    const stored = woodParamsOf(node);
    const hasWood = enabled && hasWoodBucket;

    /**
     * 刀口的"输入中"状态：落节点前先在内存里留原始串，
     * 否则用户把输入框清空（想重打）的瞬间会被兜底成 3，看不到空框。
     */
    const [kerfDraft, setKerfDraft] = useState<string>("");
    const kerfMm = kerfDraft !== "" ? kerfDraft : String(stored.kerfMm);

    /** 参数写回节点（唯一路径：withBusiness）*/
    const patchWood = useCallback(
        (p: { sets?: number; kerfMm?: number }) => {
            if (!doc.canEdit) return;
            doc.updateNode(node.id, (cur) => {
                const layout = businessOf(cur)?.layout ?? {};
                const now = woodParamsOf(cur);
                return withBusiness(cur, {
                    role: businessOf(cur)?.role ?? "nesting",
                    layout: { ...layout, wood: { ...now, ...p } },
                });
            });
        },
        [doc, node.id],
    );

    /** 扫描结果提示（一次性，界面显示后可关）*/
    const [notice, setNotice] = useState("");

    /** 唯一一次计算（上面和下面共用）—— ★只吃参与行 */
    const plan = useMemo<OneDPlan | null>(() => {
        if (!hasWood || !planRows.length) return null;
        return buildOneDPlan(planRows, { kerfMm: stored.kerfMm, sets: stored.sets });
    }, [planRows, hasWood, stored.kerfMm, stored.sets]);

    const smartSets = useCallback(() => {
        if (!doc.canEdit || !hasWood) return;
        /* 扫 1~50 套找拐点（源码 findFlattenSets）。只在点击时做。 */
        const flat = findFlattenSets(buildWoodGroups(planRows), stored.kerfMm);
        if (!flat) {
            setNotice("没有可排的木方，扫不出拐点套数");
            return;
        }
        patchWood({ sets: Math.max(1, Math.round(flat.sets)) });
        setKerfDraft("");
        setNotice(`拐点套数 = ${flat.sets} 套（再往上做也省不出多少料）`);
    }, [doc, hasWood, node.id, patchWood, planRows, stored.kerfMm]);

    return {
        plan,
        sets: stored.sets,
        kerfMm,
        setSets: (v) => { setKerfDraft(""); patchWood({ sets: Math.max(1, Math.round(v) || DEFAULT_SETS) }); },
        setKerfMm: (v) => {
            setKerfDraft(v);
            const n = Number(v);
            /* 只有填了合法数字才落库；清空时留在草稿，避免一边打字一边改存盘 */
            if (v !== "" && Number.isFinite(n) && n >= 0) patchWood({ kerfMm: n });
        },
        smartSets,
        scanning: false,
        notice,
        hasWood,
        editable: doc.canEdit,
    };
}
