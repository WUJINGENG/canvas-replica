/**
 * assert-pen-cursor.mjs —— 钢笔光标与图标断言（11 条）
 *
 * 覆盖三件事：
 *   ① 光标用**研森原件**（线上取的 pen-node-hei.svg），热点照源码 `0 10`
 *   ② 工具条图标的 path 与 Phosphor 官方**逐字符一致**（手抄防错）
 *   ③ ★自动生成的文件不许被手改（shared/icons.ts 里不能出现 TOOL_PEN）
 *
 * ③ 这条是给自己立的规矩：我一度把钢笔图标手写进 icons.ts，
 *   而那文件第一行写着「自动生成，勿手改」（生成器 _tools/gen-live-icons.mjs），
 *   下次跑生成器就会覆盖。加断言防止以后再犯。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC_ICON = join(ROOT, "src/shared/penIcon.ts");
const SRC_CURSOR = join(ROOT, "src/app/editor/business/pen/penCursor.ts");
const OUT_ICON = join(HERE, "_pen-icon.mjs");
const OUT_CURSOR = join(HERE, "_pen-cursor.mjs");
const CURSOR_ASSET = join(ROOT, "public/cursors/pen-node-hei.svg");
const GENERATED_ICONS = join(ROOT, "src/shared/icons.ts");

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

/** Phosphor 官方 pen-nib 的 path 原文 */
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

/* ══════════════ 一、光标用研森原件（5 条）══════════════ */
setGroup("一、光标（研森原件）");
eq(C.PEN_CURSOR_URL, "/cursors/pen-node-hei.svg", "★光标指向研森那张图（pen-node-hei.svg）", "board.js L68276");
eq(C.PEN_CURSOR_HOTSPOT, { x: 0, y: 10 }, "★热点 = 0 10（照源码，对准笔尖）", "board.js L68276");
eq(C.PEN_CURSOR, 'url("/cursors/pen-node-hei.svg") 0 10, crosshair', "光标串格式 = url() 热点 crosshair", "CSS cursor 语法");
ok(C.PEN_CURSOR.endsWith(", crosshair"), "以 crosshair 兜底（图加载失败也有可用光标）", "");
eq(existsSync(CURSOR_ASSET), true, "★光标图文件已落盘 public/cursors/pen-node-hei.svg", "");

/* ══════════════ 一b、按语义切换的光标（GB-15）══════════════ */
setGroup("一b、语义光标");
for (const kind of ["pen", "close", "add", "convert", "move", "handle", "select", "marquee"]) {
    ok(typeof C.PEN_CURSORS[kind] === "string" && C.PEN_CURSORS[kind].length > 0, `语义 ${kind} 有对应 CSS 光标`);
}
eq(C.PEN_CURSORS.pen, C.PEN_CURSOR, "绘制默认 = 研森原件光标");
for (const f of ["pen-add-hei.svg", "pen-close-hei.svg", "pen-convert-hei.svg"]) {
    const path = join(ROOT, "public/cursors", f);
    ok(existsSync(path), `★角标光标已落盘 public/cursors/${f}`);
    const svg = existsSync(path) ? readFileSync(path, "utf8") : "";
    ok(/viewBox="0 0 20 40"/.test(svg) && !/<script|onload=|onerror=|javascript:/i.test(svg), `${f}：20×40（与原件同尺寸，热点不变）且无脚本`);
}
ok(["close", "add", "convert"].every((k) => C.PEN_CURSORS[k].includes(" 0 10, crosshair")), "★带角标光标热点同为 0 10（对准笔尖）");

/* ══════════════ 二、光标原件内容检查（3 条）══════════════ */
setGroup("二、光标原件内容");
{
    const svg = existsSync(CURSOR_ASSET) ? readFileSync(CURSOR_ASSET, "utf8") : "";
    ok(svg.includes('viewBox="0 0 20 40"'), "viewBox 是 0 0 20 40（与研森原件一致）", "线上原件");
    /* 外部内容安全检查：SVG 走 CSS cursor 本不执行脚本，但仍拒绝携带者 */
    const bad = ["<script", "onload=", "onerror=", "javascript:"].filter((t) => svg.toLowerCase().includes(t));
    eq(bad, [], "★无脚本/事件处理器（外部 SVG 安全检查）", "");
    /* 笔尖必须在左端中部（热点 0,10 才成立）——用原件里的路径特征粗验证 */
    ok(svg.includes("L1.4,8.8") || svg.includes("1.4,9.6"), "含笔尖附近的路径（左端 y≈9）", "");
}

/* ══════════════ 三、工具条图标（2 条）══════════════ */
setGroup("三、工具条图标");
eq(I.PEN_NIB_PATH, OFFICIAL_D, "★path 与 Phosphor 官方逐字符一致（手抄防错）", "unpkg pen-nib.svg");
ok(
    I.PEN_TOOL_ICON.includes('viewBox="0 0 256 256"') && I.PEN_TOOL_ICON.includes('fill="currentColor"'),
    "图标 viewBox/fill 与现有工具图标同套",
    "shared/icons.ts 同格式",
);

/* ══════════════ 四、不许手改生成文件（1 条）══════════════ */
setGroup("四、生成文件守卫");
{
    const generated = existsSync(GENERATED_ICONS) ? readFileSync(GENERATED_ICONS, "utf8") : "";
    ok(generated.length > 0, "shared/icons.ts 存在且非空", "");
    eq(
        generated.includes("TOOL_PEN"),
        false,
        "★icons.ts（自动生成）里不能有 TOOL_PEN —— 手改会被生成器覆盖",
        "_tools/gen-live-icons.mjs",
    );
}

/* ══════════════ 输出 ══════════════ */
const failed = results.filter((r) => !r.pass);
let last = "";
for (const r of results) {
    if (r.group !== last) {
        console.log(`\n── ${r.group} ──`);
        last = r.group;
    }
    const d = r.pass
        ? ""
        : `\n      期望：${JSON.stringify(r.expected)}\n      实际：${JSON.stringify(r.actual)}`;
    console.log(`  ${r.pass ? "✅" : "❌"} ${r.label}${r.src ? `  [${r.src}]` : ""}${d}`);
}
console.log(
    `\n[钢笔·光标与图标] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`,
);
if (failed.length) process.exit(1);
