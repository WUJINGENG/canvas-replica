/**
 * layout/wood1dStage.tsx —— 一维排版画布（木方切割图）
 *
 * ══════════ 与二维共用同一套东西（用户 2026-11-11）══════════
 *   · 外壳 className = .layout-stage（同一份 CSS：底、圆角、hint 位置）
 *   · 相机 = useStageCamera（滚轮平移 / Ctrl+滚轮缩放 / 适应窗口）—— 一份实现
 *   · 顶栏 = StageToolbar（适应窗口 / − / ＋，与二维、钢笔面板共用）—— 一份实现
 *   ⚠ 上一版我为了"图别太长"改成纯 DOM 网格，顺手把适应窗口和缩放弄没了 ——
 *     那是把两件事混成一件：**图太长靠排成多列解决，不是靠砍掉相机**。
 *
 * ══════════ 为什么图不再长 ══════════
 *   料条不再按真实毫米等比画（2000mm 一根 → 一屏放不下、20 根就是几千高），
 *   而是给每根一个**固定显示宽度** BAR_W，段长按 lenMm/stockMm 比例分配这个宽度。
 *   于是横向能并排放几根，纵向按列数折行：20 根 → 4 列 5 行，高度降到 1/4。
 *   段之间的**相对比例仍然真实**（这才是切割图要表达的东西）。
 *
 * ══════════ 配色（用户指定：只用我们的蓝 + 黑白灰）══════════
 *   只用**项目已有且全局定义**的令牌，不新增变量、不自己混色：
 *     · 段 = --accent / --accent-2 / --accent-hover（三个现成的蓝）
 *     · 段上文字 = --on-accent（白，实心蓝底上永远清晰）
 *     · 未切的原料底 = --solid + --line 灰边
 *     · 余料 = --canvas-param-fill 灰底 + --line-soft 虚线 + --ink-faint 灰字
 *     · 组头 = --ink / --ink-faint
 *   ⚠ 不用 --danger / --warn：那是"错误/警示"语义，标在正常料条上会误导。
 *
 * ⚠ 画布不显示利用率：利用率是反推给变换的数，不属于排版图（用户定稿：排版只管用量）。
 */
import { V } from "@/shared/scopes";
import type { OneDPlan } from "./wood1d";
import { useStageCamera } from "./stageCamera";
import { StageToolbar, zoomHandlersFromCamera } from "../stageChrome/StageToolbar";

/* ── 画的尺度（世界单位，不是 mm：料条用固定显示宽度，见文件头）── */
/** 一根料条的显示宽度 */
const BAR_W = 430;
const BAR_H = 15;
const COL_GAP = 16;
const ROW_GAP = 8;
const HEAD_H = 24;
const GROUP_GAP = 14;
const PAD = 12;
const FONT = 7.5;

/**
 * 段色三档：**直接用项目已有的三个蓝令牌**（都在 :root + .theme-dark 全局定义，我逐个验过）。
 *   --accent        #0a84ff 主蓝
 *   --accent-2      #5e5ce6 靛蓝
 *   --accent-hover  浅色 #0077ed / 暗色 #409cff 亮蓝
 *
 * ★ 不用 color-mix 自己造深浅档：项目本来就有蓝族令牌，混出来的是"我发明的颜色"，
 *   不是项目的颜色（用户 2026-11-11：不要引入新令牌、就用我们的蓝 + 黑白灰）。
 * ★ 三档都是实心蓝，所以段上文字统一 --on-accent（白），两主题下都够对比。
 */
const SEG_FILLS = ["var(--accent)", "var(--accent-2)", "var(--accent-hover)"];

/**
 * 同一长度身份 → 同一档，跨料条一致
 * （源码 layout.js:326-328 同口径："cuts 的 name 用长度(cm)当身份，画布按它取色"）。
 */
function fillOf(name: string): string {
    let h = 0;
    for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return SEG_FILLS[h % SEG_FILLS.length];
}

/** 每行几根：按该组根数自适应（1~4 列），根少不硬撑、根多不无限长 */
function colsFor(count: number): number {
    return Math.max(1, Math.min(4, Math.ceil(Math.sqrt(count))));
}

type Cell = { x: number; y: number; cuts: { lenMm: number; name: string }[]; wasteMm: number; stockMm: number };

/** 把一根根料条摆进网格，返回每根的位置 */
function placeStocks(stocks: OneDPlan["groups"][number]["stocks"], stockMm: number, top: number): { cells: Cell[]; height: number } {
    const cols = colsFor(stocks.length);
    const cells: Cell[] = [];
    stocks.forEach((s, i) => {
        const row = Math.floor(i / cols);
        const col = i % cols;
        cells.push({
            x: PAD + col * (BAR_W + COL_GAP),
            y: top + HEAD_H + row * (BAR_H + ROW_GAP),
            cuts: s.cuts,
            wasteMm: s.wasteMm,
            stockMm,
        });
    });
    const rows = Math.ceil(stocks.length / cols);
    return { cells, height: HEAD_H + rows * (BAR_H + ROW_GAP) };
}

export function Wood1DStage({ plan, emptyText }: { plan: OneDPlan | null; emptyText?: string }) {
    const groups = plan?.groups ?? [];
    const totalStocks = groups.reduce((n, g) => n + g.count, 0);

    /* ── 版面一次算清：每组高度累加，宽度取最宽那组 ── */
    const layout = (() => {
        let y = PAD;
        const blocks = groups.map((g) => {
            const placed = placeStocks(g.stocks, g.stockMm, y);
            const top = y;
            y += placed.height + GROUP_GAP;
            return { group: g, top, cells: placed.cells, height: placed.height };
        });
        const widest = groups.reduce((n, g) => {
            const cols = colsFor(g.stocks.length);
            return Math.max(n, PAD * 2 + cols * BAR_W + (cols - 1) * COL_GAP);
        }, BAR_W + PAD * 2);
        return { blocks, w: widest, h: Math.max(y, 140) };
    })();

    const { svgRef, camera, zoomAt, fitView } = useStageCamera(
        { x: 0, y: 0, w: layout.w, h: layout.h },
        /* 复位只认结果身份（规格/根数/套数/刀口变了才回全景）。
           挂 vp 数值会"一动就跳回原位"—— 二维踩过这个坑，见 stageCamera 文件头。*/
        `${groups.length}|${totalStocks}|${plan?.sets ?? 0}|${plan?.kerfMm ?? 0}`,
    );

    const woodHint = !groups.length
        ? (emptyText ?? "没有可排的木方 · 上游用料表要有一行「类别 = 木方」")
        : `${plan?.sets ?? 1} 套 · ${groups.length} 种规格 · 共 ${totalStocks} 根${plan?.sectionMissingCount ? ` · ⚠ ${plan.sectionMissingCount} 种截面解析不出` : ""}`;
    const woodBar = {
        title: "木方",
        shortcuts: "滚轮平移 · Ctrl 或 ⌘ 加滚轮缩放 · 适应窗口铺满",
        zoom: zoomHandlersFromCamera(camera, zoomAt, fitView),
        hint: woodHint,
    } as const;

    if (!groups.length) {
        /* 空态与二维共用同一个类，底栏仍走 StageToolbar */
        return (
            <div className="layout-stage" {...V}>
                <StageToolbar {...woodBar}>
                    <div className="layout-canvas-empty" {...V}>
                        {emptyText ?? "没有可排的木方 · 上游用料表要有一行「类别 = 木方」"}
                    </div>
                </StageToolbar>
            </div>
        );
    }

    return (
        <div className="layout-stage wood1d-stage" {...V}>
            <StageToolbar
                title={woodBar.title}
                hint={woodBar.hint}
                shortcuts={woodBar.shortcuts}
                zoom={woodBar.zoom}
            >
            <svg
                ref={svgRef}
                className="layout-stage-svg"
                viewBox={`${camera.x} ${camera.y} ${camera.w} ${camera.h}`}
                preserveAspectRatio="xMidYMid meet"
                style={{ touchAction: "none" }}
                role="img"
                aria-label="一维切割方案"
                {...V}
            >
                {layout.blocks.map(({ group: g, top, cells }) => (
                    <g key={g.key}>
                        {/* 组头：规格 + 用量（不写利用率）*/}
                        <text x={PAD} y={top + 9} fontSize={FONT + 1.5} className="wood1d-svg-head">
                            {g.name}
                        </text>
                        <text x={PAD} y={top + 19} fontSize={FONT - 1} className="wood1d-svg-meta">
                            {g.wMm > 0 && g.hMm > 0 ? `${g.wMm}×${g.hMm}mm · ` : "截面缺 · "}
                            {g.count} 根 · 每根 {Math.round(g.stockMm / 10)}cm
                        </text>

                        {cells.map((c, i) => {
                            /* 段宽 = 该段占原料长的比例 × 显示宽度（相对比例真实）*/
                            const usable = BAR_W;
                            let cursor = c.x;
                            return (
                                <g key={`${g.key}-${i}`}>
                                    <rect x={c.x} y={c.y} width={usable} height={BAR_H} rx={1.5} className="wood1d-bar-bg" />
                                    {c.cuts.map((cut, ci) => {
                                        const w = (cut.lenMm / Math.max(1, c.stockMm)) * usable;
                                        const x = cursor;
                                        cursor += w;
                                        return (
                                            <g key={`${ci}-${cut.name}`}>
                                                <rect x={x} y={c.y} width={Math.max(0, w - 0.8)} height={BAR_H} rx={1.2} fill={fillOf(cut.name)} />
                                                {/* 段够宽才写字，免得挤成一团 */}
                                                {w > 34 ? (
                                                    <text
                                                        x={x + w / 2}
                                                        y={c.y + BAR_H / 2}
                                                        fontSize={FONT}
                                                        textAnchor="middle"
                                                        dominantBaseline="central"
                                                        className="wood1d-bar-text"
                                                    >
                                                        {Math.round(cut.lenMm / 10)}
                                                    </text>
                                                ) : null}
                                            </g>
                                        );
                                    })}
                                    {/* 余料：灰（黑白灰里的"灰"），与段明显区分 */}
                                    {c.wasteMm > 0.5 ? (
                                        <g>
                                            <rect
                                                x={cursor}
                                                y={c.y}
                                                width={Math.max(0, usable - (cursor - c.x) - 0.8)}
                                                height={BAR_H}
                                                rx={1.2}
                                                className="wood1d-waste"
                                            />
                                            {usable - (cursor - c.x) > 46 ? (
                                                <text
                                                    x={(cursor + c.x + usable) / 2}
                                                    y={c.y + BAR_H / 2}
                                                    fontSize={FONT - 1}
                                                    textAnchor="middle"
                                                    dominantBaseline="central"
                                                    className="wood1d-waste-text"
                                                >
                                                    余{Math.round(c.wasteMm / 10)}
                                                </text>
                                            ) : null}
                                        </g>
                                    ) : null}
                                </g>
                            );
                        })}
                    </g>
                ))}
            </svg>
            </StageToolbar>
        </div>
    );
}
