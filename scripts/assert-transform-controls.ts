/**
 * assert-transform-controls.ts —— 变换控件写入链的断言
 *
 * 控件是 UI，不测点击（按项目规则交用户手测），
 * 但**控件产出的操作能否正确存进节点、再被 producer 执行**是纯数据链，必须断言。
 *
 * 覆盖：
 *   A 控件文件存在且导出了 TransformControls
 *   B 6 组控件产出的 op 形状符合 TransformOp 契约
 *   C setTransformOps 能存、transformOpsOf 能读（往返一致）
 *   D 存进去的 op 能被 applyTransforms 执行（端到端）
 *   E 胶囊删除（removeOp 语义）后 op 消失
 *   F 尺寸步长可手动输入 + 语义按钮 hover 走语义令牌
 */
import { readFileSync } from "node:fs";
import { setTransformOps, transformOpsOf } from "@/app/editor/business/transform/transformParams";
import { applyTransforms, type TransformOp } from "@/app/editor/business/transform/transformModel";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};
const eq = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), { actual: a, expect: b });

/* ══════ A 文件与导出 ══════ */
{
    const src = readFileSync("src/app/editor/business/transform/transformControls.tsx", "utf8");
    ok("A1 导出 TransformControls", /export function TransformControls/.test(src));
    /* 6 组控件各自的语义类 */
    /* 语义类使用次数（跨行正则不可靠，改数次数）：
       accent = 增（×N、+尺寸）、danger = 减（删规格、−尺寸）、warn = 收窄（只留）*/
    const count = (re: RegExp) => (src.match(re) ?? []).length;
    ok("A2 有 danger 语义按钮（删规格 / −尺寸）", count(/transform-btn danger/g) >= 2, count(/transform-btn danger/g));
    ok("A3 有 accent 语义按钮（×N / +尺寸）", count(/transform-btn accent/g) >= 2, count(/transform-btn accent/g));
    ok("A4 有 warn 语义按钮（只留部件）", count(/transform-btn warn/g) >= 1, count(/transform-btn warn/g));
    ok("A5 尺寸 ± 是方形成对按钮", count(/transform-btn (danger|accent) sq/g) === 2, count(/transform-btn (danger|accent) sq/g));
    ok("A6 六组按钮文案齐全", ["删规格", "×{factor}", "只留", "改价", "改率"].every((t) => src.includes(t)));
    ok("A7 改价/改率是输入框形式", /placeholder="单价"/.test(src) && /placeholder="利用率%"/.test(src));
    /* 不写死色值 */
    ok("A8 控件代码无硬编码色值", !/#[0-9a-fA-F]{6}\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
}

/* ══════ 造节点 ══════ */
const mk = (): NodeModel => ({ id: "n1", nodeType: "infinite-canvas.transform", params: { business: { role: "transform" } } }) as never;

/* ══════ B 6 组控件产出的 op 形状 ══════ */
const OPS: TransformOp[] = [
    { type: "deleteSpec", spec: "右单" },
    { type: "multiplySpec", spec: "左单", factor: 2 },
    { type: "filterPart", part: "手架" },
    { type: "adjustSize", delta: -10 },
    { type: "setPrice", category: "木方", price: 8.5 },
    { type: "setUtil", category: "海绵", util: 0.85 },
];
{
    for (const op of OPS) {
        const n = setTransformOps(mk(), [op]);
        eq(`B ${op.type} 能存能读`, transformOpsOf(n), [op]);
    }
}

/* ══════ C 往返一致（多条）══════ */
{
    const n = setTransformOps(mk(), OPS);
    eq("C1 6 条全存下", transformOpsOf(n).length, 6);
    eq("C2 顺序保持", transformOpsOf(n).map((o) => o.type), OPS.map((o) => o.type));
}

/* ══════ D 存进去的 op 能被 applyTransforms 执行 ══════ */
{
    const HEAD = ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"];
    const mkRow = (c: string[]) => { const o = c.slice(); while (o.length < 12) o.push(""); return o; };
    const table = [
        HEAD,
        mkRow(["环保板材", "9MM", "手架侧板", "100*50", "1", "", "", "", "0.92", "10", "左单，右单"]),
        mkRow(["海绵", "25D", "坐垫", "50*50", "1", "", "", "", "0.85", "30", ""]),
    ];

    /* 存 → 读 → 执行（模拟 producer 做的事）*/
    const n = setTransformOps(mk(), [
        { type: "setPrice", category: "海绵", price: 99 },
        { type: "setUtil", category: "环保板材", util: 0.5 },
    ]);
    const out = applyTransforms(table, transformOpsOf(n));
    eq("D1 setPrice 生效", out.find((r) => r[0] === "海绵")?.[9], "99");
    eq("D2 setUtil 生效", out.find((r) => r[0] === "环保板材")?.[8], "0.5");
    eq("D3 行数不变", out.length, 3);
}

/* ══════ E 删除（胶囊 × 的语义）══════ */
{
    const n = setTransformOps(mk(), OPS);
    /* removeOp 的实现：复制 → splice → 写回 */
    const list = [...transformOpsOf(n)];
    list.splice(1, 1);
    const after = setTransformOps(n, list);
    eq("E1 删一条后剩 5 条", transformOpsOf(after).length, 5);
    eq("E2 删掉的是第 2 条（multiplySpec）", transformOpsOf(after).map((o) => o.type), [
        "deleteSpec", "filterPart", "adjustSize", "setPrice", "setUtil",
    ]);
}

/* ══════ F 尺寸步长可手动 + 语义按钮走语义令牌（用户 2026-11-12）══════
 *
 * F1-F4 尺寸组：不再是"只会 ±10"，步长由用户输入（允许小数），方向由 − / + 决定。
 * F5 语义按钮：项目里语义按钮的 hover 是"语义色淡底 + 语义色字"
 *   （.table-delete-column:hover / .agent-files button:hover / .cloud-sync-error button 等），
 *   不是中性灰 param-hover。
 * F6 小数步长能存能读（纯数据链；点击效果交用户手测）。
 */
{
    const src = readFileSync("src/app/editor/business/transform/transformControls.tsx", "utf8");
    const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const ruleBody = (needle: string): string => {
        const i = CSS.indexOf(needle);
        if (i < 0) return "";
        const open = CSS.indexOf("{", i);
        const close = CSS.indexOf("}", open);
        return CSS.slice(open + 1, close).replace(/\s+/g, " ");
    };

    ok("F1 尺寸组有步长输入框",
        /const \[sizeStep, setSizeStep\] = useState\("10"\)/.test(src) && /value=\{sizeStep\}/.test(src));
    ok("F2 − / + 用步长变量，不再写死 10",
        /delta: -sizeStepNum/.test(src) && /delta: sizeStepNum/.test(src)
        && !/delta: -10 \}/.test(src) && !/delta: 10 \}/.test(src));
    ok("F3 步长取绝对值并走 round2 单点实现",
        /round2\(Math\.abs\(Number\(sizeStep\)\)\)/.test(src) && /import \{ splitSpecs, round2 \}/.test(src));
    ok("F4 步长无效时两个按钮都禁用",
        (src.match(/disabled=\{disabled \|\| !sizeStepOk\}/g) || []).length === 2);

    const wrong: string[] = [];
    for (const k of ["accent", "danger", "warn"]) {
        const b = ruleBody(`.transform-btn.${k}:hover:not(:disabled)`);
        /* 期望：语义令牌淡底 + 语义令牌字；不该再用中性灰 param-hover */
        if (!b.includes(`var(--${k})`) || !b.includes("color-mix") || b.includes("param-hover")) wrong.push(k);
    }
    ok("F5 语义按钮 hover = 语义令牌淡底（项目写法）", wrong.length === 0, wrong);

    /* F6 小数步长的 op 能存能读 */
    const decOp: TransformOp = { type: "adjustSize", delta: 7.5 };
    const n = setTransformOps(mk(), [decOp]);
    eq("F6 小数步长能存能读", transformOpsOf(n), [decOp]);
}

console.log(`\n[变换控件] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
