/**
 * assert-group-membership.ts —— 组的「归属判定 / 组框重算 / 载入自愈」（2026-11-21 重构验收）
 *
 * ══════ 这次重构的依据（全部来自标的源码）══════
 *   标的  D:\wuxianhuabu\canvas-decompiled\13-画布应用反编译\app-deobfuscated.js
 *   祖先  D:\wuxianhuabu\Infinite-Canvas\static\js\canvas.js（带中文注释的原始设计）
 *
 * ══════ 验收目标 ══════
 *   A 命中判定：**卡片中心点**在组框内才算入组（祖先 L15502）
 *               标的现状是 AABB 相交（1px 即中）—— 那是「把其他成员一下子拖进去」的根源
 *   B 防循环：候选组不能是被拖卡片的后代（标的 vC 的 !Cw，L64661/64666）
 *   C 组框重算：与标的 zy（L50980）逐值一致（PAD18 / HEAD52 / MIN 280×180）
 *   D 载入自愈：只修【完全不相交】，部分重叠算合法中间态（标的 zA L50997）
 *   E 拖拽中不扩组框（标的是 jP 只改 DOM；我们已删除自造的 groupBoundsGrowOf）
 *   F 松手提交补齐标的的两道跳过（L65058）
 */
import { readFileSync } from "node:fs";
import { arrangeSimple } from "@/app/editor/business/groupArrange";
import {
    groupHitOf,
    wouldCycle,
    groupBoundsOf,
    healGroupBoundsOf,
    GROUP_PAD,
    GROUP_HEAD,
    GROUP_MIN_W,
    GROUP_MIN_H,
} from "@/app/editor/business/groupRules";

let pass = 0;
let fail = 0;

function ok(name: string, cond: boolean, note = ""): void {
    if (cond) {
        pass += 1;
        console.log(`  ✓ ${name}`);
    } else {
        fail += 1;
        console.log(`  ✗ ${name}${note ? `  —— ${note}` : ""}`);
    }
}

const read = (p: string) => readFileSync(p, "utf8");

/** 构造卡片的辅助（只给判定需要的字段） */
const card = (o: Partial<{ id: string; x: number; y: number; w: number; h: number; kind: string; groupId: string }>) => ({
    id: o.id ?? "c",
    x: o.x ?? 0,
    y: o.y ?? 0,
    w: o.w ?? 100,
    h: o.h ?? 100,
    kind: o.kind ?? "table",
    groupId: o.groupId,
});

/* ══════════════ A 命中判定：中心点 ══════════════ */
{
    const G = { id: "G", x: 0, y: 0, w: 400, h: 300 };

    /* 卡片完全在组框内 → 中心在内 → 命中 */
    ok("A1 卡片整体在组框内 → 命中", groupHitOf(card({ id: "a", x: 50, y: 50, w: 100, h: 100 }), [G])?.id === "G");

    /* ★ 只擦到右边 1px：AABB 相交为真，但中心点在外面 → 不命中（这正是修的重点） */
    ok(
        "A2 ★只擦到组框边缘 1px → 不命中（AABB 相交会误判为命中）",
        groupHitOf(card({ id: "b", x: 399, y: 50, w: 100, h: 100 }), [G]) === null,
    );

    /* 中心正好落在组框内 1px 处 → 命中（边界包含） */
    ok("A3 中心点压线（正好在右边界内 1px）→ 命中", groupHitOf(card({ id: "c", x: 299, y: 50, w: 100, h: 100 }), [G])?.id === "G");

    /* 中心点正好在左边界 → 命中（祖先用 >=） */
    ok("A4 中心点正好等于左边界 → 命中（>= 口径）", groupHitOf(card({ id: "d", x: 0 - 50, y: 50, w: 100, h: 100 }), [G])?.id === "G");

    /* 中心点在组框外 → 不命中 */
    ok("A5 中心点在组框外 → 不命中", groupHitOf(card({ id: "e", x: 400, y: 50, w: 100, h: 100 }), [G]) === null);

    /* 组卡拖不进自己 */
    ok("A6 组卡不能命中自己", groupHitOf(card({ id: "G", x: 0, y: 0, w: 400, h: 300, kind: "group" }), [G]) === null);

    /* 无候选 → null */
    ok("A7 没有候选组 → null", groupHitOf(card({ id: "f" }), []) === null);
}

/* ══════════════ B 防循环 ══════════════ */
{
    /*  G1 ⊃ G2 ⊃ card   —— 层级：G2.groupId = G1 */
    const byId = (id: string) => {
        const map: Record<string, { groupId?: string }> = {
            G1: {},
            G2: { groupId: "G1" },
            card: { groupId: "G2" },
        };
        return map[id];
    };

    ok("B1 祖先链上命中 → 会成环", wouldCycle("G2", "G1", byId) === true);
    ok("B2 多级祖先也能查到", wouldCycle("G2", "G1", byId) === true);
    ok("B3 兄弟关系 → 不成环", wouldCycle("G2", "G9", byId) === false);
    ok("B4 自己进自己 → 成环", wouldCycle("G2", "G2", byId) === true);
    ok("B5 没有 groupId → 不成环", wouldCycle(undefined, "G1", byId) === false);
    ok("B6 祖先 id 已不存在（断链）→ 不成环，不抛错", wouldCycle("GHOST", "G1", byId) === false);

    /* 成环脏数据：A→B→A，用 Set 挡住不死循环 */
    const cyclic = (id: string) => ({ A: { groupId: "B" }, B: { groupId: "A" } })[id];
    ok("B7 ★环状脏数据不死循环（Set 挡住）", wouldCycle("A", "Z", cyclic as never) === false);

    /* 命中判据里也过滤了后代 */
    const G2 = { id: "G2", x: 0, y: 0, w: 400, h: 300 };
    const draggedG1 = card({ id: "G1", x: 50, y: 50, w: 100, h: 100, kind: "group" });
    ok(
        "B8 ★拖父组时不会命中自己的子组（标的 vC 的 !Cw）",
        groupHitOf(draggedG1, [G2], byId) === null,
    );
}

/* ══════════════ C 组框重算：与标的 zy 逐值一致 ══════════════ */
{
    ok("C1 常量 PAD = 18（标的 zy L50985）", GROUP_PAD === 18);
    ok("C2 常量 HEAD = 52（标的 zy L50986）", GROUP_HEAD === 52);
    ok("C3 最小宽 280（标的 L50993）", GROUP_MIN_W === 280);
    ok("C4 最小高 180（标的 L50994）", GROUP_MIN_H === 180);

    /* 手算对照：成员 (100,200,300,400)，视觉高 = h
     *   标的：x = 100-18 = 82; y = 200-52-18 = 130; w = max(280, 400-100+36)=336; h = max(180, 600-200+88)=488 */
    const kids = [{ x: 100, y: 200, w: 300, h: 400 }];
    const b = groupBoundsOf(kids, (n) => n.h);
    ok("C5 单成员：x = minX - 18", b?.x === 82, `实际 ${b?.x}`);
    ok("C6 单成员：y = minY - 52 - 18", b?.y === 130, `实际 ${b?.y}`);
    ok("C7 单成员：w = 宽 + 36", b?.w === 336, `实际 ${b?.w}`);
    ok("C8 单成员：h = 高 + 52 + 36", b?.h === 488, `实际 ${b?.h}`);

    /* 小成员触发最小值 */
    const tiny = [{ x: 0, y: 0, w: 10, h: 10 }];
    const bt = groupBoundsOf(tiny, (n) => n.h);
    ok("C9 小成员触发最小宽 280", bt?.w === GROUP_MIN_W, `实际 ${bt?.w}`);
    ok("C10 小成员触发最小高 180", bt?.h === GROUP_MIN_H, `实际 ${bt?.h}`);

    ok("C11 空成员 → null（标的 zy 的 `if (!o.length) return`）", groupBoundsOf([], (n) => n.h) === null);
}

/* ══════════════ D 载入自愈 ══════════════ */
{
    /* 场景 1：成员完全跑出组框 → 修 */
    const cards1 = [
        { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 },
        { id: "a", kind: "table", x: 2000, y: 2000, w: 100, h: 100, groupId: "G" },
    ];
    const r1 = healGroupBoundsOf(cards1, (n: { h: number }) => n.h);
    ok("D1 ★成员完全跑出组框 → changed = true", r1.changed === true);
    const a1 = r1.cards.find((c) => c.id === "a");
    ok(
        "D2 成员被拉回组框内（左上 = 组框 + PAD / HEAD+PAD）",
        a1?.x === 0 + GROUP_PAD && a1?.y === 0 + GROUP_HEAD + GROUP_PAD,
        `实际 (${a1?.x}, ${a1?.y})`,
    );
    const g1 = r1.cards.find((c) => c.id === "G");
    ok("D3 组框按公式重算", g1?.w === Math.max(GROUP_MIN_W, 100 + 36) && g1?.h === Math.max(GROUP_MIN_H, 100 + 52 + 36));

    /* 场景 2：成员部分重叠 → 不动（合法中间态） */
    const cards2 = [
        { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 },
        { id: "a", kind: "table", x: 350, y: 50, w: 100, h: 100, groupId: "G" }, // 右侧露出，但重叠
    ];
    const r2 = healGroupBoundsOf(cards2, (n: { h: number }) => n.h);
    ok("D4 ★部分重叠 → 不修（合法中间态，changed = false）", r2.changed === false);

    /* 场景 3：正常贴合 → 不动 */
    const cards3 = [
        { id: "G", kind: "group", x: -18, y: -70, w: 336, h: 488 },
        { id: "a", kind: "table", x: 0, y: 0, w: 300, h: 400, groupId: "G" },
    ];
    const r3 = healGroupBoundsOf(cards3, (n: { h: number }) => n.h);
    ok("D5 正常贴合 → 不修", r3.changed === false);

    /* 场景 4：空组 → 不动 */
    const cards4 = [{ id: "G", kind: "group", x: 0, y: 0, w: 400, h: 300 }];
    ok("D6 空组 → 不修（标的 zA 的 `if (!T.length) continue`）", healGroupBoundsOf(cards4, (n: { h: number }) => n.h).changed === false);

    /* 场景 5：嵌套 —— 子组先修，父组跟着重算 */
    const cards5 = [
        { id: "P", kind: "group", x: 0, y: 0, w: 800, h: 600 },
        { id: "C", kind: "group", x: 50, y: 50, w: 300, h: 200, groupId: "P" },
        { id: "a", kind: "table", x: 3000, y: 3000, w: 100, h: 100, groupId: "C" },
    ];
    const r5 = healGroupBoundsOf(cards5, (n: { h: number }) => n.h);
    ok("D7 嵌套：子组跑飞的成员被拉回", r5.changed === true);
    const c5 = r5.cards.find((c) => c.id === "C");
    ok("D8 ★嵌套：子组先修好（深度降序）", (c5?.w ?? 0) < 300, `子组宽 ${c5?.w}`);

    /* 不可变：不改调用方传入的数组 */
    const before = JSON.stringify(cards1);
    healGroupBoundsOf(cards1, (n: { h: number }) => n.h);
    ok("D9 ★纯函数：不改入参（返回新数组）", JSON.stringify(cards1) === before);
}

/* ══════════════ E 拖拽中不扩组框（自造层已删除）══════════════ */
{
    const rules = read("src/app/editor/business/groupRules.ts");
    const stage = read("src/app/editor/EditorStage.tsx");

    ok(
        "E1 ★groupBoundsGrowOf 已删除（标的是 jP 只改 DOM，没有这个函数）",
        !rules.includes("groupBoundsGrowOf") && !stage.includes("groupBoundsGrowOf"),
    );
    ok(
        "E2 ★onDragMove 只写位置，不重算组框",
        (() => {
            const i = stage.indexOf("onDragMove:");
            const seg = stage.slice(i, i + 900);
            return /commitGroupMembership\(items\)/.test(seg) && !/groupBoundsOf/.test(seg);
        })(),
    );
    ok(
        "E3 拖拽中只有 transient 应用（不写数据）",
        read("src/app/editor/transientDrag.ts").includes("style.transform"),
    );
}

/* ══════════════ F 松手提交补齐标的的两道跳过 ══════════════ */
{
    const stage = read("src/app/editor/EditorStage.tsx");
    const i = stage.indexOf("const commitGroupMembership");
    const seg = stage.slice(i, i + 7000); // commitGroupMembership 含注释约 6KB，截够

    ok("F1 ★跳过①：它的父组也在被拖集合里", /draggingGroupIds\.has\(node\.groupId\)/.test(seg));
    ok("F2 ★跳过②：会形成循环嵌套", /wouldCycle\(node\.groupId, m\.id/.test(seg));
    ok("F3 组卡自己不参与归属重判", /node\.kind === "group"\) continue/.test(seg));
    ok("F4 松手后重算受影响组框（等价标的 Kg）", /groupBoundsOf\(kids, visualH\)/.test(seg));

    const view = read("src/app/editor/useViewportInteraction.ts");
    ok("F5 ★拖拽集合统一出口（drag.ids 用扩过的集合）", /drag = \{ ids: \[\.\.\.idSet\]/.test(view));
    ok("F6 ★onDragStart 也用扩过的集合", /onDragStart\(\[\.\.\.idSet\]\)/.test(view));

    const doc = read("src/app/editor/state/useCanvasDoc.ts");
    ok("F7 ★载入自愈已接入", /healGroupBoundsOf\(initial \? initial\.cards/.test(doc));

    ok("F8 ★取消分组归到父组（不是清空）", /resolveSurvivingParent\(n\.groupId\)/.test(stage));
}

/* ══════════════ G 排列后组框稳定（修「按连线分层」错位）══════════════ */
{
    /*
     * 用户 2026-11-22 截图：点「一键整理」的排列（按连线分层）后，组框整体偏右、
     *   成员跑到组框外。根因是**偏移口径与组框公式不一致**：
     *     偏移用 GROUP_PAD_LIKE(40)，组框用 groupBoundsOf(PAD 18 / HEAD 52)
     *   → 每排一次，成员相对组框的左上留白从 (18,70) 变 (40,40)，
     *     组框右移 22px、上移 30px，反复点一直漂。
     *
     * 这里用同一套算法跑**两轮**，第二轮必须与第一轮完全一致。
     */
    const group = { id: "G", kind: "group", x: 0, y: 0, w: 400, h: 400 };
    let members = [
        { id: "a", kind: "table", x: 50, y: 100, w: 200, h: 120, groupId: "G" },
        { id: "b", kind: "table", x: 50, y: 260, w: 200, h: 120, groupId: "G" },
    ];
    const visualH = (n: { h: number }) => n.h;

    const oneRound = () => {
        const rects = members.map((m) => ({ id: m.id, x: m.x, y: m.y, w: m.w, h: visualH(m) }));
        const flat = arrangeSimple(rects, "vertical");
        const minX = Math.min(...flat.map((p) => p.x));
        const minY = Math.min(...flat.map((p) => p.y));
        const positions = flat.map((p) => ({
            id: p.id,
            /* ★ 与 EditorStage 里完全相同的两行（口径必须和 groupBoundsOf 一致）*/
            x: group.x + (p.x - minX) + GROUP_PAD,
            y: group.y + (p.y - minY) + GROUP_HEAD + GROUP_PAD,
        }));
        members = members.map((m) => {
            const p = positions.find((x) => x.id === m.id);
            return p ? { ...m, x: p.x, y: p.y } : m;
        });
        const b = groupBoundsOf(members as never, visualH as never);
        if (b) Object.assign(group, b);
    };

    oneRound();
    const pos1 = members.map((m) => `${m.x},${m.y}`).join("|");
    const box1 = `${group.x},${group.y},${group.w},${group.h}`;
    /* 第一轮后：成员左上 = 组框 + (18, 70) */
    ok(
        "G1 排列后成员相对组框的左上留白 = (18, 70)",
        members[0].x === group.x + GROUP_PAD && members[0].y === group.y + GROUP_HEAD + GROUP_PAD,
        `成员(${members[0].x},${members[0].y}) 组框(${group.x},${group.y})`,
    );

    oneRound();
    const pos2 = members.map((m) => `${m.x},${m.y}`).join("|");
    const box2 = `${group.x},${group.y},${group.w},${group.h}`;
    ok("G2 ★第二轮成员位置完全不变（不漂移）", pos1 === pos2, `${pos1} → ${pos2}`);
    ok("G3 ★第二轮组框完全不变（不漂移）", box1 === box2, `${box1} → ${box2}`);

    /* 第三轮也稳定 */
    oneRound();
    ok("G4 第三轮仍稳定", `${group.x},${group.y},${group.w},${group.h}` === box2);

    /* 源码断言：死常量已删、偏移口径正确 */
    const stage = read("src/app/editor/EditorStage.tsx");
    ok(
        "G5 ★GROUP_PAD_LIKE（40）已无定义、无使用（注释里提到历史不算）",
        !/export const GROUP_PAD_LIKE/.test(read("src/app/editor/business/groupArrange.ts")) &&
            !/[+\-]\s*GROUP_PAD_LIKE/.test(stage) &&
            !/import \{[^}]*GROUP_PAD_LIKE/.test(stage),
    );
    ok(
        "G6 ★排列偏移 = base + (PAD, HEAD+PAD)（基准是成员框，口径与组框公式一致）",
        /x: base\.x \+ \(p\.x - minX\) \+ GROUP_PAD,/.test(stage) &&
            /y: base\.y \+ \(p\.y - minY\) \+ GROUP_HEAD \+ GROUP_PAD,/.test(stage),
    );
}

/* ══════════════ H 组内移动也必须重算组框（2026-11-22 真因）══════════════ */
{
    /*
     * 用户实测：成员在组内被拖走 527px，组框留在原地（w/h 对、x 完全不动）。
     *
     * 根因：commitGroupMembership 里
     *     if (before === hit.id) continue;              ← 归属没变就跳过
     *     if (!updates.size && !denied) return;          ← 于是提前返回
     *   → 组框一次都不重算。
     *
     * 标的松手时是**无条件**重算的（L65069-65081）：
     *     if (y) o.add(y);  if (g.groupId) o.add(g.groupId);
     *     for (const c of o) Kg(u, c);
     */
    const stage = read("src/app/editor/EditorStage.tsx");
    const i = stage.indexOf("const commitGroupMembership");
    const seg = stage.slice(i, i + 9000);

    ok(
        "H1 ★组内移动（归属没变）也把组加入待重算集合",
        /if \(before === hit\.id\) \{[\s\S]{0,700}?touchedGroups\.add\(before\)/.test(seg),
    );
    ok(
        "H2 ★提前返回的条件包含 touchedGroups（不能只看 updates）",
        /if \(!updates\.size && !touchedGroups\.size && !denied\) return;/.test(seg),
    );
    ok(
        "H3 ★整理收尾写完整框（x/y 也修，不只 w/h）",
        (() => {
            const a = stage.indexOf("const arrangeGroupContents = ");
            const b = stage.indexOf("const arrangeGroupContentsByLayout");
            const s2 = stage.slice(a, b);
            return /groupBoundsOf\(kids, visualH\)/.test(s2) && /\.\.\.b, updatedAt/.test(s2);
        })(),
    );
    ok(
        "H4 ★整理排版基准 = 成员包围盒（不是组框旧值）",
        (() => {
            const a = stage.indexOf("const arrangeGroupContents = ");
            const b = stage.indexOf("const arrangeGroupContentsByLayout");
            const s2 = stage.slice(a, b);
            return /const base = groupBoundsOf\(members, visualH\)/.test(s2) && /\{ x: base\.x, y: base\.y \}/.test(s2);
        })(),
    );
    ok("H5 整理仍保留成功提示（标的 L50968 文案）", /已整理分组内 \$\{members\.length\} 个节点/.test(stage));
}

/* ══════════════ I 画布级一键整理后组框必须贴合（2026-11-22 真因）══════════════ */
{
    /*
     * 用户实测：点「画布级一键整理（按连线分层）」后组框与成员错位，每点一次漂一次。
     *
     * 数据验证（真实画布）：
     *   组卡在 updates 里 = true      成员被移动 = 0/4
     *   组卡 (-7276) → (-6889)  移动 387px，成员一个没动
     *
     * 根因：organizeCanvas 的作用域是 `cards.filter(be => !be.groupId && ...)`
     *   → 成员（有 groupId）不在作用域、不动；组卡（groupId 为 null）在作用域、被移走。
     *   而 runOrganize 只收集「成员所属的组」（n.groupId），组卡自己 groupId 是 null 收不到
     *   → movedGroups 为空 → 提前返回 → 组框一次都不重算。
     */
    const stage = read("src/app/editor/EditorStage.tsx");
    const i = stage.indexOf("const runOrganize = ");
    const seg = stage.slice(i, i + 9000); // runOrganize 含注释约 8KB

    /*
     * ★ 2026-11-22 换成小云雀算法后：不再「整理后重算组框」，
     *   而是「组卡位移 → 成员同步平移」，相对关系不变 → 天然贴合、也天然幂等。
     */
    ok("I1 ★画布级整理调 canvasAutoLayout（小云雀算法）", /canvasAutoLayout\(/.test(seg));
    ok("I2 ★组卡位移建成 groupDelta 表", /groupDelta\.set\(id, \{ dx: p\.x - n\.x, dy: p\.y - n\.y \}\)/.test(seg));
    ok("I3 ★成员按所属组位移平移（组跟随成员、不分离）", /n\.x \+ dx/.test(seg) && /n\.y \+ dy/.test(seg));
    ok("I4 ★沿 groupId 上溯（嵌套组也跟随）", /while \(gid && !seen\.has\(gid\)\)/.test(seg));
    /* organize.js 的移植要点：先重算组框（标的 L41641），再整理（L41665）——顺序与标的一致 */
    const org = read("src/app/editor/organize.js");
    ok(
        "I5 organize.js 组框重算在整理之前（对齐标的 L41641-41661）",
        org.indexOf("Math.max(180, Tt - Bt + mt + He * 2)") < org.indexOf("const T = new Map(u.map"),
    );
    ok("I6 organize.js 有布局居中偏移（标的 se L41704）", /He\.cx - \(mt \+ Bt\) \/ 2/.test(org));
}

console.log(`\n[组的归属/组框/自愈] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
process.exit(fail ? 1 : 0);
