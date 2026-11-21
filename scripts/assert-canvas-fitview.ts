/**
 * assert-canvas-fitview.ts —— 画布级整理的「视口适配」验收（2026-11-22）
 *
 * ══════ 来源 ══════
 * 用户观察：「小云雀点击整理会把卡片拉到跟前并且会有放大效果」
 *
 * 查证（`_xiaoyunque/all/302758.a7a34d6c3d.js` @11359363）：
 *   整理命令只改坐标，视口来自紧接着的 `camera.fitView`：
 *     padding: 0.18 / duration: 220 / maxZoom: k9
 *   常量（模块 732795）：k9 = i(1) = 1.4；而 `l(e) = round(e/1.4*100)+"%"` → 1.4 = UI 的 100%
 *   我们 scale 1 = 100% → maxZoom 1.4 换算成 maxScale 1.0
 *
 * 算法（`eH`）：
 *   scale = min(可用宽/(内容宽×(1+pad.l+pad.r)), 可用高/(内容高×(1+pad.t+pad.b)))
 *   scale = clamp(scale, min, max)
 *   cx = 内容中心X + (pad.r-pad.l)×内容宽/2 ; cy 同理
 *   x = pad.l + 可用宽/2 - cx×scale ; y 同理
 */
import { readFileSync } from "node:fs";
import { fitViewportOf, normalizePadding, contentBoundsOf } from "@/app/editor/business/viewportFit";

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

/* ══════════════ A padding 归一化（eV）══════════════ */
{
    const a = normalizePadding(0.18);
    ok("A1 number → 四边同值", a.top === 0.18 && a.right === 0.18 && a.bottom === 0.18 && a.left === 0.18);
    const b = normalizePadding(-5);
    ok("A2 负数钳到 0（照抄 Math.max(0, …)）", b.top === 0 && b.left === 0);
    const c = normalizePadding({ top: 0.14, right: 0.18, bottom: 0.4, left: 0.18 });
    ok("A3 四边对象原样保留（小云雀 jC 就是非对称的）", c.top === 0.14 && c.bottom === 0.4);
    const d = normalizePadding(undefined);
    ok("A4 缺省 = 四边 0", d.top === 0 && d.bottom === 0 && d.left === 0 && d.right === 0);
}

/* ══════════════ B 内容包围盒（合并 + 非法值）══════════════ */
{
    const b = contentBoundsOf([
        { x: 0, y: 0, w: 100, h: 50 },
        { x: 200, y: 300, w: 100, h: 50 },
    ]);
    ok("B1 合并多矩形", b?.minX === 0 && b?.minY === 0 && b?.maxX === 300 && b?.maxY === 350);
    ok("B2 空数组 → undefined", contentBoundsOf([]) === undefined);
    ok("B3 含 NaN → undefined（照抄 every(Number.isFinite)）", contentBoundsOf([{ x: NaN, y: 0, w: 1, h: 1 }]) === undefined);
    ok("B4 含 Infinity → undefined", contentBoundsOf([{ x: 0, y: 0, w: Infinity, h: 1 }]) === undefined);
}

/* ══════════════ C 与既有 zoomToCard 公式一致（padding = 0）══════════════ */
{
    const W = 1200;
    const H = 800;
    const rect = { x: 100, y: 100, w: 400, h: 300 };
    const r = fitViewportOf({ width: W, height: H, rects: [rect] });
    /* EditorStage.zoomToCard 的公式：x = 容器宽/2 - 中心X×scale */
    const scale = Math.min(W / rect.w, H / rect.h);
    const ex = W / 2 - (rect.x + rect.w / 2) * scale;
    const ey = H / 2 - (rect.y + rect.h / 2) * scale;
    ok(
        "C1 padding=0 时与 zoomToCard 公式完全一致",
        !!r && Math.abs(r.x - ex) < 1e-6 && Math.abs(r.y - ey) < 1e-6 && Math.abs(r.scale - scale) < 1e-9,
    );
}

/* ══════════════ D padding 0.18 → 内容占 73.5% ══════════════ */
{
    const W = 1200;
    const H = 900;
    const rect = { x: 0, y: 0, w: 680, h: 500 };
    const r = fitViewportOf({ width: W, height: H, rects: [rect], padding: 0.18 });
    const expected = Math.min(W / (680 * 1.36), H / (500 * 1.36));
    ok("D1 scale = min(可用宽/(内容宽×1.36), …)", !!r && Math.abs(r.scale - expected) < 1e-9);
    ok("D2 内容占视口约 73.5%（1/1.36）", !!r && Math.abs((680 * r.scale) / W - 1 / 1.36) < 1e-6);
}

/* ══════════════ E maxScale 钳制（小云雀 maxZoom 1.4 → 我们 1.0）══════════════ */
{
    const r = fitViewportOf({ width: 4000, height: 3000, rects: [{ x: 0, y: 0, w: 100, h: 100 }], padding: 0.18, maxScale: 1.0 });
    ok("E1 极小内容也不超过 maxScale 1.0", !!r && r.scale <= 1.0 + 1e-9);
    const r2 = fitViewportOf({ width: 4000, height: 3000, rects: [{ x: 0, y: 0, w: 100, h: 100 }], minScale: 0.3 });
    ok("E2 minScale 生效", !!r2 && r2.scale >= 0.3 - 1e-9);
}

/* ══════════════ F 多节点全部装进视口 ══════════════ */
{
    const W = 1000;
    const H = 700;
    const rects = [
        { x: 0, y: 0, w: 300, h: 200 },
        { x: 800, y: 600, w: 300, h: 200 },
        { x: 400, y: 300, w: 300, h: 200 },
    ];
    const r = fitViewportOf({ width: W, height: H, rects, padding: 0.18 });
    const inView =
        !!r &&
        rects.every((rc) => {
            const sx = rc.x * r.scale + r.x;
            const sy = rc.y * r.scale + r.y;
            const ex = (rc.x + rc.w) * r.scale + r.x;
            const ey = (rc.y + rc.h) * r.scale + r.y;
            return sx >= -0.5 && sy >= -0.5 && ex <= W + 0.5 && ey <= H + 0.5;
        });
    ok("F1 所有内容都落在视口内", inView);
}

/* ══════════════ G 边界：不该算的情况返回 undefined ══════════════ */
{
    ok("G1 空内容 → undefined", fitViewportOf({ width: 100, height: 100, rects: [] }) === undefined);
    ok("G2 容器宽 0 → undefined", fitViewportOf({ width: 0, height: 100, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }) === undefined);
    ok("G3 容器高 0 → undefined", fitViewportOf({ width: 100, height: 0, rects: [{ x: 0, y: 0, w: 1, h: 1 }] }) === undefined);
    ok(
        "G4 viewportPadding 吃满容器 → undefined（不会算出负可用区）",
        fitViewportOf({ width: 100, height: 100, rects: [{ x: 0, y: 0, w: 1, h: 1 }], viewportPadding: { left: 60, right: 60 } }) ===
            undefined,
    );
}

/* ══════════════ H 接到 runOrganize 上（源码断言）══════════════ */
{
    const stage = read("src/app/editor/EditorStage.tsx");
    const i = stage.indexOf("const runOrganize = ");
    const seg = stage.slice(i, i + 9000);
    ok("H1 ★整理后调 fitViewToCards（等价小云雀的 camera.fitView）", /fitViewToCards\(nodes\.filter\(\(n\) => !n\.groupId\)/.test(seg));
    ok("H2 目标 = 所有顶层节点（不是本次作用域，照抄源码）", /!n\.groupId\)\.map\(\(n\) => n\.id\)/.test(seg));
    ok("H3 padding 默认 0.18（照抄）", /padding: opts\?\.padding \?\? 0\.18/.test(stage));
    ok("H4 maxScale 默认 1.0（= 小云雀 maxZoom 1.4 换算）", /maxScale: opts\?\.maxScale \?\? 1\.0/.test(stage));
    ok("H5 视口值走 fitViewportOf（纯函数，唯一实现）", /const target = fitViewportOf\(\{/.test(stage) && /setViewport\(target\)/.test(stage));
}

console.log(`\n[画布整理 · 视口适配] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
process.exit(fail ? 1 : 0);
