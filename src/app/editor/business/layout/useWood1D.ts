/**
 * layout/useWood1D.ts —— 一维排版的「参数 + 计算」唯一持有处
 *
 * ★ 为什么参数要落节点（而不是组件 useState）：
 *   排版卡上面（设置区）、下面（排版图）、下游（nestingProducer 给变换的利用率）
 *   三处要读同一套套数/刀口。存组件内存的话：刷新就丢、producer 也拿不到 ——
 *   于是卡上显示一套、下游算另一套。所以参数进 business.layout.wood（types.ts 里注释同口径）。
 *
 * ★ 计算只做一次：本 hook 在 layoutNode 顶层调用一次，结果同时喂上面和下面。
 *   enabled=false（当前是二维标签）时不读行、不算 —— 但 hook 本身不能条件调用，
 *   所以用参数控制内部逻辑。
 *
 * ★ 拐点扫描**不自动做**（findFlattenSets 要试 1~50 套），只在用户点「智能套数」时跑，
 *   与源码 plan.worker.js:29 同一取舍（"避免每次重算都白扫 50 次"）。
 *   实测本仓数据规模：288 行指定套数 6.2ms（可留主线程）；扫拐点则随套数上限线性涨。
 */
import { useCallback, useMemo, useState } from "react";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf, withBusiness } from "../types";
import { sourcesAtPortsOf } from "../flow/queries";
import { LAYOUT_ROW_PORTS } from "../flow/source";
import { COL } from "../reviewRows";
import { buildOneDPlan, buildWoodGroups, findFlattenSets, DEFAULT_KERF_MM, type OneDPlan } from "./wood1d";
import { bucketKeyOf, materialDescOf, parseRemarkParams } from "./materialRules";
import { filterRowsBySelection, isRowPicked, type RowSelection } from "./buckets";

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
    /**
     * ★ 2026-11-15 行级选择：木方行的清单（带 rid + 桶键 + 是否参与）。
     *   桶键与 picked 都在 hook 里算好 —— UI 不许自己拼键、也不许自己判参与，
     *   否则"显示勾选"与"实际参与计算"就会各算一套（本项目明令禁止的第二 owner）。
     */
    woodRows: Array<{ rid: string; c: string[]; bucketKey: string; picked: boolean }>;
    /** 已选行数（取消全部时是 0，面板仍显示，不静默隐藏）*/
    woodPickedCount: number;
    /** 木方总行数 */
    woodTotalCount: number;
};

function hasWoodRow(rows: readonly string[][]): boolean {
    for (let i = 0; i < rows.length; i += 1) {
        if (String(rows[i]?.[COL.category] ?? "").trim() === "木方") return true;
    }
    return false;
}

/** 读节点上的一维参数（缺省用默认值）*/
function woodParamsOf(node: NodeModel): { sets: number; kerfMm: number } {
    const w = businessOf(node)?.layout?.wood;
    const sets = Math.max(1, Math.round(Number(w?.sets) || DEFAULT_SETS));
    const kerfMm = Number(w?.kerfMm) > 0 ? Number(w?.kerfMm) : DEFAULT_KERF;
    return { sets, kerfMm };
}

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

    /**
     * 上游 12 列行：取「排样数据」口（rows + 旧 sheet 并集去重，唯一读法 sourcesAtPortsOf）。
     *
     * ★ 2026-11-14 端口合并：原先是"一维只吃 sheet 口、二维只吃 rows 口"，
     *   但两种表是同一套 12 列行，靠端口区分逼用户猜 —— 实测连错口就没数据。
     *   现在一维/二维都从同一个行口取数，再由**类别**路由：
     *     · 一维面板只显示"木方"（hasWoodRow / buildWoodGroups 内部过滤）
     *     · 二维分桶排掉"木方"（layoutModelOf 里 materialKindOf 判定）
     * 读取用 LAYOUT_ROW_PORTS 常量（唯一清单），老画布 toPort:"sheet" 照样读到。
     */
    /*
     * ★ 2026-11-15 行级参与选择（用户定稿「选甲」）。
     *
     * 为什么一维要**单独**过滤一次：二维的过滤在 flow/queries.layoutModelOf（唯一 owner），
     *   但一维不消费 groups —— 它自己从上游取 12 列行。
     *   如果只改二维，木方就不受勾选控制，正是"同一件事两处判、其中一处漏判"的边界 bug。
     *   所以这里调**同一个纯函数** filterRowsBySelection，判据完全一致：
     *     名单不存在 = 全参与；存在 = 严格按名单（空 = 一件不排）。
     *
     * 桶键用与二维同一把尺子：类别|名称|物料描述（materialDescOf("wood") 产出的
     *   `原料长*宽*厚` 与一维组键 wood1d.ts:165 本来就是同一个串）。
     */
    /** 上游 12 列行 + 行身份（rid 必须带上，否则没法按行选择）*/
    const rowsWithId = useMemo(() => {
        if (!enabled) return [] as Array<{ rid: string; c: string[] }>;
        return sourcesAtPortsOf(doc.allNodes(), conns, node.id, LAYOUT_ROW_PORTS)
            .filter((s) => s.sourceKind === "rows")
            .map((s) => ({
                rid: String((s.payload as { rid?: string }).rid ?? ""),
                c: ((s.payload as { c?: string[] }).c ?? []).slice(),
            }));
    }, [doc, conns, node.id, enabled]);

    /** 本节点的行选择表（用户设定，落库）*/
    const rowSelection = businessOf(node)?.layout?.rowSelection as RowSelection | undefined;

    /** 这一行属于哪个桶（与二维 bucketKeyOf 同一公式，不另起一套）*/
    const bucketKeyOfRow = useCallback((r: { c: string[] }): string => {
        const cat = String(r.c[COL.category] ?? "").trim();
        const ph = parseRemarkParams(String(r.c[COL.remark] ?? ""), cat);
        return bucketKeyOf(cat, String(r.c[COL.name] ?? "").trim(), materialDescOf("wood", r.c, ph));
    }, []);

    /** 参与排样的行（唯一判据）*/
    const pickedRows = useMemo(
        () => filterRowsBySelection(rowsWithId, rowSelection, bucketKeyOfRow),
        [rowsWithId, rowSelection, bucketKeyOfRow],
    );

    /**
     * `rows` = 全部行（**未过滤**）：只用来判断"有没有木方、面板要不要显示"。
     *   故意不过滤：用户把木方全取消勾选时，面板还在并显示「已选 0/N」，
     *   而不是整块消失 —— 静默隐藏控件是本项目明令禁止的。
     */
    const rows = useMemo(() => rowsWithId.map((r) => r.c), [rowsWithId]);
    /** `planRows` = 参与排样的行：所有计算只吃这份 */
    const planRows = useMemo(() => pickedRows.map((r) => r.c), [pickedRows]);

    const stored = woodParamsOf(node);
    const hasWood = useMemo(() => enabled && hasWoodRow(rows), [rows, enabled]);

    /**
     * 刀口的"输入中"状态：落节点前先在内存里留原始串，
     * 否则用户把输入框清空（想重打）的瞬间会被兜底成 3，看不到空框。
     */
    const [kerfDraft, setKerfDraft] = useState<string>("");
    const kerfMm = kerfDraft !== "" ? kerfDraft : String(stored.kerfMm);

    /** 参数写回节点（唯一路径：withBusiness）*/
    const patchWood = useCallback(
        (p: { sets?: number; kerfMm?: number }) => {
            if (!doc.editable(node.id)) return;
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
        if (!hasWood) return null;
        return buildOneDPlan(planRows, { kerfMm: stored.kerfMm, sets: stored.sets });
    }, [planRows, hasWood, stored.kerfMm, stored.sets]);

    const smartSets = useCallback(() => {
        if (!doc.editable(node.id) || !hasWood) return;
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
        editable: doc.editable(node.id),
        /*
         * ★ 行级选择要用的数据（2026-11-15）。
         *   桶键在这里算好一并交出去 —— UI 不许自己再拼一次键（判据唯一 owner）。
         *   picked 用同一个 isRowPicked，所以列表勾选状态与实际参与计算必然一致。
         */
        woodRows: rowsWithId.map((r) => ({
            rid: r.rid,
            c: r.c,
            bucketKey: bucketKeyOfRow(r),
            picked: isRowPicked(rowSelection, bucketKeyOfRow(r), r.rid),
        })),
        /** 已选/总数（UI 显示「已选 N/M 行」，全取消也要看得见）*/
        woodPickedCount: pickedRows.length,
        woodTotalCount: rowsWithId.length,
    };
}
