/**
 * bomExportFields.ts —— BOM 导出「抬头字段」的唯一来源表
 *
 * ══════ 为什么要这张表 ══════
 * 源项目（CostPro-AI/src/utils/export.js L194-199）的抬头四行八格：
 *
 *   ['产品型号', mn,                     '产品名称', sofaType]
 *   ['面料材质', pick(/头层牛皮|真皮…/), '产品规格', reviewData?.productSpec]
 *   ['产品尺寸', reviewData?.productSize, '系统构成', `${groups.length}大系统 / ${bomData.length}项物料`]
 *   ['核算日期', dateStr,                '有效期至', validStr]
 *
 * 本表把每一格的"取什么 / 从哪取 / 没有时怎么办"显式写出来，
 * 让"留空"成为可审阅的规则，而不是漏写或编造。
 *
 * ══════ 数据源核对结果（逐个查过后端与前端，不是猜）══════
 * 后端 canvasController.js L339-353（上传评审报告时写 canvas.meta）：
 *   nextMeta = { ...prevMeta, supplier,
 *                productSpec: parsed.productSpec || prevMeta.productSpec || '',
 *                productSize: parsed.productSize || prevMeta.productSize || '',
 *                category:    lockedCategory || parsedCategory || prevMeta.category || '',
 *                sizeM:       parsed.sizeM || prevMeta.sizeM || '',
 *                reviewReport: {...} }
 * 前端 CanvasAppRoot.tsx L286-289 把 session.modelNumber / supplier / meta 全传给编辑器。
 *
 * ⇒ 八格里有 **七格** 有真实数据源；唯一真缺口是「面料材质」
 *   （源项目靠 bomData 里的物料关键词正则挑，我们项目没有这份关键词表）。
 *
 * ══════ 空值策略（与源项目视觉一致）══════
 *   blank —— 空格子照写（保留合并区、白底、边框），值写空字符串。
 *            源项目就是 text(v) → '' 写进合并格，导出后是"空白字段"而不是缺行。
 *   本表当前**没有字段用 omit**：抬头是固定四行版式（行高/合并按四行排），
 *   少写一行会让下面所有行号偏移，破坏"一一复刻"。
 */

/** 抬头字段取值所需的上下文（都由画布级身份提供）*/
export type BomExportCtx = {
    /** 产品型号 ← canvas.model_number */
    modelNumber: string;
    /** 供应商 ← canvas.supplier（本表暂未用到，留作将来页脚/落款）*/
    supplier: string;
    /** 产品规格 ← canvas.meta.productSpec */
    productSpec: string;
    /** 产品尺寸 ← canvas.meta.productSize */
    productSize: string;
    /**
     * 产品类别 ← canvas.meta.category（后端从报告推出来的「功能沙发 / 休闲沙发」）。
     * 源项目用 splitSheetKey(modelNumber).category 推同一个值，结论字段其实是同一个。
     */
    category: string;
    /** 系统数（BOM 分组数）*/
    groupCount: number;
    /** 物料条数（BOM 明细行数）*/
    itemCount: number;
    /** 导出时刻（核算日期基准）*/
    exportDate: Date;
};

/** 单个抬头字段的定义 */
export type BomFieldDef = {
    /** 导出表里显示的标签（照源项目原文）*/
    label: string;
    /** 取值；返回空串 = 本项目无此数据 → 按 whenEmpty 处理 */
    of: (ctx: BomExportCtx) => string;
    /** 无值时的处理：blank = 留空格子（源项目默认）*/
    whenEmpty: "blank" | "omit";
    /** 数据来自哪里（必须写真实字段路径；写不出来就说明这条该留空）*/
    source: string;
    /** 本项目当前是否**确实没有**这个数据源（true = 已知缺口，不是 bug）*/
    missing?: boolean;
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** ISO 日期（本地时区；不用 toISOString —— UTC 会让晚间导出跨到第二天）*/
export function isoDateOf(d: Date): string {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 有效期 = 核算日期 + 1 年（源项目 L174-175 同一算法，纯日期计算）*/
export function validUntilOf(d: Date): string {
    const v = new Date(d);
    v.setFullYear(v.getFullYear() + 1);
    return isoDateOf(v);
}

/**
 * 抬头字段表（顺序 = 导出表四行，与源项目 L194-199 逐格对应）：
 * 每行两个字段 —— A 标签 + B:C 合并值 ‖ D 标签 + E:F 合并值。
 */
export const BOM_HEAD_FIELDS: readonly (readonly [BomFieldDef, BomFieldDef])[] = [
    [
        {
            label: "产品型号",
            of: (c) => c.modelNumber,
            whenEmpty: "blank",
            source: "canvas.model_number（评审报告解析后写入）",
        },
        {
            label: "产品名称",
            of: (c) => c.category,
            whenEmpty: "blank",
            source: "canvas.meta.category（后端从评审报告推出：功能沙发/休闲沙发）",
        },
    ],
    [
        {
            label: "面料材质",
            // 源项目：bomData 里用关键词正则（头层牛皮|人造革|真皮|西皮|皮革）挑第一条命中，
            // 拼成「类别（名称）」式。我们项目没有这份物料关键词表 → 留空，不编造。
            of: () => "",
            whenEmpty: "blank",
            source: "源项目靠物料关键词正则挑；本项目无物料关键词表",
            missing: true,
        },
        {
            label: "产品规格",
            of: (c) => c.productSpec,
            whenEmpty: "blank",
            source: "canvas.meta.productSpec（后端 reviewReportParser 解析后写入 meta）",
        },
    ],
    [
        {
            label: "产品尺寸",
            of: (c) => c.productSize,
            whenEmpty: "blank",
            source: "canvas.meta.productSize（同上）",
        },
        {
            label: "系统构成",
            of: (c) => (c.groupCount > 0 ? `${c.groupCount}大系统 / ${c.itemCount}项物料` : ""),
            whenEmpty: "blank",
            source: "BOM 分组数 + 明细行数（导出时实时算，源项目同款文案）",
        },
    ],
    [
        {
            label: "核算日期",
            of: (c) => isoDateOf(c.exportDate),
            whenEmpty: "blank",
            source: "导出时刻（本地时区 ISO 日期）",
        },
        {
            label: "有效期至",
            of: (c) => validUntilOf(c.exportDate),
            whenEmpty: "blank",
            source: "核算日期 + 1 年（源项目 L174-175）",
        },
    ],
];

/** 求值成源项目 FIELDS 的等价结构：[[标签, 值, 标签, 值], ...] */
export function resolveBomHeadFields(ctx: BomExportCtx): [string, string, string, string][] {
    return BOM_HEAD_FIELDS.map(([a, b]) => [a.label, a.of(ctx), b.label, b.of(ctx)]);
}

/** 列出本项目所有"已知缺口"字段（导出日志用，避免把留空当成数据丢失）*/
export function missingBomHeadFields(): BomFieldDef[] {
    return BOM_HEAD_FIELDS.flat().filter((f) => f.missing);
}
