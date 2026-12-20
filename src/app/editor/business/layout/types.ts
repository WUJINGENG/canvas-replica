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
 *   state/canvasHistory.ts:19-30 —— 撤销快照只含 {cards, connections}、栈上限 50、280ms 合并。
 *   排样中间解每秒几十条，写进文档 = 撤销栈 2 秒爆满，还会挤掉用户之前的撤销。
 *   所以中间态只存在于界面内存（NestingUiState），由 EditorStage 按 nodeId 持有
 *   （先例：BodyContext 的 recognizeState）。
 */

import type { WorldItem } from "./overlaps";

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
    /**
     * ★ 2026-12-19 挖孔零件的孔（mm，与 points 同一个坐标系/同一个平移量）。
     *   只对 NestFab 有意义—— 它的两条后端路径（不规则容器的 NFB / 板材模式的 writePartDXF）都认孔。
     *   sparrow 引擎协议只有 simple_polygon（单环），没有孔的位置，发请求时不带这个字段。
     */
    holes?: number[][][];
    /**
     * ★ GB-16 P6 D6 这件自己的旋转规则（缺省 = 请求级 rotations）。
     *   后端：sparrow 写进该 item 的 orientation；NestFab 写进 parts.csv 该件各行的 Rotation 列。
     *   镜像不在这里 —— 点集已是镜像后的（model 层翻好）。
     */
    rotations?: NestingRotations;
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
    /**
     * 用户填的"材料长度"(mm)。
     * 条带模式：画绿框用它（Workspace.tsx:396-399 原文"绿框要按用户填写的材料长度画"），
     *          但传给后端的 binLength 是 binWidth（solver.worker.ts:366）—— 两者必须分开。
     * 板材模式：等于 binLength，不额外使用。
     */
    materialLengthMm?: number;
    /** 件间距（mm） */
    spacing: number;
    /**
     * 生产套数（≥1）。**必须显式发给后端并要它回显**：
     *   发请求时件数已经乘过套数（params.ts:291 `qty × sets`），
     *   所以后端只看到 `qty=6`，**无法区分**「6 件×1 套」与「2 件×3 套」—— 信息在请求侧就不可逆了。
     *   而排版用量要 ÷ 套数才能与单套净用量同单位相除（反写利用率），
     *   所以这个数只能由请求方告知、由结果回显，不能事后推算。
     */
    sets: number;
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

/**
 * 整体汇总（照源项目 solver.worker.ts:568-583 的 nestSummary，**整套搬不挑字段**）。
 * 口径：utilization = Σ零件面积 ÷ Σ**已用**板面积（与逐张一致，不是除以全部板）。
 * nestEfficiency 恒 null（官方原生算法命令行不输出）。
 */
export type NestSummary = {
    /** 真正用到的板数（有零件的）*/
    sheetsUsed: number;
    /** 总板数（含空板）*/
    nests: number;
    /** 已排零件总数 */
    partsNested: number;
    /** Σ零件面积（mm²）*/
    totalPartAreaMm2: number;
    /** Σ**已用**板面积（mm²）*/
    usedSheetAreaMm2: number;
    /** 整体利用率（**百分数**）*/
    utilization: number;
    /** Σ Nest Length（mm）*/
    nestLengthMm: number;
    /** 官方 Nest Efficiency（命令行拿不到 → null）*/
    nestEfficiency: number | null;
};

/** 一张板在虚拟条带上的位置（画布画框用；mm，y 向上）*/
export type NestingPlateBox = {
    /** 板序号（0 基）*/
    index: number;
    /** X 起点（mm）*/
    x: number;
    /** 板宽（沿 x，mm）*/
    w: number;
    /** 板高（沿 y，mm）*/
    h: number;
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
    /**
     * live 帧的重叠计算输入（每个已排实例的世界多边形，y-up mm）。
     * 红区本身由 useLiveOverlaps 在 Worker 里两两求交（geometry/live.ts:8-20 同法）。
     * ⚠ 只有 live 帧带这个字段 —— candidate / 最终结果是可行解，不重叠。
     */
    overlapInput?: WorldItem[];
    /** 已用张数 */
    sheets: number;
    /** 条带总长 / 板材总宽（mm）*/
    stripWidth: number;
    /** 板高（材料宽度，mm）*/
    stripHeight: number;
    /** 每张板的位置（板材 N 个；条带 1 个）*/
    plates: NestingPlateBox[];
    /**
     * 逐板官方统计 —— **只有 candidate 帧有，live 帧没有**。
     *
     * 依据（后端原文）：
     *   sparrowNativeService.js:703-709  live      → 只推 solution
     *   sparrowNativeService.js:752-760  candidate → 推 solution + nestStats(=sheetStatsOf)
     * 所以这两个字段不是"可选装饰"，而是**两种帧的结构差异**：
     *   live 帧用来画位置，candidate 帧还多一套统计。
     * 呈现层必须允许"没有统计"（那时不画 Nest 行，绝不显示 0.00%）。
     */
    stats?: NestingPlateMeta[];
    /**
     * 逐板元数据 —— **与最终结果的 costproPlates 同一实现、同一形状**（2026-11-15）。
     *
     * 为什么候选帧也要有它：服务的 best 存的是候选帧，用户点「停止」会把它落库。
     *   以前候选帧缺这个字段 → 落库后 results 里的 costproPlates 被覆盖成空
     *   → 变换卡反写利用率消失（sheets=1）或算错（sheets≥2 末张按 0）。
     *   现在两帧都由 `place.buildPlateMetas` 产出，形状一致、可互换。
     */
    costproPlates?: NestingPlateMeta[];
};

/**
 * 归一化后的摆放 —— 字段对齐源项目 `Placement`（model.ts:21）：
 *   `{ partId, copyIndex, xMm, yMm, angleDeg, reflected? }`
 *
 * 我们只把 partId 换成 rid（= 核对表行身份，反写用料表要用它），其余一字不改。
 * ⚠ 这些是**数据层 mm 坐标**（虚拟条带坐标系，y 向上），不是画布坐标。
 *   画布的"世界坐标"（y 取负）在 LayoutStage 里算，不许污染数据层。
 */
export type NestingPlacementOut = {
    /** 行身份（= 源项目 partId 的角色）*/
    rid: string;
    copyIndex: number;
    /** mm，虚拟条带坐标（x 沿材料长度方向）*/
    xMm: number;
    /** mm，虚拟条带坐标（y 沿材料宽度方向，**向上为正**）*/
    yMm: number;
    /** 角度（**度**，逆时针为正）*/
    angleDeg: number;
    /** 镜像标记（后端中间解才有；最终结果没有 → 取 false）*/
    reflected?: boolean;
    /** 第几张板（0 基；仅用于分组统计，不参与坐标）*/
    bin: number;
};

/**
 * 一张板的元数据（照源项目 `Result.costproPlates[]`，画布/导出共用）。
 * 只保留画布与后续导出真正需要的字段，字段名与源项目一致。
 */
export type NestingPlateMeta = {
    /** 编号（1 起；后端 bins[].index = 入参顺序；实际出板位次见 nestOrder）*/
    index: number;
    /** 板名（'Sheet 1' / '皮 1'）*/
    name?: string;
    /** 该板件数 */
    items: number;
    /**
     * 该板已排长度（mm，**画布可视口径** = 板内已排 + edge）。
     * 照 solver.worker.ts:563；按零件**真实顶点**算（后端 :106-112 原话：
     * 包围盒近似对大异形件旋转后虚报 400mm+ → 界面数字偏大、还会挑错候选）。
     */
    usedMm?: number;
    /** 该板利用率（**百分数**，官方 Sheet Utilization = 零件面积 ÷ 板面积）*/
    utilization?: number;
    /** 填充密度（**百分数**，官方 Fill Density = 零件面积 ÷ 已用区域）*/
    fillDensity?: number;
    /** 官方 Nest Length（mm，板内零件沿 X 的最大占用）*/
    nestLengthMm?: number;
    /** 该板零件面积（mm²）*/
    partAreaMm2?: number;
    /** 该板板面积（mm²；不规则皮 = 轮廓真实面积）*/
    sheetAreaMm2?: number;
    /** 这张板排了哪些料（照 solver.worker.ts:564：按名称聚合，含件数）*/
    parts?: { name: string; qty: number }[];

    /** 这张板有没有余料（已用区域 < 整板；后端 hasOffcut 统一算）*/
    hasOffcut?: boolean;
    /**
     * 引擎**实际出板位次**（后端 nestStats.js 产：NestFab 容器模式 = 官方 nestID，
     * 其它来源 = index）。有它 = 新后端，isLast 可信；旧结果没有。
     */
    nestOrder?: number;
    /**
     * 后端标的"最后一张"（排了件的板里 nestOrder 最大的那张；只排一张即它）。
     * 原样透传，前端不按数组末尾猜。**消费方不要直接读**：一律走
     * metrics.lastSheetOf / markLastSheet（标题、牛皮用量同一判据）。
     */
    isLast?: boolean;
};

/** 归一化后的最终结果（数据层 mm，可直接落库/导出）*/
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
    /**
     * 生产套数 —— **后端回显请求值**（见 NestingRequest.sets 的说明）。
     *
     * 为什么结果里要带它：反写利用率 = Σ实际用量(单套) ÷ 排版用量(N 套)，
     *   分母必须 ÷ 套数才能与分子同单位。以前这里没有字段，producer 就去读
     *   `layout.params.sets`（**当前界面值**）—— 于是改了套数、没重排，
     *   变换卡的反写也跟着飘。结果自带之后，producer 不再需要问界面任何东西。
     */
    sets: number;
    /**
     * 后端自报的密度（**小数**，solution.density）。
     * ⚠ **不是**面板显示的"材料利用率"—— 那个由 layout/metrics.ts 的 utilizationOf
     *   从 nestSummary / 需求面积算（源项目 App.tsx:868-872 是唯一 owner）。
     */
    density: number;
    stripWidth: number;
    /** 板高（材料宽度，mm）*/
    stripHeight: number;
    placements: NestingPlacementOut[];
    elapsedMs: number;
    /** 未排进去的件数（>0 时提示）*/
    unplaced: number;

    /* ───── 以下字段照源项目 Result 的 costpro*（画布画板框 + 导出用）───── */

    /** 用板张数（画板框个数）*/
    costproSheets?: number;
    /** 板长（mm）= 一张板沿 x 方向的宽度 */
    costproPlateL?: number;
    /** 板宽（mm）= 一张板沿 y 方向的高度 */
    costproPlateW?: number;
    /** 板间视觉间隙（mm）*/
    costproGap?: number;
    /** 条带模式：绿框宽度 = **用户填写的材料长度**（不是已排长度）*/
    costproStripLength?: number;
    /** 逐板元数据 */
    costproPlates?: NestingPlateMeta[];
    /** 整体汇总（照 solver.worker.ts:568-583，整套透传）*/
    nestSummary?: NestSummary;
    /** 条带可用宽度（mm）= binWidth − 2×edge（solver.worker.ts:729）*/
    costproStripWidth?: number;
    /**
     * 不规则容器：逐容器外接框（后端 `stats.containers`，sparrowNativeService.js:1020-1021）。
     * 后端在容器模式下**用容器 w/h 覆盖 binWidth/binLength**（:568-575），
     * 所以画布板尺寸必须从这里取，不能用用户填的板宽板长。
     */
    costproContainers?: { index: number; w: number; h: number; area: number }[];
    /**
     * 每张板的画布 X 起点（worker 的 costproSheetOffsets，solver.worker.ts:466）。
     * 轮廓 / 标注 / 零件**必须用同一套**，否则出现「零件画在 A 皮位置、统计写着 B 皮」
     * （Workspace.tsx:342-347 原文）。
     */
    costproSheetOffsets?: number[];
    /**
     * 落在容器轮廓**外**的零件数（后端 `containerOverflow`，:925-938）。
     * 引擎"改善阶段"的已知问题：零件可能被摆到轮廓外（账上算进去了、实际裁不出来）→ >0 必须提示用户。
     */
    containerOverflow?: number;
};

/* ═══════════════════ ③ 运行态（界面内存态）═══════════════════ */

/**
 * 排样运行态（★ GB-16 P5 按「卡 + 桶」存，由 layout/service 持有，EditorStage 只转给卡片）。
 *
 * 没有条目 = 空闲。生命周期：排队 queued → running → 结果落库后条目删除；
 *   失败 error（原因原文）；用户放弃 / 刷新后接不上 notice（说明发生了什么、旧结果还在）。
 */
export type NestingUiState =
    | {
          status: "queued";
          /** 进队时刻（队列按它的先后跑）*/
          queuedAt: number;
      }
    | {
          status: "running";
          /** 后端推来的阶段名（如 Exploration）；起流前是「准备中」*/
          phase: string;
          /** 最新中间解（节流后才写）*/
          preview: NestingPreview | null;
          startedAt: number;
          /** 本次的引擎（停止 / 放弃按它分：sparrow 停止 = 采纳最优解，NestFab 只能放弃）*/
          engine: "sparrow" | "nestfab";
          /** 用户已点「最佳效果」冻结显示（照源项目 App.tsx:1287 resultMode='checked'）*/
          frozen?: boolean;
          /**
           * ★ 2026-11-27 本次排样**目前最优的可行解**（candidate 帧的画面，带官方统计）。
           *   「最佳效果」显示它；没有 = 还没搜到可行解，按钮灰。不落库（落库仍走 service.commit）。
           */
          best?: NestingPreview | null;
          /** 刷新前开始、刷新后接管回来的（看不到过程，只等结果）*/
          recovered?: boolean;
      }
    | { status: "error"; message: string; at: number }
    | { status: "notice"; message: string; at: number };

/** 运行态表：键 = runKeyOf(卡 id, 桶 key) */
export type NestingUiMap = Readonly<Record<string, NestingUiState>>;

/** 运行态表的键（卡 + 桶）—— 只此一处拼 */
export function runKeyOf(nodeId: string, bucketKey: string): string {
    return `${nodeId}\u0001${bucketKey}`;
}

/**
 * **能不能落库** —— 唯一判据（2026-11-15 新增）。
 *
 * 【为什么要一个守卫函数】
 *   线上事故：用户点「停止」，`stopNesting` 把当时 runner 里的**候选帧**落库，
 *   而候选帧当时缺 `costproPlates` → 覆盖掉已保存的完整结果
 *   → 变换卡反写利用率消失（单张板）或算错（多张板末张按 0）。
 *   根因不是"哪个字段忘了填"，而是**没有一处明确回答"这份数据够不够落库"**：
 *   `bests` 的类型声明是 NestingOutcome，实际装的却是过程快照 —— 类型在撒谎，
 *   于是半成品畅通无阻地进了落库通道。
 *
 * 【口径】只有这四项齐全才算"可落库"：
 *   · mode           —— 不知道是板材还是条带，画布画不出来
 *   · sheets > 0     —— 没张数，用量/利用率无从算起
 *   · placements 非空 —— 没有摆放，画布是空的
 *   · costproPlates 非空 —— 没有逐板统计，反写利用率与逐板标注都会失真
 *
 * ⚠ 判据只在这里定义一次。任何"要不要落库/要不要算反写"的地方都调它，
 *   不许各处自己拼条件（同一规则两处判 = 迟早漂移）。
 */
export function isPersistableOutcome(
    o: Partial<NestingOutcome> | null | undefined,
): o is NestingOutcome {
    return !!(
        o &&
        (o.mode === "sheets" || o.mode === "strip") &&
        Number(o.sheets) > 0 &&
        Array.isArray(o.placements) &&
        o.placements.length > 0 &&
        Array.isArray(o.costproPlates) &&
        o.costproPlates.length > 0
    );
}