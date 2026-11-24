/**
 * assert-product-cover.ts —— 产品主图去留白规则断言（view/productCoverTrim.ts）
 *   A 透明底：包围盒 = 不透明主体（+1.5% 外扩）
 *   B 白底：泛洪抠底 → 包围盒正确、背景 alpha=0、主体 alpha 不动
 *   C 照片底（四角不一致）→ 不裁（null）
 *   D 主体与底色同色但不连通边框 → 不被抠掉（内部白色保留）
 *   E 几乎全空 → 不裁
 */
import { analyzeCover, clearCoverBackground } from "@/app/editor/view/productCoverTrim";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};

function img(w: number, h: number, bg: [number, number, number, number]) {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let p = 0; p < w * h; p++) d.set(bg, p * 4);
    const rect = (x0: number, y0: number, x1: number, y1: number, c: [number, number, number, number]) => {
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set(c, (y * w + x) * 4);
    };
    return { d, rect };
}
const px = (d: Uint8ClampedArray, w: number, x: number, y: number) => Array.from(d.slice((y * w + x) * 4, (y * w + x) * 4 + 4));

/* A 透明底 */
{
    const { d, rect } = img(200, 100, [0, 0, 0, 0]);
    rect(50, 20, 150, 80, [120, 80, 40, 255]);
    const a = analyzeCover(d, 200, 100);
    ok("A1 透明底识别为 alpha", a?.mode === "alpha", a?.mode);
    ok("A2 包围盒 = 主体 + 3px 外扩", !!a && a.box.x === 47 && a.box.y === 17 && a.box.w === 106 && a.box.h === 66, a?.box);
}
/* B 白底 */
{
    const { d, rect } = img(200, 100, [250, 250, 250, 255]);
    rect(60, 30, 140, 70, [90, 60, 30, 255]);
    const a = analyzeCover(d, 200, 100);
    ok("B1 白底识别为 color", a?.mode === "color", a?.mode);
    ok("B2 包围盒贴主体", !!a && a.box.x === 57 && a.box.y === 27 && a.box.w === 86 && a.box.h === 46, a?.box);
    clearCoverBackground(d, 200, 100, a!);
    ok("B3 背景抠成透明", px(d, 200, 5, 5)[3] === 0);
    ok("B4 主体内部不动", px(d, 200, 100, 50)[3] === 255);
}
/* C 照片底：四角不一致 */
{
    const { d, rect } = img(100, 100, [250, 250, 250, 255]);
    rect(0, 0, 10, 10, [10, 120, 200, 255]);
    ok("C1 四角不一致不裁", analyzeCover(d, 100, 100) === null);
}
/* D 主体里的白色（被深色包住，不连通边框）保留 */
{
    const { d, rect } = img(100, 100, [255, 255, 255, 255]);
    rect(20, 20, 80, 80, [30, 30, 30, 255]);
    rect(40, 40, 60, 60, [255, 255, 255, 255]);
    const a = analyzeCover(d, 100, 100)!;
    clearCoverBackground(d, 100, 100, a);
    ok("D1 内部白色不被抠", px(d, 100, 50, 50)[3] === 255);
}
/* E 几乎全空 */
{
    const { d, rect } = img(100, 100, [255, 255, 255, 255]);
    rect(50, 50, 52, 52, [0, 0, 0, 255]);
    ok("E1 主体太小不裁", analyzeCover(d, 100, 100) === null);
}

console.log(`[产品主图去留白] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
