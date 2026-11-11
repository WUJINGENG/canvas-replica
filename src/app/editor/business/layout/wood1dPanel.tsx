/**
 * layout/wood1dPanel.tsx —— 排版卡「一维排版」设置区
 *
 * ★ 2026-11-11 用户定稿（推翻上一版的"写回按钮"）：
 *   排版卡**不放写回按钮、不放写回结果**。它只管两件事：
 *     ① 参数（套数 / 刀口 / 智能套数）
 *     ② 排出来的**用量**（每组几根、怎么切）
 *   利用率由 nestingProducer 自动算好连线给变换；
 *   要不要用、改成多少，**在变换卡上手动决定**（胶囊本来就能删/改）。
 *
 *   为什么不在这里给利用率数字：给了就会想点，点了就是又把手动写回搬回排版卡。
 *   排版卡显示的是"用掉几根料"（排版的本职），不是"利用率"（那是下游的事）。
 *
 * 参数存 business.layout.wood（useWood1D 读写）：
 *   卡片上面（本组件）、下面（排版图）、下游（producer）读同一份，
 *   改一处三处同步 —— 各自 useState 会算出三套结果。
 *
 * 这里**不做**：不读上游行、不跑算法（都在 useWood1D，唯一一次计算）。
 */
import { V } from "@/shared/scopes";
import type { Wood1DState } from "./useWood1D";

type Props = {
    wood: Wood1DState;
    /** 点「智能套数」：扫 1~50 套找省料拐点，回填套数 */
    onSmartSets?: () => void;
};

export function Wood1DPanel({ wood, onSmartSets }: Props) {
    const { plan, sets, setSets, kerfMm, setKerfMm, editable, hasWood } = wood;

    /* ── 空态：上游没有木方行 ── */
    if (!hasWood) {
        return (
            <div className="wood1d-empty" {...V}>
                上游用料表里没有「木方」行 —— 一维排版只处理木方（整根料切成多段）。
                <br />
                板材 / 布 / 皮请切回「二维排版」标签。
            </div>
        );
    }

    const groups = plan?.groups ?? [];
    const issues = plan?.issues ?? [];

    return (
        <div className="wood1d-panel" {...V}>
            {/* ══ 参数：套数 + 刀口 + 智能套数 ══ */}
            <div className="wood1d-params" {...V}>
                <label className="wood1d-field" {...V}>
                    <span {...V}>套数</span>
                    <input
                        type="number"
                        min={1}
                        value={sets}
                        disabled={!editable}
                        onChange={(e) => setSets(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        onPointerDown={(ev) => ev.stopPropagation()}
                        {...V}
                    />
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
                        onPointerDown={(ev) => ev.stopPropagation()}
                        {...V}
                    />
                    <small {...V}>mm</small>
                </label>
                {/*
                  智能套数：扫 1~50 套找"再往上做也省不出 0.5% 以内"的拐点（源码 findFlattenSets）。
                  只在点的时候扫 —— 每改一次刀口就白扫 50 次太浪费（源码 plan.worker.js:29 同理由）。
                */}
                <button
                    type="button"
                    className="wood1d-smart"
                    disabled={!editable}
                    title="扫描 1~50 套，找「再往上做也省不了多少料」的拐点套数"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onSmartSets?.()}
                    {...V}
                >
                    智能套数
                </button>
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

            {/* ══ 每组：用量（几根）+ 切割节奏。利用率不在这显示 ══ */}
            {groups.length === 0 ? (
                <div className="wood1d-empty" {...V}>
                    没有可排的木方零件（检查「尺寸」有没有写长度、「数量」是否大于 0）。
                </div>
            ) : (
                <div className="wood1d-results" {...V}>
                    {groups.map((g) => (
                        <div className="wood1d-group" key={g.key}>
                            <div className="wood1d-head" {...V}>
                                <b {...V}>{g.name}</b>
                                <span className="wood1d-meta" {...V}>
                                    {g.wMm > 0 && g.hMm > 0 ? `${g.wMm}×${g.hMm}mm · ` : "截面缺 · "}
                                    {g.count} 根 / {plan?.sets ?? 1} 套 · 每根 {Math.round(g.stockMm / 10)}cm
                                </span>
                            </div>
                            {/* 逐根切割（超过 3 根折叠，完整方案看下方排版图）*/}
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
                                        …还有 {g.stocks.length - 3} 根（完整方案见下方排版图）
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
