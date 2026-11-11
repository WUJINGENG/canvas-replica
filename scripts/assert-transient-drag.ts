/**
 * assert-transient-drag.ts —— transient 拖动会话（transientDrag.ts）
 *
 * 照标的 `jP`(L41054) / `ig`(L41042) / `EQ`(L35203) / `RQ`(L35364) 的结构。
 *
 * 锁四件事，任一错都会退化成"拖动卡顿"或"位置错乱"：
 *   A 拖动期间**只写 DOM**，数据一动不动
 *   B 位移是**相对起点**的累计值（不是增量）
 *   C 松手提交的坐标 = origin + 累计位移（标的 EQ 口径）
 *   D 连线分组：一端在动 → 移动组；两端都不动 → 静态组
 */
import { TransientDrag, splitConnections } from "@/app/editor/transientDrag";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));

/**
 * 假 DOM 元素：同时支持两种写法 ——
 *   · 直接赋属性（el.style.transform = ...）
 *   · setProperty / removeProperty（标的 qh 用的是 removeProperty）
 */
const fakeEl = () => {
    const style = {
        setProperty(this: Record<string, unknown>, k: string, v: string) { this[k] = v; },
        removeProperty(this: Record<string, unknown>, k: string) { delete this[k]; },
    } as Record<string, unknown> & {
        setProperty: (k: string, v: string) => void;
        removeProperty: (k: string) => void;
    };
    return { style } as unknown as HTMLElement;
};

/** 读假元素的 style（clear 用 removeProperty 后是 undefined）*/
const styleOf = (el: HTMLElement): Record<string, string | undefined> =>
    (el as unknown as { style: Record<string, string | undefined> }).style;
/* ══════ A 拖动期间只写 DOM ══════ */
{
    const drag = new TransientDrag();
    const el = fakeEl();
    drag.begin([{ id: "c1", x: 100, y: 200 }], () => el);

    eq("A1 开始后会话活跃", drag.active, true);
    eq("A2 还没移动 → moved 为假", drag.moved, false);

    drag.apply(30, 40);
    eq("A3 位移写进 DOM transform", styleOf(el).transform, "translate3d(30px, 40px, 0)");
    eq("A4 移动后 moved 为真", drag.moved, true);
    /* 关键：没有任何"数据"被改 —— 这个类根本没有数据出口，只有 commits() */
    eq("A5 commits 里是最终坐标（不是 DOM）", drag.commits(), [{ id: "c1", x: 130, y: 240 }]);
}

/* ══════ B 位移是相对起点的累计值 ══════ */
{
    const drag = new TransientDrag();
    const el = fakeEl();
    drag.begin([{ id: "c1", x: 0, y: 0 }], () => el);

    drag.apply(10, 10);
    drag.apply(50, 70);  // 累计值直接给（不是 +10、+50）
    eq("B1 连续 apply 用累计值 → 最终 50/70", drag.commits(), [{ id: "c1", x: 50, y: 70 }]);
    eq("B2 DOM 也是累计值", styleOf(el).transform, "translate3d(50px, 70px, 0)");
    eq("B3 delta 暴露累计位移", drag.delta, { dx: 50, dy: 70 });
}

/* ══════ C 多卡提交（标的 EQ：origin + lastDx/lastDy）══════ */
{
    const drag = new TransientDrag();
    const e1 = fakeEl();
    const e2 = fakeEl();
    drag.begin(
        [
            { id: "a", x: 100, y: 100 },
            { id: "b", x: 300, y: 50 },
        ],
        (id) => (id === "a" ? e1 : e2),
    );
    drag.apply(-20, 15);
    const items = drag.commits();
    eq("C1 两张卡都提交", items.length, 2);
    eq("C2 各自 origin + 位移", items, [
        { id: "a", x: 80, y: 115 },
        { id: "b", x: 280, y: 65 },
    ]);
    eq("C3 ids 列出参与移动的卡", drag.ids().sort(), ["a", "b"]);
}

/* ══════ D clear：复位 DOM，不残留 ══════ */
{
    const drag = new TransientDrag();
    const el = fakeEl();
    drag.begin([{ id: "c1", x: 0, y: 0 }], () => el);
    drag.apply(10, 20);
    drag.clear();

    eq("D1 会话结束", drag.active, false);
    eq("D2 transform 已移除（removeProperty）", styleOf(el).transform, undefined);
    eq("D3 will-change 已移除", styleOf(el)["will-change"], undefined);
    eq("D4 清空后 commits 为空", drag.commits(), []);
}

/* ══════ E 没动过就不提交（避免"点一下"也写数据）══════ */
{
    const drag = new TransientDrag();
    drag.begin([{ id: "c1", x: 5, y: 5 }], () => fakeEl());
    eq("E1 没 apply → moved 假", drag.moved, false);
    /* apply(0,0) 也算"没动" */
    drag.apply(0, 0);
    eq("E2 apply(0,0) → moved 仍假", drag.moved, false);
}

/* ══════ F 连线分组（标的 RQ L35364-35378）══════ */
{
    const conns = [
        { id: "x", from: "a", to: "b" }, // a 在动 → 移动组
        { id: "y", from: "c", to: "b" }, // b 在动 → 移动组
        { id: "z", from: "c", to: "d" }, // 两端都不动 → 静态组
    ];
    const { staticOnes, movingOnes } = splitConnections(conns, new Set(["a", "b"]));
    eq("F1 静态组只有 z", staticOnes.map((c) => c.id), ["z"]);
    eq("F2 移动组是 x/y", movingOnes.map((c) => c.id), ["x", "y"]);
    ok("F3 两组不重叠", staticOnes.every((s) => !movingOnes.some((m) => m.id === s.id)));

    /* 空集合 → 全是静态 */
    const all = splitConnections(conns, new Set());
    eq("F4 没有卡片在动 → 全静态", all.staticOnes.length, 3);
    eq("F5 移动组为空", all.movingOnes.length, 0);
}

console.log(`\n[transient 拖动] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
