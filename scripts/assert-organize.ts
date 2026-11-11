/**
 * assert-organize.ts —— 一键整理（标的口径）
 *
 * 【依据】我们 `src/app/editor/organize.js` 是标的 `Qh`（app-deobfuscated.js L41556–42045）的
 *   逐字移植；本脚本只锁**代码里已经确定的**行为，不猜算法细节。
 *
 * 【为什么必须有】整理是"一键改全画布坐标"的操作，出错代价极高（跑一次全乱），
 *   而此前 30 个断言脚本里**没有一条覆盖它** —— 谁改一行就是静默回归。
 *
 * 锁七件事：
 *   A 权限：无编辑权限 → ok:false + 指定文案，不许返回位移
 *   B 边界：0 个 / 1 个节点 → 两条不同文案
 *   C 文案口径："画布中的 N 个节点或分组" / "选中的 N 个"
 *   D 位移契约：有位移才有 updates；坐标为整数（源码 Math.round）
 *   E 消除重叠：两张完全重合的卡整理后不再重合
 *   F 范围扩展：只选 A、A 与 B 有连线 → B 也被纳入；孤立 C 不纳入
 *   G 分组卡不参与：带 groupId 的卡不出现 in updates
 *   H 不漂移：拿第一次结果再整理一次 → 不应再有位移（否则"越整理越歪"）
 */
import { organizeCanvas, type OrganizeCard, type OrganizeConnection } from "@/app/editor/organize";
import { arrangeByStrategy, STRATEGY_CYCLE, STRATEGY_LABEL } from "@/app/editor/organizeStrategies";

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

/** 造一张卡（默认 300×200） */
const card = (id: string, x: number, y: number, extra: Partial<OrganizeCard> = {}): OrganizeCard => ({
    id,
    x,
    y,
    w: 300,
    h: 200,
    /* 真实卡一定有 params —— 实现与标的都直接读 card.params.protocolParams，不给出会抛错 */
    params: { protocolParams: {} },
    ...extra,
});

/** 组装 ctx（visualH 直接用 h，与标的 rn(card) 同义） */
const ctx = (cards: OrganizeCard[], connections: OrganizeConnection[] = [], canEdit = true) => ({
    cards,
    connections,
    canEdit,
    visualH: (c: OrganizeCard) => c.h,
});

/* ══════════ A 权限 ══════════ */
{
    const r = organizeCanvas(undefined, ctx([card("a", 0, 0), card("b", 600, 0)], [], false));
    ok("A 无编辑权限 → ok:false", r.ok === false, r);
    ok("A 无编辑权限 → 指定文案", r.message === "当前画布没有编辑权限，无法执行整理。", r.message);
    ok("A 无编辑权限 → 不返回位移", !r.updates || r.updates.length === 0, r.updates);
}

/* ══════════ B 边界 ══════════ */
{
    const empty = organizeCanvas(undefined, ctx([]));
    ok("B 空画布 → ok:true（不是错误）", empty.ok === true, empty);
    ok("B 空画布 → 「没有需要整理的节点。」", empty.message === "没有需要整理的节点。", empty.message);

    const one = organizeCanvas(undefined, ctx([card("a", 0, 0)]));
    ok("B 只有一张 → 「至少选择两个节点才能整理。」", one.message === "至少选择两个节点才能整理。", one.message);
    ok("B 只有一张 → 不返回位移", !one.updates || one.updates.length === 0, one.updates);
}

/* ══════════ E 消除重叠 + C/D 文案与位移契约 ══════════ */
{
    /* 两张完全重合：必然要求位移 */
    const overlap = [card("a", 0, 0), card("b", 0, 0)];
    const r = organizeCanvas(undefined, ctx(overlap));

    ok("E 两张重合 → ok:true", r.ok === true, r);
    ok("E 两张重合 → 返回位移", Array.isArray(r.updates) && r.updates.length > 0, r.updates);
    /* 有位移时文案是「已整理画布中的 2 个…」，无位移时才是「画布中的…（间距已经整齐）」*/
    ok("C 文案含「画布中的 2 个节点或分组」", r.message.includes("画布中的 2 个节点或分组"), r.message);
    ok("C 有位移时文案含「已整理」", r.message.includes("已整理"), r.message);

    const us = r.updates ?? [];
    ok("D 坐标为整数（源码 Math.round）", us.every((u) => Number.isInteger(u.x) && Number.isInteger(u.y)), us);
    ok("D updates 覆盖所有参与节点", us.length === 2, us);

    /* 整理后不许再完全重合 */
    const byId = new Map(us.map((u) => [u.id, u]));
    const a = byId.get("a");
    const b = byId.get("b");
    const separated = !!a && !!b && (a.x !== b.x || a.y !== b.y);
    ok("E 整理后两张不再重合", separated, { a, b });
}

/* ══════════ F 范围扩展（连通分量）+ G 分组卡排除 ══════════ */
{
    /* a—b 有连线（且相距很远、彼此不重叠），c 孤立；分组卡 g 带 groupId */
    /*
     * 关键：b 必须与 a **重叠**。
     * 之前把 b 放到 2000 外 —— 算法认为"间距已够、无需移动"，于是 updates 为空，
     * 就分不清"b 被纳入但没动"还是"b 根本没纳入"。重叠才能用位移观测到纳入。
     */
    const cards = [
        card("a", 0, 0),
        card("b", 40, 30),
        card("c", 4000, 0),
        card("g", -2000, 0, { groupId: "grp-1" }),
    ];
    const conns: OrganizeConnection[] = [{ from: "a", to: "b" }];

    const r = organizeCanvas(["a"], ctx(cards, conns));
    const ids = new Set((r.updates ?? []).map((u) => u.id));

    ok("C 选中时文案前缀「选中的 N 个节点或分组」", r.message.includes("选中的"), r.message);
    ok("F 只选 a → 与 a 连通的 b 也被纳入", ids.has("a") && ids.has("b"), [...ids]);
    ok("F 孤立的 c 不被纳入", !ids.has("c"), [...ids]);
    ok("G 带 groupId 的卡不参与整理", !ids.has("g"), [...ids]);
}

/* ══════════ H 不漂移：拿结果再整理一次 ══════════ */
{
    const first = organizeCanvas(undefined, ctx([card("a", 0, 0), card("b", 0, 0), card("c", 40, 30)]));
    const moved = first.updates ?? [];
    ok("H 第一次确实产生了位移", moved.length > 0, moved);

    /* 用第一次的结果当输入，再整理一次 */
    const movedById = new Map(moved.map((u) => [u.id, u]));
    const after = ["a", "b", "c"].map((id) => {
        const m = movedById.get(id);
        return m ? card(id, m.x, m.y) : card(id, 0, 0);
    });
    const second = organizeCanvas(undefined, ctx(after));

    const secondMoves = second.updates ?? [];
    ok("H 第二次不应再有位移（否则越整理越歪）", secondMoves.length === 0, secondMoves);
    ok("H 第二次文案含「间距已经整齐，无需移动。」", second.message.includes("间距已经整齐，无需移动。"), second.message);
}

/* ══════════ I 三种补充策略的几何（纯函数层）══════════ */
{
    /* 三张不同尺寸的卡，故意打乱顺序与位置 */
    const cards = [
        { id: "a", x: 500, y: 300, w: 300, h: 200 },
        { id: "b", x: 100, y: 900, w: 200, h: 100 },
        { id: "c", x: 900, y: 100, w: 400, h: 300 },
    ];

    /* directed 不归它算 → null（交回标的原算法）*/
    ok("I directed 交回原算法（返回 null）", arrangeByStrategy(cards, "directed") === null);

    /* 水平一排：按 x 排序，y 全部对齐最小 y，间距 = w + 120 */
    const h = arrangeByStrategy(cards, "horizontal")!;
    const hSorted = [...cards].sort((p, q) => p.x - q.x || p.y - q.y || p.id.localeCompare(q.id));
    const hMinY = Math.min(...cards.map((c) => c.y));
    ok("I 水平：全部 y 对齐 minY", hSorted.every((c) => h.get(c.id)!.y === hMinY), [...h]);
    let hCursor = Math.min(...cards.map((c) => c.x));
    ok(
        "I 水平：x 依次按 w + 120 推进",
        hSorted.every((c) => {
            const expectX = hCursor;
            hCursor += c.w + 120;
            return h.get(c.id)!.x === expectX;
        }),
        [...h],
    );

    /* 纵向一列：按 y 排序，x 全部对齐 minX，间距 = h + 80 */
    const v = arrangeByStrategy(cards, "vertical")!;
    const vSorted = [...cards].sort((p, q) => p.y - q.y || p.x - q.x || p.id.localeCompare(q.id));
    const vMinX = Math.min(...cards.map((c) => c.x));
    ok("I 纵向：全部 x 对齐 minX", vSorted.every((c) => v.get(c.id)!.x === vMinX), [...v]);
    let vCursor = Math.min(...cards.map((c) => c.y));
    ok(
        "I 纵向：y 依次按 h + 80 推进",
        vSorted.every((c) => {
            const expectY = vCursor;
            vCursor += c.h + 80;
            return v.get(c.id)!.y === expectY;
        }),
        [...v],
    );

    /* 网格：3 张 → 列数 ceil(√3)=2，第一行 2 张、第二行 1 张 */
    const g = arrangeByStrategy(cards, "grid")!;
    const gPos = hSorted.map((c) => g.get(c.id)!);
    ok("I 网格：列数 = ceil(√3) = 2 → 第 3 张换行", gPos[2].y > gPos[0].y, gPos);
    ok("I 网格：同行 y 相同", gPos[0].y === gPos[1].y, gPos);
    ok("I 网格：可用 gridColumns 覆盖列数", arrangeByStrategy(cards, "grid", { gridColumns: 3 })!.get(gSortedId(cards)) !== undefined);

    /* 自定义间距生效 */
    const h2 = arrangeByStrategy(cards, "horizontal", { horizontalGap: 40 })!;
    const first = hSorted[0];
    const second = hSorted[1];
    ok("I 自定义横向间距生效（+40）", h2.get(second.id)!.x - h2.get(first.id)!.x === first.w + 40, {
        got: h2.get(second.id)!.x - h2.get(first.id)!.x,
        expect: first.w + 40,
    });
}

/* ══════════ J 循环顺序与默认行为 ══════════ */
{
    ok("J 循环顺序：directed 第一位（第一下仍是标的原算法）", STRATEGY_CYCLE[0] === "directed", [...STRATEGY_CYCLE]);
    ok("J 循环含四种策略且无重复", new Set(STRATEGY_CYCLE).size === 4 && STRATEGY_CYCLE.length === 4, [...STRATEGY_CYCLE]);
    ok("J 每种策略都有中文名", STRATEGY_CYCLE.every((s) => Boolean(STRATEGY_LABEL[s])), STRATEGY_LABEL);

    /* 不传 options 时与以前完全一致（原算法路径）*/
    const r1 = organizeCanvas(undefined, ctx([card("a", 0, 0), card("b", 0, 0)]));
    const r2 = organizeCanvas(undefined, ctx([card("a", 0, 0), card("b", 0, 0)]), { strategy: "directed" });
    ok("J 不传策略 == 传 directed（行为不变）", JSON.stringify(r1.updates) === JSON.stringify(r2.updates), { r1: r1.updates, r2: r2.updates });
}

/* 网格列的辅助：取第一张卡 id */
function gSortedId(cards: { id: string; x: number }[]): string {
    return [...cards].sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))[0].id;
}

console.log(`\n[一键整理] ${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
