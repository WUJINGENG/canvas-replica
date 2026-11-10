/**
 * bomExportStyles.ts —— BOM 导出 xlsx 的样式常量（**逐条照抄**源项目）
 *
 * 来源：CostPro-AI/src/utils/export.js L8-64、L120-126
 * 口径：色板/字号/对齐全部取自参考文件《KS1280 功能沙发 物料清单（原研哉设计）.xlsx》，
 *       本文件不新增任何颜色 —— 只做"原名 → 本项目命名"的搬运。
 *
 * 为什么单独成文件：
 *   这些是**纯数据常量**（不含逻辑），与 worksheet 构建分开后，
 *   将来要调版式只改这里，不必翻构建函数。
 */

/* ══════ 灰阶四阶（信息权重映射）══════ */
export const KS_INK = "FF1A1A1A";   // 主：型号/字段值/块头/小计金额/合计
export const KS_DATA = "FF262626";  // 数据：名称/数量/单价/金额
export const KS_DESC = "FF595959";  // 描述
export const KS_LABEL = "FF808080"; // 标签/表头/工序/类别/单位/小计标签
export const KS_FAINT = "FFB3B3B3"; // 极淡：副题/英文注释/页脚
export const KS_LINE = "FF999999";       // 结构线（块头底）
export const KS_LINE_SOFT = "FFBFBFBF";  // 小计底线

/* ══════ 字体与对齐小工具 ══════ */
export const ksFont = (sz: number, rgb: string) => ({ name: "微软雅黑", sz, color: { rgb } });
export const ksBold = (sz: number, rgb: string) => ({ name: "微软雅黑", sz, color: { rgb }, bold: true });
export const ksAlign = (h: string, v = "center") => ({ horizontal: h, vertical: v });
export const ksTopMedium = (rgb: string) => ({ top: { style: "medium", color: { rgb } } });

/** 表头九列的对齐（左/左/左/左/左/中/右/右/右）*/
export const KS_HEAD_ALIGN = ["left", "left", "left", "left", "left", "center", "right", "right", "right"];

/** 表格底色：统一纯白（源项目 L54-58：WPS/部分软件会把"无填充"渲染成灰）*/
export const KS_WHITE_FILL = { patternType: "solid", fgColor: { rgb: "FFFFFFFF" } };

/* ══════ 各用途样式（源项目 KSS）══════ */
export const KSS = {
    title: { font: ksBold(16, KS_INK), alignment: ksAlign("left", "bottom") },
    subtitle: { font: ksFont(11, KS_INK), alignment: ksAlign("left") },
    fldLabel: { font: ksFont(9, KS_INK), alignment: ksAlign("left") },
    fldValue: { font: ksFont(9, KS_INK), alignment: ksAlign("left") },
    sys: { font: ksFont(10, KS_INK), alignment: ksAlign("left") },
    cat: { font: ksFont(10, KS_INK), alignment: ksAlign("left") },
    name: { font: ksFont(10, KS_INK), alignment: ksAlign("left") },
    desc: { font: ksFont(10, KS_INK), alignment: ksAlign("left") },
    unit: { font: ksFont(10, KS_INK), alignment: ksAlign("center") },
    num: { font: ksFont(10, KS_INK), alignment: ksAlign("right") },
    blockHeadName: {
        font: ksBold(10.5, KS_INK),
        alignment: ksAlign("left"),
        border: { bottom: { style: "thin", color: { rgb: KS_LINE } } },
    },
    blockHeadEn: {
        font: ksFont(8, KS_FAINT),
        alignment: ksAlign("right"),
        border: { bottom: { style: "thin", color: { rgb: KS_LINE } } },
    },
    subLabel: {
        font: ksBold(9, KS_INK),
        alignment: ksAlign("right"),
        border: { bottom: { style: "thin", color: { rgb: KS_LINE_SOFT } } },
    },
    subValue: {
        font: ksBold(9, KS_INK),
        alignment: ksAlign("right"),
        border: { bottom: { style: "thin", color: { rgb: KS_LINE_SOFT } } },
        numFmt: "#,##0.00",
    },
    sep: { font: { name: "Calibri", sz: 11 }, alignment: ksAlign("general", "bottom") },
    blank: { font: ksFont(10, KS_INK), alignment: ksAlign("left") },
    grandLabel: { font: ksFont(9, KS_INK), alignment: ksAlign("right") },
    grandValue: { font: ksFont(10, KS_INK), alignment: ksAlign("right"), numFmt: "#,##0.00" },
    totalLabel: { font: ksBold(10, KS_INK), alignment: ksAlign("right"), border: ksTopMedium(KS_INK) },
    totalValue: {
        font: ksBold(13, KS_INK),
        alignment: ksAlign("right"),
        border: ksTopMedium(KS_INK),
        numFmt: "#,##0.00",
    },
    note: { font: ksFont(7.5, KS_FAINT), alignment: ksAlign("left") },
    pageNo: { font: ksFont(7.5, KS_FAINT), alignment: ksAlign("right") },
} as const;

/** 给所有样式套纯白底（照源项目 L59 的做法）*/
for (const s of Object.values(KSS)) {
    if (s && typeof s === "object") (s as Record<string, unknown>).fill = KS_WHITE_FILL;
}

/** 表头单元格样式（源项目 ksHeadCell）*/
export const ksHeadCell = (i: number) => ({
    font: ksBold(10, KS_INK),
    alignment: ksAlign(KS_HEAD_ALIGN[i] ?? "left"),
    fill: KS_WHITE_FILL,
});

/* ══════ 系统英文名（源项目 SYS_EN，块头右侧 8pt 极淡）══════ */
export const SYS_EN: Record<string, string> = {
    框架系统: "Frame System",
    填充系统: "Fill System",
    填充物: "Filling",
    面料系统: "Fabric System",
    辅料系统: "Auxiliary System",
    配件系统: "Fittings System",
    五金配件: "Hardware System",
    包装系统: "Packaging System",
    包装物流: "Packing & Logistics",
    人工费用: "Labor Cost",
    人工: "Labor",
    利润: "Profit",
    费用: "Expense",
    其他: "Others",
};

/* ══════ 版式几何（源项目 KS，L120-126）══════ */
export const KS = {
    /** A..I 九列宽（严格对齐参考文件；描述列 46 最宽）*/
    COLS: [13, 11, 13, 16, 46, 8, 12, 11, 13] as number[],
    /** 表头九列名（第一列「系统」在导出时留空 —— 块头已标明归属）*/
    HEAD: [
        "系统",
        "工序",
        "物料类别",
        "物料名称",
        "物料描述（规格·参数）",
        "单位",
        "数量",
        "单价",
        "金额",
    ] as string[],
    /** 行高（pt）*/
    ROWH: { blank: 12, title: 34, subtitle: 21, field: 21, header: 24, data: 22, grand: 28, foot: 18 },
    /** 固定行（Excel 1-based）：标题 2 / 副题 3 / 字段起 5 / 第一块块头 10 */
    R_TITLE: 2,
    R_SUB: 3,
    R_FLD0: 5,
    R_HEAD: 10,
    /** 产品图区 G2:I9（0-based 行列）*/
    IMG: { col0: 6, col1: 8, row0: 1, row1: 8 },
};
