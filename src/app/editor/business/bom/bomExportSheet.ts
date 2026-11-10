/**
 * bomExportSheet.ts —— 构建 BOM 的 worksheet（**逐条照抄**源项目 buildKs1280BomSheet）
 *
 * 来源：CostPro-AI/src/utils/export.js L148-350
 * 版式（沿用源项目注释 L110-119）：
 *   R1 空 / R2 标题（型号+产品类型，A:F 合并）/ R3 副题（A:F）/ R4 空
 *   R5-R8 四行字段（A 标签 + B:C 值 ‖ D 标签 + E:F 值）
 *   R9 空 / R10 起数据区：每块 = 块头(10.5 加粗，底结构线) + [首块表头] + 数据行 + 「XX 合计」行
 *   块间插一空行作留白分组；尾区 = 工程价格 → 合计（13pt 上线）→ 页脚
 *   产品图：G2:I9（锚点几何由此函数返回，供嵌图用）
 *
 * 金额写**活公式**（源项目 L252-260 的核心需求）：
 *   金额 I 列 = G×H；系统小计 = SUM(本块 I)；工程价格 = 各小计逐个相加；合计 = 工程价格
 *   同时写 v 缓存值（= 页面算出的数字）→ 打开即正确，改数自动重算。
 */
/*
 * ⚠ 这里**不导入** xlsx-js-style（它依赖 Node 的 stream，静态导入会把它塞进浏览器首包）。
 *   xlsx 的 API 由调用方（bomExport.ts 的 xlsxOf()）在运行时传进来（见 buildBomSheet 的 xlsx 参数）。
 *   下面只是**编译期类型**，不产生任何运行时代码。
 */
type XlsxApi = typeof import("xlsx-js-style");

import { KSS, KS, SYS_EN, ksHeadCell } from "./bomExportStyles";
import type { BomExportGroup } from "./bomExportData";
import { round6 } from "./bomExportData";

/** 单元格（xlsx-js-style 的 cell 结构，字段与 SheetJS 一致）*/
type Cell = Record<string, unknown>;

/** 构建结果 */
export type BuiltBomSheet = {
    ws: XlsxApi extends never ? never : import("xlsx-js-style").WorkSheet;
    /** 产品图区几何（像素 + 锚点行列），供嵌图等比 contain */
    imgGeom: { imgTopIdx: number; imgBotIdx: number; imgCol0: number; imgCol1: number; boxWpx: number; boxHpx: number };
};

/**
 * @param groups     导出块（已按系统分组、顺序已定）
 * @param headFields 抬头四行八格（由 bomExportFields.resolveBomHeadFields 求值）
 * @param title      标题行文案（源项目：`${型号} ${产品类型}`）
 */
export function buildBomSheet(
    /** xlsx API（运行时传入；本文件不 import 它，见文件头注释）*/
    xlsx: XlsxApi,
    groups: readonly BomExportGroup[],
    headFields: readonly (readonly [string, string, string, string])[],
    title: string,
): BuiltBomSheet {
    const ws = xlsx.utils.aoa_to_sheet([]) as XlsxApi extends never ? never : import("xlsx-js-style").WorkSheet;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];

    const put = (r: number, c: number, cell: Cell) => {
        (ws as Record<string, Cell>)[xlsx.utils.encode_cell({ r, c })] = cell;
    };
    const mc = (r1: number, c1: number, r2: number, c2: number) => merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });
    /** 合并区内每个格都写同样式，否则边框/底色会在合并区中断（源项目 L153-158）*/
    const putMerge = (rowIdx: number, c1: number, c2: number, v: string, style: unknown) => {
        if (c2 > c1) mc(rowIdx, c1, rowIdx, c2);
        put(rowIdx, c1, { v, t: "s", s: style });
        for (let c = c1 + 1; c <= c2; c += 1) put(rowIdx, c, { v: "", t: "s", s: style });
    };

    /* ── 抬头字段（源项目 L219-228）── */
    putMerge(KS.R_TITLE - 1, 0, 5, title, KSS.title);
    putMerge(KS.R_SUB - 1, 0, 5, "物料清单 BOM", KSS.subtitle);
    headFields.forEach(([lb1, v1, lb2, v2], i) => {
        const rowIdx = KS.R_FLD0 - 1 + i;
        put(rowIdx, 0, { v: lb1, t: "s", s: KSS.fldLabel });
        putMerge(rowIdx, 1, 2, v1, KSS.fldValue);
        put(rowIdx, 3, { v: lb2, t: "s", s: KSS.fldLabel });
        putMerge(rowIdx, 4, 5, v2, KSS.fldValue);
    });

    /* ── 行号规划（先算后写：尾区公式要引用各小计行，源项目 L201-217）── */
    const subRows: number[] = [];
    let cur = KS.R_HEAD;
    groups.forEach((g, gi) => {
        if (gi > 0) cur += 1;              // 块间空行
        cur += 1;                          // 块头行
        if (gi === 0) cur += 1;            // 表头行（仅首块）
        cur += g.items.length;             // 数据行
        subRows.push(cur);                 // 小计行
        cur += 1;
    });
    const R_SEP = cur;
    const R_NET = cur + 1;
    const R_TOT = cur + 2;
    const R_FOOT = cur + 4;
    const netTotal = round6(groups.reduce((s, g) => s + g.total, 0));

    /* ── 数据区（源项目 L230-274）── */
    let r = KS.R_HEAD;
    groups.forEach((g, gi) => {
        if (gi > 0) r += 1;
        putMerge(r - 1, 0, 5, g.sys, KSS.blockHeadName);        // 块头中文（A:F）
        putMerge(r - 1, 6, 8, SYS_EN[g.sys] || "", KSS.blockHeadEn); // 块头英文（G:I）
        r += 1;
        if (gi === 0) {
            /* 第一列「系统」留空（块头已标明归属），其余列名 10pt 纯黑加粗（源项目 L238-240）*/
            KS.HEAD.forEach((h, i) => put(r - 1, i, { v: i === 0 ? "" : h, t: "s", s: ksHeadCell(i) }));
            r += 1;
        }
        g.items.forEach((it) => {
            const rowIdx = r - 1;
            put(rowIdx, 0, { v: "", t: "s", s: KSS.sys });
            put(rowIdx, 1, { v: it.process, t: "s", s: KSS.sys });
            put(rowIdx, 2, { v: it.category, t: "s", s: KSS.cat });
            put(rowIdx, 3, { v: it.name, t: "s", s: KSS.name });
            put(rowIdx, 4, { v: it.desc, t: "s", s: KSS.desc });
            put(rowIdx, 5, { v: it.unit, t: "s", s: KSS.unit });
            put(rowIdx, 6, { v: it.quantity, t: "n", s: { ...KSS.num, numFmt: "0.####" } });
            put(rowIdx, 7, { v: it.price, t: "n", s: { ...KSS.num, numFmt: "#,##0.00" } });
            /* 金额 = 数量 × 单价：写活公式，v 是缓存值（源项目 L252-260）*/
            put(rowIdx, 8, { t: "n", f: `G${r}*H${r}`, v: it.amount, s: { ...KSS.num, numFmt: "#,##0.00" } });
            r += 1;
        });
        /* 系统小计：SUM(本块金额列)（源项目 L263-272）*/
        const firstDataRow = r - g.items.length;
        const lastDataRow = r - 1;
        putMerge(r - 1, 0, 7, `${g.sys}  合计`, KSS.subLabel);
        put(r - 1, 8, { t: "n", f: `SUM(I${firstDataRow}:I${lastDataRow})`, v: g.total, s: KSS.subValue });
        r += 1;
    });

    /* ── 尾区（源项目 L276-293）── */
    for (let c = 0; c <= 8; c += 1) put(R_SEP - 1, c, { v: "", t: "s", s: KSS.sep });
    putMerge(R_NET - 1, 0, 7, "工程价格（不含税）", KSS.grandLabel);
    /* 工程价格 = 各系统小计逐个相加（块间夹空行，不能连续 SUM）*/
    put(R_NET - 1, 8, { t: "n", f: subRows.map((sr) => `I${sr}`).join("+"), v: netTotal, s: KSS.grandValue });
    putMerge(R_TOT - 1, 0, 7, "合计（不含税）", KSS.totalLabel);
    put(R_TOT - 1, 8, { t: "n", f: `I${R_NET}`, v: netTotal, s: KSS.totalValue });

    /* 页脚：注记（A:F）+ 页码（G:I）。有效期文案由调用方给（我们用 fields 里的「有效期至」值）*/
    const validUntil = headFields.flat().length ? String(headFields[3]?.[3] ?? "") : "";
    putMerge(R_FOOT - 1, 0, 5, `金额 = 数量 × 单价\u3000｜\u3000本报价单有效期至 ${validUntil}`, KSS.note);
    putMerge(R_FOOT - 1, 6, 8, "1 / 1", KSS.pageNo);

    /* ── 行高（源项目 L295-318）── */
    /* 源项目用 new Array().fill(undefined)；TS 的 RowInfo[] 不接受 undefined，这里按类型 cast（行为一致）*/
    const rh = new Array<import("xlsx-js-style").RowInfo>(R_FOOT);
    const setRh = (excelRow: number, h: number) => { rh[excelRow - 1] = { hpt: h }; };
    setRh(1, KS.ROWH.blank);
    setRh(KS.R_TITLE, KS.ROWH.title);
    setRh(KS.R_SUB, KS.ROWH.subtitle);
    setRh(4, KS.ROWH.blank);
    for (let ex = KS.R_FLD0; ex < KS.R_FLD0 + headFields.length; ex += 1) setRh(ex, KS.ROWH.field);
    setRh(KS.R_FLD0 + headFields.length, KS.ROWH.blank);
    let rr = KS.R_HEAD;
    groups.forEach((g, gi) => {
        if (gi > 0) { setRh(rr, 10); rr += 1; }
        setRh(rr, 30); rr += 1;                                  // 块头 30
        if (gi === 0) { setRh(rr, KS.ROWH.header); rr += 1; }     // 表头 24（仅首块）
        g.items.forEach(() => { setRh(rr, KS.ROWH.data); rr += 1; }); // 数据 22
        setRh(rr, 20); rr += 1;                                  // 小计 20
    });
    setRh(R_SEP, 10);
    setRh(R_NET, 22);
    setRh(R_TOT, KS.ROWH.grand);
    setRh(R_TOT + 1, 10);
    setRh(R_FOOT, KS.ROWH.foot);

    ws["!rows"] = rh;
    ws["!cols"] = KS.COLS.map((w) => ({ width: w }));
    ws["!merges"] = merges;
    ws["!ref"] = xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: R_FOOT - 1, c: 8 } });

    /* 铺满纯白底（源项目 L322-331）：只给写了内容的格套样式不够，空格子在 WPS 里会显灰 */
    for (let row = 0; row < R_FOOT; row += 1) {
        for (let c = 0; c <= 8; c += 1) {
            const addr = xlsx.utils.encode_cell({ r: row, c });
            const wsr = ws as Record<string, Cell>;
            if (!wsr[addr]) wsr[addr] = { v: "", t: "s", s: KSS.blank };
        }
    }

    /* ── 产品图区几何（源项目 L336-349）── */
    const boxWpx = Math.round([6, 7, 8].reduce((a, c) => a + ((KS.COLS[c] || 6) * 7 + 5), 0));
    let boxPt = 0;
    for (let ex = 2; ex <= KS.IMG.row1 + 1; ex += 1) {
        boxPt += ex === KS.R_TITLE ? KS.ROWH.title
            : ex === KS.R_SUB ? KS.ROWH.subtitle
                : (ex === 4 || ex === 1) ? KS.ROWH.blank
                    : KS.ROWH.field;
    }

    return {
        ws,
        imgGeom: {
            imgTopIdx: KS.IMG.row0,
            imgBotIdx: KS.IMG.row1,
            imgCol0: KS.IMG.col0,
            imgCol1: KS.IMG.col1,
            boxWpx,
            boxHpx: Math.round((boxPt * 96) / 72),
        },
    };
}
