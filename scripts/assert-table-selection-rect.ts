/**
 * assert-table-selection-rect.ts —— 表格选区矩形
 *
 * 【来源】搬自源项目 `CanvasStudio/tests/table-selection-rect.test.ts`（6 条断言，逐条保留）。
 *
 * 【为什么值得搬】那条测试登记的是一个**真实发生过的 bug**（2026-11-03 用户实测）：
 *   "表格编辑无法拖选单元格"。
 *   根因：受控模式下只显示"外部焦点格"，把用户自己框出来的矩形吃掉了。
 *   我们的实现（business/table/selection-rect.ts）是同一条口径的移植，
 *   但**此前没有任何断言锁它** —— 谁改一下优先级就会静默回归。
 *
 * 【口径】本地选区（anchor+selEnd）优先；本地没有才退回外部焦点格；都没有则不高亮。
 */
import { resolveSelectionRect } from "@/app/editor/business/table/selection-rect";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) {
        pass += 1;
        return;
    }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
/** 结构相等（本文件的返回值都是小对象/null，JSON 比较足够） */
const eq = (n: string, actual: unknown, expected: unknown) =>
    ok(n, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });

/* ── A 拖选方向归一 ── */
eq("拖选：左上→右下 归一成矩形", resolveSelectionRect({ row: 0, col: 0 }, { row: 1, col: 2 }, null), {
    r1: 0,
    r2: 1,
    c1: 0,
    c2: 2,
});
eq("拖选：右下→左上 同样归一（行列都取小到大）", resolveSelectionRect({ row: 2, col: 2 }, { row: 0, col: 1 }, null), {
    r1: 0,
    r2: 2,
    c1: 1,
    c2: 2,
});
eq("单击一格 → 单格选区", resolveSelectionRect({ row: 1, col: 3 }, { row: 1, col: 3 }, null), {
    r1: 1,
    r2: 1,
    c1: 3,
    c2: 3,
});

/* ── B 外部焦点格 ── */
eq("本地没有选区 → 用外部焦点格（连体高亮仍在）", resolveSelectionRect(null, null, { row: 4, col: 5 }), {
    r1: 4,
    r2: 4,
    c1: 5,
    c2: 5,
});

/* ── C 优先级（就是那个 bug 的根因，必须锁死）── */
eq(
    "★ 本地选区优先于外部焦点格（拖选失效的根因，必须回归）",
    resolveSelectionRect({ row: 2, col: 0 }, { row: 3, col: 1 }, { row: 9, col: 9 }),
    { r1: 2, r2: 3, c1: 0, c2: 1 },
);

/* ── D 空白 ── */
ok("都没有 → 不高亮（null）", resolveSelectionRect(null, null, null) === null);

console.log(`\n[表格选区矩形] ${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
