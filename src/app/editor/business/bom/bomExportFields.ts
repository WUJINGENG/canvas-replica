/**
 * bomExportFields.ts —— BOM 导出「抬头字段」的唯一来源表
 *
 * ══════ 为什么要这张表 ══════
 * 源项目（CostPro-AI/src/utils/export.js L194-199）的抬头四行八格：
 *
 *   ['产品型号', mn,                     '产品名称', sofaType]
 *   ['面料材质', pick(/头层牛皮|…/, true), '产品规格', reviewData?.productSpec]
 *   ['产品尺寸', reviewData?.productSize, '系统构成', `${groups.length}大系统 / ${bomData.length}项物料`]
 *   ['核算日期', dateStr,                '有效期至', validStr]
 *
 * 本表把每一格的"取什么 / 从哪取 / 没有时怎么办"显式写出来，
 * 让"空值"成为可审阅的规则，而不是漏写或编造。
 *
 * ══════ 数据源核对结果（逐个查过后端与前端源码，不是猜）══════
 * ① 画布级身份（后端 canvasController.js L339-353 上传评审报告时写 canvas.meta）：
 *      nextMeta = { ...prevMeta, supplier,
 *                   productSpec: parsed.productSpec || prevMeta.productSpec || '',
 *                   productSize: parsed.productSize || prevMeta.productSize || '',
 *                   category:    lockedCategory || parsedCategory || prevMeta.category || '',
 *                   sizeM:       parsed.sizeM || prevMeta.sizeM || '' }
 *    前端 CanvasAppRoot.tsx L286-289 把 session.modelNumber / supplier / meta 全传给编辑器。
 *
 * ② 面料材质（源项目 export.js L182-189 的 pick + L196 的正则）：
 *      pick(re, useCat=true) = 在 bomData 里找第一条 name/category/desc 命中 re 的物料，
 *                              拼成 `类别（名称）`（源码注释：标杆「头层牛皮（SG304真皮）」式）
 *      re = /头层牛皮|人造革|真皮|西皮|皮革/
 *   同一句在 PDF 导出 buildProgrammaticPdf.js L215 也出现 → 是导出层的既有口径，不是临时写法。
 *   我们的 BomGroupItem 同样有 name/category/desc → **可照抄**。
 *
 * ⇒ 八格**全部有真实数据源**，不需要任何"编造式填充"。
 *
 * ══════ 空值策略（与源项目视觉一致）══════
 *   blank —— 空格子照写（保留合并区、白底、边框），值写空字符串。
 *            源项目就是 text(v) → '' 写进合并格，导出后是"空白字段"而不是缺行。
 *   不用 omit：抬头是固定四行版式（行高/合并按四行排），少写一行会让下面行号全线偏移。
 *   注：即使每条都有数据源，"取到了空值"仍会发生（例如画布还没上传评审报告、BOM 里没有面料类物料）
 *       → 这时统一走 blank，留空白格而不是报错或写占位符。
 */

/** pick() 需要的最小物料结构（只读，避免与 BomGroupItem 循环依赖）*/
export type BomPickItem = {
    name: string;
    category: string;
    desc: string;
};

/** 抬头字段取值所需的上下文 */
export type BomExportCtx = {
    /** 产品型号 ← canvas.model_number */
    modelNumber: string;
    /** 供应商 ← canvas.supplier（本表暂未用到，留作将来落款）*/
    supplier: string;
    /** 产品规格 ← canvas.meta.productSpec */
    productSpec: string;
    /** 产品尺寸 ← canvas.meta.productSize */
    productSize: string;
    /**
     * 产品类别 ← canvas.meta.category（后端从评审报告推出「功能沙发 / 休闲沙发」）。
     * 源项目用 splitSheetKey(modelNumber).category 推同一结论，字段等价。
     */
    category: string;
    /** BOM 全部明细（拍平后的，用于"面料材质"这类按物料挑值的字段）*/
    items: readonly BomPickItem[];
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
    /** 取值；返回空串 = 取不到 → 按 whenEmpty 处理 */
    of: (ctx: BomExportCtx) => string;
    /** 无值时的处理：blank = 留空格子（源项目默认）*/
    whenEmpty: "blank" | "omit";
    /** 数据来自哪里（必须写真实字段路径/规则出处）*/
    source: string;
    /** 本项目当前是否**确实没有**这个数据源（true = 已知缺口，不是 bug）*/
    missing?: boolean;
};

/**
 * 源项目 export.js L182-189 的 pick()：逐字照抄。
 * 在物料里找**第一条** name/category/desc 命中 re 的，
 * useCat=true → `类别（名称）`；useCat=false → `名称（描述）`。
 */
export function pickBomItem(
    items: readonly BomPickItem[],
    re: RegExp,
    useCat = false,
): string {
    const text = (v: unknown) => String(v ?? "");
    const hit = items.find(
        (it) => re.test(text(it.name)) || re.test(text(it.category)) || re.test(text(it.desc)),
    );
    if (!hit) return "";
    const head = useCat ? text(hit.category) : text(hit.name);
    const tail = useCat ? text(hit.name) : text(hit.desc);
    if (!head) return "";
    return tail ? `${head}（${tail}）` : head;
}

/** 面料材质关键词（源项目 export.js L196 原文）*/
export const FABRIC_RE = /头层牛皮|人造革|真皮|西皮|皮革/;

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
            /* 源项目 export.js L196：pick(/头层牛皮|人造革|真皮|西皮|皮革/, true)
               规则 = 第一条命中正则的物料 → `类别（名称）》 */
            of: (c) => pickBomItem(c.items, FABRIC_RE, true),
            whenEmpty: "blank",
            source: "BOM 明细里第一条 name/category/desc 命中 /头层牛皮|人造革|真皮|西皮|皮革/ 的物料，取「类别（名称）」（源项目 export.js L196）",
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

/** 列出本项目所有"已知缺口"字段（当前为空：八格都有数据源）*/
export function missingBomHeadFields(): BomFieldDef[] {
    return BOM_HEAD_FIELDS.flat().filter((f) => f.missing);
}

/* ══════ 文件名（照源项目 utils/exportNaming.js 的规则）══════
   规则：型号编码 - 文档类型 - 本地日期(YYYY-MM-DD) . 扩展名
     例：KS1311-BOM-2026-10-03.xlsx；无型号时 BOM-2026-10-03.xlsx
   理由（源文件原话）：
     · 型号只取「编码」段（全键太长、带空格括号）
     · 日期用本地日期，不能用 toISOString()（UTC，晚上 8 点后导出会跨到第二天）
     · 分隔符统一 '-'；过滤 Windows 禁用字符，但空格和 '-' 必须保留（型号后缀形如 KS1267-B）
*/
export function buildBomFileName(model: string, exportDate: Date, ext = "xlsx"): string {
    const code = String(model ?? "")
        .trim()
        // 去掉尾部扩展名（万一把源文件名当型号传进来）
        .replace(/\.(xlsx|xls|pdf|zip|csv)$/i, "")
        // Windows 禁用字符 \ / : * ? " < > | 与控制字符一律去掉
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, "")
        .trim();
    const kind = "BOM";
    const date = isoDateOf(exportDate);
    return code ? `${code}-${kind}-${date}.${ext}` : `${kind}-${date}.${ext}`;
}
