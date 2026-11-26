/**
 * assert-row-split.ts —— 一行拆成多行（4 + 2 = 6）传到轮廓卡的自动分配（2026-11-24）
 *
 * 用户原话：「原来数量是 6 一行，复制它一行，变成 2 行 数量分别是 4 和 2 共计也是 6，
 *   行数据传递到轮廓卡时，无法实现自动分配」
 * 定稿：复制行自动算拆分；老复制行按「文字框 + 子部件 + 尺寸」推断并标「推断」；合计只显示。
 *
 *   A 零件身份 rowPartsOf：拆分 / 再拆 / 改名改尺寸变独立 / 删原行 / 删兄弟 / 老数据推断 / AI 行不推断
 *   B 合件 mergePartRows + 复制构造 splitCopyOf
 *   C 自动配对：复现原 bug（只绑 ×4）→ 合件后绑零件、×6；老数据推断同样合件
 *   D 绑定状态：零件身份 / 老绑定指向复制行 / 删原行后仍有效；改数量实时合计
 *   E 多图：拆分行跟原行归同一张图、同一帧
 *   F 持久化与派生：tableConfigOf 读、setTableShape/用料表提交整条搬、核对表派生带、用料表换号、真身追加换号
 *   G 接线：排版按 partKey 找几何、轮廓清理认 partKey、按行生成按零件、下拉按零件、复制行共用构造
 */
import { readFileSync } from "node:fs";
import { rowPartsOf, mergePartRows, splitCopyOf, findPart, partBreakdownText, type PartRow } from "@/app/editor/business/rowParts";
import { bindRowsToContours, bindingStateOf, bindTotalOf } from "@/app/editor/business/contour/row-binding";
import { collectInboundSources } from "@/app/editor/business/flow/source";
import { SOURCE_PRODUCERS } from "@/app/editor/business/flow/producers";
import { rowsGroupsOf } from "@/app/editor/business/flow/queries";
import { rowsOfFrame } from "@/app/editor/business/contour/frames";
import { tableConfigOf } from "@/app/editor/nodes/table/tableModel";
import { setTableShape } from "@/app/editor/nodes/table/tableOps";
import { sheetRowSource } from "@/app/editor/business/table/sheetRowSource";
import { deriveSheet, sheetRowIdOf } from "@/app/editor/business/flow/derivers/sheet";
import { deriveReview } from "@/app/editor/business/flow/derivers/review";
import { commitTableRows } from "@/app/editor/business/flow/commit";
import { businessOf } from "@/app/editor/business/types";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";
import type { ConnectionModel } from "@/app/editor/nodes/demoConnections";
import type { FlowSource } from "@/app/editor/business/flow/source";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** 12 列：类别 名称 子部件 尺寸 数量 … */
const cells = (sub: string, size: string, qty: string, name = "9MM夹板") => ["板材", name, sub, size, qty, "", "", "", "", "", "", ""];
const BOX_A = [0.12, 0.12, 0.18, 0.18] as [number, number, number, number];
const BOX_B = [0.42, 0.12, 0.48, 0.18] as [number, number, number, number];
const row = (rid: string, sub: string, qty: string, extra: Partial<PartRow> & { splitOf?: string; src?: unknown } = {}) =>
    ({ rid, c: cells(sub, "60*40", qty), box: BOX_A, ...extra }) as PartRow & { splitOf?: string };
const keys = (rows: readonly (PartRow & { splitOf?: string })[]) => {
    const m = rowPartsOf(rows as never);
    return rows.map((r) => `${r.rid}>${m.get(r.rid)?.partKey}${m.get(r.rid)?.inferred ? "?" : ""}`);
};
const withParts = (rows: readonly (PartRow & { splitOf?: string })[]): PartRow[] => {
    const m = rowPartsOf(rows as never);
    return rows.map((r) => {
        const info = m.get(r.rid);
        return { ...r, ...(info && info.partKey !== r.rid ? { partKey: info.partKey, ...(info.inferred ? { partInferred: true } : {}) } : {}) };
    });
};

/* ═══ A 零件身份 ═══ */
{
    eq("A1 拆分：复制行归原行", keys([row("r0", "侧板", "4"), row("r-1-aa", "侧板", "2", { splitOf: "r0" })]), ["r0>r0", "r-1-aa>r0"]);
    eq("A2 再拆：从复制行再复制仍指回原行（splitOf=原行）", keys([row("r0", "侧板", "3"), row("r-1-aa", "侧板", "2", { splitOf: "r0" }), row("r-1-bb", "侧板", "1", { splitOf: "r0" })]), ["r0>r0", "r-1-aa>r0", "r-1-bb>r0"]);
    eq("A3 改了尺寸 → 独立零件", keys([row("r0", "侧板", "4"), { ...row("r-1-aa", "侧板", "2", { splitOf: "r0" }), c: cells("侧板", "70*40", "2") }]), ["r0>r0", "r-1-aa>r-1-aa"]);
    eq("A4 改了名称 → 独立零件", keys([row("r0", "侧板", "4"), { ...row("r-1-aa", "侧板", "2", { splitOf: "r0" }), c: cells("侧板", "60*40", "2", "12MM夹板") }]), ["r0>r0", "r-1-aa>r-1-aa"]);
    eq("A5 删原行：兄弟仍按原行身份合件", keys([row("r-1-aa", "侧板", "2", { splitOf: "r0" }), row("r-1-bb", "侧板", "1", { splitOf: "r0" })]), ["r-1-aa>r0", "r-1-bb>r0"]);
    eq("A6 删一个兄弟：剩下的照旧", keys([row("r0", "侧板", "4"), row("r-1-bb", "侧板", "1", { splitOf: "r0" })]), ["r0>r0", "r-1-bb>r0"]);
    eq("A7 ★老复制行（无 splitOf）同框同子部件同尺寸 → 推断", keys([row("r0", "侧板", "4"), row("r-1-cc", "侧板", "2")]), ["r0>r0", "r-1-cc>r0?"]);
    eq("A8 老复制行框不同 → 不推断", keys([row("r0", "侧板", "4"), row("r-1-cc", "侧板", "2", { box: BOX_B })]), ["r0>r0", "r-1-cc>r-1-cc"]);
    eq("A9 ★AI 识别的行（非 r-1-）同框也不推断（不猜）", keys([row("u1", "侧板", "2"), row("u2", "侧板", "1")]), ["u1>u1", "u2>u2"]);
    eq("A10 用料表派生行：来源是 r-1- 复制行 → 也推断", keys([row("s-x-1", "侧板", "4", { src: { nodeId: "R", rowId: "r0", identity: "R|r0" } } as never), row("s-x-2", "侧板", "2", { src: { nodeId: "R", rowId: "r-1-cc", identity: "R|r-1-cc" } } as never)]), ["s-x-1>s-x-1", "s-x-2>s-x-1?"]);
    eq("A11 没拆过的行 = 自己（单行行为不变）", keys([row("r0", "侧板", "6"), row("r1", "背板", "2", { box: BOX_B })]), ["r0>r0", "r1>r1"]);
    eq("A12 splitOf 指自己 / 成环不死循环", keys([row("r0", "侧板", "6", { splitOf: "r0" })]), ["r0>r0"]);
}

/* ═══ B 合件 + 复制构造 ═══ */
{
    const parts = mergePartRows(withParts([row("r0", "侧板", "4"), row("r-1-aa", "侧板", "2", { splitOf: "r0" }), row("r1", "背板", "", { box: BOX_B })]));
    eq("B1 两个零件", parts.map((p) => p.partKey), ["r0", "r1"]);
    eq("B2 合计 6、明细 4+2", [parts[0].total, parts[0].qtys], [6, [4, 2]]);
    eq("B3 代表行：rid = 零件身份、数量格 = 合计", [parts[0].row.rid, parts[0].row.c[4]], ["r0", "6"]);
    eq("B4 提示文案", partBreakdownText(parts[0]), "×6（4+2，共 2 行）");
    eq("B5 单行零件：数量格原样（空不写成 1）、无明细文案", [parts[1].row.c[4], partBreakdownText(parts[1])], ["", ""]);
    const src = { ...row("r0", "侧板", "6"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" }, touched: [7] } as never as PartRow & { splitOf?: string; src?: unknown; touched?: number[] };
    const copy = splitCopyOf(src, [src], "r-1-new");
    ok("B6 复制行：新 rid、去 src、带 splitOf、box/touched 沿用", copy.rid === "r-1-new" && !("src" in copy) && copy.splitOf === "r0" && copy.box === BOX_A && copy.touched?.[0] === 7, copy);
    const copy2 = splitCopyOf(copy, [src, copy], "r-1-new2");
    eq("B7 复制复制行 → 仍指原行", copy2.splitOf, "r0");
    const indep = { ...copy, c: cells("侧板", "70*40", "2") };
    eq("B8 复制一条已改成独立的行 → 指它自己", splitCopyOf(indep, [src, indep], "r-1-x").splitOf, "r-1-new");
    eq("B9 findPart：零件身份 / 成员 rid 都认", [findPart(parts, "r0")?.partKey, findPart(parts, "r-1-aa")?.partKey, findPart(parts, "nope")], ["r0", "r0", null]);
}

/* ═══ C 自动配对 ═══ */
const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const contours = () => [{ id: "A", points: sq(100, 100, 200) }, { id: "B", points: sq(400, 100, 200) }] as never[];
{
    const raw = [row("r0", "侧板", "4"), row("r-1-aa", "侧板", "2")]; // 旧：没有零件身份
    const before = bindRowsToContours({ rows: raw.map((r) => ({ rid: r.rid, c: r.c, box: r.box })), contours: contours(), imageWidth: 1000, imageHeight: 1000 });
    const a0 = before.contours.find((c) => c.id === "A") as { partRowId?: string; copyCount?: number };
    ok("C0 （复现）没有零件身份：只绑原行、×4，复制行没配上", a0.partRowId === "r0" && a0.copyCount === 4 && before.pairs.length === 1, a0);

    const split = withParts([row("r0", "侧板", "4"), row("r-1-aa", "侧板", "2", { splitOf: "r0" })]);
    const res = bindRowsToContours({ rows: split, contours: contours(), imageWidth: 1000, imageHeight: 1000 });
    const a = res.contours.find((c) => c.id === "A") as { partRowId?: string; copyCount?: number };
    ok("C1 ★合件后轮廓绑零件身份、件数 6", a.partRowId === "r0" && a.copyCount === 6, a);
    eq("C2 摘要：2 行 / 1 个零件 / 绑上 1", [res.stats.rows, res.stats.parts, res.stats.paired], [2, 1, 1]);
    ok("C3 旁边的轮廓 B 不被复制行抢走", !(res.contours.find((c) => c.id === "B") as { partRowId?: string }).partRowId);
    eq("C4 bindTotalOf 用零件数；老摘要没 parts → 行数", [bindTotalOf({ rows: 2, parts: 1 }), bindTotalOf({ rows: 3 })], [1, 3]);
    const legacy = withParts([row("r0", "侧板", "4"), row("r-1-cc", "侧板", "2")]);
    const res2 = bindRowsToContours({ rows: legacy, contours: contours(), imageWidth: 1000, imageHeight: 1000 });
    ok("C5 ★老复制行推断后同样合件 ×6", (res2.contours.find((c) => c.id === "A") as { copyCount?: number }).copyCount === 6);
    const noBox = withParts([{ ...row("r0", "侧板", "4"), box: undefined }, { ...row("r-1-aa", "侧板", "2", { splitOf: "r0" }), box: undefined }]);
    eq("C6 没框的零件：成员行全部记入跳过", bindRowsToContours({ rows: noBox, contours: contours(), imageWidth: 1000, imageHeight: 1000 }).skippedRids, ["r0", "r-1-aa"]);
}

/* ═══ D 绑定状态 / 实时合计 ═══ */
{
    const split = withParts([row("r0", "侧板", "4"), row("r-1-aa", "侧板", "2", { splitOf: "r0" })]);
    const s1 = bindingStateOf({ partRowId: "r0" }, split);
    ok("D1 绑零件身份 → ok，合计 6、2 行", s1.state === "ok" && s1.part?.total === 6 && s1.part.rows.length === 2);
    ok("D2 老绑定指向复制行 rid → 仍算绑着", bindingStateOf({ partRowId: "r-1-aa" }, split).state === "ok");
    const rootGone = withParts([row("r-1-aa", "侧板", "2", { splitOf: "r0" }), row("r-1-bb", "侧板", "1", { splitOf: "r0" })]);
    const s3 = bindingStateOf({ partRowId: "r0" }, rootGone);
    ok("D3 ★删了原行：绑定仍有效，合计变 3", s3.state === "ok" && s3.part?.total === 3);
    const edited = withParts([row("r0", "侧板", "5"), row("r-1-aa", "侧板", "2", { splitOf: "r0" })]);
    eq("D4 改数量 → 合计实时变（5+2）", bindingStateOf({ partRowId: "r0" }, edited).part?.total, 7);
    ok("D5 全删了 → 失效", bindingStateOf({ partRowId: "r0" }, []).state === "stale");
}

/* ═══ E 多图：拆分行跟原行走 ═══ */
const image = (id: string, path: string, rows: unknown[]) =>
    ({ id, kind: "image", nodeType: "infinite-canvas.template-image", x: 0, y: 0, title: `图${id}`,
        params: { business: { role: "template", attachment: { path, mimeType: "image/png" }, rows } } }) as unknown as NodeModel;
const table = (id: string, type: "review" | "sheet", cards: unknown[]) =>
    ({ id, kind: "table", nodeType: `infinite-canvas.${type}`, x: 0, y: 0,
        params: { business: { role: type }, protocolParams: { table: { kind: "table", columns: Array.from({ length: 12 }, (_x, i) => `列${i}`), rowCards: cards } } } }) as unknown as NodeModel;
const contourNode = { id: "C", kind: "contour", nodeType: "infinite-canvas.contour", x: 0, y: 0 } as unknown as NodeModel;
const conn = (from: string, fromPort: string, toPort: string) => ({ id: `${from}->C:${toPort}`, from, to: "C", fromPort, toPort, kind: "flow" }) as unknown as ConnectionModel;
const proj = (up: string, r: { rid: string; c: string[]; box?: unknown; splitOf?: string }) => ({ ...r, src: { nodeId: up, rowId: r.rid, identity: `${up}|${r.rid}` } });
{
    const aRows = [row("a0", "侧板", "4"), row("r-1-a1", "侧板", "2", { splitOf: "a0" })];
    const bRows = [row("b0", "背板", "3", { box: BOX_B })];
    const nodes = [contourNode, image("IA", "a.png", aRows), image("IB", "b.png", bRows), table("RA", "review", aRows.map((r) => proj("IA", r))), table("RB", "review", bRows.map((r) => proj("IB", r)))];
    const conns = [conn("RA", "rows", "rows"), conn("RB", "rows", "rows"), conn("IA", "image", "image"), conn("IB", "image", "image")];
    const sources = collectInboundSources(nodes, conns, "C", SOURCE_PRODUCERS);
    const groups = rowsGroupsOf(nodes, sources);
    const ga = groups.find((g) => g.ownerNodeId === "IA");
    eq("E1 ★拆分行归原行那张图", ga?.rows.map((r) => `${r.rid}:${r.partKey ?? "-"}`), ["a0:-", "r-1-a1:a0"]);
    const fa = rowsOfFrame({ source: { nodeId: "IA", path: "a.png", mimeType: "image/png" } } as never, 2, groups);
    eq("E2 帧 a.png 拿到两行（含拆分行），帧 b.png 不串", [fa.map((r) => r.rid), rowsOfFrame({ source: { nodeId: "IB", path: "b.png", mimeType: "image/png" } } as never, 2, groups).map((r) => r.rid)], [["a0", "r-1-a1"], ["b0"]]);
    const bound = bindRowsToContours({ rows: fa, contours: contours(), imageWidth: 1000, imageHeight: 1000 });
    ok("E3 该帧配对 ×6", (bound.contours.find((c) => c.id === "A") as { copyCount?: number }).copyCount === 6);
    const plain = sources.filter((s) => s.sourceKind === "rows" && s.identity === "b0").map((s) => s.payload as { partKey?: string });
    ok("E4 没拆过的行 payload 不带 partKey（与以前逐字一致）", plain.length > 0 && plain.every((p) => p.partKey === undefined));
}

/* ═══ F 持久化与派生 ═══ */
{
    const n = table("T", "review", [{ rid: "r0", c: cells("侧板", "60*40", "4") }, { rid: "r-1-aa", c: cells("侧板", "60*40", "2"), splitOf: "r0" }]);
    eq("F1 tableConfigOf 读出 splitOf", tableConfigOf(n).rowCards.map((c) => c.splitOf ?? "-"), ["-", "r0"]);
    const shaped = setTableShape(n, tableConfigOf(n).columns, tableConfigOf(n).rowCards);
    eq("F2 setTableShape 整条搬（撤销快照/重写都带着）", tableConfigOf(shaped).rowCards[1].splitOf, "r0");
    const sheet = table("S", "sheet", []);
    const committed = sheetRowSource.commitRows(sheet, [
        { rid: "s-1", c: cells("侧板", "60*40", "4"), src: { nodeId: "R", rowId: "r0", identity: "R|r0" }, touched: [7] },
        { rid: "r-1-q", c: cells("侧板", "60*40", "2"), splitOf: "s-1" },
    ] as never);
    const sc = tableConfigOf(committed).rowCards;
    ok("F3 ★用料表提交整条搬（src / touched / splitOf 不再被裁掉）", sc[0].src?.nodeId === "R" && sc[0].touched?.[0] === 7 && sc[1].splitOf === "s-1", sc);

    /* 核对表派生：真身行带 splitOf → 投影行带上 */
    const src = (from: string, r: { rid: string; c: string[]; splitOf?: string }): FlowSource =>
        ({ fromNodeId: from, ownerNodeId: from, fromPort: "rows", sourceKind: "rows", identity: r.rid, payload: { rid: r.rid, c: r.c, ...(r.splitOf ? { splitOf: r.splitOf } : {}) } }) as FlowSource;
    const up = [{ rid: "r0", c: cells("侧板", "60*40", "4") }, { rid: "r-1-aa", c: cells("侧板", "60*40", "2"), splitOf: "r0" }];
    const rv = deriveReview(table("R", "review", []), up.map((r) => src("IMG", r)), { nodes: [], connections: [] }).node;
    eq("F4 核对表派生带 splitOf（同 rid 空间）", tableConfigOf(rv).rowCards.map((c) => c.splitOf ?? "-"), ["-", "r0"]);
    const rv2 = deriveReview(table("R", "review", [{ rid: "r0", c: cells("侧板", "60*40", "4"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } }, { rid: "r-1-aa", c: cells("侧板", "60*40", "2"), src: { nodeId: "IMG", rowId: "r-1-aa", identity: "IMG|r-1-aa" } }]), up.map((r) => src("IMG", r)), { nodes: [], connections: [] }).node;
    eq("F5 已有投影行缺 splitOf → 从真身补上（判变化含 splitOf）", tableConfigOf(rv2).rowCards[1].splitOf, "r0");
    const sh = deriveSheet(table("S", "sheet", []), up.map((r) => src("R", r)), { nodes: [], connections: [] }).node;
    eq("F6 ★用料表派生：splitOf 换成用料表的号", tableConfigOf(sh).rowCards.map((c) => c.splitOf ?? "-"), ["-", sheetRowIdOf("R", "r0")]);
    const shAgain = deriveSheet(sh, [src("R", up[0]), src("R", { ...up[1], splitOf: undefined })], { nodes: [], connections: [] }).node;
    eq("F7 来源去掉 splitOf → 用料表也去掉（不留旧值）", tableConfigOf(shAgain).rowCards[1].splitOf, undefined);

    /* 真身追加：核对表里复制的行落到图片真身，splitOf 跟着走（核对表 rid = 真身 rid）*/
    const img = image("IMG", "a.png", [{ rid: "r0", c: cells("侧板", "60*40", "6") }]);
    const rev = table("R", "review", [{ rid: "r0", c: cells("侧板", "60*40", "6"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } }]);
    const after = commitTableRows([img, rev], "R", [
        { rid: "r0", c: cells("侧板", "60*40", "4"), src: { nodeId: "IMG", rowId: "r0", identity: "IMG|r0" } },
        { rid: "r-1-zz", c: cells("侧板", "60*40", "2"), splitOf: "r0" },
    ] as never);
    const imgRows = (businessOf(after.find((x) => x.id === "IMG")!) as { rows?: { rid: string; c: string[]; splitOf?: string }[] }).rows ?? [];
    eq("F8 ★核对表复制行落到图片真身：带 splitOf、原行数量改成 4", imgRows.map((r) => `${r.rid}:${r.c[4]}:${r.splitOf ?? "-"}`), ["r0:4:-", "r-1-zz:2:r0"]);

    /* 用料表（真实形状：src 只有 nodeId + identity）：复制行留在用料表自己，splitOf 是用料表的号，图片不被写 */
    const s1 = sheetRowIdOf("R", "r0");
    const sheetT = table("S", "sheet", [{ rid: s1, c: cells("侧板", "60*40", "6"), src: { nodeId: "R", identity: "R|r0" } }]);
    const after2 = commitTableRows([img, rev, sheetT], "S", [
        { rid: s1, c: cells("侧板", "60*40", "4"), src: { nodeId: "R", identity: "R|r0" } },
        { rid: "r-1-yy", c: cells("侧板", "60*40", "2"), splitOf: s1 },
    ] as never);
    const imgRows2 = (businessOf(after2.find((x) => x.id === "IMG")!) as { rows?: { rid: string }[] }).rows ?? [];
    eq("F9 用料表提交不往图片追加（行身份不串层）", imgRows2.map((r) => r.rid), ["r0"]);
    const sRows = tableConfigOf(after2.find((x) => x.id === "S")!).rowCards;
    eq("F10 用料表复制行自带 splitOf → 用料表内合件", [sRows[1].splitOf, keys(sRows as never)], [s1, [`${s1}>${s1}`, `r-1-yy>${s1}`]]);
}

/* ═══ G 接线（源码）═══ */
{
    /* GB-16 P4：排版模型本体移到 layout/model.ts（queries 只按口取来源）*/
    const queries = strip(read("src/app/editor/business/layout/model.ts"));
    const contourDer = strip(read("src/app/editor/business/flow/derivers/contour.ts"));
    const node = strip(read("src/app/editor/business/nodes/contourNode.tsx"));
    const core = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
    const binding = strip(read("src/app/editor/business/contour/row-binding.ts"));
    /* GB-16：轮廓命中（rid → partKey）后按行出真实形状；没命中轮廓才按名称找 DXF —— 顺序不变 */
    /* GB-16 P2：候选几何 = rid ∪ partKey 的轮廓（去重），没有轮廓才找 DXF —— 顺序不变，多份 = 冲突
       ★ 2026-11-26 DXF 也按 rid ∪ partKey（不再按名称；拆分行同样共用原行那片 DXF 几何）*/
    ok("G1 ★排版：rid → partKey（轮廓 → DXF，都不按名称）", /candidatesOf\(geoByRid, rid, partKey,/.test(queries) && /contourCands\.length \? \[\] : candidatesOf\(dxfByRid, rid, partKey,/.test(queries) && !/geoByName/.test(queries));
    /* GB-16 P2：绑定是用户数据，派生器不再按"活身份"清 partRowId（以前 G2 断言的 aliveRowIds 已删）*/
    ok("G2 ★轮廓派生器不清绑定", !/aliveRowIds|partRowId/.test(contourDer));
    ok("G3 ★按行生成按零件", /planSynthFrames\(parts\.map\(\(p\) => \(\{ rid: p\.partKey, cells: p\.row\.c \}\)\)\)/.test(node));
    ok("G4 ★下拉按零件（partOption），value = 零件身份", /value=\{p\.partKey\}/.test(node) && /activePart\?\.partKey/.test(node) && /parts\.map\(partOption\)/.test(node) && !/rowOption/.test(node));
    ok("G5 手动绑定绑合件代表行", /manualBindPatch\(part\.row\)/.test(node));
    ok("G6 ★两处复制行共用 splitCopyOf，不再各写一份", (core.match(/splitCopyOf\(/g) ?? []).length === 2 && !/delete copy\.src/.test(core));
    ok("G7 配对前合件（mergePartRows），算法文件不动", /const rowParts = mergePartRows\(allRows\)/.test(binding));
    ok("G8 状态胶囊总数 = 零件数", /已绑 \$\{stats\.paired\}\/\$\{stats\.parts\}/.test(node));
}

console.log(`[拆分行合件] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
