/**
 * BomNode —— 「BOM 预览」卡正文（**唯一算账的地方**）
 *
 * ══════════ 架构位置（用户 2026-11-10 定稿）══════════
 *   核对表 → 用料表 →〔变换〕→ **BOM**
 *   · 核算表节点**不存在**：变换层 0 处读核算表列（实测 grep COL. = 0 命中），
 *     它本来就只作用在用料表侧；核算表只是引擎的中间产物，我们**算但不显示**。
 *   · 本卡只做三件事：读上游行 → 调引擎 → 显示结果。
 *     换算一律在 bomModel（纯函数），组装一律在 table1，调用一律在 client —— 卡里不写规则。
 *
 * ══════════ 控件选型（按用户要求：多元化、用标的已有控件，不死板套一个）══════════
 *   方案切换 → .biz-panel-seg（轮廓卡多图跳转同款）
 *   内容区   → .biz-panel-media（外壳自带）
 *   明细表   → .review-table 那套表格语言（核对表同款：行号列 + 数值右对齐）
 *   计算键   → .generation-card-run（图标 + 文字，与轮廓/排版卡底部键同款）
 *   提示条   → .sheet-notice（用料表导入反馈同款）
 */
import { useCallback, useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { BizPanelShell } from "../panel/BizPanelShell";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { businessOf } from "../types";
import { withBom } from "./bomBusiness";
import { sourcesOfNode } from "../flow/queries";
import type { ReviewRow } from "../reviewRows";
import { table1Of } from "./table1";
import { runCosting } from "./client";
import { SCHEME_LABELS, anomaliesSorted, bomItemsByAmount, bomSummaryOf, errorTargetsOf, type CostingScheme } from "./bomModel";

export function BomNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

    /** BodyDoc 给的是精简连接 → 补成 ConnectionModel（缺端口填空串，不猜；与排版卡同一写法）*/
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
     * 上游行（唯一入口：sourcesOfNode 的 rows 类来源）。
     * ⚠ 不自己筛行 —— "哪些行算数"只有引擎那一处判据（calculationService.js:70）。
     */
    const rows = useMemo<ReviewRow[]>(() => {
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

    const bom = businessOf(node)?.bom;
    const scheme: CostingScheme = bom?.scheme === "A" ? "A" : "B";
    const summary = bomSummaryOf(bom ? { bomData: bom.items, anomalies: bom.anomalies, errors: bom.errors, stats: bom.stats } as never : null);
    const items = useMemo(() => bomItemsByAmount(bom?.items ?? []), [bom]);
    const anomalies = useMemo(() => anomaliesSorted(bom?.anomalies ?? []), [bom]);
    /** 报错 → 能点回去的行（对不上给 null，不猜一行）*/
    const errorTargets = useMemo(() => errorTargetsOf(bom?.errors ?? [], rows), [bom, rows]);

    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState("");

    const run = useCallback(async () => {
        if (busy || !rows.length) return;
        setBusy(true);
        setFailed("");
        try {
            const outcome = await runCosting(table1Of(rows), scheme);
            /** 唯一落库处：只存 BOM/异常/报错/统计；valueData 是引擎中间量，**不存** */
            doc.updateNode(node.id, (cur) =>
                withBom(cur, {
                    bom: {
                        scheme,
                        at: Date.now(),
                        sourceCount: rows.length,
                        items: outcome.bomData,
                        anomalies: outcome.anomalies,
                        errors: outcome.errors,
                        stats: outcome.stats,
                    },
                }),
            );
        } catch (error) {
            setFailed(error instanceof Error ? error.message : String(error));
        } finally {
            setBusy(false);
        }
    }, [busy, doc, node.id, rows, scheme]);

    /** 换方案：只记选择，**不自动重算**（算账要用户明确点，避免误触发后端请求）*/
    const pickScheme = (next: CostingScheme) => {
        if (!editable || next === scheme) return;
        doc.updateNode(node.id, (cur) => withBom(cur, { bom: { ...(businessOf(cur)?.bom ?? defaultBom(next)), scheme: next } }));
    };

    const statusText = busy
        ? "核算中…"
        : bom
          ? `已核算 · 来自 ${bom.sourceCount} 行 · ${new Date(bom.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
          : rows.length
            ? "待核算"
            : "未接上游";

    return (
        <BizPanelShell
            className="bom-card"
            icon={QUICK_MENU_ICONS.TABLE}
            title={node.title || "BOM 预览"}
            status={statusText}
            statusTone={failed ? "error" : busy ? "muted" : bom ? "ok" : "muted"}
            settings={
                /* 方案切换（照轮廓卡的分段控件；两态 = 引擎只接受 A|B，costingController.js:26）*/
                <div className="biz-panel-seg" role="group" aria-label="核算方案" {...V}>
                    {(["B", "A"] as CostingScheme[]).map((s) => (
                        <button
                            key={s}
                            type="button"
                            className={scheme === s ? "on" : ""}
                            disabled={!editable}
                            title={`${SCHEME_LABELS[s].name}：${SCHEME_LABELS[s].desc}`}
                            onClick={() => pickScheme(s)}
                            {...V}
                        >
                            <em {...V}>{s === "A" ? "方案A · 精细工时" : "方案B · 快速估算"}</em>
                        </button>
                    ))}
                </div>
            }
            media={
                <div className="bom-body" {...V}>
                    {/* ── KPI 三格：合计（含利润）/ 物料小计 / 待核对 ──
                        两个金额都摆出来，不偷偷选一个当"唯一总数"（bom.js:70-75 利润行也在 BOM 里）*/}
                    <div className="bom-kpi" {...V}>
                        <div className="bom-kpi-cell" {...V}>
                            <b {...V}>{money(summary.total)}</b>
                            <small {...V}>合计（含利润）</small>
                        </div>
                        <div className="bom-kpi-cell" {...V}>
                            <b {...V}>{money(summary.material)}</b>
                            <small {...V}>物料小计</small>
                        </div>
                        <div className={`bom-kpi-cell warn${summary.anomalyCount + summary.errorCount > 0 ? " has-issue" : ""}`} {...V}>
                            <b {...V}>{summary.anomalyCount + summary.errorCount}</b>
                            <small {...V}>待核对</small>
                        </div>
                    </div>

                    {failed ? <div className="bom-note error" {...V}>{`核算失败：${failed}`}</div> : null}
                    {!rows.length ? <div className="bom-note" {...V}>还没有上游数据 —— 连一张用料表（或变换表）到这里。</div> : null}

                    {/* ── BOM 明细（照核对表 .review-table 的表格语言；金额降序，先看大头）── */}
                    {items.length ? (
                        <table className="bom-table" {...V}>
                            <thead {...V}>
                                <tr {...V}>
                                    <th className="review-row-head" {...V}>#</th>
                                    <th {...V}>类别</th>
                                    <th {...V}>名称</th>
                                    <th {...V}>描述</th>
                                    <th className="n" {...V}>数量</th>
                                    <th {...V}>单位</th>
                                    <th className="n" {...V}>单价</th>
                                    <th className="n" {...V}>金额</th>
                                </tr>
                            </thead>
                            <tbody {...V}>
                                {items.slice(0, 60).map((it) => (
                                    <tr key={it.index} {...V}>
                                        <td className="review-row-head" {...V}>{it.index}</td>
                                        <td {...V}>{it.category}</td>
                                        <td {...V}>{it.name}</td>
                                        <td className="bom-desc" title={it.desc} {...V}>{it.desc}</td>
                                        <td className="n" {...V}>{fmt(it.quantity)}</td>
                                        <td {...V}>{it.unit}</td>
                                        <td className="n" {...V}>{fmt(it.price)}</td>
                                        <td className="n strong" {...V}>{money(it.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : null}
                    {items.length > 60 ? <div className="bom-note" {...V}>{`明细共 ${items.length} 条，卡片只显示金额前 60 条`}</div> : null}

                    {/* ── 价格异常（同规格多单价）── */}
                    {anomalies.length ? (
                        <div className="bom-alerts" {...V}>
                            <div className="bom-alerts-head" {...V}>{`价格异常 ${anomalies.length} 项`}</div>
                            {anomalies.slice(0, 12).map((a, i) => (
                                <div key={i} className={`bom-alert sev-${a.severity}`} {...V}>
                                    <span {...V}>{`${a.category} / ${a.name}`}</span>
                                    <em {...V}>{a.message}</em>
                                    <b {...V}>{`区间 ${a.priceRange}`}</b>
                                </div>
                            ))}
                        </div>
                    ) : null}

                    {/* ── 引擎报错：能点回去的行就高亮，对不上的如实说对不上 ── */}
                    {errorTargets.length ? (
                        <div className="bom-alerts" {...V}>
                            <div className="bom-alerts-head" {...V}>{`未算成的行 ${errorTargets.length} 条`}</div>
                            {errorTargets.slice(0, 12).map((t, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    className="bom-alert sev-high clickable"
                                    disabled={!t.row}
                                    title={t.row ? "点击高亮上游对应行" : "引擎给的行号对不上，无法定位"}
                                    onClick={() => {
                                        if (t.row) doc.highlightRid?.(t.row.rid);
                                    }}
                                    {...V}
                                >
                                    <span {...V}>{`第 ${t.error.rowIndex} 行`}</span>
                                    <em {...V}>{`${t.error.type}：${t.error.message}`}</em>
                                    <b {...V}>{t.row ? "定位" : "对不上"}</b>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>
            }
            note={bom ? `合计 ${money(summary.total)} · 物料 ${money(summary.material)} · 利润 ${money(summary.profit)} · BOM ${summary.itemCount} 条` : "点「核算」出结果；金额随上游与方案变化"}
            footerActions={
                <span className="contour-footer-actions" {...V}>
                    <button
                        type="button"
                        className="generation-card-run generation-card-graph-run"
                        disabled={!editable || busy || !rows.length}
                        title={rows.length ? `用方案 ${scheme} 重新核算（${rows.length} 行）` : "先连一张上游表"}
                        onClick={() => void run()}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS.TABLE }} {...V} />
                        <b {...V}>{busy ? "核算中…" : "核算"}</b>
                    </button>
                </span>
            }
        />
    );
}

/** 空结果时的默认业务数据（不猜金额，只记选择）*/
function defaultBom(scheme: CostingScheme) {
    return { scheme, at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] };
}

/** 金额显示：≥100 留 2 位，其余留 4 位（与产品库预览口径一致，ProductLibrary.jsx:1166）*/
function money(n: number): string {
    const v = Number(n) || 0;
    return v >= 100 ? v.toFixed(2) : v.toFixed(4);
}
function fmt(n: number): string {
    const v = Number(n) || 0;
    return v === 0 ? "—" : String(Math.round(v * 10000) / 10000);
}
