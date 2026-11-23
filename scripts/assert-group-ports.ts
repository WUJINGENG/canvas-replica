/**
 * assert-group-ports.ts —— 「组穿透取端口」的断言（用户 2026-11-20）
 *
 * 用户报：「核对表打组无法实现组线连接轮廓卡片」
 *
 * 根因（查证）：
 *   组卡是内置类型，**没有 pluginDefinition**。
 *   拖线层原来直接读 `from.pluginDefinition` → 空 → `if (fromDef && toDef)` 整段跳过
 *   → toPort 恒空 → 线画得出来但挂不到轮廓的 rows 口 → 收不到数据。
 *   而 roleOf / 右键建下游 / 数据流三处都做了组穿透，只有拖线这处漏了。
 *
 * 修法：端口清单收敛到唯一入口 upstreamPortsOf / downstreamPortsOf（删层，不是补 if）。
 *
 * 本节真跑：
 *   A 单卡端口（不回归）
 *   B ★组穿透（核心：核对表组能拿到 rows 口）
 *   C ★组 → 轮廓 能挑出端口对（用户报的场景）
 *   D 去重（三张同类卡 → 组不出现重复 id）
 *   E 边界（空组 / 混入非业务卡 / 组无输入口）
 *   F 源码结构（两条路径共用同一入口，不再各写一份）
 */

import { readFileSync } from "node:fs";
import { upstreamPortsOf, downstreamPortsOf, pickLinkPorts, upstreamTypeOf } from "@/app/editor/business/connectionSnap";
import { BUSINESS_NODE_SPECS } from "@/app/editor/business/nodes";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import { businessRoleOfNode, leafBusinessNodesOf } from "@/app/editor/business/groupRules";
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

const t = BUSINESS_NODE_TYPES;

/** 造业务卡（带 pluginDefinition，与真实建卡一致）*/
function bizNode(id: string, nodeType: string, extra: Record<string, unknown> = {}): NodeModel {
    const spec = BUSINESS_NODE_SPECS.find((s) => s.definition.type === nodeType);
    return {
        id,
        kind: spec?.definition.kind ?? "custom",
        nodeType,
        x: 0, y: 0, w: 340, h: 240,
        title: id,
        params: {},
        pluginDefinition: spec?.definition,
        ...extra,
    } as unknown as NodeModel;
}
/** 造组卡（**没有 pluginDefinition**，与真实数据一致）*/
function groupNode(id: string, memberIds: string[]): NodeModel {
    return {
        id, kind: "group", nodeType: "builtin.group",
        x: 0, y: 0, w: 560, h: 380, title: "组", params: {},
    } as unknown as NodeModel;
}

/* ═══ A 单卡端口（不回归）═══ */
{
    const review = bizNode("rv", t.review as string);
    const ports = upstreamPortsOf(review, [review]);
    ok("A1 核对表单卡 → 有 rows 输出", ports.some((p) => p.id === "rows"), ports);
    ok("A2 单卡不穿透（就是自己的端口）", ports.length === (review.pluginDefinition as { outputs?: unknown[] })?.outputs?.length, ports.length);
}

/* ═══ B ★组穿透（核心）═══ */
{
    const r1 = bizNode("r1", t.review as string);
    const r2 = bizNode("r2", t.review as string);
    const r3 = bizNode("r3", t.review as string);
    const g = groupNode("g1", ["r1", "r2", "r3"]);
    const all = [g, { ...r1, groupId: "g1" }, { ...r2, groupId: "g1" }, { ...r3, groupId: "g1" }] as never;

    const ports = upstreamPortsOf(g, all);
    ok("B1 ★组卡能取到端口（原来为空）", ports.length > 0, ports);
    ok("B2 ★组端口 = 成员的 rows", ports.some((p) => p.id === "rows"), ports);
    ok("B3 组卡确实没有 pluginDefinition（复现真实条件）", (g as { pluginDefinition?: unknown }).pluginDefinition === undefined);
}

/* ═══ C ★用户报的场景：核对表组 → 轮廓 ═══ */
{
    const r1 = bizNode("r1", t.review as string);
    const r2 = bizNode("r2", t.review as string);
    const g = groupNode("g1", []);
    const contour = bizNode("ct", t.contour as string);
    const all = [g, { ...r1, groupId: "g1" }, { ...r2, groupId: "g1" }, contour] as never;

    const chosen = pickLinkPorts(
        String(t.review),              // 组穿透后的角色类型
        String(t.contour),
        upstreamPortsOf(g, all),
        downstreamPortsOf(contour),
        {},
    );
    ok("C1 ★核对表组 → 轮廓 能挑出端口对", !!chosen, chosen);
    ok("C2 落在 rows → rows", chosen?.fromPort === "rows" && chosen?.toPort === "rows", chosen);

    /* 对照组：单卡本来就能连（证明不是形态契约的问题）*/
    const single = pickLinkPorts(
        String(t.review), String(t.contour),
        upstreamPortsOf(r1, all), downstreamPortsOf(contour), {},
    );
    ok("C3 对照：单卡核对表 → 轮廓 也能连（不是形态契约拦的）", !!single, single);
}

/* ═══ D 去重 ═══ */
{
    const mk = (id: string) => ({ ...bizNode(id, t.review as string), groupId: "g1" });
    const g = groupNode("g1", []);
    const all = [g, mk("r1"), mk("r2"), mk("r3")] as never;
    const ports = upstreamPortsOf(g, all);
    const ids = ports.map((p) => p.id);
    ok("D1 ★三张同类卡 → 组端口不重复", new Set(ids).size === ids.length, ids);
    ok("D2 去重后只剩 1 个 rows", ids.filter((x) => x === "rows").length === 1, ids);
}

/* ═══ E 边界 ═══ */
{
    /* 空组 */
    const empty = groupNode("g0", []);
    ok("E1 空组 → 空端口（无业务语义）", upstreamPortsOf(empty, [empty] as never).length === 0);

    /* 组无输入口（用户口径甲：组不是能进能出的容器）*/
    const g = groupNode("g1", []);
    ok("E2 ★组没有输入口（甲：明确设计）", downstreamPortsOf(g).length === 0);

    /* 传空 all（拿不到成员）→ 不崩，返回空 */
    const g2 = groupNode("gx", []);
    ok("E3 没传 all 时组不崩", (() => { try { return upstreamPortsOf(g2).length === 0; } catch { return false; } })());

    /* null / undefined */
    ok("E4 null 不崩", upstreamPortsOf(null) .length === 0);
    ok("E5 undefined 不崩", upstreamPortsOf(undefined).length === 0);

    /* 成员是别的角色（理论上建组/入组会拦，这里验证穿透如实反映）*/
    const c1 = { ...bizNode("c1", t.contour as string), groupId: "gm" };
    const gm = groupNode("gm", []);
    const p = upstreamPortsOf(gm, [gm, c1] as never);
    ok("E6 穿透如实返回成员端口（轮廓 → contours）", p.some((x) => x.id === "contours"), p);
}

/* ═══ G ★类型也必须穿透（2026-11-20 第二版修复，真实浏览器日志暴露）═══ */
{
    const r1 = { ...bizNode("r1", t.review as string), groupId: "g1" };
    const g = groupNode("g1", []);
    const all = [g, r1] as never;
    const contour = bizNode("ct", t.contour as string);

    /* ① 复现用户看到的失败：传原始类型 → null */
    const bad = pickLinkPorts(
        String(t.review).replace(String(t.review), "builtin.group"), // 组的原始 nodeType
        String(t.contour),
        upstreamPortsOf(g, all),
        downstreamPortsOf(contour),
        {},
    );
    ok("G1 ★传原始 group 类型 → null（复现用户失败）", bad === null, bad);

    /* ② 穿透类型后才能连 */
    const effType = upstreamTypeOf(g, all);
    ok("G2 ★upstreamTypeOf 穿透成成员类型", effType === String(t.review), effType);
    const good = pickLinkPorts(effType, String(t.contour), upstreamPortsOf(g, all), downstreamPortsOf(contour), {});
    ok("G3 ★类型穿透后能挑出端口对", !!good, good);

    /* ③ 单卡类型不穿透（返回自己）*/
    ok("G4 单卡 upstreamTypeOf = 自己", upstreamTypeOf(r1 as never, all) === String(t.review));

    /* ④ 空组 → 空串（不崩）*/
    ok("G5 空组 → 空串", upstreamTypeOf(groupNode("gx", []), [] as never) === "");

    /* ⑤ ★三道投影必须同一个入口：角色/类型/端口清单都穿透 */
    const dragSrc = strip(read("src/app/editor/useConnectionDrag.ts"));
    ok("G6 拖线层角色穿透（roleOf）", /args\.roleOf\?\./.test(dragSrc));
    ok("G7 ★拖线层类型也穿透（upstreamTypeOf）", /upstreamTypeOf\(from, allNodes/.test(dragSrc));
    ok("G8 ★拖线层端口清单也穿透（upstreamPortsOf）", /upstreamPortsOf\(from, allNodes/.test(dragSrc));
    ok("G9 ★pickLinkPorts 收到的是穿透后的类型（不是 from.nodeType）", !/pickLinkPorts\(\s*String\(from\.nodeType/.test(dragSrc));

    /* ⑥ 防线：pickLinkPorts 收到 group 类型时显式返回 null（不静默）*/
    const snap = strip(read("src/app/editor/business/connectionSnap.ts"));
    ok("G10 ★pickLinkPorts 对 group 类型有显式防线", /upstreamType === GROUP_NODE_TYPE\) return null/.test(snap));
}

/* ═══ F 源码结构：两条路径共用同一入口 ═══ */
{
    const drag = strip(read("src/app/editor/useConnectionDrag.ts"));
    const stage = strip(read("src/app/editor/EditorStage.tsx"));

    ok("F1 拖线层用 upstreamPortsOf", /upstreamPortsOf\(from, allNodes\)/.test(drag));
    ok("F2 拖线层用 downstreamPortsOf", /downstreamPortsOf\(to\)/.test(drag));
    ok("F3 ★拖线层不再直接读 from.pluginDefinition", !/const fromDef = \(from as \{ pluginDefinition/.test(drag));
    ok("F4 右键建下游也用 upstreamPortsOf", /upstreamPortsOf\(src, nodes\)/.test(stage));
    ok("F5 ★右键不再自己算 memberDef.outputs", !/memberDef\?\.outputs/.test(stage));
    ok("F6 唯一入口在 connectionSnap 导出", /export function upstreamPortsOf/.test(strip(read("src/app/editor/business/connectionSnap.ts"))));
}

/* ══════════════════════════════════════════════════════════════════
 * G. ★ 2026-11-23 混角色组：组线双向都不可用（用户定稿）
 *
 *   组 = 成员的三个投影（类型 / 端口清单 / 角色）。混角色时"用哪一类"没有答案，
 *   所以三个投影必须**一起**返回空，否则连线会静默挂错口（F 段就是那次事故的记录）。
 *
 *   入方向本来就不可用：downstreamPortsOf 对组恒返回 []（组无输入口）。
 *   所以"双向不可用" = 出方向挡在三个投影 + 入方向本来就空。
 * ══════════════════════════════════════════════════════════════════ */
{
    /* ① 单角色组：一切照旧（不能因为改规则把正常组线弄坏）*/
    const rv1 = bizNode("m1", t.review as string);
    const rv2 = bizNode("m2", t.review as string);
    const gSame = groupNode("gs", ["m1", "m2"]);
    const sameAll = [gSame, { ...rv1, groupId: "gs" }, { ...rv2, groupId: "gs" }] as never;
    ok("G1 单角色组 → 类型照常穿透", upstreamTypeOf(gSame, sameAll) === (t.review as string), upstreamTypeOf(gSame, sameAll));
    ok("G2 单角色组 → 端口清单非空", upstreamPortsOf(gSame, sameAll).length > 0);

    /* ② 混角色组：三个投影全部返回空 */
    const ct1 = bizNode("m3", t.contour as string);
    const gMix = groupNode("gm", ["m1", "m3"]);
    const mixAll = [gMix, { ...rv1, groupId: "gm" }, { ...ct1, groupId: "gm" }] as never;
    ok("G3 ★混角色组 → 类型为空串", upstreamTypeOf(gMix, mixAll) === "", "不能随机挑第一个成员");
    ok("G4 ★混角色组 → 端口清单为空", upstreamPortsOf(gMix, mixAll).length === 0, "合并两套端口即错");
    ok(
        "G5 ★混角色组 → pickLinkPorts 返回 null（组线连不出）",
        pickLinkPorts(
            upstreamTypeOf(gMix, mixAll),
            t.contour as string,
            upstreamPortsOf(gMix, mixAll),
            downstreamPortsOf(ct1),
        ) === null,
    );

    /* ③ 空组 / 含非业务卡：同样不算单角色 */
    const gEmpty = groupNode("ge", []);
    ok("G6 空组 → 类型为空串", upstreamTypeOf(gEmpty, [gEmpty] as never) === "");
    ok("G7 空组 → 端口清单为空", upstreamPortsOf(gEmpty, [gEmpty] as never).length === 0);

    /* ④ 入方向：组永远不是下游（本来就成立，锁住不让回退）*/
    ok("G8 ★组无输入端口（组线入方向天然不可用）", downstreamPortsOf(gSame as never).length === 0);

    /* ⑤ 成员自己的线不受影响（组是纯容器）*/
    ok("G9 ★成员端口不受组影响", upstreamPortsOf({ ...rv1, groupId: "gm" } as never, mixAll).length > 0);
    ok(
        "G10 ★成员类型不受组影响",
        upstreamTypeOf({ ...rv1, groupId: "gm" } as never, mixAll) === (t.review as string),
    );
}

/* ══════════════════════════════════════════════════════════════════
 * H. ★ 2026-11-23 用户实测漏网：异类组仍能连下游，且无报错
 *
 *   根因：「拖线到空白 → 新建下游卡」这条路径**没走投影入口**：
 *     · 用 `String(srcNode?.nodeType ?? "")` 直读原始类型（组卡是 "builtin.group"）
 *     · `registry.get("builtin.group")` → undefined → outputs 为空
 *   → pickLinkPorts 返回 null，但**仍然无条件构造了 conn**（端口填空串）。
 *   现象就是"线连上了、没报错、组线其实不通数据"。
 *
 *   这一类"静默降级"必须锁死：picked === null 就不许建线。
 * ══════════════════════════════════════════════════════════════════ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    ok(
        "H1 ★建下游路径走 upstreamTypeOf（不再直读 nodeType）",
        /const srcUpType = upstreamTypeOf\(srcNode, nodes\)/.test(stage),
        "直读 srcNode.nodeType 对组卡得到 builtin.group",
    );
    ok(
        "H2 ★建下游路径走 upstreamPortsOf（不再 registry.get(nodeType)）",
        /const srcPorts = upstreamPortsOf\(srcNode, nodes\)/.test(stage),
    );
    ok(
        "H3 ★混角色组：不建线并提示",
        /const srcIsMixedGroup =/.test(stage) && /if \(srcIsMixedGroup\)/.test(stage) && /混了不同类型/.test(stage),
    );
    ok(
        "H4 ★picked 为 null 就不建线（禁止静默降级）",
        /if \(!picked\)/.test(stage),
        "原来无条件构造 conn = 线画得出但数据不流",
    );
    ok(
        "H5 ★建下游用的类型/端口都来自投影，不是原始字段",
        !/pickLinkPorts\(\s*String\(srcNode\?\.nodeType/.test(stage),
    );
}

/* ══════════════════════════════════════════════════════════════════
 * I. ★ 2026-11-23 混角色组不得出现下游入口（用户实测：仍能新建才提示不能连 = 误导）
 *
 *   三个"给用户看下游"的入口都必须对混角色组返回空：
 *     ① 右键菜单     downstreamOptionsOf(upstreamTypeOf(sel))
 *     ② 拖线到空白   创建面板上游类型（onEmptyDrop 直接不弹面板）
 *     ③ 拖线到已有卡 pickLinkPorts（已在 H 段覆盖）
 *
 *   共同判据只有一处：upstreamTypeOf（混角色 → ""）。
 * ══════════════════════════════════════════════════════════════════ */
{
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    ok(
        "I1 ★右键菜单候选走 upstreamTypeOf（不再 businessNodesOf[0]）",
        /const upType = upstreamTypeOf\(sel, nodes\);\s*\n\s*return upType \? downstreamOptionsOf\(upType\) : \[\]/.test(stage),
    );
    ok(
        "I2 ★菜单里不再用 biz\[0\] 猜角色",
        !/downstreamOptionsOf\(biz\[0\]\?\.nodeType\)/.test(stage),
    );
    ok(
        "I3 ★拖线到空白：混角色组不弹创建面板（onEmptyDrop 直接返回）",
        /onEmptyDrop:[\s\S]{0,900}srcIsMixedGroup[\s\S]{0,200}return;/.test(stage),
    );
    ok(
        "I4 ★创建面板上游类型也走投影（不再 businessNodesOf[0]）",
        /return upstreamTypeOf\(src, nodes\) \|\| null;/.test(stage),
    );
    ok(
        "I5 ★面板支持 upstreamIsMixedGroup（业务节点一个不列）",
        /upstreamIsMixedGroup/.test(strip(read("src/app/editor/QuickCreatePanel.tsx"))),
    );
}

/* ══════════════════════════════════════════════════════════════════
 * J. ★ 2026-11-23 **嵌套组**（组卡可以再打一层）
 *
 *   用户要的：原组成员、组线、成员线全部不受影响；整条数据流照常。
 *   我们只改一个字段 —— 组卡的 groupId 指向新组，它就变成子组。
 *
 *   由此产生两个必须同时解决的边界（同一件事的两面：都要"掀到底"）：
 *     边界1 组线要能找到真正的业务类型（不能停在子组卡这一层）
 *     边界2 混角色判定不能把"子组卡"当成一种类型去和别人比
 * ══════════════════════════════════════════════════════════════════ */
{
    /* 造一个两层结构：outer > [inner(2张核对表), 1张核对表]  —— 实际全是核对表 */
    const inner = groupNode("inner", []);
    const outer = groupNode("outer", []);
    const innerUnderOuter = { ...inner, groupId: "outer" } as never;
    const r1 = bizNode("r1", t.review as string);
    const r2 = bizNode("r2", t.review as string);
    const r3 = bizNode("r3", t.review as string);
    const sameNest = [outer, innerUnderOuter, { ...r1, groupId: "inner" }, { ...r2, groupId: "inner" }, { ...r3, groupId: "outer" }] as never;

    ok(
        "J1 ★嵌套：叶子穿透到底（组→子组→业务卡）",
        leafBusinessNodesOf(outer, sameNest).length === 3,
        leafBusinessNodesOf(outer, sameNest).length,
    );
    ok(
        "J2 ★边界2：[子组(核对表)+核对表] 判为同角色 review，不是混角色",
        businessRoleOfNode(outer, sameNest) === "review",
        businessRoleOfNode(outer, sameNest),
    );
    ok(
        "J3 ★边界1：嵌套同角色 → 组线类型可解析（不停在子组卡）",
        upstreamTypeOf(outer, sameNest) === (t.review as string),
        upstreamTypeOf(outer, sameNest),
    );
    ok(
        "J4 ★边界1：嵌套同角色 → 端口清单非空（组线能用）",
        upstreamPortsOf(outer, sameNest).length > 0,
        upstreamPortsOf(outer, sameNest),
    );

    /* 混了的情况：outer > [inner(2张核对表), 1张轮廓] */
    const cNest = bizNode("cn", t.contour as string);
    const mixedNest = [outer, innerUnderOuter, { ...r1, groupId: "inner" }, { ...r2, groupId: "inner" }, { ...cNest, groupId: "outer" }] as never;
    ok(
        "J5 ★嵌套混角色 → 角色 null（组线被禁）",
        businessRoleOfNode(outer, mixedNest) === null,
        businessRoleOfNode(outer, mixedNest),
    );
    ok("J6 ★嵌套混角色 → 类型为空、端口为空", upstreamTypeOf(outer, mixedNest) === "" && upstreamPortsOf(outer, mixedNest).length === 0);

    /* 只有子组、没有直接业务卡 */
    const onlyInner = [outer, innerUnderOuter, { ...r1, groupId: "inner" }, { ...r2, groupId: "inner" }] as never;
    ok(
        "J7 ★只有子组的组 → 仍能掀到叶子（不被看不到直接业务卡卡住）",
        businessRoleOfNode(outer, onlyInner) === "review",
        businessRoleOfNode(outer, onlyInner),
    );

    /* 防环：脏数据 A 的父是 B、B 的父是 A */
    const gA = groupNode("gA", []);
    const gB = groupNode("gB", []);
    const cyclic = [{ ...gA, groupId: "gB" }, { ...gB, groupId: "gA" }] as never;
    ok(
        "J8 ★成环脏数据不死循环（Set 挡住）",
        (() => { const t0 = Date.now(); leafBusinessNodesOf(gA as never, cyclic); return Date.now() - t0 < 50; })(),
    );

    /* 建组允许组卡 */
    const stage = strip(read("src/app/editor/EditorStage.tsx"));
    ok(
        "J9 ★建组时组卡不再被剔除（去掉 kind !== group）",
        /const selected = rawSelected\.filter\(\(n\) => !hasSelectedAncestor\(n\)\)/.test(stage),
        !/selection\.includes\(n\.id\) && n\.kind !== "group"/.test(stage),
    );
    ok(
        "J10 ★建组加了同层级校验（照标的 L43776）",
        /只能把同一层级的卡片放进新组/.test(stage),
    );
    ok(
        "J11 ★新组挂到成员的共同父组（照标的 L43791）",
        /groupId: parentGroupId/.test(stage),
    );
    ok(
        "J12 ★组卡参与打组的判据是掀到底（不是 nodeType）",
        /n\.kind === "group" \? !!businessRoleOfNode\(n, all as never\)/.test(strip(read("src/app/editor/business/groupRules.ts"))),
    );
}

console.log(`[组端口穿透] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : "，全部通过 ✅"}`);
if (fail) process.exit(1);
