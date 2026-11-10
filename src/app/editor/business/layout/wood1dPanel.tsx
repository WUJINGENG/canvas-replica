/**
 * layout/wood1dPanel.tsx —— 排版卡里的「一维排版」面板（木方）
 *
 * ══════════ 用户口径（2026-11-11）══════════
 *   ① 一维排版接进来，和源项目一样，在排版节点上增加「一维排版」按钮
 *   ② 等量替换算法（不重写）：算法来自 layout/wood1d.ts（移植自源码 layout.js）
 *   ③ 反写利用率**全部由用户手动控制**
 *
 * ══════════ 数据从哪来 ══════════
 *   用料表 12 列（不是核算表）。取列等价替换见 wood1d.ts 文件头。
 *   → 排版卡本来就接了 rows（核对表/用料表），不需要额外数据源。
 *
 * ══════════ 结果怎么用 ══════════
 *   · 显示：每个原料规格 → 根数 + 切割方案 + 利用率
 *   · 反写：用户勾选要写回的规格，点「写回利用率」→ 产出 layoutUtil 源
 *     写回的量 = layoutQtyPerSet（按条 → 根数/套；按立方 → 体积/套）
 *
 * ══════════ 为什么反写要手动 ══════════
 *   排出来的利用率是**建议值**：用户可能还要参考实际库存、余料、工艺。
 *   自动改掉用料表等于替用户做决定（而且改名/改量后很难追溯）。
 *   手动 = 用户看清数字再点，写回才发生；不点就永远只是"建议"。
 */
import { useMemo, useState } from "react";
import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import { sourcesOfNode } from "../flow/queries";
import { COL } from "../reviewRows";
import { writtenUtilOf } from "./utilWrite";
import {
    prepareWoodLayout,
    layoutWood,
    layoutQtyPerSet,
    DEFAULT_KERF_MM,
    type WoodGroupResult,
} from "./wood1d";

/** 有没有木方行（决定这个标签页要不要提示"没有木方数据"）*/
function hasWoodRows(rows: readonly string[][]): boolean {
    for (let i = 0; i < rows.length; i += 1) {
        if (String(rows[i]?.[COL.category] ?? "").trim() === "木方") return true;
    }
    return false;
}

/** 写回回调（由卡片传入）：把某个木方规格的排版用量交给变换 */
export type WoodWriteBackItem = { category: string; name: string; util: number; qtyPerSet: number };

type Wood1DPanelProps = NodeBodyProps & {
    /** 用户点「写回利用率」时回调；不传就只显示不写 */
    onWriteBack?: (item: WoodWriteBackItem) => void;
    /** 用户点「撤销写回」时回调（类别 + 规格名）；不传就不显示撤销键 */
    onRevoke?: (category: string, name: string) => void;
};

export function Wood1DPanel({ node, onWriteBack, onRevoke }: Wood1DPanelProps) {
    const doc = useBodyDoc();
    const editable = doc.editable(node.id);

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

    /** 上游行（与二维排版同一套读法）*/
    const rows = useMemo<string[][]>(() => {
        const sources = sourcesOfNode(doc.allNodes(), conns, node.id);
        const first = sources.find((s) => s.sourceKind === "rows");
        if (!first) return [];
        return sources
            .filter((s) => s.sourceKind === "rows" && s.fromNodeId === first.fromNodeId)
            .map((s) => {
                const payload = s.payload as { c?: string[] };
                return (payload.c ?? []).slice();
            });
    }, [doc, conns, node.id]);

    /* 套数：默认用拐点建议值，用户可改 */
    const [sets, setSets] = useState<number | "">("");
    const [kerfMm, setKerfMm] = useState(String(DEFAULT_KERF_MM));

    const hasWood = useMemo(() => hasWoodRows(rows), [rows]);

    /** 分组 + 拐点（只在行变化时算）*/
    const prepared = useMemo(() => {
        if (!hasWood) return null;
        return prepareWoodLayout(rows, Number(kerfMm) || DEFAULT_KERF_MM);
    }, [rows, hasWood, kerfMm]);

    /** 实际套数（用户填了就用用户的）*/
    const effectiveSets = sets === "" ? (prepared?.autoSets ?? 1) : Math.max(1, Math.round(Number(sets) || 1));

    /** 排出来的结果 */
    const results = useMemo<WoodGroupResult[]>(() => {
        if (!prepared?.groups.length) return [];
        return layoutWood(prepared.groups, effectiveSets, Number(kerfMm) || DEFAULT_KERF_MM);
    }, [prepared, effectiveSets, kerfMm]);

    /* ── 空态 ── */
    if (!hasWood) {
        return (
            <div className="wood1d-empty" {...V}>
                上游用料表里没有「木方」行 —— 一维排版只处理木方（整根料切成多段）。
                <br />
                二维排版（板材/布/皮）请切回「二维」标签。
            </div>
        );
    }

    const issues = prepared?.issues ?? [];

    return (
        <div className="wood1d-panel" {...V}>
            {/* ══ 参数：套数 + 刀口 ══ */}
            <div className="wood1d-params" {...V}>
                <label className="wood1d-field" {...V}>
                    <span {...V}>套数</span>
                    <input
                        type="number"
                        min={1}
                        value={sets === "" ? effectiveSets : sets}
                        disabled={!editable}
                        onChange={(e) => setSets(e.target.value === "" ? "" : Number(e.target.value))}
                        onPointerDown={(e) => e.stopPropagation()}
                        {...V}
                    />
                    {sets === "" ? <small {...V}>拐点建议</small> : null}
                </label>
                <label className="wood1d-field" {...V}>
                    <span {...V}>刀口</span>
                    <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={kerfMm}
                        disabled={!editable}
                        onChange={(e) => setKerfMm(e.target.value)}
                        onPointerDown={(e) => e.stopPropagation()}
                        {...V}
                    />
                    <small {...V}>mm</small>
                </label>
            </div>

            {/* ══ 异常提示（截面缺失 / 原料长度兜底）══ */}
            {issues.length ? (
                <div className="wood1d-issues" {...V}>
                    {issues.map((it, i) => (
                        <div key={`${it.key}-${i}`} className="wood1d-issue" {...V}>
                            {it.reason}
                        </div>
                    ))}
                </div>
            ) : null}

            {/* ══ 结果：每个原料规格一块 ══ */}
            {results.length === 0 ? (
                <div className="wood1d-empty" {...V}>没有可排的木方零件（检查「尺寸」是否写了长度、「数量」是否大于 0）。</div>
            ) : (
                <div className="wood1d-results" {...V}>
                    {results.map((r) => {
                        const grp = prepared?.groups.find((g) => g.key === r.key);
                        const unit = "条";
                        const qtyPerSet = layoutQtyPerSet(
                            { ...r, ...(grp ? { widthMm: grp.widthMm, heightMm: grp.heightMm } : {}) },
                            effectiveSets,
                            unit,
                        );
                        /*
                         * 写回状态**读节点登记**（writtenUtilOf），不另存组件本地 state：
                         *   本地 state 刷新就丢，还会和登记不同步（撤销/断线清空后按钮还亮着）。
                         *   登记唯一真相 = business.layout.utilWritten（utilWrite.ts 读写）。
                         */
                        const specName = r.name || r.key;
                        const entry = writtenUtilOf(node, "木方", specName);
                        const stale = !!entry && Math.abs(entry.util - r.utilization) > 1e-9;
                        return (
                            <div className="wood1d-group" key={r.key}>
                                <div className="wood1d-head" {...V}>
                                    <b {...V}>{specName}</b>
                                    <span className="wood1d-meta" {...V}>
                                        {r.stockCount} 根 · 每根 {Math.round(r.stockCm)}cm · 利用率{" "}
                                        <em {...V}>{(r.utilization * 100).toFixed(2)}%</em>
                                    </span>
                                    {entry ? (
                                        <span className={`wood1d-written${stale ? " stale" : ""}`} {...V}>
                                            已写回 {(entry.util * 100).toFixed(2)}%
                                            {stale ? "（与新结果不一致）" : ""}
                                        </span>
                                    ) : null}
                                    {/* 反写：手动（用户 2026-11-11 定稿）。校验在 utilWrite.writeUtil 里，这里不判 */}
                                    <button
                                        type="button"
                                        className={`wood1d-writeback${entry ? " done" : ""}`}
                                        title={
                                            entry
                                            ? stale
                                                    ? `用当前 ${(r.utilization * 100).toFixed(2)}% 更新这条写回`
                                                    : `重新登记这条写回`
                                                : `把「${specName}」的利用率 ${(r.utilization * 100).toFixed(2)}% 交给变换`
                                        }
                                        disabled={!editable}
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={() =>
                                            onWriteBack?.({
                                                category: "木方",
                                                name: specName,
                                                util: r.utilization,
                                                qtyPerSet,
                                            })
                                        }
                                        {...V}
                                    >
                                        {entry ? (stale ? "更新写回" : "重新写回") : "写回利用率"}
                                    </button>
                                    {entry ? (
                                        <button
                                            type="button"
                                            className="wood1d-revoke"
                                            title={`撤销「${specName}」的写回（变换那边的对应操作会消失）`}
                                            disabled={!editable}
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={() => onRevoke?.("木方", specName)}
                                            {...V}
                                        >
                                            撤销
                                        </button>
                                    ) : null}
                                </div>

                                {/* 逐根切割方案（最多显示 3 根，其余折叠成"…还有 N 根"）*/}
                                <div className="wood1d-cuts" {...V}>
                                    {r.stocks.slice(0, 3).map((s, si) => (
                                        <div className="wood1d-cut" key={si} {...V}>
                                            <span className="wood1d-cut-idx" {...V}>
                                                #{si + 1}
                                            </span>
                                            {s.cuts.map((c, ci) => (
                                                <span className="wood1d-seg" key={ci} {...V}>
                                                    {Math.round(c * 10) / 10}
                                                </span>
                                            ))}
                                            <span className="wood1d-cut-free" {...V}>
                                                余 {Math.round(s.free)}cm
                                            </span>
                                        </div>
                                    ))}
                                    {r.stocks.length > 3 ? (
                                        <div className="wood1d-more" {...V}>
                                            …还有 {r.stocks.length - 3} 根
                                        </div>
                                    ) : null}
                                </div>

                                {r.oversizeCount > 0 ? (
                                    <div className="wood1d-warn" {...V}>
                                        {r.oversizeCount} 个零件比原料还长 —— 数据有误，已单独占一根（不静默丢）
                                    </div>
                                ) : null}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
