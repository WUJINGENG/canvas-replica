/**
 * assert-pen-cursor.mjs —— 钢笔图标与光标断言（10 条）
 *
 * 覆盖两件事：
 *   ① 图标 path 与 Phosphor 官方 `pen-nib` **逐字符一致**（防止手抄出错）
 *   ② 光标串格式正确、热点对准笔尖、data URI 已正确编码
 *
 * 为什么值得单独断言：
 *   · 我第一版手抄 path 就抄错过一个数字（`a8.4,8,0,0,0` 抄成 `a8.4,8,40,0,0`），
 *     图标会画歪，肉眼看不出原因 —— 必须机器比。
 *   · 光标热点若没对准笔尖，用户点下去的位置与看到的笔尖会差几像素，
 *     描轮廓会**系统性偏移**（这是画不准的典型原因，很难自己发现）。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC_ICON = join(ROOT, "src/shared/penIcon.ts");
const SRC_CURSOR = join(ROOT, "src/app/editor/business/pen/penCursor.ts");
const OUT_ICON = join(HERE, "_pen-icon.mjs");
const OUT_CURSOR = join(HERE, "_pen-cursor.mjs");

for (const [src, out] of [
    [SRC_ICON, OUT_ICON],
    [SRC_CURSOR, OUT_CURSOR],
]) {
    execFileSync("npx", ["esbuild", src, "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
}
const I = await import(pathToFileURL(OUT_ICON).href);
const C = await import(pathToFileURL(OUT_CURSOR).href);
if (existsSync(OUT_ICON) && !process.env.KEEP_PEN) unlinkSync(OUT_ICON);
if (existsSync(OUT_CURSOR) && !process.env.KEEP_PEN) unlinkSync(OUT_CURSOR);

/** Phosphor 官方 pen-nib 的 path 原文（来源见 shared/penIcon.ts 注释里的 URL）*/
const OFFICIAL_D =
    "M248,92.68a15.86,15.86,0,0,0-4.69-11.31L174.63,12.68a16,16,0,0,0-22.63,0L123.57,41.11l-58,21.77A16.06,16.06,0,0,0,55.35,75.23L32.11,214.68A8,8,0,0,0,40,224a8.4,8,0,0,0,1.32-.11l139.44-23.24a16,16,0,0,0,12.35-10.17l21.77-58L243.31,104A15.87,15.87,0,0,0,248,92.68Zm-69.87,92.19L63.32,204l47.37-47.37a28,28,0,1,0-11.32-11.32L52,192.7,71.13,77.86,126,57.29,198.7,130ZM112,132a12,12,0,1,1,12,12A12,12,0,0,1,112,132Zm96-15.32L139.31,48l24-24L232,92.68Z";

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const ok = (cond, label, src = "") => results.push({ group, label, pass: !!cond, src });
const eq = (a, b, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b, src });

/* ══════════════ 一、图标（4 条）══════════════ */
setGroup("一、图标");
eq(I.PEN_NIB_PATH, OFFICIAL_D, "★path 与 Phosphor 官方逐字符一致（手抄防错）", "unpkg pen-nib.svg");
ok(
    I.PEN_TOOL_ICON.includes('viewBox="0 0 256 256"') && I.PEN_TOOL_ICON.includes('fill="currentColor"'),
    "viewBox/fill 与现有工具图标同套（256×256 + currentColor）",
    "shared/icons.ts 同格式",
);
ok(I.PEN_TOOL_ICON.startsWith("<svg ") && I.PEN_TOOL_ICON.endsWith("</svg>"), "svg 标签完整", "");
ok(I.PEN_TOOL_ICON.includes(I.PEN_NIB_PATH), "★图标用的是同一个 path 常量（不是另抄一份）", "单一 owner");

/* ══════════════ 二、光标串（6 条）══════════════ */
setGroup("二、光标");
ok(C.PEN_CURSOR.startsWith('url("data:image/svg+xml'), "以 SVG data URI 开头", "");
ok(C.PEN_CURSOR.endsWith(", crosshair"), "★以 crosshair 兜底（图加载失败也不会没光标）", "CSS cursor 语法");
eq(C.PEN_CURSOR_HOTSPOT, { x: 5, y: 27 }, "★热点 = 笔尖缩放后的位置（36/256*32≈5，218/256*32≈27）", "PEN_NIB_TIP");

/* 编码检查：data URI 里裸的 < > # " 会让整条 cursor 静默失效（浏览器直接忽略）
   注意切片边界：格式是  url("data:image/svg+xml;charset=utf-8,<PAYLOAD>") 5 27, crosshair
   所以 payload 的右边界是 `")`，不是 `) `（后者会把收尾引号算进来，误判）*/
{
    const start = C.PEN_CURSOR.indexOf(",") + 1;
    const end = C.PEN_CURSOR.lastIndexOf('")');
    const payload = C.PEN_CURSOR.slice(start, end);
    const rawBad = ["<", ">", "#", '"'].filter((ch) => payload.includes(ch));
    eq(rawBad, [], "★SVG 已完整编码（含裸 < > # \" 会让光标静默失效）", "encodeURIComponent");
    /* 解码回来必须是一段完整 svg，且含白色描边（深色底图上也看得见）*/
    const decoded = decodeURIComponent(payload);
    ok(decoded.startsWith("<svg ") && decoded.includes('stroke="#FFFFFF"'), "解码后是完整 svg 且带白描边", "cur_pointer-hei.svg 配色");
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass ? "" : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(
    `\n[钢笔·图标与光标] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
