/**
 * 断言：live 帧重叠区域计算（overlaps.ts）
 * 依据：geometry/live.ts:8-20（包围盒预筛 + polygonClipping.intersection）
 *      validate.ts:transform（[x·c − y·s + xMm, x·s + y·c + yMm]）
 */
import { computeOverlaps, toWorldRing } from "../src/app/editor/business/layout/overlaps";
import type { Ring } from "../src/app/editor/business/layout/overlaps";

let pass = 0;
const failures: string[] = [];
function eq(name: string, actual: unknown, expected: unknown, evidence: string): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a === b) pass += 1;
    else failures.push(`${name}\n    实际=${a}\n    期望=${b}\n    依据=${evidence}`);
}
function near(name: string, actual: number, expected: number, eps: number, evidence: string): void {
    if (Math.abs(actual - expected) <= eps) pass += 1;
    else failures.push(`${name}\n    实际=${actual}\n    期望≈${expected}±${eps}\n    依据=${evidence}`);
}

/** 环面积（鞋带/2，取正）*/
function ringArea(ring: Ring): number {
    let sum = 0;
    for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum / 2);
}
const square = (x: number, y: number, w: number, h: number): Ring => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
];

/* ══════════════ ① 两个正放方块：部分重叠 ══════════════ */
{
    const a = square(0, 0, 100, 100);
    const b = square(50, 50, 100, 100);
    const r = computeOverlaps([
        { key: "A:0", outer: a },
        { key: "B:0", outer: b },
    ]);
    eq("重叠区域个数", r.overlaps.length, 1, "live.ts 两两求交");
    eq("求交失败条数", r.errors.length, 0, "正常几何不该失败");
    /* 交集 = 50×50 = 2500 */
    const area = r.overlaps[0].reduce((n, ring) => n + ringArea(ring), 0);
    near("重叠面积 = 50×50", area, 2500, 1e-6, "polygonClipping.intersection");
}

/* ══════════════ ② 不相交 → 空 ══════════════ */
{
    const r = computeOverlaps([
        { key: "A:0", outer: square(0, 0, 100, 100) },
        { key: "B:0", outer: square(500, 500, 100, 100) },
    ]);
    eq("分离时重叠数", r.overlaps.length, 0, "包围盒预筛 + 求交为空");
    eq("分离时无错误", r.errors.length, 0, "同上");
}

/* ══════════════ ③ 完全包含 → 面积 = 内件 ══════════════ */
{
    const r = computeOverlaps([
        { key: "BIG:0", outer: square(0, 0, 1000, 1000) },
        { key: "S:0", outer: square(100, 100, 200, 200) },
    ]);
    eq("包含时 1 个区域", r.overlaps.length, 1, "交集=小方块本身");
    const area = r.overlaps[0].reduce((n, ring) => n + ringArea(ring), 0);
    near("包含面积 = 200×200", area, 40000, 1e-6, "同上");
}

/* ══════════════ ④ 三件互相压 → 3 对 ══════════════ */
{
    const r = computeOverlaps([
        { key: "A:0", outer: square(0, 0, 100, 100) },
        { key: "B:0", outer: square(10, 10, 100, 100) },
        { key: "C:0", outer: square(20, 20, 100, 100) },
    ]);
    /* 源项目是 j<i 两两配对：C(3) 对 → 3 个区域 */
    eq("三件两两配对数", r.overlaps.length, 3, "live.ts:10 for(i) for(j<i)");
}

/* ══════════════ ⑤ 世界坐标变换（照 validate.ts:transform）══════════════ */
{
    /* 局部 100×100 方块，转 90° 后平移到 (500, 300) */
    const w = toWorldRing(square(0, 0, 100, 100), 500, 300, 90);
    const xs = w.map((p) => p[0]);
    const ys = w.map((p) => p[1]);
    /* 90°：x' = -y + 500，y' = x + 300 → x ∈ [400,500]，y ∈ [300,400] */
    eq("转 90° 后 x 范围", [Math.min(...xs), Math.max(...xs)], [400, 500], "validate.ts:transform");
    eq("转 90° 后 y 范围", [Math.min(...ys), Math.max(...ys)], [300, 400], "同上");

    /* 0° 时只平移 */
    const w0 = toWorldRing(square(10, 20, 30, 40), 1000, 2000, 0);
    eq("0° 平移后首点", w0[0], [1010, 2020], "x*c−y*s+xMm / x*s+y*c+yMm，c=1,s=0");
}

/* ══════════════ ⑥ 退化输入不崩 ══════════════ */
{
    const r = computeOverlaps([
        { key: "BAD:0", outer: [[0, 0], [1, 1]] as Ring },
        { key: "OK:0", outer: square(0, 0, 10, 10) },
    ]);
    eq("点数不足 3 的被跳过", r.overlaps.length, 0, "overlaps.ts 过滤 outer.length<3");
    eq("跳过时不报错", r.errors.length, 0, "同上");
}

/* ══════════════ ⑦ 自相交畸形几何 → 记错误不崩 ══════════════ */
{
    /* 蝴蝶结（自相交）与正常方块求交：polygon-clipping 可能抛错 → 必须进 errors 而不是崩 */
    const bowtie: Ring = [
        [0, 0],
        [100, 100],
        [100, 0],
        [0, 100],
    ];
    let r;
    try {
        r = computeOverlaps([
            { key: "BOW:0", outer: bowtie },
            { key: "SQ:0", outer: square(20, 20, 60, 60) },
        ]);
        pass += 1;
    } catch {
        failures.push("畸形几何不应让整帧崩掉\n    依据=live.ts:14-17 try/catch 记 errors");
    }
    if (r) {
        eq("畸形输入仍返回结构", typeof r.overlaps.length, "number", "同上");
        eq("错误条数不超上限 20", r.errors.length <= 20, true, "live.ts:16 retain the first 20");
    }
}

if (failures.length) {
    console.error(`失败 ${failures.length} 条：\n`);
    for (const f of failures) console.error(`  ✗ ${f}\n`);
    process.exit(1);
}
console.log(`[重叠红区] 通过 ${pass} 条`);
console.log("[重叠红区] 全部通过 ✅");
