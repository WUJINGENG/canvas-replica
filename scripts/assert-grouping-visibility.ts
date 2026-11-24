/**
 * assert-grouping-visibility.ts —— 折叠组的隐藏成员不参与框选 / 吸附 / 选中（2026-11-24）
 *
 * 用户实测：「打组的时候，提示选中卡片不在同一层，并报可能数据异常」
 *   「之前附近应该是有被折叠的卡片」
 *
 * 根因：组折叠后成员不渲染，但坐标还在原处；框选拿**全部**卡求交，
 *   框旁边一张卡时，框扫过的空白处藏着的组员也被选中（组卡本身没框到）
 *   → 选中集跨两层 → 打组报跨层；同一个选中集按 Delete 会删掉看不见的卡、拖动会带走它们。
 *
 * 修法（唯一口径 groupRules.isHiddenByCollapse）：
 *   A 规则：collapsedAncestorOf / isHiddenByCollapse / visibleSelectionOf 的行为与边界
 *   B 用户场景：折叠组 + 旁边一张卡，框选 → 只选中看得见的卡 → 打组不跨层；Delete / 拖动不碰隐藏成员
 *   C 嵌套折叠、展开组行为不变
 *   D 接线：框选 / 吸附用 visibleCards，拖组带成员仍用全量 cards；折叠 / 撤销剪选中；同层校验只剩一道
 */
import { readFileSync } from "node:fs";
import { collapsedAncestorOf, isHiddenByCollapse, visibleSelectionOf } from "@/app/editor/business/groupRules";
import { intersectCards, mergeSelection, type CardBox } from "@/app/editor/marquee";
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

type N = Pick<NodeModel, "id" | "kind" | "groupId" | "params" | "x" | "y" | "w" | "h">;
const card = (id: string, x: number, y: number, groupId?: string): N =>
    ({ id, kind: "card" as NodeModel["kind"], groupId, x, y, w: 200, h: 120 });
const group = (id: string, x: number, y: number, w: number, h: number, collapsed: boolean, groupId?: string): N =>
    ({ id, kind: "group" as NodeModel["kind"], groupId, x, y, w, h, params: { business: { group: { collapsed } } } });
const mapOf = (ns: N[]) => new Map(ns.map((n) => [n.id, n] as const));
const box = (n: N): CardBox => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h, kind: n.kind, groupId: n.groupId });
/** 与 EditorStage.positionedNodes 同口径：画面上看得见的卡 */
const visibleOf = (ns: N[]) => { const m = mapOf(ns); return ns.filter((n) => !isHiddenByCollapse(n, m)); };
/** 与 EditorStage.groupSelection 同口径：选中归一（删有选中祖先的）后数层级 */
const levelsAfterNormalize = (ns: N[], sel: string[]) => {
    const m = mapOf(ns);
    const s = new Set(sel);
    const top = ns.filter((n) => s.has(n.id)).filter((n) => {
        let cur = n.groupId; const seen = new Set<string>();
        while (cur && !seen.has(cur)) { if (s.has(cur)) return false; seen.add(cur); cur = m.get(cur)?.groupId; }
        return true;
    });
    return new Set(top.map((n) => n.groupId || "")).size;
};
/** 与 useViewportInteraction.expandGroups 同口径：拖拽集合 = 选中 + 被选组的全部后代（全量 cards）*/
const dragSetOf = (all: N[], sel: string[]) => {
    const ids = new Set(sel);
    const stack = sel.filter((id) => all.find((c) => c.id === id)?.kind === "group");
    const seen = new Set<string>();
    while (stack.length) {
        const gid = stack.pop()!;
        if (seen.has(gid)) continue;
        seen.add(gid);
        for (const c of all) if (c.groupId === gid) { ids.add(c.id); if (c.kind === "group") stack.push(c.id); }
    }
    return ids;
};

/* ═══ A 规则 ═══ */
{
    const g = group("g", 0, 0, 480, 52, true);
    const m1 = card("m1", 18, 200, "g");
    const top = card("t", 600, 200);
    const ns = [g, m1, top];
    const m = mapOf(ns);
    ok("A1 折叠组成员 → 最近折叠祖先 = 组", collapsedAncestorOf(m1, m) === "g");
    ok("A2 顶层卡 → null", collapsedAncestorOf(top, m) === null);
    ok("A3 折叠组成员被藏", isHiddenByCollapse(m1, m));
    ok("A4 ★组卡本身永不藏", !isHiddenByCollapse(g, m));
    ok("A5 展开组成员不藏", !isHiddenByCollapse(m1, mapOf([group("g", 0, 0, 480, 400, false), m1])));
    const orphan = card("o", 0, 0, "deleted-group");
    ok("A6 孤儿（groupId 指向不存在的组）→ 不藏、按顶层", !isHiddenByCollapse(orphan, mapOf([orphan])));
    const notGroup = card("o2", 0, 0, "t");
    ok("A7 groupId 指向非组卡 → 不藏", !isHiddenByCollapse(notGroup, mapOf([notGroup, top])));
    const c1 = group("c1", 0, 0, 10, 10, false, "c2");
    const c2 = group("c2", 0, 0, 10, 10, false, "c1");
    const inCycle = card("ic", 0, 0, "c1");
    const t0 = Date.now();
    ok("A8 成环脏数据不死循环、不藏", !isHiddenByCollapse(inCycle, mapOf([c1, c2, inCycle])) && Date.now() - t0 < 50);
    const sel = ["t", "g"];
    ok("A9 visibleSelectionOf 没要剪的 → 同一个数组（引用不变）", visibleSelectionOf(sel, ns as NodeModel[]) === sel);
    ok("A10 visibleSelectionOf 剪掉隐藏成员", JSON.stringify(visibleSelectionOf(["t", "m1", "g"], ns as NodeModel[])) === '["t","g"]');
    ok("A11 visibleSelectionOf 剪掉不存在的 id", JSON.stringify(visibleSelectionOf(["t", "gone"], ns as NodeModel[])) === '["t"]');
}

/* ═══ B 用户场景：折叠组 + 旁边一张卡 ═══ */
{
    /* 组折叠成一条标题（y 0~52），成员坐标还在原处（y 200 起）；旁边顶层卡 t 也在 y 200 */
    const g = group("g", 0, 0, 480, 52, true);
    const m1 = card("m1", 18, 200, "g");
    const m2 = card("m2", 240, 200, "g");
    const t = card("t", 600, 200);
    const ns = [g, m1, m2, t];
    /* 用户从 t 右下往左上拉框，扫过空白（m2 藏在那）但没碰到组标题条 */
    const rect = { x: 300, y: 150, width: 600, height: 250 };
    const oldIds = intersectCards(ns.map(box), rect).map((c) => c.id);
    ok("B0 （复现）旧做法拿全量求交 → 把看不见的 m2 也框进来、跨层",
        oldIds.includes("m2") && levelsAfterNormalize(ns, oldIds) > 1, oldIds);
    const ids = intersectCards(visibleOf(ns).map(box), rect).map((c) => c.id);
    ok("B1 ★只框看得见的卡 → 只选中 t", JSON.stringify(ids) === '["t"]', ids);
    ok("B2 ★打组不再跨层", levelsAfterNormalize(ns, ids) === 1);
    ok("B3 ★Delete 的对象（= 选中集）不含隐藏成员", !ids.includes("m1") && !ids.includes("m2"));
    ok("B4 ★拖动集合不含隐藏成员", (() => { const d = dragSetOf(ns, ids); return !d.has("m1") && !d.has("m2"); })());
    /* 框住组标题条 + t：组卡和 t 同层，可以一起打组；拖组仍然带上全部（藏着的）成员 */
    const ids2 = intersectCards(visibleOf(ns).map(box), { x: 0, y: 0, width: 900, height: 400 }).map((c) => c.id);
    ok("B5 框住折叠组 + t → 选中 {g, t}，同层", JSON.stringify([...ids2].sort()) === '["g","t"]' && levelsAfterNormalize(ns, ids2) === 1, ids2);
    ok("B6 ★拖折叠组仍带走全部成员（expandGroups 用全量 cards）",
        (() => { const d = dragSetOf(ns, ["g"]); return d.has("m1") && d.has("m2"); })());
    /* 先选中了成员（组展开时），再折叠 → 成员被剪掉；之后 Shift 加框也不会把它们带回来 */
    const before = ["m1", "t"];
    const pruned = visibleSelectionOf(before, ns as NodeModel[]);
    ok("B7 ★折叠后选中集剪掉隐藏成员", JSON.stringify(pruned) === '["t"]', pruned);
    const additive = mergeSelection(pruned, intersectCards(visibleOf(ns).map(box), rect).map((c) => c.id), true);
    ok("B8 ★Shift 追加框选后仍不含隐藏成员", !additive.includes("m1") && !additive.includes("m2") && levelsAfterNormalize(ns, additive) === 1, additive);
}

/* ═══ C 嵌套 / 展开不变 ═══ */
{
    /* 外层 O 折叠，里层组 I（展开）在 O 里，k 在 I 里 */
    const O = group("O", 0, 0, 600, 52, true);
    const I = group("I", 18, 70, 400, 300, false, "O");
    const k = card("k", 36, 140, "I");
    const t = card("t", 700, 140);
    const ns = [O, I, k, t];
    const m = mapOf(ns);
    ok("C1 外层折叠 → 里层成员藏（上溯到 O）", isHiddenByCollapse(k, m) && collapsedAncestorOf(k, m) === "O");
    ok("C2 外层折叠 → 里层组卡照旧显示（与原渲染一致）", !isHiddenByCollapse(I, m));
    const ids = intersectCards(visibleOf(ns).map(box), { x: 30, y: 130, width: 900, height: 100 }).map((c) => c.id);
    ok("C3 框扫过 k 的位置不会选中 k", !ids.includes("k") && ids.includes("t"), ids);
    /* 里层 I 折叠、外层 O 展开 */
    const O2 = group("O", 0, 0, 600, 400, false);
    const I2 = group("I", 18, 70, 400, 52, true, "O");
    const m2 = mapOf([O2, I2, k, t]);
    ok("C4 里层折叠 → 只藏里层成员，最近折叠祖先 = I", isHiddenByCollapse(k, m2) && collapsedAncestorOf(k, m2) === "I");
    ok("C5 外层组卡 / 里层组卡都显示", !isHiddenByCollapse(O2, m2) && !isHiddenByCollapse(I2, m2));
    /* 全展开：行为与修改前完全一样（框组 = 组卡 + 成员一起选中，打组归一后只剩组卡）*/
    const Ge = group("g", 0, 0, 480, 400, false);
    const e1 = card("e1", 18, 70, "g");
    const e2 = card("e2", 240, 70, "g");
    const nse = [Ge, e1, e2, t];
    ok("C6 ★没有折叠组 → 可见集 = 全量（引用口径不变）", visibleOf(nse).length === nse.length);
    const all = intersectCards(nse.map(box), { x: -10, y: -10, width: 1000, height: 500 }).map((c) => c.id);
    const vis = intersectCards(visibleOf(nse).map(box), { x: -10, y: -10, width: 1000, height: 500 }).map((c) => c.id);
    ok("C7 ★展开组框选结果与旧做法一致", JSON.stringify(all) === JSON.stringify(vis), { all, vis });
    ok("C8 展开组 + 成员一起框 → 归一后同层，可打组", levelsAfterNormalize(nse, vis) === 1);
    const mixed = ["e1", "t"];
    ok("C9 用户 Shift 混选组内卡 + 组外卡 → 仍跨层（同层校验照旧拦）", levelsAfterNormalize(nse, mixed) > 1);
}

/* ═══ D 接线（源码）═══ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    const vi = strip(read("src/app/editor/useViewportInteraction.ts"));
    ok("D1 ★框选求交用 visibleCards", /intersectCards\(optRef\.current\.visibleCards\(\), worldRect\)/.test(vi));
    ok("D2 ★框选不再拿全量 cards 求交", !/intersectCards\(optRef\.current\.cards\(\)/.test(vi));
    ok("D3 ★吸附基准用 visibleCards", /const others = optRef\.current\.visibleCards\(\)\.filter/.test(vi));
    ok("D4 ★拖组带成员仍用全量 cards（expandGroups 的来源）", /const all = optRef\.current\.cards\(\);/.test(vi));
    ok("D5 ★visibleCards = 渲染入口 positionedNodes", /visibleCards: \(\) => positionedNodes\.map\(toSnapCard\)/.test(stage));
    ok("D6 cards 仍是全量 nodes", /cards: \(\) => nodes\.map\(toSnapCard\)/.test(stage));
    ok("D7 ★折叠时剪选中（visibleSelectionOf）", (() => {
        const a = stage.indexOf("const toggleGroupCollapsed");
        const b = stage.indexOf("const setGroupBackground");
        return a > 0 && b > a && /if \(nextCollapsed\)[\s\S]*visibleSelectionOf\(prev, after\)/.test(stage.slice(a, b));
    })());
    ok("D8 ★折叠写回只有一份（applyTo 同时给 setNodes 和剪选中用）", /setNodes\(\(prev\) => prev\.map\(applyTo\)\)/.test(stage) && /const after = nodes\.map\(applyTo\)/.test(stage));
    ok("D9 ★撤销/重做应用快照也剪选中", /setSelection\(\(prev\) => visibleSelectionOf\(prev, snap\.cards/.test(stage));
    ok("D10 ★EditorStage 不再自己写上溯（hiddenByCollapse 已删）", !/const hiddenByCollapse/.test(stage) && !/isGroupCollapsed\(owner\)/.test(stage));
    ok("D11 ★同层校验只剩一道（删掉重复的死代码）", (stage.match(/if \(levels\.size > 1\)/g) ?? []).length === 1);
    ok("D12 跨层提示不再误报「数据异常」", !/可能数据异常/.test(stage));
}

console.log(`[折叠组可见性 / 框选 / 打组] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
