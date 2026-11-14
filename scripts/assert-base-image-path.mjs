/**
 * assert-base-image-path.mjs —— 底图穿透（baseImagePathOf）断言
 *
 * 背景（2026-11-14 用户实测）："用料表下游节点没有轮廓了"。
 *   链路是 图片 → 核对表 → 用料表 → 轮廓卡，而原实现**只穿一层**：
 *   轮廓卡连核对表能拿到图（直接上游就是图），连用料表就断在核对表上
 *   （表格节点没有 attachment）→ 建不出帧 → withSources 把帧清空 → 没轮廓。
 *
 * 改法：向上多跳穿透（BFS，就近优先，带环检测）。
 * 本脚本钉住四件事：
 *   ① 一层、两层、三层都能穿到最初那张图
 *   ② 就近优先（多个祖先都有图时，取层数最少的）
 *   ③ 自己就是图 → 直接返回自己
 *   ④ 有环不会死循环
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync("npx", ["esbuild", join(ROOT, rel), "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`], {
        cwd: ROOT,
        stdio: "pipe",
        shell: true,
    });
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out)) unlinkSync(out);
    return mod;
}

const Q = await bundle("src/app/editor/business/flow/queries.ts", join(HERE, "_queries.mjs"));

/**
 * 造节点：注意真实结构是 **`node.params.business`**，且 business 必须带 `role`
 * （businessOf 见 types.ts:316-323 —— 没有 role 一律当作"不是业务数据"）。
 * 我最开始把 business 直接挂在 node 上、也没写 role，导致整组断言假失败。
 */
const img = (id, path) => ({
    id,
    nodeType: "x.product-image",
    params: { business: { role: "productImage", attachment: { path } } },
});
const plain = (id, nodeType = "x.review") => ({
    id,
    nodeType,
    params: { business: { role: String(nodeType).split(".").pop() } },
});

const results = [];
let group = "";
const setGroup = (g) => {
    group = g;
};
const eq = (a, b, label, src = "") =>
    results.push({ group, label, pass: JSON.stringify(a) === JSON.stringify(b), actual: a, expected: b, src });

/* ══════════════ 一、穿透层数 ══════════════ */
setGroup("一、穿透：一层/两层/三层");
{
    /* 图片 → 核对表 → 用料表 → 轮廓卡（用户实测的链路）*/
    const nodes = [img("pic", "/uploads/KS1075.png"), plain("review"), plain("sheet", "x.sheet"), plain("contour", "x.contour")];
    const conns = [
        { from: "pic", to: "review" },
        { from: "review", to: "sheet" },
        { from: "sheet", to: "contour" },
    ];
    eq(Q.baseImagePathOf(nodes, conns, "review"), "KS1075.png", "一层：核对表 → 图片", "原实现就能做到");
    eq(Q.baseImagePathOf(nodes, conns, "sheet"), "KS1075.png", "★两层：用料表 → 核对表 → 图片（本次修复）", "用户实测：没有轮廓了");
    eq(Q.baseImagePathOf(nodes, conns, "contour"), "KS1075.png", "★三层：轮廓卡 → 用料表 → 核对表 → 图片", "轮廓卡取底图");
    eq(Q.baseImagePathOf(nodes, conns, "pic"), "KS1075.png", "自己就是图片 → 直接返回自己", "第一步即命中");
}

/* ══════════════ 二、就近优先 ══════════════ */
setGroup("二、就近优先（层数少的赢）");
{
    const nodes = [img("far", "/uploads/old.png"), plain("a"), img("near", "/uploads/new.png"), plain("b", "x.sheet")];
    /* b ← near（直接上游，1 跳）；b ← a ← far（2 跳）*/
    const conns = [
        { from: "a", to: "b" },
        { from: "far", to: "a" },
        { from: "near", to: "b" },
    ];
    eq(Q.baseImagePathOf(nodes, conns, "b"), "new.png", "★最近的一张图赢（1 跳 > 2 跳）", "BFS 就近优先");
}

/* ══════════════ 三、找不到 / 兜底 ══════════════ */
setGroup("三、找不到与兜底");
{
    const nodes = [plain("review"), plain("sheet", "x.sheet")];
    const conns = [{ from: "review", to: "sheet" }];
    eq(Q.baseImagePathOf(nodes, conns, "sheet"), "", "整条链上都没图 → 空串（不猜）", "穿不到就返回空");
    /* sync.fromSha 兜底（历史数据）*/
    const legacy = [
        {
            id: "t",
            nodeType: "x.review",
            params: { business: { role: "review", sync: { fromSha: "/uploads/legacy.png" } } },
        },
    ];
    eq(Q.baseImagePathOf(legacy, [], "t"), "legacy.png", "兜底：business.sync.fromSha（历史数据）", "原兜底逻辑保留");
    eq(Q.baseImagePathOf([], [], "nope"), "", "节点不存在 → 空串（不抛）", "");
}

/* ══════════════ 四、环检测 ══════════════ */
setGroup("四、环（不死循环）");
{
    const nodes = [plain("a"), plain("b"), img("pic", "/uploads/x.png")];
    /* a → b → a 互相连，外加 pic → b */
    const conns = [
        { from: "a", to: "b" },
        { from: "b", to: "a" },
        { from: "pic", to: "b" },
    ];
    eq(Q.baseImagePathOf(nodes, conns, "a"), "x.png", "★有环也能穿到图（不卡死）", "seen 环检测");
    const pureLoop = [plain("c"), plain("d")];
    eq(Q.baseImagePathOf(pureLoop, [{ from: "c", to: "d" }, { from: "d", to: "c" }], "c"), "",
        "★纯环且无图 → 正常返回空（不死循环）", "seen 环检测");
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
console.log(`\n[底图穿透] ${results.length} 条断言，通过 ${results.length - failed.length} 条${failed.length ? `，❌ ${failed.length} 条` : "，全部通过 ✅"}`);
if (failed.length) process.exit(1);
