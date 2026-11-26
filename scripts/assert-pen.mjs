/**
 * assert-pen.mjs —— 钢笔几何层的统一断言入口
 *
 * 用法：
 *   node scripts/assert-pen.mjs --layer=all
 *   node scripts/assert-pen.mjs --layer=geometry
 *   node scripts/assert-pen.mjs            （= all）
 *
 * 设计：
 *   · 每层一组断言，**期望值都来自源码实证**，注释里带 board.js 行号
 *   · 一条不过就非 0 退出，并打印是第几条、期望什么、实际什么
 *   · 纯 node 跑（不依赖 vitest/jest），因为几何层零依赖
 *
 * ⚠ 这个脚本**只在纯函数层跑**：不模拟鼠标键盘（项目规矩：交互交人工手测）。
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const PEN = join(ROOT, "src/app/editor/business/pen");

const arg = process.argv.find((a) => a.startsWith("--layer="));
const layer = arg ? arg.split("=")[1] : "all";

/** 断言收集器 */
const results = [];
let currentGroup = "";
const group = (name) => {
    currentGroup = name;
};
const eq = (actual, expected, label, source = "") => {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ group: currentGroup, label, pass, actual, expected, source });
};
const near = (actual, expected, label, tol = 1e-6, source = "") => {
    const pass = typeof actual === "number" && Math.abs(actual - expected) <= tol;
    results.push({ group: currentGroup, label, pass, actual, expected: `${expected} ±${tol}`, source });
};
const ok = (cond, label, source = "") => {
    results.push({ group: currentGroup, label, pass: !!cond, actual: cond, expected: true, source });
};

/** 动态载入某层（用 esbuild 预打包成 mjs 后才可 import；本步先只做层存在性检查）*/
const layerFile = (name, ext = "ts") => join(PEN, `${name}.${ext}`);
const has = (name, ext = "ts") => {
    try {
        readFileSync(layerFile(name, ext));
        return true;
    } catch {
        return false;
    }
};

/* ══════════ S0：骨架断言（本步只验证结构，不含算法）══════════ */
group("S0 骨架");
ok(has("geometry"), "geometry.ts 存在", "plan S1");
ok(!has("transform"), "transform.ts 已删除（局部坐标那套从未接线，GB-15 清理）", "GB-15");
ok(has("land"), "land.ts 存在", "plan S3");
ok(has("shapes"), "shapes.ts 存在", "plan S4");
ok(has("corners"), "corners.ts 存在", "plan S5");
ok(has("draft"), "draft.ts 存在", "plan S7");
ok(has("commitContour"), "commitContour.ts 存在", "plan S8");
ok(has("PenOverlay", "tsx"), "PenOverlay.tsx 存在", "plan S9");
ok(has("usePenTool"), "usePenTool.ts 存在", "plan S10");

/* 常量：阈值全部是**屏幕像素**（GB-15 起按行业习惯，状态机内再除以 zoom）。
   读源码文本比对，防止有人把它们改回"图像单位"的写法。*/
ok(has("hitTest"), "hitTest.ts 存在（命中测试唯一实现）", "GB-15");
const draftSrc = has("draft") ? readFileSync(layerFile("draft"), "utf8") : "";
const hitSrc = has("hitTest") ? readFileSync(layerFile("hitTest"), "utf8") : "";
ok(/HIT_PX\s*=\s*7\b/.test(hitSrc), "命中半径 7 屏幕像素（沿用研森 K0t）", "L93789");
ok(/DOUBLE_CLICK_MS\s*=\s*400\b/.test(draftSrc), "双击间隔 400ms（源码 L179128）", "L179128");
ok(/DOUBLE_CLICK_PX\s*=\s*6\b/.test(draftSrc), "双击位移 6 屏幕像素（随缩放换算）", "GB-15");
ok(/DRAG_THRESHOLD_PX\s*=\s*3\b/.test(draftSrc), "拖动阈值 3 屏幕像素（行业通行；替代研森图像单位 20 的死区）", "GB-15");

/* ══════════ 后续层的断言在相应步骤加入 ══════════ */
/* S1 几何层断言较多（50 条），拆到独立脚本，避免本文件过长：
   node scripts/assert-pen-geometry.mjs
   层入口这里只标注状态，实际断言在子脚本里跑。*/
group("S1 几何");
ok(existsSync(join(ROOT, "scripts/assert-pen-geometry.mjs")), "S1 子断言脚本存在（node scripts/assert-pen-geometry.mjs）");

group("S3 落库");
group("S4 形状");
group("S5 圆角");
group("S7 状态机");
group("S8 写入口");

/* ══════════ 输出 ══════════ */
const shown = layer === "all" ? results : results.filter((r) => r.group.toLowerCase().includes(layer.toLowerCase()));
const failed = shown.filter((r) => !r.pass);

let lastGroup = "";
for (const r of shown) {
    if (r.group !== lastGroup) {
        console.log(`\n── ${r.group} ──`);
        lastGroup = r.group;
    }
    const mark = r.pass ? "✅" : "❌";
    const detail = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    const src = r.source ? `  [${r.source}]` : "";
    console.log(`  ${mark} ${r.label}${src}${detail}`);
}

console.log(`\n[钢笔] ${shown.length} 条断言，通过 ${shown.length - failed.length} 条${failed.length ? `，❌ 失败 ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
