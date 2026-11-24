/**
 * assert-rows-group.ts —— 「行按真身分组 → 每帧配自己那张图」（2026-11-24 组线到轮廓卡丢行）
 *
 * 复现用户画布 KS1315 的形状（组「核对表」2 张 + 组「模板图片」2 张，两条组线进同一张轮廓卡）：
 *   A 组线进来的 2 表 2 图 → 2 组、12 行（不再只剩第一张表的 5 行）
 *   B 图片自己的 rows 与核对表投影同 rid → 每组只算一次
 *   C 每帧只拿自己那张图的行（不交叉）
 *   D 组线的连线口不覆盖来源自己的口（rows 仍是 rows）
 *   E 图片 → 核对表 → 用料表：真身追两跳到图片；用料表行与图片原行不重复
 *   F 无底图的组：单帧照配、多帧不配；自有行归表自己
 *   G 旧口径（单图单表）不变
 */
import { collectInboundSources } from "@/app/editor/business/flow/source";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { rowsGroupsOf } from "@/app/editor/business/flow/queries";
import { rowsOfFrame } from "@/app/editor/business/contour/frames";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";
import type { ConnectionModel } from "@/app/editor/nodes/demoConnections";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

const cells = (name: string) => [name, "9MM", "", "60×50", "1"];
const ridsOf = (prefix: string, n: number) => Array.from({ length: n }, (_x, i) => `${prefix}${i}`);

const image = (id: string, path: string, rids: string[], extra: Partial<NodeModel> = {}) =>
    ({
        id, kind: "image", nodeType: "infinite-canvas.template-image", x: 0, y: 0, title: `图${id}`,
        params: { business: { role: "template", attachment: { path, mimeType: "image/png" }, rows: rids.map((rid) => ({ rid, c: cells(rid) })) } },
        ...extra,
    }) as unknown as NodeModel;
const table = (id: string, type: "review" | "sheet", cards: unknown[], extra: Partial<NodeModel> = {}) =>
    ({
        id, kind: "table", nodeType: `infinite-canvas.${type}`, x: 0, y: 0,
        params: { business: { role: type }, protocolParams: { table: { kind: "table", columns: ["名称", "规格", "", "尺寸", "数量"], rowCards: cards } } },
        ...extra,
    }) as unknown as NodeModel;
/** 核对表投影行（derivers/review.ts 写入口径：src = 上游节点 + 上游行 id，rid 沿用上游行）*/
const projected = (up: string, rids: string[]) => rids.map((rid) => ({ rid, c: cells(rid), src: { nodeId: up, rowId: rid, identity: `${up}|${rid}` } }));
const group = (id: string) => ({ id, kind: "group", nodeType: "builtin.group", x: 0, y: 0 }) as unknown as NodeModel;
const contour = { id: "C", kind: "contour", nodeType: "infinite-canvas.contour", x: 0, y: 0 } as unknown as NodeModel;
const conn = (from: string, fromPort: string, toPort: string) =>
    ({ id: `${from}->C:${toPort}`, from, to: "C", fromPort, toPort, kind: "flow" }) as unknown as ConnectionModel;
const frame = (path: string) => ({ source: { nodeId: "", path, mimeType: "image/png" } });

/* ══════ A–D：KS1315 形状 ══════ */
{
    const A = ridsOf("a", 7);
    const B = ridsOf("b", 5);
    const nodes = [
        group("G1"), group("G2"), contour,
        { ...table("RA", "review", projected("IA", A)), groupId: "G1", y: 0 } as NodeModel,
        { ...table("RB", "review", projected("IB", B)), groupId: "G1", y: 0, x: 500 } as NodeModel,
        { ...image("IB", "b.png", B), groupId: "G2", y: 0 } as NodeModel,
        { ...image("IA", "a.png", A), groupId: "G2", y: 0, x: 500 } as NodeModel,
    ];
    /* 用户画的线：组 → 轮廓；图片组那条线的出口被标成 image */
    const conns = [conn("G1", "", "rows"), conn("G2", "image", "image")];
    const sources = collectInboundSources(nodes, conns, "C", SOURCE_PRODUCERS);
    const groups = rowsGroupsOf(nodes, sources);

    eq("A1 两张图各一组", groups.map((g) => g.ownerNodeId).sort(), ["IA", "IB"]);
    eq("A2 共 12 行（旧实现只有 5 行）", groups.reduce((n, g) => n + g.rows.length, 0), 12);
    eq("A3 组名 = 真身卡片标题", groups.map((g) => g.title).sort(), ["图IA", "图IB"]);
    const ga = groups.find((g) => g.ownerNodeId === "IA");
    const gb = groups.find((g) => g.ownerNodeId === "IB");
    eq("A4 每组找到自己那张底图", [ga?.imagePath, gb?.imagePath], ["a.png", "b.png"]);

    ok("B1 图片 rows 与核对表投影同 rid → 组内不重复", new Set(ga?.rows.map((r) => r.rid)).size === 7 && ga?.rows.length === 7, ga?.rows.length);

    eq("C1 帧 a.png 只拿 A 的 7 行", rowsOfFrame(frame("a.png"), 2, groups).map((r) => r.rid), A);
    eq("C2 帧 b.png 只拿 B 的 5 行", rowsOfFrame(frame("b.png"), 2, groups).map((r) => r.rid), B);
    eq("C3 不在任何组的帧不配", rowsOfFrame(frame("x.png"), 2, groups).length, 0);

    const imgRows = sources.filter((s) => s.sourceKind === "rows" && s.fromNodeId === "IA");
    ok("D1 组线（出口 image）进来的图片行仍标 rows 口", imgRows.length > 0 && imgRows.every((s) => s.fromPort === "rows"), imgRows.map((s) => s.fromPort));
    ok("D2 toPort 仍取自连线", imgRows.every((s) => s.toPort === "image"));
}

/* ══════ E：图片 → 核对表 → 用料表 → 轮廓（rows 口）+ 图片 → 轮廓（image 口）══════ */
{
    const A = ridsOf("a", 3);
    const review = table("R", "review", projected("I", A));
    /* derivers/sheet.ts 写入口径：src.nodeId = 来源表，identity = 表|行，rid = s-表-行 */
    const sheetCards = A.map((rid) => ({ rid: `s-R-${rid}`, c: cells(rid), src: { nodeId: "R", identity: `R|${rid}` } }));
    const sheet = table("S", "sheet", sheetCards);
    const nodes = [image("I", "a.png", A), review, sheet, contour];
    const conns = [conn("S", "rows", "rows"), conn("I", "image", "image")];
    const sources = collectInboundSources(nodes, conns, "C", SOURCE_PRODUCERS);
    const sheetRows = sources.filter((s) => s.fromNodeId === "S");
    ok("E1 用料表行真身追两跳到图片", sheetRows.length === 3 && sheetRows.every((s) => s.ownerNodeId === "I"), sheetRows.map((s) => s.ownerNodeId));
    const groups = rowsGroupsOf(nodes, sources);
    eq("E2 只有一组（图片自己的行不再重复出现）", groups.length, 1);
    eq("E3 组内取用料表的行（rid 与排版同一套）", groups[0]?.rows.map((r) => r.rid), A.map((rid) => `s-R-${rid}`));
    eq("E4 底图路径 = 图片", groups[0]?.imagePath, "a.png");
    eq("E5 单帧照配", rowsOfFrame(frame("a.png"), 1, groups).length, 3);
}

/* ══════ F：没有底图的组 / 自有行 ══════ */
{
    const own = [{ rid: "m1", c: cells("m1"), src: { nodeId: "R2", rowId: "m1", identity: "R2|m1" } }, { rid: "m2", c: cells("m2") }];
    const nodes = [table("R2", "review", own), contour];
    const sources = collectInboundSources(nodes, [conn("R2", "rows", "rows")], "C", SOURCE_PRODUCERS);
    const groups = rowsGroupsOf(nodes, sources);
    eq("F1 自有行（src 指向自己 / 无 src）归表自己", groups.map((g) => [g.ownerNodeId, g.rows.length, g.imagePath]), [["R2", 2, ""]]);
    eq("F2 无底图的组：单帧照配（与旧口径一致）", rowsOfFrame(frame(""), 1, groups).length, 2);
    eq("F3 无底图的组：多帧判不出 → 不配", rowsOfFrame(frame(""), 2, groups).length, 0);
    /* 上游表已不在快照里 → 停在已知最远一跳，不猜 */
    const orphan = table("R3", "review", projected("GONE", ["z1"]));
    const s3 = collectInboundSources([orphan, contour], [conn("R3", "rows", "rows")], "C", SOURCE_PRODUCERS);
    eq("F4 上游节点不在 → 真身停在 src.nodeId", s3.map((s) => s.ownerNodeId), ["GONE"]);
}

/* ══════ G：旧口径（一图一表直连）══════ */
{
    const A = ridsOf("a", 4);
    const nodes = [image("I", "a.png", A), table("R", "review", projected("I", A)), contour];
    const conns = [conn("R", "rows", "rows"), conn("I", "image", "image")];
    const groups = rowsGroupsOf(nodes, collectInboundSources(nodes, conns, "C", SOURCE_PRODUCERS));
    eq("G1 一组 4 行", groups.map((g) => g.rows.length), [4]);
    eq("G2 唯一一帧配上全部行", rowsOfFrame(frame("a.png"), 1, groups).length, 4);
    eq("G3 没有行来源 → 空", rowsGroupsOf(nodes, []).length, 0);
}

console.log(`\n[行按真身分组] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
