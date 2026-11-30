/**
 * row-binding.ts —— 核对表「行」↔ 轮廓「块」的绑定（**业务层唯一实现**）
 *
 * 【算法不在这里重写】配对（覆盖率 + 全局最小代价指派）与回填补丁全部是源项目原样移植：
 *   · algo/autoFillRun.ts  rowsToParts / buildFillRows / applyItemsOf
 *   · algo/aiRead.ts       pairPartsToContours / buildApplyPatch
 *   · algo/contourPipeline computeFill / applyPatchItems
 * 本文件**一行几何都不算**，只做四件事：
 *   ① 把 ReviewRow 摊成算法要的三个平行数组（rows / boxes / rowIds 同长同下标）
 *   ② 剔除"没有文字定位框的行"（不参与配对，等用户手选 —— 不猜）
 *   ③ 决定**哪些轮廓不许被自动改**（见下方"不抢占"）
 *   ④ 把结果翻译成调用方要的形状（配了谁 / 谁没配 / 谁被跳过 / 谁被保护）
 *
 * ════════════════════════════════════════════════════════════════
 * 【本项目的关键新增：重跑绑定**不得抢占**已绑定的轮廓】
 * ════════════════════════════════════════════════════════════════
 * 起因（用户 2026-11-08 裁定）：复制轮廓**继承 partRowId** ——
 *   于是"同一个核对表行可以同时属于两条轮廓"成为合法状态。
 * 若重跑绑定时不排除已绑定的轮廓，配对算法会把它们按几何就近**重新指派到别的行**，
 *   结果是：用户复制出来的一条，莫名其妙抢了邻居行的名称/尺寸；
 *   原本绑好的那条也可能被改绑。这是数据错乱，比"没配上"严重得多。
 *
 * 实现方式（**用算法现成的参数，不改算法**）：
 *   buildFillRows 接受 lockedIds —— 落在里面的轮廓 checked=false，
 *   再被 applyItemsOf 的 `r.checked || r.swapped` 过滤掉 → **完全不写补丁**
 *   → 它现有的 partRowId 与名称/尺寸原样保留。
 *   所以这里传 lockedIds = 用户锁定的 ∪ 已经绑定过的。
 *   配对过程照跑（p.contourId 仍有值），只是不写回 —— 这正是我们要的语义。
 *
 * 【为什么"已绑定的行"不做排除】
 *   既然用户允许一行对应多条轮廓（继承绑定），那"某行已被占用"就不是约束条件；
 *   排除反而会让新轮廓配不上本该配的行。允许共享，才与用户的裁定自洽。
 */
import type { ReviewRow } from "../reviewRows";
import { COL, REVIEW_COLUMN_COUNT } from "../reviewRows";
import { applyPatchItems, type ContourData } from "./algo/contourPipeline";
import { applyItemsOf, buildFillRows, rowsToParts } from "./algo/autoFillRun";
import { normalizeBox } from "./algo/box";
import { buildApplyPatch, type PairHow } from "./algo/aiRead";
import { cardSizeRefOf, type PartShapeOptions, type SizeRef } from "./export/geometry";
import { findPart, mergePartRows, type MergedPart, type PartRow } from "../rowParts";

/** 尺寸单位：核对表「尺寸」列是 AI 识别出的**厘米**原文（如 60*40）。
 *  源项目全项目默认 cm，buildApplyPatch 内部 toMm 会 ×10。改这里等于改全项目口径，别乱动。 */
const ROW_UNIT = "cm" as const;

/** 一条成功的绑定 */
export type ContourRowPair = {
    contourId: string;
    /** 核对表行身份（已写进 contour.partRowId） */
    rid: string;
    /** 怎么配上的：inside=框主要落在轮廓里 / partial=只压上一部分 / nearest=靠得近 */
    how: PairHow;
};

export type RowBindingResult = {
    /** 回填后的轮廓（没配上的原样返回；输入不被修改） */
    contours: ContourData[];
    /** 本次新写入的绑定 */
    pairs: ContourRowPair[];
    /**
     * 已经绑着、本次被**保护**而没有被自动改写的轮廓（含用户锁定的）。
     * 单独一档而不是混进 lockedSkipped：用户要能分清"我锁的"和"它本来就绑好了"。
     */
    preserved: ContourRowPair[];
    /** 配上了但因轮廓锁定而没写进去的 */
    lockedSkipped: ContourRowPair[];
    /** 图上没配上任何行的轮廓 id */
    unpairedContourIds: string[];
    /** 因为没有文字定位框而整行跳过的 rid */
    skippedRids: string[];
    stats: {
        /** 上游核对表总行数 */
        rows: number;
        /** ★ 2026-11-24 合件后的零件数（拆分行 4+2 算 1 个；没拆过 = rows）*/
        parts: number;
        /** 有定位框、实际参与配对的行数 */
        withBox: number;
        /** 本次新绑定成功的行数 */
        paired: number;
        /** 被保护（已绑定/锁定）而没动的数量 */
        preserved: number;
        /** 配上了但锁定没写的数量 */
        locked: number;
    };
};

/** 这一行有没有可用的文字定位框（**没有框 = 不参与配对**的唯一判定处）。
 *  为什么不"按数量相等 + 阅读顺序"猜：猜错会把名称/尺寸写到别的零件上，
 *  比留空让人手选难发现得多（源项目注释原文同口径）。
 *
 *  ★ 2026-11-25 **借来的框不算**（用户定稿「box 只属于它被识别出来的那一行」，rowParts.boxBorrowed）：
 *    复制行改了名称/子部件/尺寸成为独立零件后，box 仍是原行的。若照常参与配对，
 *    两个零件的 box 完全相同、代价只差行序微扰（aiRead.ts idxEps×i）→ 谁排前面谁拿轮廓，
 *    复制行排前就抢走原行的轮廓，没拿到的一方还可能"就近"抢邻居 —— 用户实测的错绑。
 *    现在这类行等同无框：不参与配对、进 skippedRids，由用户手动绑定。 */
function hasUsableBox(row: PartRow | null | undefined): boolean {
    if (row?.boxBorrowed) return false;
    return normalizeBox(row?.box) !== null;
}

/**
 * ★ 2026-11-16 新增：**手动绑定**用的补丁（用户在部件区指定"这条轮廓属于哪一行"）。
 *
 * 【为什么需要它】
 *   自动配对只认**文字定位框**（见上面 hasUsableBox：没框=不参与配对，绝不按顺序猜）。
 *   所以有两种轮廓永远配不上：① 有框但这次没配上；② 先只提形状、之后才接上表。
 *   这两种都必须能人工指定，否则用户只能靠"重新提取"这把锤子 —— 而重跑会重算几何。
 *
 * 【字段规则不重写一遍】
 *   行 → 部件字段走现成的 `rowsToParts`（列索引、子部件名称空则退回物料名、
 *   尺寸去挖空段、件数解析都在那里），补丁构造走现成的 `buildApplyPatch`
 *   （名称/类别/label/physicalWidth/Height/copyCount/**partRowId** 一次写全）。
 *   ★ 这里绝不自己拼 patch —— 第二个构造器必然与自动配对漂移。
 *
 * 【语义（用户定稿）】
 *   绑定 = 这条轮廓从此**服从这一行**：部件信息按行数据自动生成，
 *   尺寸也按行写入 —— ★ GB-16 起这只是**快照**（解绑后卡上还看得到）：
 *   绑着的时候尺寸/件数一律**实时读行**（contourPartInputOf），零件真实大小由几何算、行尺寸只核对。
 *
 * 【已绑定的轮廓为什么不会被自动改写】
 *   buildFillRows 的 lockedIds = 用户锁定 ∪ 已绑定（见本文件顶部注释），
 *   所以手动绑上之后，后续「提取轮廓」不会把它冲掉。
 */
export function manualBindPatch(row: ReviewRow | null | undefined): ReturnType<typeof buildApplyPatch> {
    const rid = String(row?.rid ?? "").trim();
    const cells = Array.isArray(row?.c) ? (row!.c as string[]) : [];
    /*
     * ★ 没有行身份 = 不写任何东西。
     *   绑定的本质是"这条轮廓属于这一行"，没有 rid 就没有这个关系；
     *   而 buildApplyPatch 对空数量会给出 copyCount=1（它内部的兜底口径），
     *   那等于把"空"猜成"1 件" —— 本项目不允许猜（宁缺勿假）。
     */
    if (!rid) return {};
    const part = rowsToParts({ rows: [cells], rowIds: [rid] })[0];
    return buildApplyPatch({
        rowId: part.rowId,
        name: part.name,
        category: part.category,
        subName: part.subName,
        sizeText: part.sizeText,
        qty: part.qty,
        unit: ROW_UNIT,
    });
}

/** ReviewRow.c → 算法要的 12 列字符串行（缺列补空串；列数取 REVIEW_COLUMN_COUNT，不硬编码 12） */
function cellsOf(row: ReviewRow): string[] {
    const cells = Array.isArray(row.c) ? row.c : [];
    const out = new Array<string>(REVIEW_COLUMN_COUNT);
    for (let i = 0; i < REVIEW_COLUMN_COUNT; i += 1) {
        const v = cells[i];
        out[i] = v === undefined || v === null ? "" : String(v);
    }
    return out;
}

/** 读出轮廓绑的行身份（面板/导出共用）。认不回返回 null —— 不猜。 */
export function boundRidOf(contour: { partRowId?: unknown } | null | undefined): string | null {
    const rid = String(contour?.partRowId ?? "").trim();
    return rid || null;
}

/**
 * 核对表行 → 轮廓 配对并回填。
 *
 * 纯函数：不碰 DOM、不发请求、不读全局状态。
 *
 * @param rows        上游核对表的行（params.business.rows）
 * @param contours    当前轮廓
 * @param imageWidth  底图原始像素宽（轮廓点与定位框共同的坐标系）
 * @param imageHeight 底图原始像素高
 * @param preserveBound 默认 true：**绑定仍有效的轮廓不被自动改写**（复制继承绑定的必然要求）；★ GB-16 P2 行已不在的失效绑定可被重新配对
 */
export function bindRowsToContours(input: {
    rows: readonly PartRow[] | null | undefined;
    contours: readonly ContourData[];
    imageWidth: number;
    imageHeight: number;
    preserveBound?: boolean;
}): RowBindingResult {
    const allRows = (Array.isArray(input.rows) ? input.rows : []).filter(Boolean);
    const contours = Array.isArray(input.contours) ? input.contours : [];
    const preserveBound = input.preserveBound !== false;

    /*
     * ⓪ ★ 2026-11-24 **拆分行先合件**（rowParts.mergePartRows，唯一实现）：
     *   一行拆成 4 + 2 的两行文字框一模一样，算法是一行配一条轮廓 → 只有一行配得上。
     *   合成一个零件（rid = 零件身份、数量 = 合计、框取原行）再交给算法 —— 算法一行不改。
     *   绑上后 partRowId = 零件身份、copyCount = 合计；排版按零件身份给每行同一份几何。
     */
    const rowParts = mergePartRows(allRows);

    // ① 三平行数组**同步过滤**：只留有框的零件。
    //    漏掉任意一条同步都会让框和行错位（比不配更糟）—— 这是最容易出的错。
    const keptRows: string[][] = [];
    const keptBoxes: unknown[] = [];
    const keptRids: string[] = [];
    const skippedRids: string[] = [];
    for (const part of rowParts) {
        if (!hasUsableBox(part.row)) {
            for (const r of part.rows) if (r.rid) skippedRids.push(String(r.rid));
            continue;
        }
        keptRows.push(cellsOf(part.row));
        keptBoxes.push(part.row.box);
        keptRids.push(String(part.partKey || ""));
    }

    /**
     * ② 不许被自动改的轮廓 = 用户锁定的 ∪ **绑定还有效**的（后者是"不抢占"的实现点）。
     *   ★ GB-16 P2：绑定不再随断线被派生删掉，所以这里要分清 —— 指向**已不存在**的行（失效）
     *     的轮廓不受保护：用户点「提取 / 重跑绑定」时它可以按文字框重新配上（这是用户触发的配对，不是猜）；
     *     没配上的就保持失效原样，卡上照旧提示。
     */
    const protectedIds = new Set<string>();
    const boundByContour = new Map<string, string>();
    for (const contour of contours) {
        const raw = boundRidOf(contour as { partRowId?: unknown });
        const rid = raw && findPart(rowParts, raw) ? raw : null;
        if (rid) boundByContour.set(contour.id, rid);
        if ((contour as { locked?: boolean }).locked || (preserveBound && rid)) {
            protectedIds.add(contour.id);
        }
    }

    const emptyResult: RowBindingResult = {
        contours: contours as ContourData[],
        pairs: [],
        preserved: [...boundByContour.entries()].map(([contourId, rid]) => ({ contourId, rid, how: "nearest" as PairHow })),
        lockedSkipped: [],
        unpairedContourIds: contours.map((c) => c.id),
        skippedRids,
        stats: {
            rows: allRows.length,
            parts: rowParts.length,
            withBox: keptRows.length,
            paired: 0,
            preserved: boundByContour.size,
            locked: 0,
        },
    };
    // 没有有框的行 / 没有轮廓 → 不做无意义计算，但把"跳过/已保护"如实带出去
    if (!keptRows.length || !contours.length) return emptyResult;

    // ③ 配对 + 回填
    //   ★ 这里**不用 computeFill** 而直接组合它的两步（rowsToParts + buildFillRows）：
    //     computeFill 是源项目的便捷包装，签名里没有 lockedIds，
    //     走它就等于把"被保护轮廓"这个信息丢掉 —— 实测踩过：
    //     protectedIds 算出来了却没传下去，"不抢占"变成一句空话，
    //     而 tsc 不会报（变量有 .add() 引用就不算未使用），只有断言能抓出来。
    //     算法文件一行没改，只是用它的底层参数。
    const parts = rowsToParts({
        rows: keptRows,
        boxes: keptBoxes,
        rowIds: keptRids,
        unit: ROW_UNIT,
    });
    const fill = buildFillRows({
        jobId: "",
        parts,
        contours: contours as never[],
        imageW: input.imageWidth,
        imageH: input.imageHeight,
        // 被保护的轮廓 → checked=false → applyItemsOf 里被过滤 → 完全不写补丁
        lockedIds: protectedIds,
    });
    const items = applyItemsOf(fill.rows, ROW_UNIT);
    const patched = applyPatchItems([{ id: "", contours: contours as ContourData[] }], items)[0].contours;

    // ④ 分档：本次写入 / 被保护 / 配上了但锁定没写
    const patchByContour = new Map(items.map((it) => [it.contourId, it.patch]));
    const pairs: ContourRowPair[] = [];
    const preserved: ContourRowPair[] = [];
    const lockedSkipped: ContourRowPair[] = [];
    for (const row of fill.rows) {
        if (!row.contourId) continue;
        const rid = String(row.rowId || "").trim();
        // 没 rid 的行不构成"身份绑定"（导出时无从反查），如实不报
        if (!rid) continue;
        const patch = patchByContour.get(row.contourId);
        if (patch && String((patch as { partRowId?: unknown }).partRowId || "") === rid) {
            pairs.push({ contourId: row.contourId, rid, how: row.how });
            continue;
        }
        // 没写进去的：区分"本来就绑着（被保护）"与"用户锁定"
        const existing = boundByContour.get(row.contourId);
        if (existing) {
            preserved.push({ contourId: row.contourId, rid: existing, how: row.how });
        } else {
            lockedSkipped.push({ contourId: row.contourId, rid, how: row.how });
        }
    }
    // 没参与本次配对讨论的已绑定轮廓（比如它配的那行这次没框了）也要如实算进"被保护"
    const touched = new Set([...pairs, ...preserved, ...lockedSkipped].map((x) => x.contourId));
    for (const [contourId, rid] of boundByContour) {
        if (!touched.has(contourId)) preserved.push({ contourId, rid, how: "nearest" as PairHow });
    }

    return {
        contours: patched,
        pairs,
        preserved,
        lockedSkipped,
        unpairedContourIds: fill.unpaired.filter((id: string) => !boundByContour.has(id)),
        skippedRids,
        stats: {
            rows: allRows.length,
            parts: rowParts.length,
            withBox: keptRows.length,
            paired: pairs.length,
            preserved: preserved.length,
            locked: lockedSkipped.length,
        },
    };
}

/** 绑定摘要的形状（存进 params.business.contour.bindSummary） */
export type ContourBindSummary = {
    rows: number;
    /** 零件数（拆分行合件后）；老摘要没有这个字段 → 读的地方按 rows 兜底（bindTotalOf）*/
    parts: number;
    withBox: number;
    paired: number;
    locked: number;
    skipped: number;
    unpaired: number;
    /** 被保护的已绑定数量（源项目没这一档，是"继承绑定"带来的新增） */
    preserved: number;
};

/**
 * 绑定结果 → 摘要。
 *
 * 为什么单列成函数：这张摘要有**两个生产者**（提取后自动绑一次、用户手动"重跑绑定"），
 * 两处各拼一份字段迟早会漂（少一个 locked，用户就看不懂"配上的那块为什么没写进去"）。
 */
export function bindSummaryOf(binding: RowBindingResult): ContourBindSummary {
    return {
        rows: binding.stats.rows,
        parts: binding.stats.parts,
        withBox: binding.stats.withBox,
        paired: binding.stats.paired,
        locked: binding.stats.locked,
        skipped: binding.skippedRids.length,
        unpaired: binding.unpairedContourIds.length,
        preserved: binding.stats.preserved,
    };
}

/**
 * 绑定的 rid 在核对表里还找不找得到。
 * 三种结果显示成三种状态（**stale 不静默清空**，要让用户看见并自己决定）：
 *   · unbound 还没绑过
 *   · ok      绑着且行还在
 *   · stale   绑着但行已经没了（被删 / 重新识别换了新 rid）
 *
 * 注意：按用户裁定"复制继承绑定"，同一个 rid 可以同时被多条轮廓绑着 —— 所以这里
 * 不做"一行只能被一条轮廓绑"的校验，那是错误约束。
 */
export function bindingStateOf(
    contour: { partRowId?: unknown; partName?: unknown; label?: unknown; sizeText?: unknown } | null | undefined,
    rows: readonly PartRow[] | null | undefined,
): {
    state: "unbound" | "ok" | "stale";
    row: PartRow | null;
    part: ReturnType<typeof findPart>;
    /**
     * ★ 2026-11-25 绑的是「借来文字框」的复制行（rowParts.boxBorrowed）。
     * 多半是旧规则下自动配对按行序错绑的（复制行排在原行前面）；也可能是用户有意手绑 →
     * **只提示，不自动改**，由用户确认后改绑。
     */
    borrowed: boolean;
    /**
     * ★ GB-16 P2 失效时的**建议改绑**（按绑定快照找唯一内容一致的零件，rebindCandidateOf）。
     *   只在 stale 时可能有值；由用户一键确认，不自动写。
     */
    suggestion: MergedPart | null;
} {
    const rid = boundRidOf(contour);
    if (!rid) return { state: "unbound", row: null, part: null, borrowed: false, suggestion: null };
    /*
     * ★ 2026-11-24 按**零件**认：轮廓绑的是零件身份（拆分行合件后），
     *   老绑定指向零件里某一行的 rid 也算还绑着（findPart 两种都认）。
     *   返回的 row 是合件后的代表行（数量 = 合计），part 带明细给界面显示「4+2」。
     */
    const parts = mergePartRows(Array.isArray(rows) ? rows : []);
    const part = findPart(parts, rid);
    return part
        ? { state: "ok", row: part.row, part, borrowed: !!part.row.boxBorrowed, suggestion: null }
        : { state: "stale", row: null, part: null, borrowed: false, suggestion: rebindCandidateOf(parts, (contour ?? {}) as never) };
}

/**
 * ★ GB-16 P2 绑定失效后「建议改绑」：按轮廓上的**绑定快照**在活着的零件里找**唯一**内容一致的那个。
 *   场景：核对表重新识别 → 行号全换了、内容没变 → 旧绑定失效，但能按内容接回。
 *
 *   快照 = 绑定时写在轮廓上的字段，两条写入路径口径不同（以真实数据为准，KS1077 fixture）：
 *     · 识别/手动绑定（aiRead.buildApplyPatch）：partName = 物料名称，label = 子部件名称（空则物料名称），
 *       physicalWidth/Height = 行尺寸换算的 mm
 *     · 按行生成（synthFromRows）：partName = label = 物料名称，physicalWidth/Height = 行尺寸 mm
 *   判据（三项都要对上，与「同一个零件」名称 + 子部件 + 尺寸同一组列）：
 *     ① 物料名称相等
 *     ② label ≠ 物料名称时它就是子部件名称，必须相等（label = 物料名称时不约束子部件，交给 ③ 和唯一性）
 *     ③ 卡上宽高与行尺寸（rowSizeRefOf，同一个解析口径）在 0.5mm 内相等，宽高可互换
 *   只给建议、不自动写（不猜）：0 个或多于 1 个 → null；卡上没有宽高 / 用户改过片名或宽高 → 对不上 → null。
 */
export function rebindCandidateOf(
    parts: readonly MergedPart[],
    snap: { partName?: unknown; label?: unknown; physicalWidth?: unknown; physicalHeight?: unknown },
): MergedPart | null {
    const name = String(snap.partName ?? "").trim();
    const label = String(snap.label ?? "").trim();
    const w = Number(snap.physicalWidth) || 0;
    const h = Number(snap.physicalHeight) || 0;
    if (!name || !(w > 0 && h > 0)) return null;
    const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;
    const hits = parts.filter((p) => {
        const c = p.row.c;
        if (String(c[COL.name] ?? "").trim() !== name) return false;
        if (label && label !== name && String(c[COL.subPart] ?? "").trim() !== label) return false;
        const ref = rowSizeRefOf(c);
        return !!ref && ((near(ref.wMm, w) && near(ref.hMm, h)) || (near(ref.wMm, h) && near(ref.hMm, w)));
    });
    return hits.length === 1 ? hits[0] : null;
}

/** 摘要里"已绑 x / 总数"的总数：零件数（老摘要没有 parts → 行数）*/
export function bindTotalOf(summary: { rows: number; parts?: number } | null | undefined): number {
    if (!summary) return 0;
    return typeof summary.parts === "number" ? summary.parts : summary.rows;
}
/**
 * ★ GB-16 行尺寸 → 核对 / 定比例用的参考尺寸（mm）。
 *   = 用户拿直角尺量出来的外框；单位、挖空段、括号说明的口径全走 buildApplyPatch（与绑定写入同一条路，不另解析）。
 *   读不出两边 → null（不猜）。
 */
export function rowSizeRefOf(cells: readonly string[] | null | undefined): SizeRef | null {
    const part = rowsToParts({ rows: [Array.isArray(cells) ? [...cells] : []] })[0];
    const p = buildApplyPatch({ sizeText: part?.sizeText ?? "", unit: ROW_UNIT, sizeOnly: true });
    const w = Number(p.physicalWidth) || 0;
    const h = Number(p.physicalHeight) || 0;
    return w > 0 && h > 0 ? { wMm: w, hMm: h, from: "row" } : null;
}

/**
 * ★ GB-16 一条轮廓的「零件形状参数 + 件数」—— 轮廓卡核对、导出 DXF 共用这一个口径（排版卡按行走同一组函数）。
 *   · 已绑且行还在 → 参考尺寸 = **行尺寸（实时读）**，件数 = 行合计（拆分行合件后）
 *   · 未绑 / 行已失效 → 参考尺寸 = 卡上宽高，件数 = 卡上数量
 *   · 比例：本图手动校准优先（mmPerPx 由调用方从帧上取）
 */
export function contourPartInputOf(
    contour: ContourData,
    rows: readonly PartRow[] | null | undefined,
    mmPerPx: number | null | undefined,
): { opts: PartShapeOptions; qty: number; bound: boolean; label: string; partName: string } {
    const st = bindingStateOf(contour, rows);
    const stored = Math.max(1, Math.round(Number(contour.copyCount) || 1));
    if (st.state === "ok" && st.part) {
        return {
            opts: { mmPerPx, ref: rowSizeRefOf(st.part.row.c as string[]) },
            qty: st.part.total || stored,
            bound: true,
            ...rowNamesOf(st.part.row.c as string[]),
        };
    }
    return { opts: { mmPerPx, ref: cardSizeRefOf(contour) }, qty: stored, bound: false, ...storedNamesOf(contour) };
}

/**
 * ★ 2026-11-27 绑定行 → 名称（用户：核对表把「屏架中加固三角板」改成「座架中加固三角板」，轮廓卡还是旧名）。
 *
 * 根因：名称和尺寸一样是绑定那一刻**抄**到轮廓上的（buildApplyPatch → label / partName），
 *   而尺寸、件数 GB-16 起已改成实时读行，名称没改 → 行改名后卡上永远是快照。
 * 口径与绑定写入**同一条路**（rowsToParts + buildApplyPatch）：
 *   label = 子部件名称（空则物料名称），partName = 物料名称 —— 不另写一套取列规则。
 * 轮廓上存的 label / partName 不删：它是未绑定 / 行失效时的名称，也是失效后「接回」的快照（rebindCandidateOf）。
 */
export function rowNamesOf(cells: readonly string[] | null | undefined): { label: string; partName: string } {
    const part = rowsToParts({ rows: [Array.isArray(cells) ? [...cells] : []] })[0];
    const p = buildApplyPatch({ name: part?.name, subName: part?.subName, sizeOnly: true });
    return { label: String(p.label ?? ""), partName: String(p.partName ?? "") };
}

/** 未绑定 / 行失效：卡上自己存的名称 */
function storedNamesOf(contour: { label?: unknown; partName?: unknown }): { label: string; partName: string } {
    return { label: String(contour.label ?? "").trim(), partName: String(contour.partName ?? "").trim() };
}
