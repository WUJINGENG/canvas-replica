/**
 * assert-touched-row.ts —— 「手改列标记存在行上」的断言（用户 2026-11-20）
 *
 * 背景（用户实测痛点）：「删除了核对表卡，原来数据有的手改数据没有被覆盖，有的被覆盖了」
 *
 * 根因：手改标记 `touchedColumns` 是**按 rid 索引的节点级旁路表**，
 *   与行分居两处。行还在、节点没了（删表重建 / 复制行换 rid / 复制画布重映射 rid）时，
 *   标记与行失联 → 材料补全把手改列重新覆盖。
 *
 * 治法（架构层）：标记下沉到**行上**（`TableRowCard.touched` / `ReviewRow.touched`），
 *   与 box 同性质。所有搬运都是整行浅拷贝 → 标记自动跟随，不漂移。
 *
 * 本节真跑纯函数 + 源码结构断言，覆盖：
 *   A 类型契约（字段在行上，不在节点级）
 *   B 迁移（老旁路表 → 行上，且旧字段被删）
 *   C 搬运链路（producer / derive / setTableShape / setRowCards 都不丢字段）
 *   D 复制行口径统一（右键 = duplicateRow，不再只拿 rid+c）
 *   E 材料补全保护（fillAfterCellEdit 用行上的 touched）
 */

import { readFileSync } from "node:fs";
import { migrateTouchedColumns } from "@/app/editor/business/migrate";
import { fillAfterCellEdit } from "@/app/editor/business/table/material-rules";
import { setRowCards, setTableShape } from "@/app/editor/nodes/table/tableOps";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};
const read = (p: string) => readFileSync(p, "utf8");
const strip = (s: string) =>
    s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");

/** 造一张最小核对表节点（只填测试要用的字段） */
function reviewNode(id: string, cards: { rid: string; c: string[]; touched?: number[] }[]): NodeModel {
    return {
        id,
        kind: "table",
        nodeType: "infinite-canvas.review",
        x: 0,
        y: 0,
        w: 1000,
        h: 560,
        title: "核对表",
        params: {
            protocolParams: {
                table: {
                    columns: ["类别", "名称", "子部件名称", "尺寸", "数量", "包板", "等份", "备注", "利用率", "单价", "拆分", "工艺"],
                    rows: cards.map((c) => c.c),
                    rowCards: cards.map((c) => ({ rid: c.rid, c: c.c, ...(c.touched ? { touched: c.touched } : {}) })),
                },
            },
            business: { role: "review" },
        },
    } as unknown as NodeModel;
}

/* ═══ A 类型契约：字段在行上 ═══ */
{
    const tm = read("src/app/editor/nodes/table/tableModel.ts");
    ok("A1 TableRowCard 有 touched 字段（行的一部分）", /touched\?: number\[\];/.test(tm));
    ok("A2 注释写明放行上的理由（防漂移）", /与 box 同性质|行上/.test(tm));

    const rr = read("src/app/editor/business/reviewRows.ts");
    ok("A3 ReviewRow 也有 touched 字段", /touched\?: number\[\];/.test(rr));

    const ty = read("src/app/editor/business/types.ts");
    ok("A4 ★节点级 touchedColumns 已从类型删除", !/^\s*touchedColumns\?: Record<string, number\[\]>;/m.test(ty));
    ok("A5 保留了删除说明（后人能查为什么没有）", /已删除 `touchedColumns/.test(ty));
}

/* ═══ B 迁移真跑：老旁路表 → 行上 ═══ */
{
    const RID = "rid-abc";
    /* 老数据：标记在节点级 business.touchedColumns，行上没有 */
    const old = reviewNode("R1", [{ rid: RID, c: ["甲", "乙", "丙", "1", "2", "3", "4", "5", "6", "7", "8", "9"] }]);
    (old.params as Record<string, unknown>).business = { role: "review", touchedColumns: { [RID]: [4, 3] } };

    const migrated = migrateTouchedColumns([old]);
    ok("B1 有老字段时返回新数组", Array.isArray(migrated), typeof migrated);

    const node = (migrated ?? [old])[0];
    const cfg = ((node.params as Record<string, unknown>).protocolParams as { table: { rowCards: { rid: string; touched?: number[] }[] } }).table;
    ok("B2 ★标记搬到行上了", JSON.stringify(cfg.rowCards[0].touched) === JSON.stringify([4, 3]), cfg.rowCards[0].touched);

    const biz = ((node.params as Record<string, unknown>).business ?? {}) as Record<string, unknown>;
    ok("B3 ★节点级旧字段已删除", biz.touchedColumns === undefined, biz.touchedColumns);

    /* 幂等：再跑一次不该再变 */
    const again = migrateTouchedColumns(migrated ?? [old]);
    ok("B4 幂等（第二次返回 null）", again === null, again === null ? "null" : "有变更");

    /* 没有老字段的节点不被动 */
    const clean = reviewNode("R2", [{ rid: "x", c: ["a"] }]);
    ok("B5 无老字段时不动（返回 null）", migrateTouchedColumns([clean]) === null);
}

/* ═══ C 搬运链路：整行浅拷贝不丢 touched ═══ */
{
    const ops = read("src/app/editor/nodes/table/tableOps.ts");
    ok("C1 setTableShape 整条复制（{...card}）", /\{\s*\.\.\.card,\s*c:\s*card\.c\.slice\(\)\s*\}/.test(ops));
    ok("C2 setRowCards 整条复制（{...card}）", /cards\.map\(\(card\) => \(\{ \.\.\.card, c: card\.c\.slice\(\) \}\)\)/.test(ops));

    /* 真跑：setRowCards 后 touched 仍在 */
    const node = reviewNode("R3", [{ rid: "r1", c: ["a"], touched: [2] }]);
    const next = setRowCards(node, [{ rid: "r1", c: ["b"], touched: [2] }] as never);
    const cfg = ((next.params as Record<string, unknown>).protocolParams as { table: { rowCards: { touched?: number[] }[] } }).table;
    ok("C3 setRowCards 真跑后 touched 保留", JSON.stringify(cfg.rowCards[0].touched) === JSON.stringify([2]), cfg.rowCards[0].touched);

    const prod = strip(read("src/app/editor/business/flow/producers.ts"));
    ok("C4 producer 把 touched 随行流出", /touched: row\.touched/.test(prod));

    const der = strip(read("src/app/editor/business/flow/derivers/review.ts"));
    ok("C5 derive seeds 接收 touched", /touched\?: number\[\]/.test(der));
    ok("C6 derive 新行落库带 touched", /seed\.touched/.test(der));

    const rec = strip(read("src/app/editor/business/recognition.ts"));
    ok("C7 识别写回不再挑字段（整条拷贝）", /\{\s*\.\.\.row,\s*c:\s*row\.c\.map/.test(rec));
}

/* ═══ D 复制行口径统一 ═══ */
{
    const te = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
    /* ★ 2026-11-24 两处复制行共用 rowParts.splitCopyOf（拆分行合件）：整条沿用的断言落到那一个构造上 */
    const rp = strip(read("src/app/editor/business/rowParts.ts"));
    ok("D1 duplicateRow 走共用构造，构造整条沿用（{...source}）", /splitCopyOf\(source, rows, ridOfUserRow\(used\)\)/.test(te) && /\{\s*\.\.\.source,\s*rid,\s*c:\s*\[\.\.\.source\.c\]/.test(rp));
    /* 右键菜单那处必须也是整条拷贝（原来只拿 { rid, c } → 丢 box/touched）*/
    ok("D2 ★右键复制行也走同一构造（已修）", /splitCopyOf\(next\[i\], rows, rid\)/.test(te));
    ok("D3 不再有只拿 { rid, c } 的复制行", !/\{\s*rid,\s*c:\s*\[\.\.\.next\[i\]\.c\]\s*\}/.test(te));
}

/* ═══ E 材料补全保护行级标记 ═══ */
{
    const mr = strip(read("src/app/editor/business/table/material-rules.ts"));
    ok("E1 fillAfterCellEdit 形参叫 touched（行级语义）", /touched: readonly number\[\] = \[\]/.test(mr));
    ok("E2 protectedCols 用行上标记 + 本次列", /protectedCols: \[\.\.\.touched, col\]/.test(mr));

    const te = strip(read("src/app/editor/business/table/TableEditorCore.tsx"));
    ok("E3 commitCell 从行上读标记（不读节点表）", /row\.touched \?\? \[\]/.test(te));
    ok("E4 commitCell 把标记写回行", /\.\.\.row, c, touched/.test(te));
    ok("E5 ★commitCell 不再写节点级 touchedColumns", !/touchedColumns/.test(te));

    /*
     * 真跑 fillRow 的真实语义（读源码确认过）：
     *   · 只补 4 个固定列：子部件名称(2) / 备注(7) / 利用率(8) / 单价(9)
     *   · protectedCols 里的列一律不写
     *   · 默认 overwrite=false → 只补空格子（已有值不动）
     */
    const rules = [
        {
            id: "m1",
            category: "海绵",
            name: "海绵A",
            subPart: "靠背",
            remarks: "规则备注",
            utilization: "0.85",
            unitPrice: "12.5",
        },
    ] as never;
    const base = ["海绵", "海绵A", "", "尺寸X", "", "", "", "", "", "", "", ""];

    /* ① 未标记：4 个空列都被规则补上 */
    const plain = fillAfterCellEdit({ rid: "r", c: [...base] } as never, 0, rules, []);
    ok("E6 未标记时规则补第2列（子部件）", String(plain.c[2]) === "靠背", { got: plain.c[2] });
    ok("E7 未标记时规则补第7列（备注）", String(plain.c[7]) === "规则备注", { got: plain.c[7] });

    /* ② 第 2 列标记为手改 → 绝不被写 */
    const guarded = fillAfterCellEdit({ rid: "r", c: [...base], touched: [2] } as never, 0, rules, [2]);
    ok("E8 ★手改列(2)不被规则覆盖", String(guarded.c[2]) === "", { got: guarded.c[2] });
    ok("E9 其它未标记列照常补全", String(guarded.c[7]) === "规则备注", { got: guarded.c[7] });

    /* ③ 本次编辑的那一列本身也受保护（fillAfterCellEdit 把 col 并进 protectedCols）*/
    const justTyped = fillAfterCellEdit({ rid: "r", c: [...base], touched: [7] } as never, 7, rules, [7]);
    ok("E10 ★刚手打的列不被同一条规则立刻覆盖", String(justTyped.c[7]) === "", { got: justTyped.c[7] });

    /* ④ 已有值的列默认不被覆盖（只补空）*/
    const filled = fillAfterCellEdit({ rid: "r", c: [...base], touched: [] } as never, 0, rules, []);
    ok("E11 已有值的列(3)保持原样", String(filled.c[3]) === "尺寸X", { got: filled.c[3] });
}

console.log(`[手改标记下沉] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
