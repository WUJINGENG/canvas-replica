/**
 * BomNode —— 「BOM 预览」卡正文（**唯一算账的地方**）
 *
 * ══════════ 架构位置（用户 2026-11-10 定稿）══════════
 *   核对表 → 用料表 →〔变换〕→ **BOM**
 *   · 核算表节点**不存在**：变换层 0 处读核算表列，核算表只是引擎中间产物（算但不显示）。
 *   · 本卡只做三件事：读上游行 → 调引擎 → 显示结果。
 *     组装在 table1、调用在 client、换算与分组在 bomModel —— 卡里不写规则。
 *
 * ══════════ 显示形态：**照源项目 BOM 预览页**（CostPro-AI/src/components/ResultPage.jsx）══════════
 *   用户 2026-11-10 更正过我：我第一版是照自己理解造的（平铺 8 列 + 自造三格 KPI），
 *   真规格是：10 列（工序在类别之前）+ 按系统分组 + 小计行可折叠 + 中英双语表头 + 斑马纹 + 占比%。
 *   本卡的分工（用户认可）：**卡片放摘要，全屏 1:1 照 ResultPage**；第一版不做顶部三张图，
 *   "按系统筛选"用摘要列表点选替代环形图点扇区。
 *
 * ══════════ 控件选型（用标的已有控件族，不另造外观）══════════
 *   外壳 .biz-panel（设置卡/轮廓卡/排版卡同款）· 方案切换 .biz-panel-seg
 *   动作键 .generation-card-run · 全屏复用 .table-fullscreen（核对表放大同款）
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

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
import {
    SCHEME_LABELS,
    anomaliesSorted,
    errorTargetsOf,
    filterGroupsBySystem,
    groupBomBySystem,
    type BomGroupItem,
    type BomSystemGroup,
    type CostingScheme,
} from "./bomModel";

/** 表头中英双语（**逐字照抄** ResultPage.jsx:23-34，末列"备注"源项目只渲染空单元格）*/
const BOM_HEADERS = [
    { cn: "序号", en: "No.", w: "4.5%" },
    { cn: "工序", en: "Process", w: "8%" },
    { cn: "物料类别", en: "Category", w: "9%" },
    { cn: "物料名称", en: "Material Name", w: "12%" },
    { cn: "物料描述", en: "Description", w: "30%" },
    { cn: "单位", en: "Unit", w: "5%" },
    { cn: "数量", en: "Qty", w: "6.5%" },
    { cn: "单价", en: "Unit Cost", w: "8.5%" },
    { cn: "金额", en: "Amount", w: "9.5%" },
    { cn: "备注", en: "Remarks", w: "7%" },
];

export function BomNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

    /** BodyDoc 给的是精简连接 → 补成 ConnectionModel（与排版卡同一写法）*/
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

    /** 上游行（唯一入口 sourcesOfNode 的 rows 类来源；不自己筛行 —— 算不算数只有引擎一处判据）*/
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
    const grouping = useMemo(() => groupBomBySystem(bom?.items), [bom]);
    const anomalies = useMemo(() => anomaliesSorted(bom?.anomalies ?? []), [bom]);
    const errorTargets = useMemo(() => errorTargetsOf(bom?.errors ?? [], rows), [bom, rows]);

    /* ── 筛选 / 折叠 / 全屏（照源项目：只按系统整组筛，小计与占比仍用全局总额）── */
    const [filterSys, setFilterSys] = useState<Set<string> | null>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [full, setFull] = useState(false);
    const visibleGroups = useMemo(() => filterGroupsBySystem(grouping, filterSys), [grouping, filterSys]);

    /* BOM 数据变了（重新核算）→ 清筛选与折叠，避免筛的是上一份结果的系统（ResultPage.jsx:91-95）*/
    const stamp = bom?.at ?? 0;
    useEffect(() => {
        setFilterSys(null);
        setCollapsed(new Set());
    }, [stamp]);

    const toggleSys = (sys: string) => {
        setFilterSys((prev) => {
            const set = prev ? new Set(prev) : new Set<string>();
            if (set.has(sys)) set.delete(sys);
            else set.add(sys);
            return set.size ? set : null;
        });
    };
    const toggleCollapse = (sys: string) => {
        setCollapsed((prev) => {
            const set = new Set(prev);
            if (set.has(sys)) set.delete(sys);
            else set.add(sys);
            return set;
        });
    };

    /* ── 核算 ── */
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState("");
    /** 一次核算的回执：成功 0 条时界面本无变化，这是唯一证据 */
    const [trace, setTrace] = useState("");

    const run = useCallback(async () => {
        if (busy || !rows.length) return;
        setBusy(true);
        setFailed("");
        setTrace("");
        try {
            const outcome = await runCosting(table1Of(rows), scheme);
            const got = Array.isArray(outcome.bomData) ? outcome.bomData.length : 0;
            const sum = got > 0 ? outcome.bomData.reduce((n, i) => n + (Number(i.amount) || 0), 0) : 0;
            setTrace(got > 0 ? "核算完成：" + got + " 条 BOM · 合计 " + sum.toFixed(2) : "核算完成但后端返回 0 条 BOM —— 检查用料表是否有「类别+名称+数量」齐全的行");
            /** 唯一落库处：只存 BOM/异常/报错/统计；valueData 是引擎中间量，不存 */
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

    /** 换方案：只记选择，不自动重算（算账要用户明确点）*/
    const pickScheme = (next: CostingScheme) => {
        if (!editable || next === scheme) return;
        doc.updateNode(node.id, (cur) => withBom(cur, { bom: { ...(businessOf(cur)?.bom ?? emptyBom(next)), scheme: next } }));
    };

    /** 为什么点不动 —— 同一句话只写一处，按钮 title 与卡内提示都读它 */
    const blockedReason = !editable
        ? "画布缩放太小（或只读）—— 放大到 72% 以上才能核算，与其它业务卡同一门控"
        : !rows.length
          ? "还没有上游数据 —— 连一张用料表（或变换表）到这里"
          : "";

    const statusText = busy
        ? "核算中…"
        : bom
          ? "已核算 · " + new Date(bom.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
          : rows.length
            ? "待核算"
            : "未接上游";

    return (
        <>
        <BizPanelShell
            className="bom-card"
            icon={QUICK_MENU_ICONS.TABLE}
            title={node.title || "BOM 预览"}
            status={statusText}
            statusTone={failed ? "error" : busy ? "muted" : bom ? "ok" : "muted"}
            settings={
                <div className="biz-panel-seg" role="group" aria-label="核算方案" {...V}>
                    {(["B", "A"] as CostingScheme[]).map((s) => (
                        <button
                            key={s}
                            type="button"
                            className={scheme === s ? "on" : ""}
                            disabled={!editable}
                            title={SCHEME_LABELS[s].name + "：" + SCHEME_LABELS[s].desc}
                            onClick={() => pickScheme(s)}
                            {...V}
                        >
                            <em {...V}>{s === "A" ? "A 精细工时" : "B 快速估算"}</em>
                        </button>
                    ))}
                </div>
            }
            media={
                <div className="bom-body" {...V}>
                    {/* ── 三个小数字（不是源项目的"三格 KPI"——那一版是我自己发明的，已删）── */}
                    <div className="bom-sum-line" {...V}>
                        <span {...V}>
                            <small {...V}>总计</small>
                            <b {...V}>{money(grouping.grand)}</b>
                        </span>
                        <span {...V}>
                            <small {...V}>系统</small>
                            <b {...V}>{grouping.groups.length}</b>
                        </span>
                        <span {...V}>
                            <small {...V}>明细</small>
                            <b {...V}>{grouping.rowCount}</b>
                        </span>
                        <button type="button" className="bom-expand" title="放大看完整 BOM（照源项目预览页）" onClick={() => setFull(true)} {...V}>
                            ⤢
                        </button>
                    </div>

                    {blockedReason ? <div className="bom-note" {...V}>{blockedReason}</div> : null}
                    {failed ? (
                        <div className="bom-alert sev-high" {...V}>
                            <span {...V}>核算失败</span>
                            <em title={failed} {...V}>{failed}</em>
                            <b {...V}>看这里</b>
                        </div>
                    ) : null}
                    {trace ? <div className="bom-note" {...V}>{trace}</div> : null}

                    {/* ── 系统摘要：系统名 · N 行 · 金额 · 占比条（点一行 = 只看该系统，替代源项目的环形图筛选）── */}
                    {grouping.groups.length ? (
                        <div className="bom-sys-list" role="group" aria-label="按系统筛选" {...V}>
                            {grouping.groups.map((g) => {
                                const on = !!filterSys?.has(g.sys);
                                return (
                                    <button
                                        key={g.sys}
                                        type="button"
                                        className={"bom-sys" + (on ? " on" : "")}
                                        aria-pressed={on}
                                        title={(on ? "取消只看 " : "只看 ") + g.sys + "（" + g.items.length + " 行）"}
                                        onClick={() => toggleSys(g.sys)}
                                        {...V}
                                    >
                                        <span className="bom-sys-name" {...V}>{g.sys}</span>
                                        <span className="bom-sys-cnt" {...V}>{g.items.length} 行</span>
                                        <span className="bom-sys-bar" aria-hidden="true" {...V}>
                                            <i style={{ width: Math.max(2, Math.min(100, g.pct)) + "%" }} {...V} />
                                        </span>
                                        <span className="bom-sys-amt" {...V}>{money(g.total)}</span>
                                        <span className="bom-sys-pct" {...V}>{g.pct.toFixed(1)}%</span>
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}

                    {/* ── 异常 / 报错（保留：引擎只说"这行没算成"，不给定位）── */}
                    {anomalies.length ? (
                        <div className="bom-alerts" {...V}>
                            <div className="bom-alerts-head" {...V}>{"价格异常 " + anomalies.length + " 项"}</div>
                            {anomalies.slice(0, 6).map((a, i) => (
                                <div key={i} className={"bom-alert sev-" + a.severity} {...V}>
                                    <span {...V}>{a.category + " / " + a.name}</span>
                                    <em {...V}>{a.message}</em>
                                    <b {...V}>{"区间 " + a.priceRange}</b>
                                </div>
                            ))}
                        </div>
                    ) : null}
                    {errorTargets.length ? (
                        <div className="bom-alerts" {...V}>
                            <div className="bom-alerts-head" {...V}>{"未算成的行 " + errorTargets.length + " 条"}</div>
                            {errorTargets.slice(0, 6).map((t, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    className="bom-alert sev-high"
                                    disabled={!t.row}
                                    title={t.row ? "点击高亮上游对应行" : "引擎给的行号对不上，无法定位"}
                                    onClick={() => {
                                        if (t.row) doc.highlightRid?.(t.row.rid);
                                    }}
                                    {...V}
                                >
                                    <span {...V}>{"第 " + t.error.rowIndex + " 行"}</span>
                                    <em {...V}>{t.error.type + "：" + t.error.message}</em>
                                    <b {...V}>{t.row ? "定位" : "对不上"}</b>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>
            }
            note={bom ? "总计 " + money(grouping.grand) + " · " + grouping.groups.length + " 个系统 · " + grouping.rowCount + " 条明细" : "点「核算」出结果；金额随上游与方案变化"}
            footerActions={
                <span className="contour-footer-actions" {...V}>
                    <button
                        type="button"
                        className="generation-card-run generation-card-graph-run"
                        disabled={!editable || busy || !rows.length}
                        title={blockedReason || "用方案 " + scheme + " 重新核算（" + rows.length + " 行）"}
                        onClick={() => void run()}
                        {...V}
                    >
                        <span dangerouslySetInnerHTML={{ __html: QUICK_MENU_ICONS.TABLE }} {...V} />
                        <b {...V}>{busy ? "核算中…" : "核算"}</b>
                    </button>
                </span>
            }
        />

        {full ? <BomFullscreen groups={visibleGroups} collapsed={collapsed} onToggleCollapse={toggleCollapse} filtered={!!filterSys} onClearFilter={() => setFilterSys(null)} onClose={() => setFull(false)} /> : null}
        </>
    );
}

/* ══════════ 全屏：1:1 照 ResultPage 的分组明细表 ══════════ */
function BomFullscreen({
    groups,
    collapsed,
    onToggleCollapse,
    filtered,
    onClearFilter,
    onClose,
}: {
    groups: BomSystemGroup[];
    collapsed: ReadonlySet<string>;
    onToggleCollapse: (sys: string) => void;
    filtered: boolean;
    onClearFilter: () => void;
    onClose: () => void;
}) {
    /* Escape 关闭（照 TableFullscreenPanel.tsx:47-49）*/
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const grand = groups.reduce((s, g) => s + g.total, 0);
    const hit = groups.reduce((s, g) => s + g.items.length, 0);

    return (
        <div className="table-fullscreen" role="dialog" aria-modal="true" aria-label="BOM 预览" onClick={onClose} {...V}>
            <div className="table-fullscreen-panel bom-full" onClick={(e) => e.stopPropagation()} {...V}>
                <div className="table-fullscreen-toolbar" {...V}>
                    <b {...V}>BOM 预览</b>
                    <span className="bom-full-meta" {...V}>{"总计 " + money(grand) + " · " + groups.length + " 个系统 · " + hit + " 条"}</span>
                    {filtered ? (
                        <button type="button" className="biz-panel-btn" onClick={onClearFilter} {...V}>清除筛选</button>
                    ) : null}
                    <button type="button" className="biz-panel-btn" onClick={onClose} {...V}>关闭</button>
                </div>
                <div className="table-fullscreen-scroll" {...V}>
                    {groups.length === 0 ? (
                        <div className="bom-note" {...V}>{filtered ? "没有匹配的明细 —— 清除筛选后重试" : "还没有核算结果"}</div>
                    ) : (
                        <table className="bom-ftable" {...V}>
                            <colgroup {...V}>
                                {BOM_HEADERS.map((h) => (
                                    <col key={h.en} style={{ width: h.w }} {...V} />
                                ))}
                            </colgroup>
                            <thead {...V}>
                                <tr {...V}>
                                    {BOM_HEADERS.map((h) => (
                                        <th key={h.en} {...V}>
                                            <span className="th-cn" {...V}>{h.cn}</span>
                                            <span className="th-en" {...V}>{h.en}</span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody {...V}>
                                {groups.map((g) => {
                                    const isCollapsed = collapsed.has(g.sys);
                                    return (
                                        <Fragment key={g.sys}>
                                            {!isCollapsed
                                                ? g.items.map((it: BomGroupItem, i: number) => (
                                                      <tr key={it.__seq} className={i % 2 === 1 ? "alt" : ""} {...V}>
                                                          <td {...V}>{it.__seq}</td>
                                                          <td {...V}>{it.process}</td>
                                                          <td {...V}>{it.category}</td>
                                                          <td {...V}>{it.name}</td>
                                                          <td title={it.desc} {...V}>{it.desc}</td>
                                                          <td {...V}>{it.unit}</td>
                                                          <td className="num" {...V}>{num(it.quantity)}</td>
                                                          <td className="num" {...V}>{num(it.price)}</td>
                                                          <td className="num" {...V}>{num(it.amount)}</td>
                                                          <td {...V} />
                                                      </tr>
                                                  ))
                                                : null}
                                            {/* 小计行 = 折叠开关（role=button + aria-expanded + 键盘可操作，照 ResultPage.jsx:322-330）*/}
                                            <tr
                                                className="rp-group-sub"
                                                role="button"
                                                tabIndex={0}
                                                aria-expanded={!isCollapsed}
                                                title={isCollapsed ? "展开 " + g.sys + "（" + g.items.length + " 行）" : "收起 " + g.sys}
                                                onClick={() => onToggleCollapse(g.sys)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter" || e.key === " ") {
                                                        e.preventDefault();
                                                        onToggleCollapse(g.sys);
                                                    }
                                                }}
                                                {...V}
                                            >
                                                <td colSpan={4} className="sub-lb" {...V}>
                                                    <span className="rp-caret" aria-hidden="true" {...V}>{isCollapsed ? "▸" : "▾"}</span>
                                                    <span className="cn" {...V}>{g.sys}</span>
                                                    <br {...V} />
                                                    <span className="en" {...V}>{g.items.length + " 行"}</span>
                                                </td>
                                                <td colSpan={2} {...V} />
                                                <td className="sub-lb" {...V}>
                                                    <span className="cn" {...V}>总计</span>
                                                    <br {...V} />
                                                    <span className="en" {...V}>Total</span>
                                                </td>
                                                <td className="num sub-val" {...V}>{num(g.total)}</td>
                                                <td className="num sub-pct" {...V}>{g.pct.toFixed(1) + "%"}</td>
                                            </tr>
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}

/** 空结果时的默认业务数据（不猜金额，只记选择）*/
function emptyBom(scheme: CostingScheme) {
    return { scheme, at: 0, sourceCount: 0, items: [], anomalies: [], errors: [], stats: [] };
}

/** 金额：≥100 留 2 位，其余 4 位（与产品库预览口径一致）*/
function money(n: number): string {
    const v = Number(n) || 0;
    return v >= 100 ? v.toFixed(2) : v.toFixed(4);
}
/** 表格内数值：0 显示破折号（源项目 fmtNum 也做空值处理）*/
function num(n: number): string {
    const v = Number(n) || 0;
    return v === 0 ? "—" : String(Math.round(v * 10000) / 10000);
}
