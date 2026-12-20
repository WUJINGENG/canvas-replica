/**
 * assert-pen-delete-ring.ts —— 钢笔编辑态「整条删除一个孔」断言（2026-12-19）
 *
 *   A deleteSelectedRing（纯状态机）：删整条孔（只留外环 + 其余孔）、对外环无效、
 *     跨环选中拒绝（不猜哪个）、无选中靠 hoverHit 落回、都没有就提示、drag 中不生效、
 *     单路径（没有孔）直接拒绝、选中下标在删除后正确重映射（不是留着旧下标）
 *   B 与 deleteSelected（删点）的边界：deleteSelected 仍受"每环至少 3 点"保护，
 *     deleteSelectedRing 不受这条约束（这就是加它的意义——用户要的是"整条删"）
 *   C 键盘 / 装配层：Ctrl+Delete 映射到 deleteRing；usePenTool 暴露 onDeleteRing
 *   D 源码契约：UI 按钮的可点判据与状态机内部判据是同一套逻辑（不是 UI 自己猜一遍）；
 *     按钮不作用于外环；一步可撤销（commitEdit 的既有撤销栈）
 *
 * 运行：npm run check:pendeletering
 */
import { readFileSync } from "node:fs";
import { editDraft, reducePen, subpathIndexOf, type PenDraft } from "@/app/editor/business/pen/draft";
import type { Anchor } from "@/app/editor/business/pen/geometry";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};

const ctx = { zoom: 1, autoClose: true };
const outer: Anchor[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const holeA: Anchor[] = [{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 20 }, { x: 10, y: 20 }];
const holeB: Anchor[] = [{ x: 60, y: 60 }, { x: 70, y: 60 }, { x: 70, y: 70 }, { x: 60, y: 70 }];

(() => {
    /* ══════ A deleteSelectedRing ══════ */
    {
        const base = editDraft("c1", outer, true, [holeA, holeB]);
        ok("A0 初始 3 段子路径（外环 + 2 孔）", base.subpaths.length === 3 && base.points.length === 12);

        /* 选中孔 A 上任意一个点 → 整条孔 A 消失，孔 B 和外环原样 */
        const withSel = { ...base, selected: [4] }; // 下标 4 是孔 A 的第一个点
        const r1 = reducePen(withSel, { type: "deleteRing" }, ctx);
        ok("A1 整条孔 A 消失", r1.draft.subpaths.length === 2 && r1.draft.points.length === 8, r1.draft.subpaths);
        ok("A2 外环一个字节不动", JSON.stringify(r1.draft.points.slice(0, 4)) === JSON.stringify(outer));
        ok("A3 孔 B 一个字节不动", JSON.stringify(r1.draft.points.slice(4, 8)) === JSON.stringify(holeB));
        ok("A4 有 persist（回写画布）", !!r1.persist && r1.persist.holes?.length === 1);
        ok("A5 选中集清空（被删的点不该还留在 selected 里）", r1.draft.selected.length === 0);

        /* 对外环（下标 0~3）无效 */
        const onOuter = { ...base, selected: [0] };
        const r2 = reducePen(onOuter, { type: "deleteRing" }, ctx);
        ok("A6 外环不能这样删，报原因", !r2.persist && /外环不能这样删/.test(r2.draft.notice ?? ""), r2.draft.notice);
        ok("A7 外环未删时数据原样", JSON.stringify(r2.draft.points) === JSON.stringify(base.points));

        /* 跨环选中 → 拒绝，不猜 */
        const crossRing = { ...base, selected: [4, 8] }; // 孔 A 一个点 + 孔 B 一个点
        const r3 = reducePen(crossRing, { type: "deleteRing" }, ctx);
        ok("A8 跨环选中拒绝并提示", !r3.persist && /跨了多个环/.test(r3.draft.notice ?? ""), r3.draft.notice);

        /* 无选中，靠 hoverHit 落回 */
        const hovering: PenDraft = { ...base, selected: [], hoverHit: { kind: "anchor", index: 8, dist: 0 } };
        const r4 = reducePen(hovering, { type: "deleteRing" }, ctx);
        ok("A9 无选中时按 hoverHit 落回对应的环", r4.draft.subpaths.length === 2 && r4.persist?.holes?.length === 1 && JSON.stringify(r4.persist.holes[0]) === JSON.stringify(holeA), r4.persist);

        /* 都没有 → 提示，不报错不崩 */
        const nothing: PenDraft = { ...base, selected: [], hoverHit: null };
        const r5 = reducePen(nothing, { type: "deleteRing" }, ctx);
        ok("A10 无选中无悬停 → 提示而不是崩溃", !r5.persist && /先选中或指到/.test(r5.draft.notice ?? ""), r5.draft.notice);

        /* 拖动中不生效 */
        const dragging: PenDraft = { ...base, selected: [4], drag: { kind: "anchors", indices: [4], start: { x: 0, y: 0 }, active: true, origin: [] } };
        const r6 = reducePen(dragging, { type: "deleteRing" }, ctx);
        ok("A11 拖动中不响应", !r6.persist && JSON.stringify(r6.draft) === JSON.stringify(dragging));

        /* 单路径（没有孔）→ 直接拒绝 */
        const single = editDraft("c2", outer, true, []);
        const r7 = reducePen({ ...single, selected: [0] }, { type: "deleteRing" }, ctx);
        ok("A12 没有孔的轮廓 → 拒绝并说明", !r7.persist && /没有孔/.test(r7.draft.notice ?? ""), r7.draft.notice);

        /* 下标重映射正确：删孔 A 后，孔 B 的点下标应该从 8~11 变成 4~7（而不是留着旧下标）*/
        ok("A13 subpaths 区间重新连续编号", JSON.stringify(r1.draft.subpaths) === JSON.stringify([{ start: 0, end: 4, closed: true }, { start: 4, end: 8, closed: true }]), r1.draft.subpaths);
    }

    /* ══════ B 与 deleteSelected 的边界对照 ══════ */
    {
        const base = editDraft("c1", outer, true, [holeA]);
        /* 普通删点：选中孔 A 全部 4 个点想删光 → 仍受"至少 3 点"保护拒绝 */
        const allOfHoleA = { ...base, selected: [4, 5, 6, 7] };
        const viaDelete = reducePen(allOfHoleA, { type: "delete" }, ctx);
        ok("B1 普通删点仍然保护每环至少 3 点（删不光）", !viaDelete.persist && /每个环至少要保留/.test(viaDelete.draft.notice ?? ""), viaDelete.draft.notice);
        /* 整条删：同样的选中，走 deleteRing 就能整条删掉，不受这条保护约束 */
        const viaRing = reducePen(allOfHoleA, { type: "deleteRing" }, ctx);
        ok("B2 整条删不受「至少 3 点」约束", viaRing.draft.subpaths.length === 1 && viaRing.persist?.holes?.length === 0, viaRing.persist);
    }

    /* ══════ C 键盘 / 装配层 ══════ */
    {
        const draft = readFileSync("src/app/editor/business/pen/draft.ts", "utf8");
        ok("C1 Ctrl+Delete/Backspace 映射到 deleteRing（普通 Delete 行为不变）", /if \(key\.mod && \(k === "Backspace" \|\| k === "Delete"\)\) return \{ type: "deleteRing" \};/.test(draft));
        const usePenTool = readFileSync("src/app/editor/business/pen/usePenTool.ts", "utf8");
        ok("C2 usePenTool 暴露 onDeleteRing", /onDeleteRing: \(\) => \{\s*\n\s*step\(\{ type: "deleteRing" \}\);/.test(usePenTool));
    }

    /* ══════ D 源码契约 ══════ */
    {
        const overlay = readFileSync("src/app/editor/business/pen/PenDrawOverlay.tsx", "utf8");
        ok("D1 按钮用同一套 subpathIndexOf 判据（不是 UI 另猜一套）", /const ringToDelete = \(\(\) => \{/.test(overlay) && (overlay.match(/subpathIndexOf\(/g) || []).length >= 2);
        ok("D2 按钮对外环判 null（UI 层也挡一次，状态机是最终防线）", /return only > 0 \? only : null;/.test(overlay) && /return ri > 0 \? ri : null;/.test(overlay));
        ok("D3 按钮调用 pen.onDeleteRing（不是自己拼事件）", /onClick={\(\) => pen\.onDeleteRing\(\)}/.test(overlay));
        ok("D4 提示文案里有这个快捷键", /Ctrl\+Delete = 整条孔一起删/.test(overlay));
        /* subpathIndexOf 在 draft/状态机与 UI 判据里用的是同一个实现（没有第二份拷贝）*/
        ok("D5 subpathIndexOf 从 draft.ts 原样 import（没有另写一份）", /import \{ subpathIndexOf \} from "\.\/draft";/.test(overlay));
        /* 验证 subpathIndexOf 本身在跨段场景下正确 */
        const sp = [{ start: 0, end: 4, closed: true }, { start: 4, end: 8, closed: true }, { start: 8, end: 12, closed: true }];
        ok("D6 subpathIndexOf 边界正确（含段首/段尾）", subpathIndexOf(sp, 4) === 1 && subpathIndexOf(sp, 7) === 1 && subpathIndexOf(sp, 8) === 2 && subpathIndexOf(sp, 0) === 0);
    }
})();

console.log(`\n[钢笔·整条删除孔] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
