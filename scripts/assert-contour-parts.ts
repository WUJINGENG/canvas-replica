/**
 * assert-contour-parts.ts —— 轮廓 → 排样零件（照源项目 wood-layout/contourParts.js）
 *
 * 这条链以前是断的（queries.ts 只记 sawContour = true），于是轮廓的零件永远缺几何。
 * 这个脚本锁三步换算，任何一步错都会让"轮廓排出来形状不对"：
 *   A 贝塞尔离散：曲线段要采样成折线（只取锚点 = 弧线全变直线）
 *   B y 翻转：图片坐标(y 向下) → 数学坐标(y 向上)
 *   C 像素→mm：按 physicalWidth 缩放
 *   D 归一化 + 外接框 + 面积
 *   E 边界：隐藏的/点数不足的/没标定的
 */
import { flattenContour, contourToPart, contoursToParts } from "@/app/editor/business/layout/contourParts";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) { pass += 1; return; }
    fail += 1;
    console.log(`  ✗ ${n}${extra === undefined ? "" : "  " + JSON.stringify(extra)}`);
};
const eq = (n: string, a: unknown, b: unknown) =>
    ok(`${n}（期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}）`, JSON.stringify(a) === JSON.stringify(b));
const near = (n: string, a: number, b: number, tol = 1e-6) =>
    ok(`${n}（期望 ${b}，实际 ${a}）`, Math.abs(a - b) <= tol, { actual: a, expect: b });

/** 直线矩形（无手柄）—— 4 个锚点 */
const rect = (x: number, y: number, w: number, h: number) => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
];

/* ══════ A 贝塞尔离散 ══════ */
{
    eq("A1 矩形（全直线段）→ 4 个点（不加采样点）", flattenContour(rect(0, 0, 10, 10)).length, 4);

    /* 一个带手柄的段 → 要插点 */
    const curve = [
        { x: 0, y: 0, handleOut: { x: 5, y: 0 } },
        { x: 10, y: 10, handleIn: { x: -5, y: 0 } },
        { x: 20, y: 0 },
    ];
    const flat = flattenContour(curve);
    ok("A2 曲线段会插采样点", flat.length > 3, flat.length);
    /* CURVE_STEPS=4 → 每段插 3 个 */
    eq("A3 一段曲线插 3 点（CURVE_STEPS=4）", flat.length, 3 + 3 + 0);

    /* 点数不足 → 空 */
    eq("A4 少于 3 个锚点 → 空", flattenContour([{ x: 0, y: 0 }, { x: 1, y: 1 }]), []);
    eq("A5 空/undefined → 空", flattenContour(undefined), []);
}

/* ══════ B y 翻转 ══════ */
{
    /*
     * 图片坐标里 y 越大越靠下。翻转后 y 向上：
     * 原始 (0,0) 是左上角 → 翻转后 y=0；(0,10) 是左下 → 翻转后 y=-10
     * 归一化到 (0,0) 后：原来的"上方"点 y 大，原来的"下方"点 y 小。
     */
    const part = contourToPart({ id: "c1", points: rect(0, 0, 100, 50), physicalWidth: 100 });
    ok("B1 能转出零件", !!part);
    if (part) {
        near("B2 宽 = 物理宽 100mm", part.wMm, 100);
        near("B3 高按比例 = 50mm（100×50 的矩形）", part.hMm, 50);
        /* y 翻转检查：外接框原点被归一化到 (0,0)，取最小 y 的点 */
        const minY = Math.min(...part.points.map((p) => p[1]));
        near("B4 归一化后最小 y = 0", minY, 0);
        const maxY = Math.max(...part.points.map((p) => p[1]));
        near("B5 最大 y = 高", maxY, 50);
    }
}

/* ══════ C 像素→mm 缩放 ══════ */
{
    /* 1000 像素宽 → 物理 500mm：缩放系数 0.5 */
    const part = contourToPart({ id: "c2", points: rect(0, 0, 1000, 400), physicalWidth: 500 });
    ok("C1 能转出", !!part);
    if (part) {
        near("C2 宽缩到 500mm", part.wMm, 500);
        near("C3 高按同比例缩（400→200）", part.hMm, 200);
        near("C4 面积 = 0.1 m²", part.areaM2, (500 * 200) / 1e6);
    }

    /* 不同标定 → 不同尺寸（证明 physicalWidth 真的在起作用）*/
    const a = contourToPart({ id: "x", points: rect(0, 0, 1000, 400), physicalWidth: 500 });
    const b = contourToPart({ id: "x", points: rect(0, 0, 1000, 400), physicalWidth: 1000 });
    ok("C5 标定不同 → 尺寸不同", a && b && Math.abs(a.wMm - b.wMm) > 1);
    if (a && b) near("C6 标定翻倍 → 宽翻倍", b.wMm, a.wMm * 2);
}

/* ══════ D 归一化 + 字段 ══════ */
{
    /* 轮廓画在图片任意位置 → 归一化后左上角必是 (0,0) */
    const part = contourToPart({
        id: "c3",
        label: "沙发弧面",
        points: rect(300, 700, 200, 100),
        physicalWidth: 200,
        copyCount: 3,
        partName: "座架侧板",
        partCategory: "海绵",
        sizeText: "200*100*50",
    });
    ok("D1 能转出", !!part);
    if (part) {
        eq("D2 零件名优先取 partName", part.pieceName, "座架侧板");
        eq("D3 件数取 copyCount", part.qty, 3);
        eq("D4 尺寸文案保留", part.sizeCm, "200*100*50");
        eq("D5 材质", part.material, "海绵");
        const minX = Math.min(...part.points.map((p) => p[0]));
        const minY = Math.min(...part.points.map((p) => p[1]));
        near("D6 归一化到 minX=0", minX, 0);
        near("D7 归一化到 minY=0", minY, 0);
        near("D8 宽 = physicalWidth", part.wMm, 200);
    }

    /* 没有 partName 时退 label；都没有 → 空串（调用方据此跳过）*/
    const noName = contourToPart({ id: "c4", points: rect(0, 0, 10, 10), physicalWidth: 10 });
    eq("D9 无 partName 无 label → 空名", noName?.pieceName, "");
    const onlyLabel = contourToPart({ id: "c5", label: "弧面", points: rect(0, 0, 10, 10), physicalWidth: 10 });
    eq("D10 退到 label", onlyLabel?.pieceName, "弧面");
}

/* ══════ E 边界 ══════ */
{
    /* 隐藏的不参与排样（源项目 :118 同口径）*/
    eq("E1 隐藏轮廓 → null", contourToPart({ id: "h", points: rect(0, 0, 10, 10), visible: false }), null);
    eq("E2 批量里跳过隐藏", contoursToParts([
        { id: "a", points: rect(0, 0, 10, 10), physicalWidth: 10, partName: "A" },
        { id: "b", points: rect(0, 0, 10, 10), visible: false, partName: "B" },
    ]).length, 1);

    /* 点数不足 → null */
    eq("E3 点数不足 → null", contourToPart({ id: "few", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), null);

    /* 没标定（physicalWidth=0）→ 不缩放（源项目行为），但仍是可排的
       ⚠ 这时点串是像素、没有物理意义 —— 调用方要能感知（这里只验证行为一致）*/
    const noScale = contourToPart({ id: "ns", points: rect(0, 0, 100, 100), physicalWidth: 0 });
    ok("E4 无标定仍产出（不缩放）", !!noScale);
    if (noScale) near("E5 无标定时尺寸 = 像素数", noScale.wMm, 100);

    /* 零面积 → null */
    eq("E6 退化轮廓（一条线）→ null", contourToPart({ id: "z", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }], physicalWidth: 10 }), null);

    eq("E7 null → null", contourToPart(null), null);
    eq("E8 空数组 → 空结果", contoursToParts([]), []);
}

console.log(`\n[轮廓转零件] 通过 ${pass} 条` + (fail ? `，失败 ${fail} 条` : "，全部通过 ✅"));
if (fail) process.exit(1);
