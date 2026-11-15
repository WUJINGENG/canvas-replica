/**
 * assert-rowid.mjs —— 投影行判据必须是语义 rowId，不能比拼好的字符串
 * （2026-11-15，用户实测："昨天的数据，今天打开丢了"）
 *
 * 【事故机制（库里已核实）】
 *   KS1076（11-14 存的）里 5 行的 src.identity 是旧格式 `<节点>|dxf-<序号>`；
 *   11-14 那次改动把 producer 的行身份换成 `<节点>|<rid>`，而判据是
 *      live.has(src.identity)   ← 整串比对
 *   于是旧串匹配不上新串 → 判"来源断了" → 删行 → **用户在核对表手改的内容一起没了**。
 *
 * 【修后规则】
 *   判据比 `nodeId + rowId` 两个语义字段（唯一拼接函数 rowKeyOf）；
 *   旧格式用 `ridOfTaskRow(上游sha, 序号)` **确定性归位**（不是猜、不是兜底默认值）。
 *
 * 【本脚本测的是真实 deriver】
 *   不复刻逻辑：直接拿 DERIVERS 里注册的 review deriver 跑，比对结果。
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, readFileSync, unlinkSync, readdirSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

let pass = 0;
const fails = [];
const eq = (name, a, b, ev) => {
    const same = JSON.stringify(a) === JSON.stringify(b);
    if (same) {
        pass += 1;
        console.log(`  ✅ ${name}${ev ? `  [${ev}]` : ""}`);
    } else {
        fails.push(name);
        console.log(`  ❌ ${name}${ev ? `  [${ev}]` : ""}\n      期望 ${JSON.stringify(b)}\n      实际 ${JSON.stringify(a)}`);
    }
};

async function bundle(entry, out) {
    execFileSync("npx", ["esbuild", join(ROOT, entry), "--bundle", "--platform=node", "--format=esm", "--external:react", "--external:react-dom", "--loader:.css=empty", `--outfile=${out}`], { cwd: ROOT, stdio: "pipe", shell: true });
    const m = await import(pathToFileURL(out).href + "?t=" + Date.now());
    if (existsSync(out)) unlinkSync(out);
    return m;
}

const D = await bundle("scripts/_rowid_entry.ts", join(HERE, "_dr.mjs"));
const TM = await bundle("src/app/editor/nodes/table/tableModel.ts", join(HERE, "_tm.mjs"));
const RR = await bundle("src/app/editor/business/reviewRows.ts", join(HERE, "_rr2.mjs"));
// deriver 已由 _rowid_entry.ts 副作用注册（与 D 同一模块图）

const SHA = "64e90986606b111122223333444455556666777788889999aaaabbbbccccdddd";
const dxfNodeId = "dxf-node-1";
const reviewNodeId = "review-node-1";
const rid0 = TM.ridOfTaskRow(SHA, 0);
const rid1 = TM.ridOfTaskRow(SHA, 1);

const dxfNode = {
    id: dxfNodeId,
    nodeType: "infinite-canvas.dxf",
    params: { business: { role: "dxf", dxf: { sourceSha256: SHA }, rows: [{ rid: rid0, c: ["环保板材", "件A"] }, { rid: rid1, c: ["环保板材", "件B"] }] } },
};

/** 核对表：两行，src 是**旧格式** `<node>|dxf-<序号>`，并且用户手改过内容 */
const legacyReviewNode = () => ({
    id: reviewNodeId,
    nodeType: "infinite-canvas.review",
    params: {
        protocolParams: {
            table: {
                columns: RR.REVIEW_HEADERS.slice(),
                rowCards: [
                    { rid: rid0, c: ["环保板材", "件A", "用户填的利用率0.85", "用户填的备注"], src: { nodeId: dxfNodeId, identity: `${dxfNodeId}|dxf-0` } },
                    { rid: rid1, c: ["环保板材", "件B", "用户填的利用率0.70"], src: { nodeId: dxfNodeId, identity: `${dxfNodeId}|dxf-1` } },
                ],
            },
        },
        business: { role: "review" },
    },
});

/** 上游 producer 产出的 sources（新格式：identity = rid）*/
const sources = [
    { fromNodeId: dxfNodeId, fromPort: "rows", sourceKind: "rows", identity: rid0, payload: { rid: rid0, c: ["环保板材", "件A"] } },
    { fromNodeId: dxfNodeId, fromPort: "rows", sourceKind: "rows", identity: rid1, payload: { rid: rid1, c: ["环保板材", "件B"] } },
];

const ctx = { nodes: [dxfNode, legacyReviewNode()], connections: [] };
const deriver = (node, sources, ctx2) => D.deriveNode(node, sources, ctx2) ?? { node };

console.log("\n── 一、旧格式行必须被确定性归位（不删、手改不丢）──");
{
    eq("review deriver 已注册（走引擎注册表，不是直连）", D.hasDeriver(legacyReviewNode()), true, "");
    const res = deriver(legacyReviewNode(), sources, ctx);
    const cards = TM.tableConfigOf(res.node).rowCards;
    eq("两行都还在（修前这里会变成 0 行 → 手改丢失）", cards.length, 2, `实际 ${cards.length}`);
    eq("第1行手改内容未被上游覆盖", cards[0]?.c?.[2], "用户填的利用率0.85", "★核对表只认行不认内容");
    eq("第2行手改内容未被上游覆盖", cards[1]?.c?.[2], "用户填的利用率0.70", "");
    eq("第1行 src.rowId 已归位成 rid", cards[0]?.src?.rowId, rid0, "下次直接走语义字段");
    eq("第2行 src.rowId 已归位成 rid", cards[1]?.src?.rowId, rid1, "");
    eq("归位后 identity 是新拼接（含 rid）", cards[0]?.src?.identity, `${dxfNodeId}|${rid0}`, "");
}

console.log("\n── 二、幂等：再跑一次不重复变化 ──");
{
    const r1 = deriver(legacyReviewNode(), sources, ctx);
    const r2 = deriver(r1.node, sources, { ...ctx, nodes: [dxfNode, r1.node] });
    const c1 = TM.tableConfigOf(r1.node).rowCards;
    const c2 = TM.tableConfigOf(r2.node).rowCards;
    eq("第二次行数不变", c2.length, c1.length, "");
    eq("第二次内容不变", c2.map((x) => x.c.join("|")), c1.map((x) => x.c.join("|")), "没有来回抖动");
}

console.log("\n── 三、上游真断了才消失（不是误删）──");
{
    const res = deriver(legacyReviewNode(), [], ctx); // sources 空 = 连线断了
    const cards = TM.tableConfigOf(res.node).rowCards;
    eq("上游断开 → 投影行消失（符合大原则）", cards.length, 0, "断线=数据消失，与图片一致");
}
{
    /* 上游 sha 变了（换了图纸）→ 序号 0 对应的 rid 也变 → 旧行确实不属于当前来源 */
    const newSha = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
    const movedDxf = { ...dxfNode, params: { business: { role: "dxf", dxf: { sourceSha256: newSha }, rows: [] } } };
    const res = deriver(legacyReviewNode(), [{ fromNodeId: dxfNodeId, fromPort: "rows", sourceKind: "rows", identity: TM.ridOfTaskRow(newSha, 0), payload: { rid: TM.ridOfTaskRow(newSha, 0), c: ["新图纸件"] } }], { ...ctx, nodes: [movedDxf, legacyReviewNode()] });
    const cards = TM.tableConfigOf(res.node).rowCards;
    eq("换了图纸（sha 变）→ 旧行按语义正确消失，新行进来", cards.some((x) => x.src?.rowId === TM.ridOfTaskRow(newSha, 0)), true, "不是靠字符串巧合");
}

/**
 * 剥离注释后的源码 —— 断言必须在"真代码"上判定。
 * ⚠ 本项目已两次踩坑：注释里引用旧代码（如 `indexOf("|")`），
 *   直接在源码文本上跑正则会让"已删掉"的断言反而报"还存在"。
 */
function codeOnly(src) {
    return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
}

console.log("\n── 四、判据不再有第二处字符串拼接（源码级，已剥离注释）──");
{
    const src = codeOnly(readFileSync(join(ROOT, "src/app/editor/business/flow/derivers/review.ts"), "utf8"));
    eq("生成侧用 rowKeyOf", /live\.add\(rowKeyOf\(source\.fromNodeId, source\.identity\)\)/.test(src), true, "");
    eq("判据侧用 rowKeyOf + rowIdOfSrc", /live\.has\(rowKeyOf\(src\.nodeId, rowId\)\)/.test(src), true, "");
    eq("不再拿 src.identity 整串做判据", /live\.has\(src\.identity\)/.test(src), false, "有就是回到旧病根");
    eq("自有行也写 rowId", /rowId: card\.rid, identity: rowKeyOf\(selfId, card\.rid\)/.test(src), true, "");
    const tm = codeOnly(readFileSync(join(ROOT, "src/app/editor/nodes/table/tableModel.ts"), "utf8"));
    eq("rowKeyOf 是唯一拼接实现", (tm.match(/function rowKeyOf/g) ?? []).length, 1, "");
    eq("src 类型带语义 rowId", /rowId\?: string;/.test(tm), true, "");

    /* ★ 反解也必须唯一：原先 commit.ts / business/sheet.ts / derivers/sheet.ts 各拆一遍 */
    eq("rowKeyParse 是唯一反解实现", (tm.match(/function rowKeyParse/g) ?? []).length, 1, "");
    eq("rowIdOf 提供语义字段优先的取法", /export function rowIdOf\(src/.test(tm), true, "");
    const allSrc = ["src/app/editor/business/flow/commit.ts", "src/app/editor/business/sheet.ts", "src/app/editor/business/flow/derivers/sheet.ts"]
        .map((f) => codeOnly(readFileSync(join(ROOT, f), "utf8")));
    eq("commit.ts 不再自己拆（委托 rowKeyParse）", /indexOf\("\|"\)/.test(allSrc[0]), false, "flow/commit.ts");
    eq("business/sheet.ts 不再自己拆（走 rowIdOf）", /indexOf\("\|"\)/.test(allSrc[1]), false, "business/sheet.ts");
    eq("derivers/sheet.ts 不再自己 split（走 rowKeyParse/rowIdOf）", /\.split\("\|"\)/.test(allSrc[2]), false, "flow/derivers/sheet.ts");
    /* 全项目：拆这个键的 indexOf 只允许出现在 rowKeyParse 里（纯 Node 扫，注释已剥离）*/
    const walk = (dir, acc = []) => {
        for (const e of readdirSync(dir, { withFileTypes: true })) {
            const p = join(dir, e.name);
            if (e.isDirectory()) { if (e.name !== "node_modules") walk(p, acc); }
            else if (/\.(ts|tsx)$/.test(e.name)) acc.push(p);
        }
        return acc;
    };
    const hitFiles = walk(join(ROOT, "src"))
        .filter((f) => /indexOf\("\|"\)/.test(codeOnly(readFileSync(f, "utf8"))))
        .map((f) => f.split(/[\\/]/).pop());
    eq("拆 `|` 的位置只剩 tableModel 一处", hitFiles.length, 1, hitFiles.join(",") || "(无)");
}

console.log(`\n[行身份判据] 通过 ${pass} 条${fails.length ? `，❌ 失败 ${fails.length} 条` : "，全部通过 ✅"}`);
if (fails.length) process.exit(1);
