/**
 * assert-connection-cardinality.mjs —— 连线基数（单值口只能一根）断言
 *
 * 【被验证的规则】interaction/intents.ts 的 dispatchIntent：
 *   目标口是**单值**且已有连线时，第二根线被拒绝（返回 false，列表不变）；
 *   多值口、未知端口、内置卡一律放行（不能被误伤）。
 *
 * 这是纯函数，可以直接喂假 deps 断言，不需要点界面。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT = join(HERE, "_intents.mjs");

execFileSync(
    "npx",
    ["esbuild", join(ROOT, "src/app/editor/interaction/intents.ts"), "--bundle", "--platform=node",
        "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${OUT}`],
    { cwd: ROOT, stdio: "pipe", shell: true },
);
const { dispatchIntent } = await import(pathToFileURL(OUT).href);
if (existsSync(OUT)) unlinkSync(OUT);

let pass = 0;
let fail = 0;
const ok = (name, cond, extra) => {
    if (cond) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${name}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (name, actual, expected) => ok(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });

/**
 * 造一套假 deps。
 * @param initial  初始连线
 * @param singles  哪些 (nodeId|portId) 是单值口
 */
function makeDeps(initial, singles) {
    let list = initial.slice();
    return {
        deps: {
            getNode: () => undefined,
            updateNode: () => {},
            getConnections: () => list,
            updateConnections: (updater) => { list = updater(list); },
            isSingleInput: (nodeId, portId) => singles.includes(`${nodeId}|${portId}`),
        },
        get list() { return list; },
    };
}

const line = (id, from, to, toPort) => ({ id, from, to, fromPort: "rows", toPort });

console.log("═══ 一、单值入口：第二根线被拒绝 ═══");
{
    const box = makeDeps([line("c1", "sheet", "bom", "rows")], ["bom|rows"]);
    const added = await dispatchIntent(box.deps, { type: "connection.add", connection: line("c2", "transform", "bom", "rows") });
    eq("返回 false（调用方据此提示用户）", added, false);
    eq("连线列表没变（没有静默替换）", box.list.map((c) => c.id), ["c1"]);
}
{
    /* 同一入口换一个上游，也一样被拒（这与"来源不同"无关，是基数问题）*/
    const box = makeDeps([line("c1", "a", "bom", "rows")], ["bom|rows"]);
    const added = await dispatchIntent(box.deps, { type: "connection.add", connection: line("c2", "b", "bom", "rows") });
    eq("换上游也拒绝", added, false);
    eq("仍保持原来那一根", box.list.map((c) => c.id), ["c1"]);
}

console.log("═══ 二、空着的单值入口：正常接入 ═══");
{
    const box = makeDeps([], ["bom|rows"]);
    const added = await dispatchIntent(box.deps, { type: "connection.add", connection: line("c1", "sheet", "bom", "rows") });
    eq("返回 true", added, true);
    eq("线已加入", box.list.map((c) => c.id), ["c1"]);
}

console.log("═══ 三、多值口：允许多根（用料表 rows 就是 multiple）═══");
{
    const box = makeDeps([line("c1", "review1", "sheet", "rows")], ["bom|rows"]);   /* sheet|rows 不在单值名单 */
    const added = await dispatchIntent(box.deps, { type: "connection.add", connection: line("c2", "review2", "sheet", "rows") });
    eq("返回 true", added, true);
    eq("两根都在", box.list.map((c) => c.id), ["c1", "c2"]);
}

console.log("═══ 四、同一节点不同入口：互不影响 ═══");
{
    const box = makeDeps([line("c1", "pi", "bom", "rows")], ["bom|rows", "bom|image"]);
    const added = await dispatchIntent(box.deps, { type: "connection.add", connection: line("c2", "pi", "bom", "image") });
    eq("另一个入口照常能接", added, true);
    eq("两根线各占一个口", box.list.map((c) => c.toPort), ["rows", "image"]);
}

console.log("═══ 五、老规则：完全相同的线不重复添加 ═══");
{
    const box = makeDeps([line("c1", "pi", "bom", "image")], []);
    await dispatchIntent(box.deps, { type: "connection.add", connection: line("c1", "pi", "bom", "image") });
    eq("重复线不追加", box.list.length, 1);
}

console.log("═══ 六、未注入判据时（内置卡/旧调用方）不拦 ═══");
{
    let list = [line("c1", "a", "b", "in")];
    const deps = {
        getNode: () => undefined,
        updateNode: () => {},
        getConnections: () => list,
        updateConnections: (u) => { list = u(list); },
        /* 不提供 isSingleInput */
    };
    const added = await dispatchIntent(deps, { type: "connection.add", connection: line("c2", "x", "b", "in") });
    eq("没有判据 → 照旧放行（保持向后兼容）", added, true);
    eq("两根都在", list.length, 2);
}

console.log("");
console.log(`  ${pass} 通过 / ${pass + fail} 断言`);
if (fail) {
    console.log(`  ❌ ${fail} 条失败`);
    process.exit(1);
}
