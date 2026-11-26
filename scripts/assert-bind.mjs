/**
 * assert-bind.mjs —— 轮廓几何来源与行绑定（2026-11-16 用户口径定稿）
 *
 * 【定稿的六条，一条都不能被以后改回去】
 *  ① **底图只是底图**：轮廓卡的底图只来自 image 口，绝不从 rows 来源穿透去找。
 *     穿透实测把 dxf→review→sheet→(rows)→轮廓卡 的**图纸文件**当底图，
 *     给 4 张画布各建出一个 path=`….dxf`、轮廓 0 条的空壳帧（连线表里 dxf→轮廓 = 0 条）。
 *  ② **几何来源二选一**：有底图 → 只提取；无底图 → 才按行生成。两者不并存。
 *  ③ **不自动生成**：落库数据只由用户意图产生。
 *  ④ **手动绑定 = 服从该行**：写 partRowId + 按行灌名称/尺寸/数量；
 *     字段规则复用 rowsToParts + buildApplyPatch（不许有第二个构造器）；几何 points 不动。
 *  ⑤ **未绑定不进排样**（用户选「严」）：删掉轮廓的名称回退索引。
 *     留着它 = 手填「物料」文本就能撞名称混进排样 → "看起来排了、其实身份没绑"的假成功。
 *  ⑥ **改物料文本 ≠ 绑定**：排版只认 partRowId（★ 2026-11-26 DXF 也只认行身份，不按 pieceName）。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};
const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const deriv = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/derivers/contour.ts"), "utf8"));
const queries = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/queries.ts"), "utf8"));
/* GB-16 P4：排版模型本体（几何索引 / 分桶 / 零件）移到 layout/model.ts，queries 只按口取来源 */
const model = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/layout/model.ts"), "utf8"));
const frames = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/contour/frames.ts"), "utf8"));
const node = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/nodes/contourNode.tsx"), "utf8"));
const binding = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/contour/row-binding.ts"), "utf8"));
const layout = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/nodes/layoutNode.tsx"), "utf8"));

console.log("\n── 一、底图只是底图：穿透已根除 ──");
eq("deriver 里没有任何 baseImagePathOf 调用", (deriv.match(/baseImagePathOf\(/g) ?? []).length, 0, "只许出现在注释里（已剥离）");
eq("deriver 建帧只认 image 来源", /if \(s\.sourceKind !== "image"\) continue;/.test(deriv), true, "");
/* ★ 2026-11-24 rowsContextOf → rowsGroupsOf：仍只从本节点收到的 image 来源取，按真身逐组取（不再"只认第一张"）*/
eq("rowsGroupsOf 的 imagePath 从本节点 image 来源取（按真身）", /sources\.find\(\(s\) => s\.sourceKind === "image" && s\.fromNodeId === owner\)\?\.identity/.test(queries), true, "");
eq("穿透函数本身已删（不留死代码）", /export function baseImagePathOf/.test(queries), false, "");

console.log("\n── 二、有没有底图 = 单点判据 ──");
eq("hasImageUnderlay 是唯一定义", (frames.match(/export function hasImageUnderlay/g) ?? []).length, 1, "contour/frames.ts");
eq("卡片用它，不自己写 some", /hasImageUnderlay\(sources\)/.test(node), true, "");
eq("卡片不自己判 sourceKind image", /sources\.some\(\(s\) => s\.sourceKind === "image"\)/.test(node), false, "有就是第二处判定");

console.log("\n── 三、不自动生成 + 有底图绝不生成 ──");
eq("自动生成 effect 已删（synthAutoRef 不存在）", /synthAutoRef/.test(node), false, "");
eq("生成函数内部也拒绝（不只靠按钮禁用）", /if \(underlay\) \{[\s\S]{0,200}已有底图/.test(node), true, "还有键盘/程序入口");
eq("按钮改名：提取轮廓", /<b \{\.\.\.V\}>\{busy \? "提取中…" : "提取轮廓"\}<\/b>/.test(node), true, "");
eq("按钮改名：生成轮廓", />生成轮廓<\/b>/.test(node), true, "");
eq("提取按钮：无底图禁用", /disabled=\{!editable \|\| busy \|\| !underlay\}/.test(node), true, "");
eq("生成按钮：有底图禁用", /disabled=\{!editable \|\| underlay\}/.test(node), true, "");
eq("旧名「生成矩形」不再出现", /生成矩形/.test(node), false, "");

console.log("\n── 四、手动绑定复用同一份字段规则 ──");
eq("manualBindPatch 走 rowsToParts", /rowsToParts\(\{ rows: \[cells\], rowIds: \[rid\] \}\)/.test(binding), true, "row-binding.ts");
eq("没有行身份就不写（不把空数量猜成 1 件）", /if \(!rid\) return \{\};/.test(binding), true, "★宁缺勿假");
eq("manualBindPatch 走 buildApplyPatch（不自己拼字段）", /return buildApplyPatch\(\{/.test(binding), true, "");
eq("它写 rowId（→ partRowId）", /rowId: part\.rowId,/.test(binding), true, "");
eq("它写 unit=ROW_UNIT（cm，与自动配对同口径）", /unit: ROW_UNIT,/.test(binding), true, "");
// ★ 2026-11-24 拆分行合件：绑的是零件代表行（rid = 零件身份、数量 = 合计），写路径不变
eq("卡片绑定走 patchOne 唯一写路径", /patchOne\(active\.id, manualBindPatch\(part\.row\)/.test(node), true, "");
eq("解除绑定只清身份、保留已写入数据", /patchOne\(active\.id, \{ partRowId: "" \}/.test(node), true, "");

console.log("\n── 五、未绑定不进排样（删名称回退）──");
{
    /* 轮廓那段循环里，不该再往 geoByName 写（起点必须是**调用处**，不是 import）*/
    const segStart = model.indexOf("for (const c of payload.contours ?? [])");
    eq("找到轮廓几何段（起点正确）", segStart > 0, true, "layout/model.ts");
    const contourSeg = model.slice(segStart, segStart + 2400);
    eq("轮廓来源不再写 geoByName（无名称回退）", /geoByName\.set/.test(contourSeg), false, "layout/model.ts 轮廓段");
    eq("仍写 geoByRid（行身份）", /geoByRid\.set\(rid/.test(contourSeg), true, "");
    eq("DXF 也按行身份（2026-11-26：无片名的 DXF 也要能排）", /dxfByRid\.set\(rid, list\)/.test(model) && !/geoByName/.test(model), true, "layout/model.ts");
    eq("统计未绑定条数", /unboundContours \+= unboundHere;/.test(model), true, "");
    eq("LayoutModel 暴露 unboundContours", /unboundContours: number;/.test(model), true, "");
    eq("排版卡显示未绑定提示", /model\.unboundContours > 0/.test(layout), true, "不静默少零件");
}

console.log("\n── 六、合成帧标签说清它是生成的 ──");
{
    const F = await bundle("src/app/editor/business/contour/frames.ts", join(HERE, "_bd1.mjs"));
    eq("合成帧标签带类别名", F.frameLabelOf({ nodeId: "n", path: "", synthetic: { category: "环保板材" } }), "环保板材（按行生成）", "原来显示「未命名图」");
    eq("真图片帧标签不变", F.frameLabelOf({ nodeId: "n", path: "/uploads/a-7c9dfdce7507d67a.png" }), "a.png", "");
    eq("判据：有 image 口才算有底图", F.hasImageUnderlay([{ sourceKind: "rows" }]), false, "只有表 = 无底图");
    eq("判据：rows 里藏着图纸也不算底图", F.hasImageUnderlay([{ sourceKind: "dxf" }, { sourceKind: "rows" }]), false, "★穿透就是在这里误判的");
    eq("判据：连了 image 口才算", F.hasImageUnderlay([{ sourceKind: "rows" }, { sourceKind: "image" }]), true, "");
}

console.log("\n── 七、手动绑定补丁的实际内容（真函数，不是看代码）──");
{
    const RB = await bundle("src/app/editor/business/contour/row-binding.ts", join(HERE, "_bd2.mjs"));
    const row = { rid: "r-77", c: ["环保板材", "松木指接板-12MM", "侧板", "60*40", "3", "", "", "", "", "", "", ""] };
    const p = RB.manualBindPatch(row);
    eq("写进行身份 partRowId", p.partRowId, "r-77", "排版靠它匹配几何");
    eq("label 用子部件名称", p.label, "侧板", "");
    eq("物料名写 partName", p.partName, "松木指接板-12MM", "");
    eq("尺寸 60*40 cm → 600mm", p.physicalWidth, 600, "图上尺寸就是行尺寸");
    eq("高 40cm → 400mm", p.physicalHeight, 400, "");
    eq("数量写 copyCount", p.copyCount, 3, "");
    eq("类别写 partCategory", p.partCategory, "环保板材", "");
    eq("空行不炸（返回空补丁）", Object.keys(RB.manualBindPatch(null)).length, 0, "");
}

console.log("\n── 八、提取也是纯手动（语义统一，2026-11-16）──");
{
    const flowIdx = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/index.ts"), "utf8"));
    const deriveT = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/derive.ts"), "utf8"));
    eq("deriver 不再声明 extract-contours 任务", /kind: "extract-contours"/.test(deriv), false, "只许在注释里");
    eq("卡片没有自动重提 effect（autoExtractRef 已删）", /autoExtractRef/.test(node), false, "");
    eq("derive.ts 里该任务类型已删", /kind: "extract-contours"/.test(deriveT), false, "不留无法产生的类型");
    eq("runner 注册已删", /runners\/contours/.test(flowIdx), false, "flow/index.ts");
    eq("runner 文件已删（死代码不留）", existsSync(join(ROOT, "src/app/editor/business/flow/runners/contours.ts")), false, "它还带着 fromSha 旧口径");
    /* 谎话检查：自动重提没了，任何"正在自动…"的文案都必须消失 */
    eq("不再说「正在自动更新轮廓」", /正在自动更新轮廓/.test(node), false, "★说了就是骗用户干等");
    eq("不再说「正在按新参数重新提取」", /正在按新参数重新提取/.test(node), false, "");
    eq("参数改了给的是指路文案", /点「提取轮廓」按新参数生效/.test(node), true, "");
    eq("底图换了给的也是指路文案", /点「提取轮廓」更新/.test(node), true, "");
}

console.log(`\n[几何来源与行绑定] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
