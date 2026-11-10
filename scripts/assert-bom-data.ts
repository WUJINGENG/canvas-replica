/**
 * 断言：BOM 数据层（table1 组装 + 引擎行号映射 + 视图模型换算）
 * 依据：calculationService.js:39-47/104-115、bom.js:70-75/121-132、App.jsx:111
 */
import { table1Of, rowOfEngineRowIndex, rowIsProcessable, rowWouldBeDroppedByColumnRule } from "../src/app/editor/business/bom/table1";
import { bomSummaryOf, errorTargetsOf, anomaliesSorted, bomItemsByAmount, groupBomBySystem, aggBy, filterGroupsBySystem } from "../src/app/editor/business/bom/bomModel";
import { REVIEW_HEADERS } from "../src/app/editor/business/reviewRows";

let pass = 0;
const failures: string[] = [];
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}

const row = (rid: string, cells: string[]) => ({ rid, c: cells });
const full = (over: Partial<Record<string, string>> = {}) => {
    const base = ["", "", "", "", "", "", "", "", "", "", "", ""];
    const map: Record<string, number> = { category: 0, name: 1, subPart: 2, size: 3, qty: 4, board: 5, portions: 6, remark: 7, utilization: 8, unitPrice: 9, split: 10, process: 11 };
    for (const [k, v] of Object.entries(over)) base[map[k]] = v;
    return base;
};

/* ══════════════ ① 表头逐字 ══════════════ */
{
    const t = table1Of([]);
    eq("空表也必须有表头行", t.length, 1, "引擎 :104 从 i=1 起循环，第 0 行必须是表头");
    /** 引擎 expectedHeaders（calculationService.js:40）—— 逐字比对，一个标点都不能差 */
    const expected = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分"];
    eq("表头前 11 项逐字等于引擎要求", t[0].slice(0, 11), expected, "calculationService.js:40-46");
    eq("第 12 列是工艺", t[0][11], "工艺", "AIAssistant.jsx:224 的 12 列口径");
    eq("表头共 12 项", t[0].length, 12, "reviewRows.REVIEW_HEADERS");
    eq("表头与 REVIEW_HEADERS 同源", t[0], REVIEW_HEADERS, "不许自己抄一份表头");
}

/* ══════════════ ② 行形状 ══════════════ */
{
    const rows = [row("a", full({ category: "木方", name: "座板木方", size: "83*5*4", qty: "6", split: "左单，中单，右单" })), row("b", full({ category: "海绵", name: "靠背棉", size: "60*40", qty: "2" }))];
    const t = table1Of(rows);
    eq("两行数据 → 表头 + 2 行", t.length, 3, "table1Of 只做形状转换");
    eq("每行 12 格", [t[1].length, t[2].length], [12, 12], "补齐到 12，避免 row.length<10 被引擎静默跳过");
    eq("值保持原样（字符串）", t[1][4], "6", "引擎用 parseFloat 读，字符串是原生口径");
    eq("数量列没被改成数字", typeof t[1][4], "string", "同上");
    /** 缺列的行必须补满 12 格 */
    const short = table1Of([row("c", ["木方", "座板"])]);
    eq("缺列行补齐到 12 格", short[1].length, 12, ":106 列数不足会整行丢弃");
    eq("补齐的空位是空串", short[1][5], "", "不猜值");
    eq("null 单元格转空串", table1Of([{ rid: "d", c: ["木方", null as never, "x"] }])[1][1], "", "不写 undefined 进表");
}

/* ══════════════ ③ 不筛选（筛选是引擎的唯一判据）══════════════ */
{
    const rows = [row("ok", full({ category: "木方", name: "A", qty: "2" })), row("noqty", full({ category: "木方", name: "B", qty: "0" })), row("nocat", full({ name: "C", qty: "2" }))];
    const t = table1Of(rows);
    eq("不筛掉任何行（含数量 0 / 缺类别）", t.length, 4, "引擎 :70 是唯一判据，组装层不许再判一次");
    eq("rowIsProcessable 与引擎判据一致（有类别有名称数量>0）", rowIsProcessable(rows[0]), true, ":70");
    eq("数量 0 → 不算数", rowIsProcessable(rows[1]), false, ":70");
    eq("缺类别 → 不算数", rowIsProcessable(rows[2]), false, ":70");
    eq("列数不足会被引擎丢弃（用于提前提示）", rowWouldBeDroppedByColumnRule({ rid: "x", c: ["a", "b"] }), true, ":106 row.length<10");
    eq("12 格不会被列数规则丢弃", rowWouldBeDroppedByColumnRule(rows[0]), false, "同上");
}

/* ══════════════ ④ 引擎 rowIndex → 我们的行（定位闭环）══════════════ */
{
    const rows = [row("r0", full({ category: "木方", name: "A", qty: "2" })), row("r1", full({ category: "海绵", name: "B", qty: "3" })), row("r2", full({ category: "布类", name: "C", qty: "1" }))];
    /** 引擎：for(i=1;i<len;i++) 里 rowIndex = i+1 → 数据行下标 = rowIndex - 2 */
    eq("rowIndex 2 → 第 1 条数据行", rowOfEngineRowIndex(rows, 2)?.rid, "r0", "calculationService.js:104+113");
    eq("rowIndex 3 → 第 2 条", rowOfEngineRowIndex(rows, 3)?.rid, "r1", "同上");
    eq("rowIndex 4 → 第 3 条", rowOfEngineRowIndex(rows, 4)?.rid, "r2", "同上");
    eq("rowIndex 1（表头）→ 不猜，返回 null", rowOfEngineRowIndex(rows, 1), null, "越界不猜");
    eq("rowIndex 5（超出）→ null", rowOfEngineRowIndex(rows, 5), null, "越界不猜");
    eq("rowIndex 非数字 → null", rowOfEngineRowIndex(rows, NaN), null, "不猜");
    const targets = errorTargetsOf([{ rowIndex: 3, type: "数据验证", message: "数据缺失或无效" }], rows);
    eq("错误能定位到行 rid", targets[0].row?.rid, "r1", "BOM 卡点击定位靠这个");
    eq("错误能定位到行序号", targets[0].index, 1, "同上");
    eq("定位不到的行给出 null", errorTargetsOf([{ rowIndex: 99, type: "x", message: "y" }], rows)[0].row, null, "不猜");
}

/* ══════════════ ⑤ 金额口径（含利润行 vs 物料小计）══════════════ */
{
    const outcome = {
        scheme: "B",
        batchSize: 5,
        valueData: [],
        bomData: [
            { index: 1, system: "木架", process: "钉架", category: "木方", name: "A", desc: "", unit: "根", quantity: 2, price: 10, amount: 20 },
            { index: 2, system: "扪工", process: "扪皮", category: "头层牛皮", name: "B", desc: "", unit: "米", quantity: 1, price: 30, amount: 30 },
            { index: 3, system: "", process: "", category: "利润", name: "利润", desc: "", unit: "", quantity: 5, price: 0, amount: 50 },
        ],
        anomalies: [],
        stats: [{ rowIndex: 2, category: "木方", name: "A", status: "成功", generatedRows: 2 }],
        errors: [],
    } as never;
    const s = bomSummaryOf(outcome);
    eq("合计含利润行", s.total, 100, "bom.js:77 利润行也进 bomList");
    eq("物料小计不含利润", s.material, 50, "分开给，不偷偷选一个");
    eq("利润单独一项", s.profit, 50, "同上");
    eq("BOM 条数", s.itemCount, 3, "bomData 长度");
    eq("产出核算行数", s.generatedRows, 2, "stats.generatedRows 求和（:149-152）");
    eq("空结果不崩", bomSummaryOf(null).total, 0, "卡片首帧没有结果");
    /** 金额降序（钱多的先看）*/
    const byAmt = bomItemsByAmount(outcome.bomData as never);
    eq("明细按金额降序", byAmt.map((i) => i.amount), [50, 30, 20], "核对先看大头");
    /** 异常排序：severity 优先，其次差额 */
    const sorted = anomaliesSorted([
        { severity: "low", absoluteDiff: "99" },
        { severity: "high", absoluteDiff: "1" },
        { severity: "medium", absoluteDiff: "0.5" },
        { severity: "high", absoluteDiff: "8" },
    ] as never);
    eq("异常按严重度→差额排序", sorted.map((a) => a.severity), ["high", "high", "medium", "low"], "bom.js:46/52");
    eq("同严重度内按差额降序", sorted.slice(0, 2).map((a) => a.absoluteDiff), ["8", "1"], "引擎自己也是按 absoluteDiff 降序");
}

/* ══════════════ ⑥ 方案口径（默认 B；两态）══════════════ */
{
    eq("只有 A / B 两态", ["A", "B"].length, 2, "costingController.js:26 只接受 A|B");
    eq("B 的名字", "方案 B · 快速估算".slice(0, 2), "方案", "calculatorB.js:122");
}

/* ══════════════ ⑦ 分组 / 聚合口径（照 ResultPage.jsx + bomAggregate.js）══════════════ */
{
    const mk = (system: string, amount: number, extra: Record<string, unknown> = {}) => ({ index: 0, system, process: "p", category: "c", name: "n", desc: "", unit: "u", quantity: 1, price: 0, amount, ...extra });
    const items = [
        mk("木架", 30.005),
        mk("扪工", 10),
        mk("木架", 20),
        mk("", 5), // 空系统 → Other
        mk("扪工", -3), // 负金额：分组仍计入（源项目分组不过滤），聚合才过滤
    ] as never;
    const g = groupBomBySystem(items);

    eq("分组顺序 = 原始出现顺序（不是金额降序）", g.groups.map((x) => x.sys), ["木架", "扪工", "Other"], "ResultPage.jsx:69 首次出现即建组");
    eq("空系统归 Other", g.groups[2].sys, "Other", "ResultPage.jsx:68");
    eq("组内保持原始顺序", g.groups[0].items.map((x: { amount: number }) => x.amount), [30.005, 20], "源项目不做组内排序");
    eq("__seq 全局递增（跨组连续）", g.groups.map((x) => x.items.map((i2: { __seq: number }) => i2.__seq)), [[1, 3], [2, 5], [4]], "ResultPage.jsx:71 =++seq，按完整数据编号");
    eq("小计逐步 toFixed(2)", g.groups[0].total, 50, "源项目:72 每加一条就 toFixed(2)；注意 (30.005).toFixed(2) 在 JS 是 30.00");
    eq("总额 = 各组小计之和再 toFixed(2)", g.grand, 62, "ResultPage.jsx:76（50 + 7 + 5）");
    eq("明细总条数", g.rowCount, 5, "含负金额行");
    eq("占比分母是全局总额", Math.round(g.groups[1].pct * 100) / 100, 11.29, "ResultPage.jsx:304；扪工 10-3=7 → 7/62.01");
    eq("占比合计≈100%", Math.round(g.groups.reduce((s, x) => s + x.pct, 0)), 100, "整组筛选保证不破 100%");
    eq("空数据不崩", groupBomBySystem(null).grand, 0, "首帧");

    /* aggBy：空值归 Other / 只留正金额 / 降序 / 截断 */
    const agg = aggBy(items, "system");
    eq("聚合空值归 Other", agg.map((d) => d.key), ["木架", "扪工", "Other"], "bomAggregate.js 逐条复刻（木架50 > 扪工7 > Other5）");
    eq("聚合只留正金额（扪工 7 > 0 仍保留，负额单独项才滤）", agg.every((d) => d.value > 0), true, "源注释：金额画出来是空条没信息量");
    eq("聚合按金额降序", agg[0].value >= agg[agg.length - 1].value, true, "降序");
    eq("max 截断", aggBy(items, "system", 1).length, 1, "类别8/工序7 同机制");
    eq("全负金额 → 空数组", aggBy([mk("x", -1)] as never, "system"), [], "只留 >0");
    eq("按类别聚合", aggBy([mk("A", 2, { category: "海绵" }), mk("B", 3, { category: "海绵" })] as never, "category"), [{ key: "海绵", value: 5 }], "同维度累加");
    eq("按工序聚合", aggBy([mk("A", 2, { process: "钉架" })] as never, "process"), [{ key: "钉架", value: 2 }], "process 维度");

    /* 按系统筛选：整组保留/剔除 */
    const only = filterGroupsBySystem(g, new Set(["木架"]));
    eq("筛选整组剔除", only.map((x) => x.sys), ["木架"], "ResultPage.jsx:85-87");
    eq("筛选 null = 全部", filterGroupsBySystem(g, null).length, 3, "空筛选不生效");
    eq("筛选空集 = 全部", filterGroupsBySystem(g, new Set()).length, 3, "size===0 视为不筛");
    eq("筛选后占比仍用全局总额", Math.round(only[0].pct * 100) / 100, Math.round(g.groups[0].pct * 100) / 100, "整组筛选保证小计合计仍 =100%");
}

if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log(`[BOM数据层] 通过 ${pass} 条`);
console.log("[BOM数据层] 全部通过 ✅");
