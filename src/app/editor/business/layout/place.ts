/**
 * 排版 · 摆位与统计（纯函数，无 React / 无网络）
 *
 * 职责：placement（后端原样坐标）→ **虚拟条带 mm 坐标** + 板框 + costpro* 元数据 + 整体汇总。
 *   对应源项目 solver.worker.ts 的 buildVirtualStrip + sheetsMeta 两段。
 *   坐标三层契约见 client.ts 顶部说明；本文件只做第 ①→② 层。
 *
 * 从 client.ts **等价抽出**（整段搬运，逻辑未改）。
 */
import { buildVirtualStrip, normalizePolygonToOrigin } from "./virtualStrip";
import { toWorldRing } from "./overlaps";
import { collectRaw, assignCopyIndex, plateStatOf, toPlateStats, rightEdgeOf } from "./parse";
import type { RawEventRecord } from "./parse";
import type {
    NestingMode,
    NestingOutcome,
    NestingPlacementOut,
    NestingPlateMeta,
    NestingPreview,
    NestingRequest,
} from "./types";

/** 归一化上下文：决定虚拟条带怎么算（来自请求参数）*/
export type StripContext = {
    mode: NestingMode;
    /** 板长（板材模式 = 传后端的 binLength；条带模式 = 用户填的材料长度）*/
    plateL: number;
    /** 材料宽度（y 方向）*/
    plateW: number;
    /** 板边距 */
    edge: number;
    /**
     * 容器模式：各张容器外接框宽（worker 的 perContainerW，solver.worker.ts:246）。
     * 每张皮宽度可以不同 → 摆位兜底是 i*(该张宽+gap)，必须用它，不能统一用板长。
     */
    perContainerW?: number[];
    /**
     * 官方 X 起点（worker 的 offsets，solver.worker.ts:458-466）。
     * NestFab 有 refX → 用它；sparrow 没有 → 走兜底（不传）。
     */
    offsets?: number[] | null;
    /**
     * 各零件**归零后的局部轮廓**（下标与 request.parts 一致）。
     * 用途：live 帧要算重叠区域（照 geometry/live.ts 用世界多边形两两求交）。
     * 后端 sparrowNativeService.js:384 也是先 normalizeToOrigin 再排 → 这里同口径。
     */
    partPoints?: ReadonlyArray<readonly [number, number][]>;
    /**
     * ★ 2026-12-19 每个零件的孔（与 partPoints 同一下标对齐，同一个本地归零坐标系——
     *   用外环自己的 min 归零，不各自求 min，否则孔相对外环的位置会错）。
     *   给 live 帧重叠判定用：孔洞区域不算占地，不该被当成撞车标红。
     *   没有孔的零件该下标为 undefined（数组整体仍按下标对齐 ridByIndex）。
     */
    partHoles?: ReadonlyArray<ReadonlyArray<readonly [number, number][]> | undefined>;
};

/** 从请求构造上下文（照 solver.worker.ts:363-394 的板尺寸规则）*/
export function stripContextOf(request: NestingRequest): StripContext {
    const isSheets = request.mode === "sheets";
    /**
     * 容器模式：各张外接框宽（照 solver.worker.ts:246 的 perContainerW）。
     * 只在真有 containers 时给；矩形/条带为 undefined → buildVirtualStrip 走统一板长。
     */
    const perContainerW = Array.isArray(request.containers) && request.containers.length
        ? request.containers.map((poly) => {
              let mn = Infinity;
              let mx = -Infinity;
              for (const q of poly) {
                  const x = Number(Array.isArray(q) ? q[0] : 0);
                  if (!Number.isFinite(x)) continue;
                  if (x < mn) mn = x;
                  if (x > mx) mx = x;
              }
              return Number.isFinite(mn) && mx > mn ? mx - mn : 0;
          })
        : undefined;
    /*
     * 零件局部轮廓归零（与后端同口径），live 帧算重叠用。
     * ⚠ 缺 parts 时**不算红区**而不是崩：红区是附加信息，没轮廓就没法求交，
     *   宁可少画一层红，也不能让整帧归一化挂掉（断言链实测过这个崩点）。
     */
    const partPoints = (request.parts ?? []).map((p) => normalizePolygonToOrigin((p.points ?? []) as [number, number][]));
    /* 孔跟着外环同一个偏移归零（与 layout/params.ts holesShiftedLike、exportNesting.ts 同一规矩）*/
    const partHoles = (request.parts ?? []).map((p) => {
        const holes = (p.holes ?? []) as [number, number][][];
        if (!holes.length) return undefined;
        const outer = (p.points ?? []) as [number, number][];
        let minX = Infinity;
        let minY = Infinity;
        for (const [x, y] of outer) {
            if (Number.isFinite(x) && x < minX) minX = x;
            if (Number.isFinite(y) && y < minY) minY = y;
        }
        if (!Number.isFinite(minX) || !Number.isFinite(minY)) return undefined;
        return holes.map((h) => h.map(([x, y]) => [x - minX, y - minY] as [number, number]));
    });
    return {
        mode: request.mode,
        plateL: isSheets ? request.binLength : (request.materialLengthMm ?? request.binLength),
        plateW: request.binWidth,
        edge: request.edgeSpacingMm,
        ...(perContainerW ? { perContainerW } : {}),
        /* sparrow 不返回官方 offsets（后端只有 NestFab 的 refX）→ 这里不给，走兜底 */
        ...(partPoints.length ? { partPoints } : {}),
        ...(partHoles.some((h) => h) ? { partHoles } : {}),
    };
}

/**
 * 逐板元数据构建 —— **唯一实现**（2026-11-15 从 normalizeOutcome 抽出）。
 *
 * 【为什么必须抽出来（真实的线上事故）】
 *   候选帧（normalizePreview）和最终帧（normalizeOutcome）都要逐板元数据，但原来
 *   只有最终帧建了 `costproPlates`，候选帧只有一个叫 `stats` 的**同义字段**。
 *   结果：用户点「停止」→ stopNesting 把候选帧当完整结果落库 → costproPlates 被覆盖成空
 *   → 变换卡的反写利用率**凭空消失**。实测（scripts 里已复现）：
 *     · sheets=1 → 板材用量算成 0 → 建议直接消失
 *     · sheets≥2 → 末张 usedMm 当 0 算 → 数值偏大（0.2252 变 0.3359）
 *   根治办法不是"落库时再补一层"，而是**两种帧用同一份构建实现**，形状天然一致。
 *
 * @param bins       逐板统计数组。最终帧 = `record.bins`；候选帧 = `record.nestStats`
 *                   （两者同构：都是后端 nestStats.js 的输出，只是字段名不同）
 * @param rawList    原始摆位（**板内坐标**，算"板内已排长度"用）
 * @param edge       板边距（mm）—— 画布可视坐标 = 板内坐标 + edge
 * @param plateCount 画几个板框（= strip.plates.length）
 * @param placements 已归一化的摆放（算每板件数与料名聚合）
 */
export function buildPlateMetas(
    bins: readonly Record<string, unknown>[],
    rawList: readonly unknown[],
    edge: number,
    plateCount: number,
    placements: readonly { bin: number; rid: string }[],
    /**
     * 零件几何 —— candidate 帧没给 points 时用它补右沿（见 parse.rightEdgeOf）。
     * 不传就退化成"只认后端 points"，中间帧的 usedMm 会算成 0（就是之前那个 bug）。
     */
    geom?: { ridByIndex: readonly string[]; partPoints?: ReadonlyArray<ReadonlyArray<readonly [number, number]>> | null },
): NestingPlateMeta[] {
    /* 板内已排长度：按**原始坐标**（buildVirtualStrip 之前）的真实顶点算，再 +edge
       —— 与 solver.worker.ts:563 同口径（画布可视坐标 = 板内 + edge）*/
    const rawByBin = new Map<number, number>();
    for (let i = 0; i < rawList.length; i += 1) {
        const raw = rawList[i] as Record<string, unknown>;
        const binRaw = Number(raw.sheetIndex ?? raw.sheet ?? 0);
        const bin = Number.isFinite(binRaw) ? Math.max(0, Math.trunc(binRaw)) : 0;
        /* 后端 points 是**板内坐标**（未加板位移），直接可用；
           没有 points（candidate 帧）就用摆放位置 + 零件几何算右沿 */
        const right = rightEdgeOf(raw, geom?.ridByIndex ?? [], geom?.partPoints ?? null);
        if (right != null && right > (rawByBin.get(bin) ?? 0)) rawByBin.set(bin, right);
    }

    const num = (v: unknown): number | undefined => {
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
    };

    return Array.from({ length: plateCount }, (_unused, i) => {
        const inPlate = placements.filter((p) => p.bin === i);
        const bin = bins[i] ?? {};
        /* 该板排了哪些料（照 solver.worker.ts:564：按名称聚合成 {name,qty}）*/
        const agg = new Map<string, number>();
        for (const p of inPlate) agg.set(p.rid, (agg.get(p.rid) ?? 0) + 1);

        return {
            /* 后端逐板统计字段（含 isLast / nestOrder 原样透传）与预览同一个映射 */
            ...plateStatOf(bin, i),
            items: inPlate.length,
            parts: [...agg.entries()].map(([name, qty]) => ({ name, qty })),
            /*
             * ★ 2026-11-15：**已排长度优先用后端官方值 nestLengthMm**，前端几何只作退路。
             *
             * 为什么（实测）：前端自算右沿要懂"零件怎么旋转"，而 candidate 帧与最终帧给的
             *   原料不同（一个只有 transformation、一个有旋转后的 points）→ 同一个解算出
             *   两个值（best=1020.01 vs final=420.01），落库后反写利用率就不一致。
             *   后端 nestStats 的 nestLengthMm 两帧都算得出 420.01，且**已经含边距**
             *   （nestStats.js 里加过 edge），与用量口径同源。
             *   所以：引擎给的事实优先，前端量算是兜底 —— 这也正是"用后端返回的数据计算"。
             */
            usedMm: (() => {
                const official = num(bin.nestLengthMm);
                if (official != null && official > 0) return Math.round(official * 100) / 100;
                /* 后端没给才自己量（板内右沿 + edge，solver.worker.ts:563 口径）*/
                return Math.round(((rawByBin.get(i) ?? 0) + edge) * 100) / 100;
            })(),
        };
    });
}

export function normalizePreview(
    record: RawEventRecord,
    ctx: StripContext,
    ridByIndex: string[],
): NestingPreview | null {
    const solution = record.solution;
    if (!solution) return null;

    /* 板材模式：solution.layouts = 每张板一个 layout；条带模式：单个 solution.layout */
    const layoutsRaw = solution.layouts;
    const isSheets = Array.isArray(layoutsRaw);

    const raw: NestingPlacementOut[] = [];
    /**
     * 原始摆放（**带 sheetIndex**）—— 给 buildPlateMetas 算"板内已排长度"用。
     *
     * ⚠ 必须是**原始点集**（有 points），不能传 collectRaw 的输出：
     *   maxXOfPl 只看 raw.points，归一化对象里没有 points → 长度会算成 0。
     *   候选帧的 items 散在各 layout.placed_items 里、本身不带板号，
     *   所以这里补 sheetIndex，让下游能按板分组（与最终帧 resultRaw.placements 同形状）。
     */
    const rawItemsWithBin: Record<string, unknown>[] = [];
    const pushRawItems = (items: unknown[], binIdx: number) => {
        for (const it of items) {
            if (it && typeof it === "object") {
                rawItemsWithBin.push({ ...(it as Record<string, unknown>), sheetIndex: binIdx });
            }
        }
    };
    if (isSheets) {
        (layoutsRaw as Record<string, unknown>[]).forEach((layout, binIdx) => {
            const items = layout && Array.isArray(layout.placed_items) ? (layout.placed_items as unknown[]) : [];
            raw.push(...collectRaw(items, ridByIndex, binIdx));
            pushRawItems(items, binIdx);
        });
    } else {
        const items = Array.isArray(solution.layout?.placed_items)
            ? (solution.layout!.placed_items as unknown[])
            : [];
        raw.push(...collectRaw(items, ridByIndex, 0));
        pushRawItems(items, 0);
    }
    if (!raw.length) return null;

    const withCopy = assignCopyIndex(raw);

    /* 后端 strip_width（条带=总长；板材=单板宽）*/
    const stripWidthRaw = Number(solution.strip_width ?? 0) || 0;
    /*
     * 板数：板材 = 实际板数；条带 = **1 条**（★ 2026-11-27）。
     *   原来条带按 ceil(总长 / plateW) 算 —— plateW 是**门幅**，等于拿门幅把条带切段（6378/1380 → 5 张），
     *   与后端旧条带分支同一个错（sparrowNativeService.js 已改成整条一张）。
     */
    const sheetCount = isSheets ? Math.max(1, (layoutsRaw as unknown[]).length) : 1;

    const stats = Array.isArray(record.nestStats) && record.nestStats.length ? toPlateStats(record.nestStats) : null;
    const strip = buildVirtualStrip(
        withCopy, ctx.mode, ctx.plateL, ctx.plateW, ctx.edge, sheetCount, ctx.perContainerW, ctx.offsets,
        stats?.map((s) => s.nestOrder),
    );

    return {
        sequence: Number(record.sequence ?? 0),
        mode: ctx.mode,
        placements: strip.placements,
        /* plates = **画几个框**（条带 1 个、板材 N 个）*/
        plates: strip.plates.map((p) => ({ index: p.index, x: p.x, w: p.w, h: p.h })),
        /* sheets = **实际用了几张板**（条带按总长切分算）*/
        sheets: sheetCount,
        /* 条带总长（后端口径）；板材模式下它是单板宽 */
        stripWidth: stripWidthRaw || strip.width,
        stripHeight: strip.height,
        /*
         * 逐板统计：**只有 candidate 帧有**（后端 :759），live 帧没有（:703-709）。
         * 没有就不带这个字段 —— 呈现层据此不画 Nest 行（绝不显示 0.00%）。
         * ⚠ isLast 后端不产（nestStats.js:104-123）→ 这里**不猜**，留空。
         */
        ...(stats ? { stats } : {}),
        /*
         * ★ 2026-11-15：候选帧**也**产出逐板元数据，与最终帧同一实现（buildPlateMetas）。
         *
         * 为什么非加不可：`stopNesting` 会把候选帧当完整结果落库（服务的 best 存的就是它）。
         *   原来这里没有 costproPlates → 落库后该字段被覆盖成空 → 反写利用率消失/算错。
         *   数据本来就是齐的（候选帧有 nestStats + placements + edge），只是以前没组装。
         */
        costproPlates: buildPlateMetas(
            (Array.isArray(record.nestStats) ? record.nestStats : []) as Record<string, unknown>[],
            rawItemsWithBin,
            ctx.edge,
            strip.plates.length,
            strip.placements,
            { ridByIndex, partPoints: ctx.partPoints },
        ),
        /*
         * ★ live 帧带**重叠计算的输入**（每个实例的世界多边形），照 geometry/live.ts + Workspace.tsx:536：
         *   live = 过程快照、非可行解，零件可能互相压着（sparrowNativeService.js:13-14）；
         *   candidate / 最终结果是可行解，不重叠 → 不带这个字段。
         *   ★ GB-16 P6：两两求交 O(n²) 不在这里（流解析在主线程、且被节流丢掉的帧也会解析）——
         *     由呈现层 useLiveOverlaps 放进 Worker、只算真正显示的最新一帧。
         */
        ...(record.type === "live" && ctx.partPoints
            ? {
                  overlapInput: strip.placements.flatMap((pl) => {
                          const idx = ridByIndex.indexOf(pl.rid);
                          const pts = idx >= 0 ? ctx.partPoints![idx] : undefined;
                          if (!pts || pts.length < 3) return [];
                          /* ★ 2026-12-19 孔也带上——否则中间镂空件的洞里排了别的零件，live 帧会被误判"撞车"标红 */
                          const holes = idx >= 0 ? ctx.partHoles?.[idx] : undefined;
                          return [
                              {
                                  key: `${pl.rid}:${pl.copyIndex}`,
                                  outer: toWorldRing(pts, pl.xMm, pl.yMm, pl.angleDeg),
                                  ...(holes?.length
                                      ? { holes: holes.filter((h) => h.length >= 3).map((h) => toWorldRing(h, pl.xMm, pl.yMm, pl.angleDeg)) }
                                      : {}),
                              },
                          ];
                      }),
              }
            : {}),
    };
}

/** 最终结果 → 虚拟条带 + costpro 元数据 */
/**
 * 把 **candidate / live 事件**摊平成与最终 result 同形的对象，好复用 normalizeOutcome。
 *
 * ══════════ 为什么需要（照源项目语义）══════════
 *   源项目 App.tsx:1287「当前最优解」按钮 = 冻结当前最优解并回传（不停求解）。
 *   我们要把"跑到一半的最优解"也存进节点，否则用户一按停止就什么都没了。
 *   中间解在事件里是 `solution.layouts[].placed_items`（板材）或 `solution.layout.placed_items`（条带），
 *   而 normalizeOutcome 吃的是最终 result 的 `placements[]` —— 这里只做**形状摊平**，
 *   归一化仍然只有 normalizeOutcome 一个 owner（不写第二套）。
 */
export function resultLikeOfEvent(record: Record<string, unknown>): Record<string, unknown> {
    const solution = (record.solution ?? {}) as Record<string, unknown>;
    const placements: Record<string, unknown>[] = [];
    const layouts = Array.isArray(solution.layouts) ? (solution.layouts as Record<string, unknown>[]) : null;
    if (layouts) {
        /*
         * 板材：每张板一个 layout，板号 = layout 下标。
         * ★ 2026-11-24：键名用最终 result 的 `sheetIndex`（parse.parseRawPlacement 只认它）。
         *   修前写成 `bin` —— 归一化读不到，candidate 帧落库后所有件都算在第 1 张板上
         *   （逐张件数错 → 牛皮"只计排了件的皮"会把有件的皮当空皮）。
         */
        layouts.forEach((layout, binIdx) => {
            const items = layout && Array.isArray(layout.placed_items) ? (layout.placed_items as unknown[]) : [];
            for (const item of items) placements.push({ ...(item as Record<string, unknown>), sheetIndex: binIdx });
        });
    } else {
        const layout = (solution.layout ?? {}) as Record<string, unknown>;
        const items = Array.isArray(layout.placed_items) ? (layout.placed_items as unknown[]) : [];
        for (const item of items) placements.push({ ...(item as Record<string, unknown>), sheetIndex: 0 });
    }
    return {
        placements,
        /* 板数与条带长：事件里在顶层 costpro* 字段上（protocol.ts:28-31,50-51）*/
        sheets: record.costproSheets,
        /*
         * ★ 2026-11-15：套数也要透传，否则中间帧落库后 sets 恒为 1
         *   （实测 best.sets=1 vs final.sets=2）→ 排版用量不除套数 → 反写偏 N 倍。
         *   后端两个引擎都已在 result 里回显 sets，事件帧同样带（protocol 层原样传）。
         */
        sets: record.sets,
        stripWidth: record.costproStripWidth ?? solution.strip_width,
        costproSheets: record.costproSheets,
        costproPlateL: record.costproPlateL,
        costproPlateW: record.costproPlateW,
        costproGap: record.costproGap,
        costproSheetOffsets: record.costproSheetOffsets,
        costproContainers: record.costproContainers,
        costproPlates: record.costproPlates,
        costproStripWidth: record.costproStripWidth,
        costproStripLength: record.costproStripLength,
        nestSummary: record.nestSummary,
        nestStats: record.nestStats,
        /*
         * ★ 2026-11-10 修：逐板统计的**键名对齐**。
         *   candidate/live 帧里它叫 `nestStats`（后端 sparrowNativeService.js:759 与
         *   nestfabStreamService.js:362 都叫这个名字），而本文件的 normalizeOutcome
         *   只读 `resultRaw.bins`（L253）—— 两个名字对不上 → 归一化永远拿到空数组
         *   → nestSummary 汇总不出来 → 面板显示「0.00%, 1mm」、变换拿不到利用率。
         *   最终 result 里叫 `bins`，所以两处都要能读；这里把事件里的名字映射过去。
         */
        bins: record.nestStats,
        unplaced: record.unplaced,
        containerOverflow: record.containerOverflow,
    };
}

export function normalizeOutcome(
    resultRaw: Record<string, unknown>,
    ctx: StripContext,
    ridByIndex: string[],
): NestingOutcome | null {
    const rawList = Array.isArray(resultRaw.placements)
        ? (resultRaw.placements as Record<string, unknown>[])
        : [];
    const raw = collectRaw(rawList, ridByIndex, 0);
    if (!raw.length) return null;

    const withCopy = assignCopyIndex(raw);

    const sheetsRaw = Number(resultRaw.sheets);
    const sheetCount = Number.isFinite(sheetsRaw) && sheetsRaw > 0
        ? Math.trunc(sheetsRaw)
        : Math.max(...withCopy.map((p) => p.bin)) + 1;

    /**
     * 实际板数（报表口径）：**后端结果自带 sheets 就原样用**
     *   （sparrowNativeService.js:443 已按 ceil(总长/binLength) 算好、:493 返回；
     *     nestfabStreamService.js 同构）。前端只在后端没给时兜底，**不许重算覆盖**。
     */
    const backendStripWidth = Number(resultRaw.stripWidth ?? resultRaw.strip_width ?? 0) || 0;
    /* ★ 2026-11-27 条带 = 1 条（同 normalizePreview）。旧结果里后端存的 sheets 是按门幅切段的数，读时纠正 */
    const realSheets = ctx.mode === "strip"
        ? 1
        : Number.isFinite(sheetsRaw) && sheetsRaw > 0
          ? Math.trunc(sheetsRaw)
          : sheetCount;

    const officialBins = (Array.isArray(resultRaw.bins) ? resultRaw.bins : []) as Record<string, unknown>[];
    /* 显示顺序 = 后端实际出板顺序（与预览帧同一入口：buildVirtualStrip → metrics.sheetDisplayOrder）*/
    const strip = buildVirtualStrip(
        withCopy, ctx.mode, ctx.plateL, ctx.plateW, ctx.edge, sheetCount, ctx.perContainerW, ctx.offsets,
        officialBins.map((b, i) => plateStatOf(b ?? {}, i).nestOrder),
    );

    /**
     * 逐板元数据（照源项目 costproPlates：worker 的 sheetsMeta + 后端 bins[] 同一口径）。
     * ★ 2026-11-15：构建逻辑抽到 `buildPlateMetas`（**唯一实现**），这里只做调用 ——
     *   候选帧走的是同一个函数，两种帧形状因此天然一致（见该函数注释里的事故说明）。
     */
    const plates: NestingPlateMeta[] = buildPlateMetas(
        officialBins,
        rawList,
        ctx.edge,
        strip.plates.length,
        strip.placements,
        { ridByIndex, partPoints: ctx.partPoints },
    );

    /**
     * 整体汇总（照 solver.worker.ts:568-583 **整套**算，不挑字段）：
     *   utilisation = Σ零件面积 ÷ Σ**已用**板面积（不是除以全部板×张数）
     * 后端 sparrow 的 nestSummary 恒为 null（sparrowNativeService.js:977），
     * 所以这里优先用后端的、没有就从 bins（= nestStats 输出）自己汇总。
     */
    const backendSummary = resultRaw.nestSummary as Record<string, unknown> | null | undefined;
    const nestSummary = (() => {
        if (backendSummary && typeof backendSummary === "object") {
            const nm = (v: unknown) => {
                const n = Number(v);
                return Number.isFinite(n) ? n : 0;
            };
            return {
                sheetsUsed: nm(backendSummary.sheetsUsed),
                nests: nm(backendSummary.nests),
                partsNested: nm(backendSummary.partsNested),
                totalPartAreaMm2: nm(backendSummary.totalPartAreaMm2),
                usedSheetAreaMm2: nm(backendSummary.usedSheetAreaMm2),
                utilization: nm(backendSummary.utilization),
                nestLengthMm: nm(backendSummary.nestLengthMm),
                nestEfficiency: null,
            };
        }
        /* 后端没给 → 从 bins 汇总（与 worker 的算法逐行一致）*/
        const list = officialBins.filter(Boolean);
        if (!list.length) return undefined;
        const usedList = list.filter((b) => (Number(b.partCount) || 0) > 0);
        const totalPart = list.reduce((n, b) => n + (Number(b.partAreaMm2) || 0), 0);
        const usedArea = usedList.reduce((n, b) => n + (Number(b.sheetAreaMm2) || 0), 0);
        return {
            sheetsUsed: usedList.length,
            nests: strip.plates.length,
            partsNested: list.reduce((n, b) => n + (Number(b.partCount) || 0), 0),
            totalPartAreaMm2: Math.round(totalPart),
            usedSheetAreaMm2: Math.round(usedArea),
            utilization: usedArea > 0 ? (totalPart / usedArea) * 100 : 0,
            nestLengthMm: list.reduce((n, b) => n + (Number(b.nestLengthMm) || 0), 0),
            nestEfficiency: null,
        };
    })();

    /* 引擎名从后端结果取（sparrowNativeService.js:490 'sparrow-native' / nestfabStreamService.js:365 'nestfab'）*/
    const engineRaw = String(resultRaw.engine ?? "").toLowerCase();

    return {
        engine: engineRaw.includes("nestfab") ? "nestfab" : "sparrow",
        mode: ctx.mode,
        /* sheets = 实际板数（报表口径）*/
        sheets: realSheets,
        /**
         * 套数 = **后端回显的请求值**（NestingRequest.sets）。
         * 缺字段时按 1，但**绝不回退到界面 params.sets** ——
         * 那样会把"当前参数"又请回来（用户实测：改套数不重排，反写跟着飘）。
         * 老结果没有这个字段 → 由 producer 判"缺数据"并明确提示，不猜。
         */
        sets: Math.max(1, Math.trunc(Number(resultRaw.sets) || 0) || 1),
        density: Number(resultRaw.density ?? 0) || 0,
        /* stripWidth = 后端条带总长（条带模式）；板材模式下它是单板宽，画框用 costproPlateL */
        stripWidth: backendStripWidth || strip.width,
        stripHeight: strip.height,
        placements: strip.placements,
        elapsedMs: Number(resultRaw.elapsedMs ?? 0) || 0,
        unplaced: Math.max(0, Math.trunc(Number(resultRaw.unplaced ?? 0) || 0)),
        /* costproSheets = 画几个框（板材 N 个 / 条带 1 个）*/
        costproSheets: strip.plates.length,
        costproPlateL: ctx.plateL,
        costproPlateW: ctx.plateW,
        costproGap: ctx.mode === "sheets" ? 100 : 0,
        costproStripLength: ctx.mode === "sheets" ? undefined : ctx.plateL,
        costproPlates: plates,
        /* 每张板的 X 起点（与 buildVirtualStrip 摆零件用的是同一套）*/
        costproSheetOffsets: strip.offsets,
        ...(nestSummary ? { nestSummary } : {}),
        /* ── 不规则容器（后端 sparrowNativeService.js:1020-1021 / :981）──
           · containers：逐容器外接框。后端在容器模式下**用它们覆盖了 binWidth/binLength**（:568-575），
             所以画布尺寸必须信这个，不能信用户填的板宽板长。
           · containerOverflow：落在轮廓外的件数（引擎改善阶段已知问题）→ >0 提示用户。*/
        ...(Array.isArray((resultRaw.stats as Record<string, unknown> | undefined)?.containers) &&
        ((resultRaw.stats as Record<string, unknown>).containers as unknown[]).length
            ? {
                  costproContainers: (
                      (resultRaw.stats as Record<string, unknown>).containers as Record<string, unknown>[]
                  ).map((c, i) => ({
                      index: Number(c.index) || i,
                      w: Number(c.w) || 0,
                      h: Number(c.h) || 0,
                      area: Number(c.area) || 0,
                  })),
              }
            : {}),
        ...(Number(resultRaw.containerOverflow) > 0
            ? { containerOverflow: Math.trunc(Number(resultRaw.containerOverflow)) }
            : {}),
        /* 条带可用宽度 = binWidth − 2×edge（solver.worker.ts:729 同式；板材模式无此概念）*/
        ...(ctx.mode === "strip"
            ? { costproStripWidth: Math.max(1, ctx.plateW - 2 * ctx.edge) }
            : {}),
    };
}
