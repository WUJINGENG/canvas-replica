/**
 * assert-port-contract.mjs —— 端口契约一致性检查（S22，2026-11-14）
 *
 * 【为什么要有这个脚本】
 *   审计结论：端口契约（title / accepts / type / multiple）与真实数据流是**两套真相**——
 *   改契约不改行为，改行为不改契约，所以已经踩了三次坑（排版端口、轮廓端口、产品主图穿透）。
 *   本脚本的作用：**让契约自己接受检验**，用生产代码本身当判据（不另写一套规则）。
 *
 * 【关键做法：判据全部 import 生产代码，不正则猜语义】
 *   · 规格表：BUSINESS_NODE_SPECS（nodes/index.tsx:38）—— 端口声明的唯一来源
 *   · 连线规则：BUSINESS_FLOW / BUSINESS_ROLE_OF_TYPE（businessFlow.ts:78/96）
 *   · 兼容判据：portCompatibility（portCompatibility.ts:34）—— **拖线时用的就是它**，
 *     所以脚本说"连不上"就等于用户在界面拖不上，不会出现"脚本绿但用户连不通"
 *   · 自动连线：autoLinkConnections（relations.ts:69）—— 真跑一遍看它建的线合不合法
 *
 * 【五条不变量】
 *   ① 每个 inputs 口必须被消费代码读过（死口）
 *   ② 每个 accepts 列的上游，必须真有一个输出口能连进这个口（假口）
 *   ③ 每个 outputs 口必须至少有一个下游能收（孤儿口）
 *   ④ 自动连线写的 fromPort/toPort 必须存在于两端规格（悬空口）
 *   ⑤ multiple 与消费能力一致（扫源码，先做告警）
 *
 * ①⑤ 靠扫源码文本，可能有漏报 → 记为 WARN；②③④ 用生产判据算出来 → 记为 FAIL。
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { existsSync, unlinkSync, readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

async function bundle(rel, out) {
    execFileSync(
        "npx",
        [
            "esbuild",
            join(ROOT, rel),
            "--bundle",
            "--platform=node",
            "--format=esm",
            // 正文组件与 CSS 不参与检查：react/react-dom 留外部、css 当空文件
            // （本项目的 esbuild 版本不认 png/svg 的 empty loader，且规格链路上没有图片 import → 不加）
            "--external:react",
            "--external:react-dom",
            "--loader:.css=empty",
            `--outfile=${out}`,
        ],
        { cwd: ROOT, stdio: "pipe", shell: true },
    );
    const mod = await import(pathToFileURL(out).href);
    if (existsSync(out) && !process.env.KEEP_PEN) unlinkSync(out);
    return mod;
}

const SPECS_MOD = await bundle("src/app/editor/business/nodes/index.tsx", join(HERE, "_specs.mjs"));
const FLOW_MOD = await bundle("src/app/editor/business/businessFlow.ts", join(HERE, "_flow.mjs"));
const PC_MOD = await bundle("src/app/editor/portCompatibility.ts", join(HERE, "_pc.mjs"));
const REL_MOD = await bundle("src/app/editor/business/relations.ts", join(HERE, "_rel.mjs"));

const SPECS = SPECS_MOD.BUSINESS_NODE_SPECS;
const BUSINESS_FLOW = FLOW_MOD.BUSINESS_FLOW;
const ROLE_OF = FLOW_MOD.BUSINESS_ROLE_OF_TYPE;
const allowedDownstreamOf = FLOW_MOD.allowedDownstreamOf;
const portCompatibility = PC_MOD.portCompatibility;
const autoLinkConnections = REL_MOD.autoLinkConnections;

/* ══════════════ 规格表整理 ══════════════ */
const byType = new Map(); // nodeType -> { title, inputs, outputs, accepts }
for (const s of SPECS) {
    const d = s.definition;
    const accepts = {};
    for (const [pid, decl] of Object.entries(s.ports?.inputs ?? {})) accepts[pid] = decl.accepts ?? [];
    byType.set(d.type, {
        type: d.type,
        title: d.title,
        inputs: d.inputs ?? [],
        outputs: d.outputs ?? [],
        accepts,
    });
}
/** 角色 -> 节点类型列表（accepts 写的是角色，要还原成具体节点才能算兼容）*/
const roleToTypes = new Map();
for (const [t, r] of Object.entries(ROLE_OF)) {
    if (!byType.has(t)) continue;
    if (!roleToTypes.has(r)) roleToTypes.set(r, []);
    roleToTypes.get(r).push(t);
}

const fails = [];
const warns = [];
const info = [];
const fail = (label, detail) => fails.push({ label, detail });
const warn = (label, detail) => warns.push({ label, detail });

/* ══════════════ ① 死口：每个 inputs 口必须被消费代码读过 ══════════════ */
/** 扫源码里所有"按端口取数"的调用，收集被读过的端口 id（含并集写法）*/
function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, out);
        else if (/\.(ts|tsx)$/.test(name)) out.push(p);
    }
    return out;
}
const files = walk(join(ROOT, "src/app/editor"));
const readPorts = new Set();
/**
 * 从源码里提取"按端口取数"的调用参数。
 *
 * ⚠ 不能用 `[^)]*` 这种正则：真实调用长这样 ——
 *     sourcesAtPortOf(doc.allNodes(), conns, node.id, "util")
 *   里面 `doc.allNodes()` 自带括号，`[^)]*` 会在第一个 `)` 就停住，
 *   结果参数没取到 → 把"确实在读 util 口"误报成死口（第一版就是这么错的）。
 *   改成：定位到调用名 → 手工做括号配对 → 取完整参数串 → 再抽字符串字面量。
 */
function extractReadPorts(text) {
    const hits = [];
    const re = /sources(?:At|Of)\w*\s*\(|LAYOUT_ROW_PORTS/g;
    for (const m of text.matchAll(re)) {
        const token = m[0];
        if (token.startsWith("LAYOUT_ROW_PORTS")) {
            hits.push("rows", "sheet"); // 并集清单常量（source.ts:LAYOUT_ROW_PORTS）
            continue;
        }
        let i = m.index + token.length; // 左括号之后的位置
        let depth = 1;
        let args = "";
        for (; i < text.length && depth > 0; i += 1) {
            const ch = text[i];
            if (ch === "(") depth += 1;
            else if (ch === ")") {
                depth -= 1;
                if (depth === 0) break;
            }
            args += ch;
        }
        for (const lit of args.matchAll(/"([a-zA-Z][\w]*)"/g)) hits.push(lit[1]);
    }
    return hits;
}
for (const f of files) {
    for (const p of extractReadPorts(readFileSync(f, "utf8"))) readPorts.add(p);
}
for (const n of byType.values()) {
    for (const p of n.inputs) {
        if (!readPorts.has(p.id)) warn(`①死口 ${n.title}.${p.id}`, `全项目没有任何 sourcesAtPort/Of(..., "${p.id}") 调用`);
    }
}

/* ══════════════ ② 假口：accepts 列的上游必须真能连进来 ══════════════ */
for (const n of byType.values()) {
    for (const p of n.inputs) {
        const roles = n.accepts[p.id];
        if (!roles) {
            warn(`②无契约 ${n.title}.${p.id}`, "inputs 有口但 ports.inputs 没写 accepts（契约缺失）");
            continue;
        }
        for (const role of roles) {
            const upstreams = roleToTypes.get(role) ?? [];
            if (!upstreams.length) {
                warn(`②假口 ${n.title}.${p.id} ← ${role}`, `accepts 写了角色 ${role}，但它没有已注册的节点规格`);
                continue;
            }
            const anyOk = upstreams.some((ut) =>
                byType.get(ut).outputs.some((o) => portCompatibility(o, p).ok),
            );
            if (!anyOk) {
                fail(
                    `②假口 ${n.title}.${p.id} ← ${role}`,
                    `accepts 允许 ${role}，但它所有输出口按 portCompatibility 都连不进这个口（用户拖线必然失败）`,
                );
            }
        }
    }
}

/* ══════════════ ③ 孤儿口：每个输出口必须至少有一个下游能收 ══════════════ */
for (const n of byType.values()) {
    const downstreams = allowedDownstreamOf(n.type) ?? new Set();
    for (const o of n.outputs) {
        let reachable = false;
        for (const dt of downstreams) {
            const dn = byType.get(dt);
            if (!dn) continue;
            for (const p of dn.inputs) {
                const roles = dn.accepts[p.id];
                if (!roles) continue;
                const myRole = ROLE_OF[n.type];
                if (!myRole) continue;
                if (!roles.includes(myRole)) continue;
                if (portCompatibility(o, p).ok) reachable = true;
            }
        }
        if (!reachable) {
            fail(`③孤儿口 ${n.title}.${o.id}（「${o.title}」）`, `下游（${[...downstreams].map((t) => byType.get(t)?.title ?? t).join("、") || "无"}）里没有任何口能收这个输出口`);
        }
    }
}

/* ══════════════ ④ 悬空口：自动连线写的端口必须存在于两端规格 ══════════════ */
{
    /**
     * ★2026-11-14 重要修正：这里原来一律报 ❌，那是**我判错了**。
     *
     * relations.ts:14-16 原文注释：
     *   【为什么不走端口拖拽校验】源项目用 connect_nodes 这个**数据操作**直接建连，
     *   不经过拖拽的端口判定。所以 DXF 的 `inputs: []` 不影响这条线
     *   （端口是给用户手动连的，**自动连线是业务关系**）。
     *
     * → 画布上有两类线，端口的含义不同：
     *     · 用户拖出来的线：端口 = 数据通道，必须存在且类型兼容 → 不存在就是真错误 ❌
     *     · 自动建的业务关系线：端口 = 渲染占位（取数走 business()，不依赖它）
     *       → 端口不存在属于**预期内**，只记 ⚠️，不能算失败
     *   自动线的身份可以从 connectionId 前缀 `auto-link:` 认出来（relations.ts:37）。
     */
    const mk = (id, nodeType, extra = {}) => ({ id, nodeType, x: 0, y: 0, w: 100, h: 100, params: extra });
    const nodesA = [
        mk("p1", "infinite-canvas.product-image"),
        mk("t1", "infinite-canvas.template-image"),
        mk("d1", "infinite-canvas.dxf"),
    ];
    const addedA = autoLinkConnections(nodesA, []) ?? [];
    const mkReview = (id, fromCardId) => ({
        id,
        nodeType: "infinite-canvas.review",
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        params: { business: { role: "review", sync: { fromCardId } } },
    });
    const nodesB = [mk("d1", "infinite-canvas.dxf"), mkReview("r1", "d1"), mk("t2", "infinite-canvas.template-image"), mkReview("r2", "t2")];
    const addedB = autoLinkConnections(nodesB, []) ?? [];
    const all = [...nodesA, ...nodesB];

    for (const c of [...addedA, ...addedB]) {
        const isAuto = String(c.id ?? "").startsWith("auto-link:");
        const fromSpec = byType.get(all.find((n) => n.id === c.from)?.nodeType ?? "");
        const toSpec = byType.get(all.find((n) => n.id === c.to)?.nodeType ?? "");
        if (!toSpec) continue;
        const note = isAuto ? "（自动业务关系线：端口是渲染占位，取数不依赖它 → 预期内）" : "";
        if (c.toPort && !toSpec.inputs.some((p) => p.id === c.toPort)) {
            const msg = `自动连线 ${c.from}→${c.to} 的 toPort="${c.toPort}"，目标「${toSpec.title}」的 inputs 里没有这个口`;
            if (isAuto) warn(`④占位端口 ${msg}`, `预期内${note}`);
            else fail(`④悬空口 ${msg}`, `目标 inputs=${JSON.stringify(toSpec.inputs.map((p) => p.id))}`);
        }
        if (c.fromPort && fromSpec && !fromSpec.outputs.some((p) => p.id === c.fromPort)) {
            const msg = `自动连线 ${c.from}→${c.to} 的 fromPort="${c.fromPort}"，上游「${fromSpec.title}」的 outputs 里没有这个口`;
            if (isAuto) warn(`④占位端口 ${msg}`, `预期内${note}`);
            else fail(`④悬空口 ${msg}`, "用户拖出来的线，端口必须真实存在");
        }
    }
    info.push(
        `④ 自动连线共检查 ${addedA.length + addedB.length} 条（规则1 ${addedA.length}、规则2 ${addedB.length}）` +
            `；自动线按「业务关系线」豁免，端口缺失记 ⚠️ 不记 ❌（依据 relations.ts:14-16）`,
    );
}

/* ══════════════ ⑤ multiple 与消费能力（告警）══════════════ */
{
    /* 消费代码遍历全部来源（不按端口过滤）的节点：这些节点事实上能吃多来源，
       但端口若声明单值，用户就接不上第二个 —— 声明与能力不符 */
    const MIXED = ["review", "sheet", "contour"]; // 审计实测：这三个 deriver 按 sourceKind 混取
    for (const n of byType.values()) {
        const role = ROLE_OF[n.type];
        if (!role || !MIXED.includes(role)) continue;
        for (const p of n.inputs) {
            if (!p.multiple) {
                warn(
                    `⑤能力不符 ${n.title}.${p.id}`,
                    `deriver 按 sourceKind 遍历全部来源（能吃多份），但端口没写 multiple → 用户连第二个来源会被类型系统拒绝`,
                );
            }
        }
    }
}

/* ══════════════ 输出 ══════════════ */
console.log(`\n[端口契约检查] 节点规格 ${byType.size} 个 · 输出口 ${[...byType.values()].reduce((n, x) => n + x.outputs.length, 0)} 个 · 入口 ${[...byType.values()].reduce((n, x) => n + x.inputs.length, 0)} 个`);
console.log(`被读过的端口 id：${[...readPorts].sort().join(" ")}\n`);
for (const s of info) console.log(`  ℹ️  ${s}`);
for (const w of warns) console.log(`  ⚠️  ${w.label}\n        ${w.detail}`);
for (const f of fails) console.log(`  ❌  ${f.label}\n        ${f.detail}`);
console.log(
    `\n[端口契约检查] ❌ ${fails.length} 项失败 · ⚠️ ${warns.length} 项告警${fails.length ? "" : "（无硬失败）"}`,
);
console.log("  说明：❌ 用生产判据 portCompatibility/规格表算出，等价于用户在界面能不能连上；");
console.log("        ⚠️ 来自扫源码，可能漏报，暂不作失败（见脚本头注释）。");
if (process.argv.includes("--soft")) process.exit(0);
process.exit(fails.length ? 1 : 0);
