/**
 * assert-box-borrowed.ts —— 「文字框只属于它被识别出来的那一行」（2026-11-25）
 *
 * 用户原话：「用户会复制行对象，结果现在不是绑定原始对象上，而是绑定在复制行上」
 * 根因：复制行改了名称/子部件/尺寸成为独立零件后仍带着原行的 box；
 *   两个零件 box 完全相同，配对代价只差行序微扰 → 复制行排前就抢走原行的轮廓。
 * 定稿：独立的复制行（用户造、box 与识别行重复）box 不参与自动配对；合件的复制行不受影响；
 *   主人与行序无关（识别行优先）；已错绑的只提示不改。
 *
 * 运行：npm run check:boxborrow
 */
import { rowPartsOf, mergePartRows, type PartRow } from "@/app/editor/business/rowParts";
import { bindRowsToContours, bindingStateOf } from "@/app/editor/business/contour/row-binding";
import type { ContourData } from "@/app/editor/business/contour/algo/contourPipeline";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};

const cells = (name: string, sub: string, size: string, qty = "1") => ["板材", name, sub, size, qty, "", "", "", "", "", "", ""];
const BOX_A = [0.1, 0.1, 0.2, 0.2] as [number, number, number, number];
const BOX_B = [0.6, 0.1, 0.7, 0.2] as [number, number, number, number];
type R = PartRow & { splitOf?: string };
const AI = (rid: string, name: string, box = BOX_A): R => ({ rid, c: cells(name, "侧板", "60*40"), box });
const COPY = (rid: string, of: string, name: string, size = "60*40", box = BOX_A): R => ({ rid, c: cells(name, "侧板", size), box, splitOf: of });

/** 与 producers.partFieldsOf 同口径：把 rowPartsOf 的结果挂到行上（只挂非默认值）*/
const withParts = (rows: readonly R[]): PartRow[] => {
    const m = rowPartsOf(rows as never);
    return rows.map((r) => {
        const info = m.get(r.rid)!;
        return {
            ...r,
            ...(info.partKey !== r.rid ? { partKey: info.partKey, ...(info.inferred ? { partInferred: true } : {}) } : {}),
            ...(info.boxBorrowed ? { boxBorrowed: true } : {}),
        };
    });
};

/** 图上一块轮廓正好盖住 BOX_A，另一块盖住 BOX_B（坐标系 1000×1000）*/
const square = (id: string, x0: number, y0: number, x1: number, y1: number) =>
    ({ id, points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] }) as unknown as ContourData;
const C_A = square("cA", 80, 80, 220, 220);
const C_B = square("cB", 580, 80, 720, 220);
const bind = (rows: PartRow[], contours = [C_A, C_B]) =>
    bindRowsToContours({ rows, contours, imageWidth: 1000, imageHeight: 1000 });
const ridOf = (res: ReturnType<typeof bind>, cid: string) =>
    String((res.contours.find((c) => c.id === cid) as { partRowId?: string } | undefined)?.partRowId ?? "");

/* ═══ A 判定 boxBorrowed ═══ */
{
    const m = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "A", "80*40")] as never);
    ok("A1 改尺寸成独立零件的复制行 → 借框", m.get("r-1-c")?.boxBorrowed === true && m.get("r-1-c")?.partKey === "r-1-c");
    ok("A2 原行不算借", m.get("r0")?.boxBorrowed === false);

    const same = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "A")] as never);
    ok("A3 没改内容（合件）→ 不算借", same.get("r-1-c")?.boxBorrowed === false && same.get("r-1-c")?.partKey === "r0");

    const above = rowPartsOf([COPY("r-1-c", "r0", "B"), AI("r0", "A")] as never);
    ok("A4 ★复制行排在原行上方 → 仍是复制行借（与行序无关）", above.get("r-1-c")?.boxBorrowed === true && above.get("r0")?.boxBorrowed === false);

    const twoAi = rowPartsOf([AI("r0", "A"), AI("r1", "B")] as never);
    ok("A5 两条识别行同框 → 都不算借（不猜，交给算法）", !twoAi.get("r0")?.boxBorrowed && !twoAi.get("r1")?.boxBorrowed);

    const own = rowPartsOf([AI("r0", "A"), COPY("r-1-c", "r0", "B", "60*40", BOX_B)] as never);
    ok("A6 复制行框被改到别处（不再重复）→ 不算借", own.get("r-1-c")?.boxBorrowed === false);

    const onlyUser = rowPartsOf([{ rid: "r-1-a", c: cells("A", "侧板", "60*40"), box: BOX_A }, { rid: "r-1-b", c: cells("B", "侧板", "60*40"), box: BOX_A }] as never);
    ok("A7 全是用户行 → 第一条是主人，第二条借", onlyUser.get("r-1-a")?.boxBorrowed === false && onlyUser.get("r-1-b")?.boxBorrowed === true);
}

/* ═══ B 合件带出 ═══ */
{
    const parts = mergePartRows(withParts([AI("r0", "A"), COPY("r-1-c", "r0", "A", "80*40")]));
    const copy = parts.find((p) => p.partKey === "r-1-c");
    ok("B1 独立复制行的代表行带 boxBorrowed", copy?.row.boxBorrowed === true);
    ok("B2 box 本身保留（点行照样亮框）", Array.isArray(copy?.row.box));
    ok("B3 原行代表行不带", !parts.find((p) => p.partKey === "r0")?.row.boxBorrowed);
}

/* ═══ C 自动配对 ═══ */
{
    /* 复现：复制行排在原行前面、改了名称 —— 旧规则下复制行拿走 cA */
    const res = bind(withParts([COPY("r-1-c", "r0", "B"), AI("r0", "A")]));
    ok("C1 ★原行绑在 cA 上（不再被复制行抢）", ridOf(res, "cA") === "r0", ridOf(res, "cA"));
    ok("C2 复制行不参与配对 → 进 skippedRids", res.skippedRids.includes("r-1-c"));
    ok("C3 复制行没有去抢邻居 cB", ridOf(res, "cB") === "", ridOf(res, "cB"));

    const merged = bind(withParts([AI("r0", "A", BOX_A), COPY("r-1-c", "r0", "A")]));
    ok("C4 合件的复制行不受影响：绑零件 r0、不进 skipped", ridOf(merged, "cA") === "r0" && !merged.skippedRids.includes("r-1-c"));

    const normal = bind(withParts([AI("r0", "A", BOX_A), AI("r1", "B", BOX_B)]));
    ok("C5 普通两行照常各绑各的", ridOf(normal, "cA") === "r0" && ridOf(normal, "cB") === "r1");
}

/* ═══ D 已错绑只提示 ═══ */
{
    const rows = withParts([AI("r0", "A"), COPY("r-1-c", "r0", "B")]);
    const wrong = bindingStateOf({ partRowId: "r-1-c" }, rows);
    ok("D1 绑在借框复制行上 → borrowed=true、状态仍 ok（不自动解绑）", wrong.state === "ok" && wrong.borrowed === true);
    ok("D2 绑原行 → borrowed=false", bindingStateOf({ partRowId: "r0" }, rows).borrowed === false);
    ok("D3 未绑 / 失效 → borrowed=false", !bindingStateOf({}, rows).borrowed && !bindingStateOf({ partRowId: "x" }, rows).borrowed);
    /* 已绑的轮廓受 preserveBound 保护：重跑不改 */
    const pre = [{ ...C_A, partRowId: "r-1-c" } as unknown as ContourData, C_B];
    const rerun = bind(rows, pre);
    ok("D4 重跑不自动改绑（只提示）", ridOf(rerun, "cA") === "r-1-c");
}

console.log(`[借来的文字框] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
