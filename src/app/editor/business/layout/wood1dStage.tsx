/**
 * layout/wood1dStage.tsx —— 一维排版画布（木方切割图）
 *
 * ══════════ 位置与二维一致（用户 2026-11-11 要求）══════════
 *   「上卡片式操作设置区，下卡片需要展示排版图」——
 *   二维的下方画布是 LayoutStage（排样图），一维的下方画布就是这个组件，
 *   两者都挂在同一个 DropPanel 外壳里（选中卡片才出现、可放大）。
 *
 * ══════════ 画什么 ══════════
 *   每个原料规格一块（对应 OneDPlan.groups）；
 *   组内**每根原料一条横条**，按切割段依次分块，末端余料画灰色虚线块。
 *   同一长度（cuts[].name）用同一颜色 → 一眼看出"这个长度用了多少段、跨了几根料"。
 *
 * ══════════ 为什么不用 LayoutStage ══════════
 *   LayoutStage 画的是二维排样：placements 里每件有 x/y/角度/轮廓多边形，
 *   还要画板框、容器轮廓、重叠红区。一维没有这些 —— 只有"一根料条上依次排开的几段长度"。
 *   硬套会把二维的画布逻辑塞进一维语义（多出一堆用不到的分支）。
 *
 * ══════════ 坐标口径 ══════════
 *   全部用 mm（与画布世界坐标一致，buildOneDPlan 已把 cm 转成 mm）。
 *   viewBox 直接按 mm 建，缩放交给浏览器；文字字号也用 mm 数值，跟着一起缩放，
 *   不会出现"料条缩了但字还是那么大"的错位。
 */
import { useMemo } from "react";
import { V } from "@/shared/scopes";
import type { OneDPlan, OneDGroup } from "./wood1d";

/** 条高（mm，视觉厚度；真实截面几厘米，按比例画会细成一条线，所以固定高度）*/
const BAR_H = 14;
/** 每根占的行高（mm）= 条高 + 间距 */
const ROW_H = 22;
/** 左右内边距（mm）*/
const PAD_X = 8;
/** 上下内边距（mm）*/
const PAD_Y = 6;
/** 段内文字字号（mm）*/
const FONT = 7;

/**
 * 段颜色：按「长度身份」（cuts[].name = 长度 cm 字符串）取色。
 * 同一长度必然同色（跨料条也一致），这是源码 layout.js:326-328 的口径：
 *   "cuts 的 name 用长度(cm)当身份，画布按它取色 → 同一零件跨料条同色"。
 * 用固定色板而不是随机：颜色要可复现（同一份数据每次画出来必须一样）。
 */
const PALETTE = [
    "var(--accent)",
    "var(--warn)",
    "#3aa675",
    "#8b7cf6",
    "#d97a45",
];

function colorOf(name: string): string {
    let h = 0;
    for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
}

/** 一根料条（一行）*/
function StockRow(props: { group: OneDGroup; index: number; y: number; scaleMm: number }) {
    const { group, index, y, scaleMm } = props;
    const stock = group.stocks[index];
    if (!stock) return null;

    /* 逐段累加 x 坐标（mm）*/
    let cursor = PAD_X;
    const segs = stock.cuts.map((cut, i) => {
        const x = cursor;
        cursor += cut.lenMm;
        return { x, w: cut.lenMm, cut, i };
    });
    const wasteX = cursor;
    const wasteW = Math.max(0, scaleMm - PAD_X - cursor + PAD_X);

    return (
        <g>
            {/* 料条底（整根原料长度）*/}
            <rect
                x={PAD_X}
                y={y}
                width={Math.max(0, scaleMm - PAD_X * 2)}
                height={BAR_H}
                rx={1.5}
                className="wood1d-bar-bg"
            />
            {/* 切割段 */}
            {segs.map((s) => (
                <g key={`${s.i}-${s.cut.name}`}>
                    <rect
                        x={s.x}
                        y={y}
                        width={Math.max(0, s.w - 0.6)}
                        height={BAR_H}
                        rx={1.2}
                        fill={colorOf(s.cut.name)}
                        className="wood1d-bar-seg"
                    />
                    {/* 段内文字：长度（cm）。段太窄就不写，避免文字压成黑块 */}
                    {s.w > 26 ? (
                        <text
                            x={s.x + s.w / 2}
                            y={y + BAR_H / 2}
                            fontSize={FONT}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className="wood1d-bar-text"
                        >
                            {Math.round(s.cut.lenMm / 10)}
                        </text>
                    ) : null}
                </g>
            ))}
            {/* 余料 */}
            {wasteW > 4 ? (
                <g>
                    <rect
                        x={wasteX}
                        y={y}
                        width={wasteW - 0.6}
                        height={BAR_H}
                        rx={1.2}
                        className="wood1d-bar-waste"
                    />
                    {wasteW > 30 ? (
                        <text
                            x={wasteX + wasteW / 2}
                            y={y + BAR_H / 2}
                            fontSize={FONT - 0.5}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className="wood1d-bar-waste-text"
                        >
                            {Math.round(stock.wasteMm / 10)}
                        </text>
                    ) : null}
                </g>
            ) : null}
        </g>
    );
}

/** 一个原料规格一块 */
function GroupBlock(props: { group: OneDGroup }) {
    const { group } = props;
    /* 每根的横向尺度统一取原料长（同组内一样长），留出内边距 */
    const scaleMm = group.stockMm + PAD_X * 2;
    const rows = group.stocks.length;
    const height = rows * ROW_H + PAD_Y * 2;

    return (
        <section className="wood1d-stage-group" {...V}>
            <header className="wood1d-stage-head" {...V}>
                <b {...V}>{group.name}</b>
                <span className="wood1d-stage-meta" {...V}>
                    {group.wMm > 0 && group.hMm > 0 ? `${group.wMm}×${group.hMm}mm · ` : "截面缺 · "}
                    {group.count} 根 · 每根 {Math.round(group.stockMm / 10)}cm ·{" "}
                    <em {...V}>{(group.utilization * 100).toFixed(2)}%</em>
                </span>
            </header>
            {/* 宽度由 viewBox 管，这里只给高度；preserveAspectRatio=meet 保证比例不变形 */}
            <svg
                className="wood1d-stage-svg"
                viewBox={`0 0 ${scaleMm} ${height}`}
                preserveAspectRatio="xMinYMin meet"
                role="img"
                aria-label={`${group.name} 切割方案`}
                {...V}
            >
                {Array.from({ length: rows }, (_, i) => (
                    <StockRow key={i} group={group} index={i} y={PAD_Y + i * ROW_H} scaleMm={scaleMm} />
                ))}
            </svg>
        </section>
    );
}

/**
 * 一维排版画布。
 *
 * @param plan       buildOneDPlan 的产物（mm）
 * @param emptyText  没有可排的木方时的提示
 */
export function Wood1DStage({ plan, emptyText }: { plan: OneDPlan | null; emptyText?: string }) {
    const groups = plan?.groups ?? [];
    const totalStocks = useMemo(() => groups.reduce((n, g) => n + g.count, 0), [groups]);

    if (!groups.length) {
        return (
            <div className="wood1d-stage-empty" {...V}>
                {emptyText ?? "没有可排的木方 · 上游用料表里要有一行「类别 = 木方」"}
            </div>
        );
    }

    return (
        <div className="wood1d-stage" {...V}>
            <div className="wood1d-stage-summary" {...V}>
                {plan?.sets ? `${plan.sets} 套 · ` : ""}
                {groups.length} 种规格 · 共 {totalStocks} 根
                {plan?.sectionMissingCount ? ` · ⚠ ${plan.sectionMissingCount} 种截面解析不出` : ""}
            </div>
            {groups.map((g) => (
                <GroupBlock key={g.key} group={g} />
            ))}
        </div>
    );
}
