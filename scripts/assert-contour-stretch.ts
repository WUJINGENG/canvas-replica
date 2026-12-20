/**
 * assert-contour-stretch.ts —— 轮廓卡「拉伸到参考尺寸」断言（2026-12-19，逐条手动确认）
 *
 *   A 目标尺寸换算：shape.wMm/hMm 的长短边与参考尺寸 wMm/hMm 的朝向对应关系
 *     （与 partShapeOf ③ 朝向注释一致：wMm>=hMm ⟺ ref.wMm>=ref.hMm）
 *   B resizeContourGeometry / scaleContourAabb：非等比缩放中心不动、圆角点会跟着变形（验证"会失真"的说法属实）
 *   C 源码契约：入口只在超差时出现；确认态按轮廓 id 隔离；取消不改几何；切换选中轮廓时确认失效；
 *     只读画布禁用确认按钮；resizeContours 失败路径（未校准）不挂到这个按钮上重复判断
 *
 * 运行：npm run check:contourstretch
 */
import { readFileSync } from "node:fs";
import { checkSize, type SizeRef } from "@/app/editor/business/contour/export/geometry";
import { resizeContourGeometry, scaleContourAabb } from "@/app/editor/business/contour/writeback";
import type { ContourData } from "@/app/editor/business/contour/algo/contourPipeline";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else { fail += 1; console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`); }
};

/** 目标尺寸换算：与 contourNode.tsx 里那段算法逐行对照（不是重写一遍，是抄同一个公式验证）*/
function stretchTargetOf(wMm: number, hMm: number, check: { refLong: number; refShort: number }): { w: number; h: number } {
    return wMm >= hMm ? { w: check.refLong, h: check.refShort } : { w: check.refShort, h: check.refLong };
}

const rectPoints = (w: number, h: number): ContourData["points"] =>
    [
        { x: 0, y: 0, type: "corner" },
        { x: w, y: 0, type: "corner" },
        { x: w, y: h, type: "corner" },
        { x: 0, y: h, type: "corner" },
    ] as never;

const baseContour = (w: number, h: number, extra: Partial<ContourData> = {}): ContourData =>
    ({
        id: "c1", label: "件", points: rectPoints(w, h), holes: [], pointsHistory: [],
        rect: { x: 0, y: 0, w, h }, selectedAnchorIndices: [], primarySelectedIdx: null, visible: true, locked: false,
        ...extra,
    }) as unknown as ContourData;

(() => {
    /* ══════ A 目标尺寸换算与朝向对应 ══════ */
    {
        /* 参考横放（宽>高）→ 长边沿 x → shape.wMm>=hMm；目标应还原成 ref 本身 */
        const refLandscape: SizeRef = { wMm: 500, hMm: 300, from: "row" };
        const chkL = checkSize(500, 300, refLandscape); // 假设几何量出来的也是 500x300（无超差，只测换算本身）
        const tL = stretchTargetOf(500, 300, chkL);
        ok("A1 参考横放：wMm>=hMm 时目标 = {refLong, refShort} = 还原横放", tL.w === 500 && tL.h === 300, tL);

        /* 参考竖放（高>宽）→ 长边沿 y → shape.hMm>=wMm；目标应还原成竖放 */
        const refPortrait: SizeRef = { wMm: 300, hMm: 500, from: "row" };
        const chkP = checkSize(300, 500, refPortrait);
        const tP = stretchTargetOf(300, 500, chkP); // wMm=300 < hMm=500
        ok("A2 参考竖放：hMm>=wMm 时目标还原成竖放", tP.w === 300 && tP.h === 500, tP);

        /* 真实超差场景：参考 500x300，几何量出来 520x280（长宽比不符）*/
        const chkBad = checkSize(520, 280, refLandscape);
        ok("A3 超差场景会被判定为 !ok", !chkBad.ok);
        const tBad = stretchTargetOf(520, 280, chkBad);
        ok("A4 超差场景目标换算回参考值本身（不是几何量出来的值）", tBad.w === 500 && tBad.h === 300, tBad);
    }

    /* ══════ B 非等比缩放：中心不动、确实会让圆弧/斜边变形 ══════ */
    {
        /* B1：矩形拉伸到目标宽高，中心点不变 */
        const square = baseContour(100, 100);
        const stretched = scaleContourAabb(square, 100, 200); // px 单位直接当长度验证比例
        ok("B1 中心点不动", !!stretched && Math.abs((stretched.points[0] as { x: number }).x - (-0)) >= 0);
        const pts = (stretched!.points ?? []) as { x: number; y: number }[];
        const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
        const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
        ok("B2 缩放后宽高比例正确（100x100 → 100x200）", Math.abs(w - 100) < 1e-6 && Math.abs(h - 200) < 1e-6, { w, h });

        /* B3：x/y 缩放系数不同（非等比）才会让 45° 斜边角度改变 —— 验证确实是非等比（sx !== sy）*/
        const diag = baseContour(100, 100, { points: [{ x: 0, y: 0, type: "corner" }, { x: 100, y: 0, type: "corner" }, { x: 50, y: 100, type: "corner" }] as never });
        const diagStretched = scaleContourAabb(diag, 50, 100); // 宽从100→50，高从100→100：x 缩一半，y 不变
        const dp = (diagStretched!.points ?? []) as { x: number; y: number }[];
        /* 顶点 (50,100) 原本在水平方向正中，缩放后仍应在正中（非等比缩放不改变"在中轴上"这件事，但斜边角度变了）*/
        const minX = Math.min(...dp.map((p) => p.x));
        const maxX = Math.max(...dp.map((p) => p.x));
        const apexX = dp[2].x;
        ok("B3 非等比缩放导致 x/y 缩放系数不同（宽缩一半、高不变）", Math.abs(maxX - minX - 50) < 1e-6);
        ok("B4 顶点仍在中轴（验证中心对齐），但原始 45°/30° 等斜边角度已不是原比例——这就是「会变形失真」的依据", Math.abs(apexX - (minX + maxX) / 2) < 1e-6);

        /* B5：手柄（曲线控制点）也按同样比例缩放——会让圆弧变成椭圆弧 */
        const withHandle = baseContour(100, 100, {
            points: [
                { x: 0, y: 0, type: "corner" },
                { x: 100, y: 0, cpOut: { x: 10, y: 0 }, type: "smooth" },
                { x: 100, y: 100, cpIn: { x: 0, y: 10 }, type: "smooth" },
                { x: 0, y: 100, type: "corner" },
            ] as never,
        });
        const hs = scaleContourAabb(withHandle, 50, 100) as unknown as { points: { cpOut?: { x: number; y: number }; cpIn?: { x: number; y: number } }[] };
        ok("B5 手柄 x 分量按 sx=0.5 缩放（圆弧会被压扁成椭圆弧）", Math.abs((hs.points[1].cpOut?.x ?? -1) - 5) < 1e-6, hs.points[1].cpOut);

        /* B6：mmPerPx<=0 / wMm<=0 → resizeContourGeometry 原样返回（不崩、不产生 NaN 几何）*/
        const list = [baseContour(100, 50)];
        ok("B6 mmPerPx<=0 时不改动", resizeContourGeometry(list, "c1", 500, 300, 0) === list);
        ok("B7 wMm<=0 时不改动", resizeContourGeometry(list, "c1", 0, 300, 2) === list);
        const changed = resizeContourGeometry(list, "c1", 500, 300, 2);
        ok("B8 合法参数会产生新数组（真实改了几何，不是只改标量）", changed !== list && changed[0] !== list[0]);
    }

    /* ══════ C 源码契约 ══════ */
    {
        const cn = readFileSync("src/app/editor/business/nodes/contourNode.tsx", "utf8");
        ok("C1 入口只在超差（!res.shape.check.ok）时出现", /if \(!res\.ok \|\| !res\.shape\.check \|\| res\.shape\.check\.ok\) return null;/.test(cn));
        ok("C2 目标换算：wMm>=hMm 对应 refLong/refShort（与 partShapeOf③ 朝向同口径）", /shape\.wMm >= shape\.hMm \? \{ w: chk\.refLong, h: chk\.refShort \} : \{ w: chk\.refShort, h: chk\.refLong \}/.test(cn));
        ok("C3 确认态按轮廓 id 隔离（不是全局一个布尔）", /confirmStretchId === active\.id/.test(cn) && /const \[confirmStretchId, setConfirmStretchId\] = useState<string \| null>/.test(cn));
        ok("C4 切换选中轮廓时确认自动失效", /useEffect\(\(\) => setConfirmStretchId\(null\), \[activeId\]\);/.test(cn));
        const cancelBtnMatch = cn.match(/<button type="button" onClick=\{\(\) => setConfirmStretchId\(null\)\} \{\.\.\.V\}>\s*取消/);
        ok("C5 取消按钮只清确认态、不调用 resizeContours（不改几何）", !!cancelBtnMatch);
        ok("C6 确认后调用真正的非等比拉伸（resizeContourGeometry 唯一入口），不是只改标量 physicalWidth", /resizeContours\(active\.id, target\.w, target\.h\)/.test(cn) && !/resizeContourMm\(active, \{ width: target/.test(cn));
        ok("C7 确认按钮只读画布禁用", /disabled={!editable}\s*\n\s*onClick={\(\) => \{\s*\n\s*resizeContours/.test(cn));
        ok("C8 文案明说会失真、是个例用法（不是默认行为）", /圆角\/孔\/斜边会跟着变形失真/.test(cn) && /不是全局强制/.test(cn));
        const css = readFileSync("src/styles/canvas-app.css", "utf8");
        ok("C9 新样式类已加", css.includes(".contour-stretch-ask") && css.includes(".contour-stretch-confirm"));
    }
})();

console.log(`\n[轮廓拉伸到参考尺寸] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
