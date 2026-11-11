/**
 * layout/wood1dPanel.tsx —— 排版卡「一维排版」设置区（卡片上半部分）
 *
 * ══════════ 与二维对称（用户 2026-11-11 要求）══════════
 *   上面（本组件）：操作设置区 —— 套数、刀口、逐规格明细、写回利用率
 *   下面（wood1dStage）：排版图 —— 每根料条的切割方案
 *   两处都只消费 useWood1D 算出的**同一份** plan（参数改动两边同时变）。
 *
 * ══════════ 这里不做什么 ══════════
 *   · 不读上游行、不跑算法 —— 那是 useWood1D 的事（唯一一次计算）
 *   · 不做校验（util<=0 / >=1）—— 那是 utilWrite.writeUtil 的事
 *   · 不存写回状态 —— 读 business.layout.utilWritten（登记是唯一真相）
 *
 * ══════════ 反写为什么手动 ══════════
 *   排出来的利用率只是**建议值**（套数/刀口/余料策略一变它就变）。
 *   用户点「写回」才登记，登记后才进变换 —— 每次变化都过用户的手。
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "../../nodes/nodeModel";
import { writtenUtilOf } from "./utilWrite";
import { DEFAULT_KERF_MM } from "./wood1d";
import type { Wood1DState } from "./useWood1D";

/** 写回回调的参数（由卡片转成 utilWrite.writeUtil 调用）*/
export type WoodWriteBackItem = { category: string; name: string; util: number };

type Props = {
    node: NodeModel;
    wood: Wood1DState;
    /** 用户点「写回利用率」*/
    onWriteBack?: (item: WoodWriteBackItem) => void;
    /** 用户点「撤销写回」*/
    onRevoke?: (category: string, name: string) => void;
};

const pct = (u: number) => `${(u * 100).toFixed(2)}%`;

export function Wood1DPanel({ node, wood, onWriteBack, onRevoke }: Props) {
    const { plan, sets, setSets, kerfMm, setKerfMm, editable } = wood;

    /* ── 空态：上游没有木方行 ── */
    if (!wood.hasWood) {
        return (
            <div className="wood1d-empty" {...V}>
                上游用料表里没有「木方」行 —— 一维排版只处理木方（整根料切成多段）。
                <br />
                二维排版（板材/布/皮）请切回「二维排版」标签。
            </div>
        );
    }

    const groups = plan?.groups ?? [];
    const issues = plan?.issues ?? [];

    return (
        <div className="wood1d-panel" {...V}>
            {/* ══ 参数：套数 + 刀口 ══ */}
            <div className="wood1d-params" {...V}>
                <label className="wood1d-field" {...V}>
                    <span {...V}>套数</span>
                    <input
                        type="number"
                        min={1}
                        value={sets === "" ? (plan?.sets ?? 1) : sets}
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
                    <small {...V}>mm（默认 {DEFAULT_KERF_MM}）</small>
                </label>
            </div>

            {/* ══ 异常提示（截面缺失 / 原料长兜底）══ */}
            {issues.length ? (
                <div className="wood1d-issues" {...V}>
                    {issues.map((it, i) => (
                        <div key={`${it.key}-${i}`} className="wood1d-issue" {...V}>
                            {it.reason}
                        </div>
                    ))}
                </div>
            ) : null}

            {/* ══ 逐规格明细 + 写回按钮 ══ */}
            {groups.length === 0 ? (
                <div className="wood1d-empty" {...V}>
                    没有可排的木方零件（检查「尺寸」有没有写长度、「数量」是否大于 0）。
                </div>
            ) : (
                <div className="wood1d-results" {...V}>
                    {groups.map((g) => {
                        /*
                         * 写回状态读**节点登记**（不存组件本地 state）：
                         *   本地 state 刷新即丢，撤销/断线清空后按钮还会亮着。
                         */
                        const entry = writtenUtilOf(node, "木方", g.name);
                        const stale = !!entry && Math.abs(entry.util - g.utilization) > 1e-9;
                        return (
                            <div className="wood1d-group" key={g.key}>
                                <div className="wood1d-head" {...V}>
                                    <b {...V}>{g.name}</b>
                                    <span className="wood1d-meta" {...V}>
                                        {g.wMm > 0 && g.hMm > 0 ? `${g.wMm}×${g.hMm}mm · ` : "截面缺 · "}
                                        {g.count} 根 · 每根 {Math.round(g.stockMm / 10)}cm · 利用率{" "}
                                        <em {...V}>{pct(g.utilization)}</em>
                                    </span>
                                    {entry ? (
                                        <span className={`wood1d-written${stale ? " stale" : ""}`} {...V}>
                                            已写回 {pct(entry.util)}
                                            {stale ? "（与新结果不一致）" : ""}
                                        </span>
                                    ) : null}
                                    <button
                                        type="button"
                                        className={`wood1d-writeback${entry ? " done" : ""}`}
                                        title={
                                            entry
                                                ? stale
                                                    ? `用当前 ${pct(g.utilization)} 更新这条写回`
                                                    : "重新登记这条写回"
                                                : `把「${g.name}」的利用率 ${pct(g.utilization)} 交给变换`
                                        }
                                        disabled={!editable}
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={() =>
                                            onWriteBack?.({ category: "木方", name: g.name, util: g.utilization })
                                        }
                                        {...V}
                                    >
                                        {entry ? (stale ? "更新写回" : "重新写回") : "写回利用率"}
                                    </button>
                                    {entry ? (
                                        <button
                                            type="button"
                                            className="wood1d-revoke"
                                            title={`撤销「${g.name}」的写回（变换那边的对应操作会消失）`}
                                            disabled={!editable}
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={() => onRevoke?.("木方", g.name)}
                                            {...V}
                                        >
                                            撤销
                                        </button>
                                    ) : null}
                                </div>
                                {/* 一行摘要：切割方案在**下方画布**看，这里只给根数节奏 */}
                                <div className="wood1d-cuts" {...V}>
                                    {g.stocks.slice(0, 3).map((s, si) => (
                                        <div className="wood1d-cut" key={si} {...V}>
                                            <span className="wood1d-cut-idx" {...V}>
                                                #{si + 1}
                                            </span>
                                            {s.cuts.map((c, ci) => (
                                                <span className="wood1d-seg" key={ci} {...V}>
                                                    {Math.round(c.lenMm / 10)}
                                                </span>
                                            ))}
                                            <span className="wood1d-cut-free" {...V}>
                                                余 {Math.round(s.wasteMm / 10)}cm
                                            </span>
                                        </div>
                                    ))}
                                    {g.stocks.length > 3 ? (
                                        <div className="wood1d-more" {...V}>
                                            …还有 {g.stocks.length - 3} 根（下方画布可看全部）
                                        </div>
                                    ) : null}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
