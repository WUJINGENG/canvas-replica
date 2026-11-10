/**
 * assert-transform.ts —— 变换算法层断言（逐条对着源项目行为）
 *
 * 覆盖：
 *   A 规格切分/排序       B ×N 展开（配对规则）    C 删规格
 *   D 段长预填            E 规格标识（米数）        F 7 种变换
 *   G 两个 apply          H 顺序敏感性（先加减后删）
 *
 * 期望值来源：CostPro-AI/src/labor-test/costingTransform.js 的注释示例 + 逐行读出的规则。
 */
import { COL, REVIEW_HEADERS } from "@/app/editor/business/reviewRows";
import {
    splitSpecs, sortSpecs, expandSpecList, removeSpecFrom,
    estimateSegmentLength, buildSpecLabel, joinLenBase,
} from "@/app/editor/business/transform/transformSpec";
import {
    applyTransforms, applyReviewTransforms, classifyPart,
    PROP_SCALE_CATEGORIES, type TransformOp,
} from "@/app/editor/business/transform/transformModel";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, extra?: unknown) => {
    if (cond) pass += 1;
    else { fail += 1; console.log(`  ✗ ${name}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (name: string, actual: unknown, expect: unknown) => {
    ok(name, JSON.stringify(actual) === JSON.stringify(expect), { actual, expect });
};

/* ══════ 构造 table1：表头 + 数据行 ══════ */
const mkRow = (o: Partial<Record<"category" | "name" | "subPart" | "size" | "qty" | "board" | "portions" | "remark" | "utilization" | "unitPrice" | "split" | "process", string>>) => {
    const r = new Array<string>(REVIEW_HEADERS.length).fill("");
    r[COL.category] = o.category ?? "";
    r[COL.name] = o.name ?? "";
    r[COL.subPart] = o.subPart ?? "";
    r[COL.size] = o.size ?? "";
    r[COL.qty] = o.qty ?? "";
    r[COL.board] = o.board ?? "";
    r[COL.portions] = o.portions ?? "";
    r[COL.remark] = o.remark ?? "";
    r[COL.utilization] = o.utilization ?? "";
    r[COL.unitPrice] = o.unitPrice ?? "";
    r[COL.split] = o.split ?? "";
    r[COL.process] = o.process ?? "";
    return r;
};
const table1 = (rows: string[][]) => [REVIEW_HEADERS.slice(), ...rows];
const body = (t: string[][]) => t.slice(1);

/* ══════ A 规格切分 / 排序 ══════ */
eq("A1 逗号切分", splitSpecs("左单，右双"), ["左单", "右双"]);
eq("A2 加号切分", splitSpecs("左单+右双"), ["左单", "右双"]);
eq("A3 顿号切分", splitSpecs("左单、右双"), ["左单", "右双"]);
eq("A4 半角逗号", splitSpecs("左单,右双"), ["左单", "右双"]);
eq("A5 不去重", splitSpecs("中单，中单"), ["中单", "中单"]);
eq("A6 去内部空格", splitSpecs("左 单"), ["左单"]);
eq("A7 空值", splitSpecs(""), []);
eq("A8 左中右排序", sortSpecs(["右双", "中单", "左单"]), ["左单", "中单", "右双"]);
eq("A9 中居中（2 其余）", sortSpecs(["右双", "中单", "左单"]), ["左单", "中单", "右双"]);
eq("A10 无中只换左右（大座原位）", sortSpecs(["大座", "右双", "左单"]), ["大座", "左单", "右双"]);
eq("A11 单个不变", sortSpecs(["左单"]), ["左单"]);

/* ══════ B ×N 展开 ══════ */
{
    const r = expandSpecList(["右双"], "右双", 2);
    eq("B1 右双 ×2 → 左双+右双（左在前）", r.list, ["左双", "右双"]);
    ok("B2 changed=true", r.changed && r.matched);
}
{
    const r = expandSpecList(["左单"], "左单", 2);
    eq("B3 左单 ×2 → 左单+右单", r.list, ["左单", "右单"]);
}
{
    const r = expandSpecList(["中单"], "中单", 3);
    eq("B4 中单 ×3 → 重复三次", r.list, ["中单", "中单", "中单"]);
}
{
    const r = expandSpecList(["左单"], "右单", 2);
    ok("B5 规格不在列表 → matched=false", r.matched === false && r.changed === false);
}
{
    const r = expandSpecList(["左单"], "左单", 1);
    ok("B6 factor=1 → changed=false", r.matched === true && r.changed === false);
}
{
    const r = expandSpecList(["右双"], "右双", 2, ["左双", "右双", "大座"]);
    eq("B7 overrideSpecs 项数说了算", r.list.length, 3);
}

/* ══════ C 删规格 ══════ */
{
    const r = removeSpecFrom(["左单", "中单", "右单"], "中单");
    eq("C1 删中单", r.list, ["左单", "右单"]);
    ok("C2 matched", r.matched);
}
{
    const r = removeSpecFrom(["中单", "中单"], "中单");
    eq("C3 重复项全删", r.list, []);
}
{
    const r = removeSpecFrom(["左单"], "右单");
    ok("C4 不存在 → matched=false", r.matched === false);
}

/* ══════ D 段长预填 ══════ */
eq("D1 315 ÷ 3 = 105", estimateSegmentLength("315*104*87", 3), 105);
eq("D2 无数字 → 空串", estimateSegmentLength("无尺寸", 3), "");
eq("D3 规格数 0 当 1", estimateSegmentLength("300", 0), 300);

/* ══════ E 规格标识 ══════ */
eq("E1 316 → 3.16米(座型)", buildSpecLabel("316*104*87", "左单+右单"), "3.16米(左单+右单)");
eq("E2 已是米数", buildSpecLabel("3.2*1.04", "左单"), "3.2米(左单)");
eq("E3 全套不写出", buildSpecLabel("316", "全套"), "3.16米");
eq("E4 无尺寸只回规格", buildSpecLabel("", "左单"), "左单");
eq("E5 joinLenBase 有基准", joinLenBase(237.5, 250), "237.5#250");
eq("E6 joinLenBase 无基准", joinLenBase(237.5, 0), "237.5");

/* ══════ F 7 种变换 ══════ */
/* F1 删规格：数量按比例（每组件需求量不变）*/
{
    const t = table1([
        mkRow({ category: "夹板", qty: "3", split: "左单，右双" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "deleteSpec", spec: "左单" }]));
    eq("F1 删规格后拆分", out[0][COL.split], "右双");
    eq("F2 删规格后数量 = 3×1/2 = 1.5", out[0][COL.qty], "1.5");
}
/* F3 删到没剩余 → 整行删（只剩表头）*/
{
    const t = table1([mkRow({ category: "夹板", qty: "1", split: "左单" })]);
    const out = applyTransforms(t, [{ type: "deleteSpec", spec: "左单" }]);
    eq("F3 无剩余规格 → 删行", out.length, 1);
}
/* F4 ×N：每组件需求量不变（源注释例子 Q=1.5 右双 → ×2 → Q=3）*/
{
    const t = table1([mkRow({ category: "夹板", qty: "1.5", split: "右双" })]);
    const out = body(applyTransforms(t, [{ type: "multiplySpec", spec: "右双", factor: 2 }]));
    eq("F4 ×2 后拆分", out[0][COL.split], "左双，右双");
    eq("F5 ×2 后数量 = 1.5÷1×2 = 3", out[0][COL.qty], "3");
}
/* F6 部件过滤：目标部件保留、全套保留、其余删 */
{
    const t = table1([
        mkRow({ category: "夹板", subPart: "座架", qty: "1", split: "左单" }),
        mkRow({ category: "夹板", subPart: "手架", qty: "1", split: "左单" }),
        mkRow({ category: "螺丝", subPart: "手架", qty: "1", split: "全套" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "filterPart", part: "座架" }]));
    eq("F6 只剩座架 + 全套行", out.length, 2);
    ok("F7 全套行保留", out.some((r) => r[COL.split] === "全套"));
    eq("F8 部件分类", classifyPart("右扶手"), "手架");
    eq("F9 部件分类 床头", classifyPart("床头屏"), "屏架");
}
/* F10 加减尺寸 · 比例缩放分支（源注释例子：充包棉 2.1 / 统一长83 / 等份2 / 减10 → ≈1.973）
   ⚠ 源项目 joinLenBase 不做四舍五入，尺寸串里就是完整浮点（注释里的 1.973 是约等于）→ 按数值比对 */
{
    const t = table1([
        mkRow({ category: "充包棉", size: "2.1", qty: "1", board: "83", portions: "2", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
    const m = String(out[0][COL.size]).match(/^([\d.]+)#([\d.]+)$/);
    ok("F10 充包棉比例缩放 2.1÷83×(83−5)≈1.973", !!m && Math.abs(parseFloat(m[1]) - 1.973) < 0.001, out[0][COL.size]);
    ok("F10b 基准长 = 原长 2.1", !!m && m[2] === "2.1", out[0][COL.size]);
}
/* F11 比例缩放 · 钉架枪钉（源注释例子：250 / 统一长200 / 等份1 / 减10 → 237.5）*/
{
    const t = table1([
        mkRow({ category: "钉架枪钉", size: "250", qty: "1", board: "200", portions: "1", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
    eq("F11 钉架枪钉 250÷200×190=237.5", out[0][COL.size], "237.5#250");
}
/* F12 线性分支：夹板 300 / 等份1 / 减10 → 290（无基准长标记）*/
{
    const t = table1([
        mkRow({ category: "夹板", size: "300*104", qty: "1", board: "200", portions: "1", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
    eq("F12 夹板线性 300−10=290", out[0][COL.size], "290*104");
}
/* F13 包板 G / 空 → 跳过 */
{
    const t = table1([
        mkRow({ category: "夹板", size: "300", qty: "1", board: "G", split: "左单" }),
        mkRow({ category: "夹板", size: "300", qty: "1", board: "", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "adjustSize", delta: -10 }]));
    eq("F13 包板 G 不改", out[0][COL.size], "300");
    eq("F14 包板空不改", out[1][COL.size], "300");
}
/* F15 连续两次变换：比例按当前长相乘，基准长不漂移（源注释 L381-383 的坑）*/
{
    const t = table1([
        mkRow({ category: "钉架枪钉", size: "250", qty: "1", board: "200", portions: "1", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [
        { type: "adjustSize", delta: -10 },
        { type: "adjustSize", delta: -10 },
    ]));
    /* 第一次 250→237.5（基准 250）；第二次 237.5÷200×190 = 225.625（基准仍 250）*/
    eq("F15 二次变换 = 225.625#250", out[0][COL.size], "225.625#250");
}
/* F16 统一改单价 */
{
    const t = table1([
        mkRow({ category: "夹板", name: "A", unitPrice: "10", split: "左单" }),
        mkRow({ category: "夹板", name: "B", unitPrice: "20", split: "左单" }),
        mkRow({ category: "木方", name: "C", unitPrice: "30", split: "左单" }),
    ]);
    const out1 = body(applyTransforms(t, [{ type: "setPrice", category: "夹板", price: 5 }]));
    eq("F16 类别匹配全改", [out1[0][COL.unitPrice], out1[1][COL.unitPrice], out1[2][COL.unitPrice]], ["5", "5", "30"]);
    const out2 = body(applyTransforms(t, [{ type: "setPrice", category: "夹板", name: "B", price: 7 }]));
    eq("F17 名称限定只改 B", [out2[0][COL.unitPrice], out2[1][COL.unitPrice]], ["10", "7"]);
}
/* F18 统一改利用率 */
{
    const t = table1([
        mkRow({ category: "海绵", utilization: "0.8", split: "左单" }),
        mkRow({ category: "夹板", utilization: "0.9", split: "左单" }),
    ]);
    const out = body(applyTransforms(t, [{ type: "setUtil", category: "海绵", util: 0.85 }]));
    eq("F18 利用率改 0.85", out[0][COL.utilization], "0.85");
    eq("F19 其他类别不动", out[1][COL.utilization], "0.9");
}
/* F20 空操作保护：参数无效 → 原样返回（不做白重算）*/
{
    const t = table1([mkRow({ category: "夹板", unitPrice: "10", split: "左单" })]);
    const out = applyTransforms(t, [{ type: "setPrice", category: "", price: 5 }]);
    ok("F20 类别空 → 原样", JSON.stringify(out) === JSON.stringify(t));
}
/* F21 行守卫：表头 / 列数 < 10 的行原样保留 */
{
    const short = ["夹板", "A"];
    const t = [REVIEW_HEADERS.slice(), short as string[]];
    const out = applyTransforms(t, [{ type: "adjustSize", delta: -10 }]);
    eq("F21 列数<10 的行原样保留", out, t);
}

/* ══════ G applyReviewTransforms ══════ */
{
    const r = applyReviewTransforms({ productSpec: "左单+中单+右单", productSize: "315*104*87" }, [
        { type: "deleteSpec", spec: "中单", segmentLength: 105 },
    ]);
    eq("G1 删规格后 productSpec", r?.productSpec, "左单+右单");
    eq("G2 尺寸减一段 315−105=210", r?.productSize, "210*104*87");
}
{
    const r = applyReviewTransforms({ productSpec: "左单", productSize: "300" }, [
        { type: "adjustSize", delta: 10 },
    ]);
    eq("G3 全部规格加 10（1 个规格 → +10）", r?.productSize, "310");
}
{
    const r = applyReviewTransforms({ productSpec: "左单+右单", productSize: "300" }, [
        { type: "adjustSize", delta: 10 },
    ]);
    eq("G4 两个规格各加 10 → +20", r?.productSize, "320");
}
{
    const r = applyReviewTransforms({ productSpec: "左单", productSize: "300" }, [
        { type: "adjustSize", delta: 10, spec: "左单" },
    ]);
    eq("G5 指定规格 → 只 +10", r?.productSize, "310");
}
{
    const r = applyReviewTransforms({ productSpec: "左单", productSize: "300" }, [
        { type: "multiplySpec", spec: "左单", factor: 2, segmentLength: 150 },
    ]);
    eq("G6 ×N 加一段长", r?.productSize, "450");
}
{
    /* 尺寸文本数字不在开头 */
    const r = applyReviewTransforms({ productSpec: "左单", productSize: "W300*D100" }, [
        { type: "adjustSize", delta: -50 },
    ]);
    eq("G7 数字不在开头也能算", r?.productSize, "W250*D100");
}
{
    /* 减过头钳制到 0 */
    const r = applyReviewTransforms({ productSpec: "左单", productSize: "300" }, [
        { type: "adjustSize", delta: -500 },
    ]);
    eq("G8 钳制不小于 0", r?.productSize, "0");
}

/* ══════ H 顺序敏感性（源注释点名：先加减尺寸、后删规格）══════ */
{
    /* 先 +10（2 规格 → +20），再删规格（segmentLength 0 不改总长） */
    const r1 = applyReviewTransforms({ productSpec: "左单+右单", productSize: "300" }, [
        { type: "adjustSize", delta: 10 },
        { type: "deleteSpec", spec: "右单" },
    ] as TransformOp[]);
    /* 先删（-0），再 +10（此时只剩 1 规格 → +10） */
    const r2 = applyReviewTransforms({ productSpec: "左单+右单", productSize: "300" }, [
        { type: "deleteSpec", spec: "右单" },
        { type: "adjustSize", delta: 10 },
    ] as TransformOp[]);
    eq("H1 先加减后删 → 320", r1?.productSize, "320");
    eq("H2 先删后加减 → 310", r2?.productSize, "310");
    ok("H3 两种顺序结果不同（证明按顺序执行）", r1?.productSize !== r2?.productSize);
}

/* ══════ 常量 ══════ */
ok("I1 比例缩放名单 10 类", PROP_SCALE_CATEGORIES.size === 10, PROP_SCALE_CATEGORIES.size);
ok("I2 含弹簧", PROP_SCALE_CATEGORIES.has("弹簧"));
ok("I3 不含夹板", !PROP_SCALE_CATEGORIES.has("夹板"));

console.log(`\n[变换算法层] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
