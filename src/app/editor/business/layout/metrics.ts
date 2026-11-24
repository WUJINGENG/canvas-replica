/**
 * 排版 · 派生指标（纯函数）
 *
 * ══════════ 为什么单独一层 ══════════
 *   利用率**不是后端字段**，是"结果 + 零件需求面积 + 材料宽"算出来的派生值。
 *   源项目 App.tsx:864-872 就是唯一 owner（每次渲染 useMemo 重算，不落库）。
 *   ⚠ 我此前把它塞进 normalizeOutcome 里、还自己发明了 `toRatio(density)` —— 那是错的：
 *     源项目**根本不读** result.utilization / result.density 当利用率。
 *
 * ══════════ 口径（App.tsx:868-872 逐行对照）══════════
 *   utilization =
 *     ① 官方优先：nestSummary.utilization（Σ零件面积 ÷ Σ**已用**板面积，百分数）
 *     ② 回退（条带/无 nestSummary）：totalArea ÷ (材料宽 × 已排长度) × 100
 *   其中 totalArea = Σ(零件净面积 × 数量)（App.tsx:864，**需求**面积，不是已排实例面积）
 */
import type { NestSummary, NestingMode, NestingPlateMeta } from "./types";

/**
 * 零件净面积（mm²）= |外轮廓面积| − Σ|孔洞面积|
 * 照源项目 `validate.ts` 末尾的 `netArea`：
 *   `Math.abs(area(part.outer)) - part.holes.reduce((n,h)=>n+Math.abs(area(h)),0)`
 * ⚠ 我们的 `LayoutPart` 只有单轮廓（无孔洞字段）→ 等价于 |面积|。
 *   将来零件带孔时，在这里加 holes 参数即可（消费方不用改）。
 */
export function netAreaOf(points: ReadonlyArray<readonly [number, number]> | null | undefined): number {
    if (!points || points.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum / 2);
}

/**
 * 需求总面积（mm²）= Σ(净面积 × 件数)
 * 照 App.tsx:864：`doc.parts.reduce((n,p)=>n+netArea(p)*p.quantity,0)`
 * ⚠ 用**数量（需求）**，不是"实际排进去的实例数" —— 后者是容器模式的 placedArea（App.tsx:879-885），
 *   两者语义不同，别混用。
 */
export function totalAreaOf(
    parts: ReadonlyArray<{
        points?: ReadonlyArray<readonly [number, number]> | null;
        qty: number;
    }>,
): number {
    let sum = 0;
    for (const p of parts) {
        const pts = p.points ?? [];
        if (pts.length < 3) continue;
        sum += netAreaOf(pts) * (Number(p.qty) || 0);
    }
    return sum;
}

/** 算利用率需要的"结果"最小形状 */
export type UtilizationSource = {
    mode: NestingMode;
    /** 条带已排长度（mm）= 后端 strip_width 原值 */
    stripWidth: number;
    nestSummary?: NestSummary;
};

/**
 * 材料利用率（**百分数**，与源项目一致 —— 面板显示时再 toFixed）。
 *
 * 照 App.tsx:868-872：
 *   ① `result.nestSummary && nestSummary.utilization > 0` → 直接用官方值
 *   ② 否则 `totalArea / (materialWidthMm × usedLengthMm) × 100`
 *   ③ 没有结果 → 0
 */
export function utilizationOf(
    result: UtilizationSource | null | undefined,
    totalAreaMm2: number,
    materialWidthMm: number,
): number {
    if (!result) return 0;

    /* ① 官方口径优先（固定板材 / 不规则皮）*/
    const official = Number(result.nestSummary?.utilization) || 0;
    if (official > 0) return official;

    /* ② 回退：需求面积 ÷ (材料宽 × 已排长) —— 条带模式走这条 */
    const used = Number(result.stripWidth) || 0;
    const width = Number(materialWidthMm) || 0;
    if (!(used > 0) || !(width > 0)) return 0;
    const ratio = totalAreaMm2 / (width * used);
    return Number.isFinite(ratio) ? ratio * 100 : 0;
}

const NUL = String.fromCharCode(0);

/**
 * 利用率的身份键 = **类别 + 名称 + 描述**（用户 2026-11-12 定稿）。
 *
 * 描述 = 备注解析出来的物料描述（materialDescOf 的产物），不许掺别的信息。
 * 与分桶键（materialRules.bucketKeyOf = 类别|名称|描述）**同一把尺子** ——
 * 之前键只到"类别+名称"，同类别同名称、板规格不同（描述不同）的两个桶
 * 会互相顶掉，利用率也就对不上桶。
 *
 * 兼容：老数据没有描述 → desc 传空，键退化为两段语义（解析端补空）。
 * 用不可见字符连接：类别/名称/描述里带 - * 等常见分隔符也不会撞键。
 */
export function utilIdentityKey(category: string, name?: string, desc?: string): string {
    return `${String(category ?? "").trim()}${NUL}${String(name ?? "").trim()}${NUL}${String(desc ?? "").trim()}`;
}

/** 拆登记键 → { category, name, desc }（空串 = 该维度不限定）*/
export function utilIdentityParse(key: string): { category: string; name: string; desc: string } {
    const parts = String(key ?? "").split(NUL);
    return {
        category: String(parts[0] ?? "").trim(),
        name: String(parts[1] ?? "").trim(),
        desc: String(parts[2] ?? "").trim(),
    };
}

/** 这张板（皮）有没有排件（未用的皮不进用量、不算"最后一张"）*/
export function plateHasParts(p: Pick<NestingPlateMeta, "items" | "partAreaMm2">): boolean {
    return Number(p.items) > 0 || Number(p.partAreaMm2) > 0;
}

/**
 * "最后一张"判定结果：pos = 在传入数组里的下标。
 *   最后一张 = **没排满**的那张：标题显示第二个百分比、牛皮按 零件面积 ÷ 填充密度 计用量。
 */
export type LastSheetVerdict = { ok: true; pos: number } | { ok: false; reason: string };

/**
 * ★ "最后一张"的**唯一判据**（2026-11-24 用户定稿；标题与牛皮用量都只认它）：
 *   ① 只看排了件的板；一张都没排 → 没有最后一张。
 *   ② 只排了一张 → 它就是最后一张（"一张也算最后一张"；与顺序无关，旧结果也成立）。
 *   ③ 多张 → 认后端按**引擎实际出板顺序**标的 isLast（nestStats.js 产，NestFab 容器模式
 *      按官方 nestID）。可信标记 = 同时带数字 `nestOrder`（新后端才有）。
 *   ④ 多张但没有可信标记（旧结果：后端当时按入参顺序标、前端又按数组末尾覆盖）→
 *      **不猜**，返回原因让用户重排。
 */
export function lastSheetOf(plates: ReadonlyArray<NestingPlateMeta> | null | undefined): LastSheetVerdict {
    const list = plates ?? [];
    const used = list.map((p, pos) => ({ p, pos })).filter(({ p }) => plateHasParts(p));
    if (!used.length) return { ok: false, reason: "结果里没有排了件的板" };
    if (used.length === 1) return { ok: true, pos: used[0].pos };
    const flagged = used.filter(({ p }) => p.isLast === true && Number.isFinite(p.nestOrder));
    if (flagged.length === 1) return { ok: true, pos: flagged[0].pos };
    if (flagged.length > 1) return { ok: false, reason: "结果里标了不止一张最后一张，数据异常，请重排" };
    return { ok: false, reason: "这份排版结果没有 NestFab 实际出板顺序（旧结果），分不出哪张没排满，请重排" };
}

/**
 * 板/皮的**显示编号**（1 起；唯一实现）：标题 `Nest N`、用量算式 `#N`、原因里的"第 N 张"都用它。
 *   新后端 = 实际出板位次 nestOrder（皮名 `皮 N` 也由后端按它命名）；旧结果没有 → 导入编号 index。
 *   ⚠ 只是显示：零件→板归属、轮廓→板对应一律按板下标（bin），不按编号或名字。
 */
export function sheetNoOf(p: { nestOrder?: number; index?: number } | undefined, i = 0): number {
    if (p && Number.isFinite(Number(p.nestOrder))) return Number(p.nestOrder);
    if (p && Number.isFinite(Number(p.index))) return Number(p.index);
    return i + 1;
}

/**
 * ★ 板/皮的**画布显示顺序**（唯一实现，2026-11-24 用户定：按后端实际出板顺序显示，
 *   排满的在前、没排满的最后一张在末尾；不改上传/导入顺序）。
 *
 * 返回"从左到右依次画哪张"（元素 = 板下标 bin，即 costproPlates / containers / 零件 bin 的身份下标）。
 *   · 只改**位置**：板下标、零件→板归属、轮廓→板对应全部不变。
 *   · 每张都有 nestOrder 且互不重复（新后端）→ 按 nestOrder 升序；
 *     否则（旧结果 / live 帧没统计 / 数据不全）→ 原顺序 0..count-1。
 */
export function sheetDisplayOrder(
    nestOrders: ReadonlyArray<number | null | undefined> | null | undefined,
    count: number,
): number[] {
    const identity = Array.from({ length: Math.max(0, count) }, (_, i) => i);
    if (!nestOrders || count <= 1) return identity;
    const keys = identity.map((i) => Number(nestOrders[i]));
    if (!keys.every((k) => Number.isFinite(k)) || new Set(keys).size !== keys.length) return identity;
    return identity.slice().sort((a, b) => keys[a] - keys[b]);
}

/**
 * 把判定结果写回逐板 isLast（给标题用：nestLabelOf 只看 `isLast === true`）。
 * 判不出 → 全部 false（标题只显示一个百分比；用量那边会给出原因）。
 */
export function markLastSheet<T extends NestingPlateMeta>(plates: ReadonlyArray<T> | null | undefined): T[] | null {
    if (!plates) return null;
    const v = lastSheetOf(plates);
    return plates.map((p, pos) => ({ ...p, isLast: v.ok && v.pos === pos }));
}

/**
 * 逐张 Nest 标注文案（**照 Workspace.tsx:506-518 逐行**）。
 *
 *   Nest N (x1): '板名' (利用率%, 长度mm)
 *   官方位次**最后一张**且填充密度>0 → (利用率% / 填充密度%, 长度mm)
 *
 * 为什么只有最后一张有两个百分比（Workspace.tsx:512-513 原文）：
 *   官方 settings.ini `[RemnantSettings] OnlyAssessLastSheetForRemnants = True`
 *   —— 只对最后一张评估余料，所以只有它有第二个数。
 *   ⚠ 判据是 isLast（官方位次），**不是** hasOffcut（已用区域<整板，比官方宽得多）。
 *
 * @param stat  该板元数据（costproPlates[i]）；**调用方须先过 markLastSheet**，
 *              isLast 才是"最后一张"唯一判据（lastSheetOf）的结论
 * @param i     板下标（0 基，拼 "Nest N" 与 "Sheet n" 兜底）
 */
export function nestLabelOf(
    stat: {
        index?: number;
        name?: string;
        utilization?: number;
        fillDensity?: number;
        nestLengthMm?: number;
        usedMm?: number;
        isLast?: boolean;
        /** 引擎实际出板位次（新后端才有）→ "Nest N" 的 N */
        nestOrder?: number;
        /** 官方板尺寸（mm）—— 左上角引号里那串就是它，照官方取 w×h */
        sheetDims?: { w?: number; h?: number };
    } | undefined,
    i = 0,
    /**
     * 覆盖长度（mm）。
     * ★ 2026-11-14：板材模式**不要传这个** —— 后端 stripWidth 在板材模式下是**板长**
     *   而不是已排长度（实测零件从 1 件加到 8 件它恒为板长），传进来会压掉官方
     *   nestLengthMm。它只留给"调用方确实知道更权威的长度"的场景。
     */
    lengthOverrideMm?: number,
): string {
    const st = stat ?? {};
    const utilNm = Number(st.utilization) || 0;
    const fill = Number(st.fillDensity) || 0;
    /*
     * 长度口径（2026-11-14 修正为官方口径优先）：
     *   ① 官方 nestLengthMm（每板）—— 严格照反编译 LayeredSheet.NestLength 算：
     *      取"板起点与零件最大坐标的较大者"，**天然含边距与间距**，
     *      实测会随边距变（边距 10→400mm、边距 200→610mm），正是官方 GUI 那串数字。
     *   ② lengthOverrideMm（调用方明确给的更权威值，板材模式不传）。
     *   ③ usedMm（前端自己量的，只作最后退路 —— 它漏边距与间距，实测 768 vs 真实 787）。
     */
    const nl =
        st.nestLengthMm != null && Number(st.nestLengthMm) > 0
            ? Math.round(Number(st.nestLengthMm))
            : lengthOverrideMm != null && lengthOverrideMm > 0
              ? Math.round(lengthOverrideMm)
              : Math.round(Number(st.usedMm) || 0);
    /*
     * 引号里那串 = **板规格**（官方 GUI 显示 `'2440x1220'`，实测两张截图分别是
     *   '2440x1220' 与 '1220x2440'，就是用户选的宽×长互换后的样子）。
     * 顺序照官方：`{width}:{length}` 的 width=X、length=Y → 拼 `w×h`。
     * 拿不到 sheetDims 才退回后端 name（旧数据/固定板材之外的场景）。
     */
    const dims = st.sheetDims;
    const dimsStr =
        dims && Number.isFinite(Number(dims.w)) && Number.isFinite(Number(dims.h)) && Number(dims.w) > 0 && Number(dims.h) > 0
            ? `${Math.round(Number(dims.w))}x${Math.round(Number(dims.h))}`
            : "";
    const no = sheetNoOf(st, i);
    const nm = dimsStr || st.name || `Sheet ${no}`;
    /*
     * 双百分比 = **isLast && 填充密度>0**（Workspace.tsx:513）。
     * isLast 由 markLastSheet → lastSheetOf 给出（引擎实际出板顺序；只排一张即最后一张），
     * 判不出时为 false → 只显示一个百分比（"没数据就不猜"）。
     */
    const showBoth = st.isLast === true && fill > 0;
    const pct = showBoth ? `${utilNm.toFixed(2)}% / ${fill.toFixed(2)}%` : `${utilNm.toFixed(2)}%`;
    /* Nest 编号 = sheetNoOf（实际出板位次；旧结果 = 导入编号）*/
    return `Nest ${no} (x1): '${nm}' (${pct}, ${nl}mm)`;
}

/**
 * 板材总览行（照 Workspace.tsx:498-502）：
 *   `2000 mm × 1000 mm · used 1950 / 800 mm`
 * 条带总览行（照 L520）：`4880.00 mm × 1000 mm`
 */
export function plateHeaderOf(
    plateL: number,
    plateW: number,
    usedList: readonly number[],
    isStrip: boolean,
): string {
    const L = Math.round(plateL);
    const W = Math.round(plateW);
    if (isStrip) {
        /* 条带：已排长度两位小数 × 材料宽（L520）*/
        return `${(Number(usedList[0]) || 0).toFixed(2)} mm × ${W} mm`;
    }
    const us = usedList.map((u) => Math.round(Number(u) || 0));
    return `${L} mm × ${W} mm` + (us.some((u) => u > 0) ? ` · used ${us.join(" / ")} mm` : "");
}

/**
 * 秒数 → `分:秒`（排样实时用时展示，2026-11-15）。
 * 例：0→"0:00"、45→"0:45"、125→"2:05"、300→"5:00"。
 *
 * 为什么放这里（而不是渲染组件里）：本文件是排版**数字格式化**的唯一归属地
 *   （nestLabelOf / plateHeaderOf 都在这），渲染层只消费。
 *   放组件里就变成"规则写在渲染组件里"，且断言测不到真实实现。
 * 纯函数、无副作用。
 */
export function fmtClock(sec: number): string {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}