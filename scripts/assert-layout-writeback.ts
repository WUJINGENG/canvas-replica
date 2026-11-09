/**
 * 断言 —— 利用率落行（usageWriteback.ts）
 * 每条依据写在 evidence 里，期望值手算。
 */
import { COL, type ReviewRow } from "../src/app/editor/business/reviewRows";
import {
    SHEET_UTILIZATION_COL,
    applyUtilizationPatches,
    roundUtil,
} from "../src/app/editor/business/layout/usageWriteback";

let pass = 0;
const failures: string[] = [];
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}

/** 造一行（12 列；利用率列留空）*/
function row(rid: string, category: string, name: string, util = ""): ReviewRow {
    const c = ["", "", "", "", "", "", "", "", "", "", "", ""];
    c[COL.category] = category;
    c[COL.name] = name;
    c[COL.utilization] = util;
    return { rid, c };
}

/* ══ ① 列号必须来自 COL（不照抄源项目）══ */
/* 源项目 laborWriteBack.js:24 是 8；我们按自己 COL 取 —— 若列序变了这里会自动跟着变 */
eq("利用率列 = COL.utilization", SHEET_UTILIZATION_COL, COL.utilization, "reviewRows.ts:69/80 列定义派生");
eq("利用率列实际下标", SHEET_UTILIZATION_COL, 8, "REVIEW_COLUMNS 第 9 项（0 基 8）");

/* ══ ② 按 rid 精确落行（同名不同行互不影响）══ */
{
    const rows = [row("r1", "环保板材", "夹板", "0.5"), row("r2", "环保板材", "夹板", "0.6")];
    const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.885 }]);
    eq("只改命中行", out.rows[0].c[COL.utilization], "0.885", "laborWriteBack.js:248-252 按 rid 落行");
    eq("同名另一行不动", out.rows[1].c[COL.utilization], "0.6", "rid 身份精确（同名称多行不会被连坐）");
    eq("changed 回报", out.changed, [{ rid: "r1", rowIndex: 0, from: 0.5, to: 0.885 }], "laborWriteBack.js:251");
    eq("unchanged=false", out.unchanged, false, "有改动");
    eq("missing 空", out.missing, [], "全部命中");
}

/* ══ ③ 值没变 → 不算改动（避免无谓整表落盘）══ */
{
    const rows = [row("r1", "海绵", "A", "0.885")];
    const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.885 }]);
    eq("值相同不写", out.unchanged, true, "laborWriteBack.js:250 `to === from` 不算改动");
    eq("行引用不变", out.rows[0] === rows[0], true, "未命中也返回原引用");
}

/* ══ ④ 未命中 → missing（要提示，不静默）══ */
{
    const rows = [row("r1", "海绵", "A")];
    const out = applyUtilizationPatches(rows, [{ rid: "nope", util: 0.9 }]);
    eq("missing 报出", out.missing, ["nope"], "laborWriteBack.js:254 数据异常要提示");
    eq("没改动", out.unchanged, true, "没命中自然没改");
}

/* ══ ⑤ 只覆盖目标列：其余列 + 其它字段原样带走 ══ */
{
    const r: ReviewRow = {
        rid: "r1",
        c: ["环保板材", "夹板", "子件", "2000*1000", "3", "", "", "备注X", "0.5", "12", "", "工艺Y"],
        src: { nodeId: "nodeA", identity: "nodeA|r9" },
        box: [0.1, 0.2, 0.3, 0.4],
        edited: true,
        locked: true,
    };
    const out = applyUtilizationPatches([r], [{ rid: "r1", util: 0.75 }]);
    const next = out.rows[0];
    eq("仅第9列变", next.c[COL.utilization], "0.75", "只覆盖目标列");
    eq(
        "其余列逐字不动",
        next.c.filter((_, i) => i !== COL.utilization),
        r.c.filter((_, i) => i !== COL.utilization),
        "laborWriteBack.js:14-16 行其余字段必须原样带走",
    );
    eq("rid 保留", next.rid, "r1", "行身份不动");
    eq("src 保留", next.src, r.src, "来源指针不动（回写核对表要靠它）");
    eq("box 保留", next.box, r.box, "文字定位框不动");
    eq("edited/locked 保留", [next.edited, next.locked], [true, true], "标记不动");
}

/* ══ ⑥ 4 位小数（源项目 WoodPage.jsx:816 同口径）══ */
{
    eq("roundUtil 4 位", roundUtil(0.8854166666), 0.8854, "Math.round(*10000)/10000");
    const rows = [row("r1", "布类", "B")];
    const out = applyUtilizationPatches(rows, [{ rid: "r1", util: 0.8854166666 }]);
    eq("落表值 4 位", out.rows[0].c[COL.utilization], "0.8854", "同上");
}

/* ══ ⑦ 无效补丁被过滤（没 rid / util 非数）══ */
{
    const rows = [row("r1", "布类", "B", "0.3")];
    const out = applyUtilizationPatches(rows, [
        { rid: "", util: 0.9 },
        { rid: "r1", util: Number.NaN },
    ]);
    eq("无效补丁全过滤", out.unchanged, true, "laborWriteBack.js:234-235 过滤");
}

/* ══ ⑧ 空表 / 空补丁不炸 ══ */
{
    eq("空补丁", applyUtilizationPatches([row("r1", "布类", "B")], []).unchanged, true, "无补丁不改");
    eq("空表", applyUtilizationPatches([], [{ rid: "r1", util: 0.5 }]).missing, ["r1"], "空表 → 全部 missing");
}

console.log(`\n[利用率落行] 通过 ${pass} 条`);
if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log("[利用率落行] 全部通过 ✅");
