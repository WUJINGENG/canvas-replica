/**
 * 排版运行层 · 契约（唯一类型定义处）
 *
 * ══════════ 后端契约来源（全部亲读，非推测）══════════
 *   接口：POST /api/nesting-stream   →  NDJSON（每行一条 JSON）
 *   控制器：CostPro-Backend-V2/src/controllers/nestingStreamController.js
 *     · L65  `solver(body, evt => send({kind:'event', ...evt}))`  → **整个 body 原样交给引擎**
 *     · L66  `send({kind:'result', result})`
 *     · L69  `send({kind:'error', message})`
 *     · L59-60 `useNestfab = engine==='nestfab' && body.mode==='sheets'`
 *              ⚠ 不传 mode:'sheets' 会**静默回退 sparrow**（只打 warning）
 *   引擎入参（两个引擎同构）：
 *     sparrowNativeService.js:361-374  → parts/binWidth/binLength/spacing/edgeSpacingMm/
 *                                        rotations/timeLimitSec/mode/containers
 *     nestfabStreamService.js:85-101   → parts/binWidth/binLength/spacing/edgeSpacingMm/
 *                                        rotations/timeLimitSec/sheetStock/containers
 *   结果身份：
 *     sparrowNativeService.js:183  `idx: itemIds[Number(p.item_id)]` → 结果里是**入参下标**
 *     nestfab 结果 CSV 的 name 形如 `<name>#<copyIndex>`
 *
 * ══════════ 为什么运行态类型放这里、不放进文档 ══════════
 *   state/canvasHistory.ts:19-30 —— 撤销快照只含 {cards, connections}、栈上限 10、280ms 合并。
 *   排样中间解每秒几十条，写进文档 = 撤销栈 2 秒爆满，还会挤掉用户之前的撤销。
 *   所以中间态只存在于界面内存（NestingUiState），由 EditorStage 按 nodeId 持有
 *   （先例：BodyContext 的 recognizeState）。
 */

/* ═══════════════════ ⓪ 坐标口径 ═══════════════════ */

/**
 * 结果的坐标口径（**画布布局的唯一依据**）。
 *   'strip'  = 条带绝对坐标：x 沿整条总长，y ∈ [0, binWidth-2*edge]（要 +edge 补回）
 *   'sheets' = 每张板内局部坐标：板 i 要整体平移到 y = i*binWidth
 * 判据：结果有 mode:'sheets' 就是板材，否则条带。
 */
export type NestingMode = "strip" | "sheets";

/* ═══════════════════ ① 后端请求体 ═══════════════════ */

/** 允许旋转规则（后端 resolveOrientation 接受的形状）*/
export type NestingRotations = { kind: "continuous" } | { kind: "discrete"; degrees: number[] };

/** 一个零件种类（qty 已含生产套数倍数）*/
export type NestingPartInput = {
    /** 唯一名字 = `${rid}`（nestfab 会据此生成 `rid#copyIndex`，便于反查身份）*/
    name: string;
    /** 闭合轮廓（mm，世界坐标）*/
    points: number[][];
    /** 该种类总件数 */
    qty: number;
};

/**
 * 后端请求体（字段名**必须**与后端一致，不能改名 —— 控制器原样转发）。
 *
 * ⚠ 两条硬约束（写在这里防以后改错）：
 *   1. 边距字段是 `edgeSpacingMm`，**不是** `margin`（`margin` 只在非 stream 的 nestfabService 里出现）
 *   2. 用 nestfab 必须同时 `mode:'sheets'`，否则后端静默回退 sparrow
 */
export type NestingRequest = {
    parts: NestingPartInput[];
    binWidth: number;
    binLength: number;
    /** 件间距（mm） */
    spacing: number;
    /** 板边距（mm）—— 两个引擎都吃这个字段 */
    edgeSpacingMm: number;
    rotations: NestingRotations;
    /** 求解时间上限（秒）；后端只认 10/30/60/120/300/600，null = 自动 */
    timeLimitSec: number | null;
    /** 'sheets' = 固定板材/不规则容器；'strip' = 连续卷材 */
    mode: "sheets" | "strip";
    engine: "sparrow" | "nestfab";
    /** 备板数（仅 nestfab；后端上限 500）*/
    sheetStock?: number;
    /** 不规则容器轮廓（一张一个点串）；有它时 binWidth/binLength 被后端忽略 */
    containers?: number[][][];
};

/* ═══════════════════ ② NDJSON 事件 ═══════════════════ */

/** 中间解里的一个摆放（原始口径：item_id 是入参下标）*/
export type RawPlacedItem = {
    item_id: number;
    transformation: { rotation: number; translation: [number, number] };
};

/** 中间解（live / candidate）*/
export type RawSolution = {
    strip_width?: number;
    layout?: { placed_items?: RawPlacedItem[] };
    costproSheets?: number;
    [k: string]: unknown;
};

/** 已归一化的中间解（供画布直接画）*/
export type NestingPreview = {
    /** 第几次推进（越大越新）*/
    sequence: number;
    /**
     * 坐标口径（决定画布怎么摆）：
     *   'strip'  = 条带绝对坐标（x 沿总长，板只是按 binLength 切分线）
     *   'sheets' = 每张板内局部坐标（板 i 要整体平移到 i*板高）
     * 判据：中间解 solution 里有 layouts[] → sheets；只有单个 layout → strip
     */
    mode: NestingMode;
    /** 每件摆放（rid 已反查回来）*/
    placements: NestingPlacementOut[];
    /** 已用张数 */
    sheets: number;
    /** 条带总长（sparrow 口径，mm）*/
    stripWidth: number;
};

/** 归一化后的摆放 */
export type NestingPlacementOut = {
    rid: string;
    copyIndex: number;
    x: number;
    y: number;
    /** 角度（度）*/
    angle: number;
    /** 第几张板（0 基）*/
    bin: number;
};

/** 归一化后的最终结果 */
export type NestingOutcome = {
    engine: "sparrow" | "nestfab";
    /**
     * 坐标口径。判据（后端原文）：
     *   sheets 分支 sparrowNativeService.js:952 `mode: 'sheets'`
     *   NestFab       nestfabStreamService.js:366 `mode: 'sheets'`
     *   条带分支没有 mode 字段 → 'strip'
     */
    mode: NestingMode;
    sheets: number;
    utilization: number;
    density: number;
    stripWidth: number;
    placements: NestingPlacementOut[];
    elapsedMs: number;
    /** 未排进去的件数（>0 时提示）*/
    unplaced: number;
};

/* ═══════════════════ ③ 运行态（界面内存态）═══════════════════ */

/**
 * 排样运行态（按 nodeId 存，由 EditorStage 持有）。
 *
 * 生命周期：点「开始」→ running → 收 result → done；出错 → error；
 * 刷新页面/切画布 → 自然回到 idle（不存在僵尸状态，照 recognizeState 语义）。
 */
export type NestingUiState =
    | { status: "idle" }
    | {
          status: "running";
          /** 后端推来的阶段名（如 Exploration）*/
          phase: string;
          /** 最新中间解（节流后才写）*/
          preview: NestingPreview | null;
          startedAt: number;
          /** nestfab 排队提示（后端单席位串行）*/
          queued?: boolean;
      }
    | { status: "done"; at: number }
    | { status: "error"; message: string };

/** 全部节点的运行态表（EditorStage 持有）*/
export type NestingUiMap = Record<string, NestingUiState>;

export const IDLE_STATE: NestingUiState = { status: "idle" };
