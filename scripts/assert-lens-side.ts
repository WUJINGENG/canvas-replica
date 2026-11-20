/**
 * assert-lens-side.ts —— 放大窗「方位记忆 + 自动避让」的断言（用户 2026-11-20）
 *
 * 用户痛点：「放大弹窗位置不固定，导致核对时候，挡住表格编辑」
 * 用户定：按建议来（方案 A）= 记方位不记坐标 + 默认自动避让 + 可拖动
 *
 * 核心设计：
 *   · 窗锚定**图片卡**，不跟框 → 框在图片内怎么动，窗都不动（位置固定）
 *   · 方位 = right/left/top/bottom（相对卡片），**不存绝对坐标**
 *     → 换图、缩放、滚动、平移都自动正确
 *   · 首次自动避让：按 right→left→top→bottom 挑第一个不压别的卡的
 *   · 用户拖动 → 换算回方位+偏移，全画布共享
 */

import { readFileSync } from "node:fs";
import {
    LENS_SIDE_ORDER,
    lensPosAtSide,
    pickLensSide,
    sideFromDrag,
    type RectLike,
} from "@/app/editor/business/nodes/lensGeometry";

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

const VW = 1400;
const VH = 900;
const SIZE = 260;

/* ═══ A 方位定位：窗只看卡片，不看框 ═══ */
{
    /* 用充足边距的卡片，避免视口夹取干扰方位判定（夹取另有 B 段专测）*/
    const card: RectLike = { x: 400, y: 400, w: 340, h: 240 };

    const right = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
    ok("A1 right：在卡片右侧（+14 间隙）", right.x === 400 + 340 + 14, right);

    const left = lensPosAtSide({ card, size: SIZE, side: "left", viewportW: VW, viewportH: VH });
    ok("A2 left：在卡片左侧", left.x === 400 - SIZE - 14, left);

    const top = lensPosAtSide({ card, size: SIZE, side: "top", viewportW: VW, viewportH: VH });
    ok("A3 top：在卡片上方", top.y === 400 - SIZE - 14, top);

    const bottom = lensPosAtSide({ card, size: SIZE, side: "bottom", viewportW: VW, viewportH: VH });
    ok("A4 bottom：在卡片下方（未触底时=卡底+14）", bottom.y === Math.min(400 + 240 + 14, VH - SIZE - 8), bottom);

    /* ★ 核心：窗位置**不含框的信息** —— 同一个卡片 + 同一个方位 = 同一个位置 */
    const a = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
    const b = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
    ok("A5 ★同卡片同方位 → 位置恒定（框怎么动都不影响）", a.x === b.x && a.y === b.y, { a, b });
}

/* ═══ B 视口夹取：窗不跑出屏幕 ═══ */
{
    /* 卡片贴左边 → left 方位会算出负数 → 必须夹到 8 */
    const card: RectLike = { x: 0, y: 0, w: 340, h: 240 };
    const left = lensPosAtSide({ card, size: SIZE, side: "left", viewportW: VW, viewportH: VH });
    ok("B1 贴左边时 left 方位夹到视口内", left.x === 8, left);

    const top = lensPosAtSide({ card, size: SIZE, side: "top", viewportW: VW, viewportH: VH });
    ok("B2 贴顶时 top 方位夹到视口内", top.y === 8, top);

    /* 卡片贴右边 → right 方位超界 → 夹回 */
    const rightCard: RectLike = { x: VW - 100, y: 100, w: 90, h: 100 };
    const r = lensPosAtSide({ card: rightCard, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
    ok("B3 贴右边时夹在屏幕内", r.x === VW - SIZE - 8, r);
}

/* ═══ C 自动避让：不压别的卡片 ═══ */
{
    const card: RectLike = { x: 100, y: 100, w: 340, h: 240 };

    /* 右侧有核对表挡着 → 应该翻到 left */
    const blocker: RectLike = { x: 460, y: 80, w: 500, h: 600 };  // 正好在卡片右侧
    const side = pickLensSide({ card, size: SIZE, others: [blocker], viewportW: VW, viewportH: VH });
    ok("C1 ★右侧被核对表挡住 → 自动翻到左侧", side === "left", side);

    /* 两侧都有 → 试 top */
    const blockRight: RectLike = { x: 460, y: 80, w: 500, h: 600 };
    const blockLeft: RectLike = { x: 0, y: 80, w: 90, h: 600 };
    const side2 = pickLensSide({ card, size: SIZE, others: [blockRight, blockLeft], viewportW: VW, viewportH: VH });
    ok("C2 左右都被挡 → 试上方", side2 === "top" || side2 === "bottom", side2);

    /* 没有任何阻挡 → 默认 right（贴合淘宝"窗在图片右侧"）*/
    const side3 = pickLensSide({ card, size: SIZE, others: [], viewportW: VW, viewportH: VH });
    ok("C3 无阻挡 → 默认右侧（淘宝同）", side3 === "right", side3);

    /* 四面全挡 → 仍返回一个确定方位（不崩、不随机）*/
    const all: RectLike[] = [
        { x: 460, y: 80, w: 500, h: 600 },
        { x: 0, y: 80, w: 90, h: 600 },
        { x: 100, y: 0, w: 340, h: 90 },
        { x: 100, y: 350, w: 340, h: 500 },
    ];
    const side4 = pickLensSide({ card, size: SIZE, others: all, viewportW: VW, viewportH: VH });
    ok("C4 四面全挡 → 返回确定方位（可预期）", LENS_SIDE_ORDER.includes(side4), side4);
}

/* ═══ D 拖动 → 方位换算（存方位不存坐标）═══ */
{
    const card: RectLike = { x: 100, y: 100, w: 340, h: 240 };

    /* 拖到卡片右边偏下 → side=right，offset 记 y 偏差 */
    const r = sideFromDrag({ card, pos: { x: 500, y: 180 }, size: SIZE });
    ok("D1 拖到右侧 → side=right", r.side === "right", r);
    ok("D2 offset 记的是相对卡片顶的偏移", r.offset === 80, r.offset);

    /* 拖到卡片左边 → side=left */
    const l2 = sideFromDrag({ card, pos: { x: -250, y: 150 }, size: SIZE });
    ok("D3 拖到左侧 → side=left", l2.side === "left", l2);

    /* 拖到卡片下方 → side=bottom */
    const b = sideFromDrag({ card, pos: { x: 150, y: 400 }, size: SIZE });
    ok("D4 拖到下方 → side=bottom", b.side === "bottom", b);

    /* 拖到卡片上方 → side=top */
    const t = sideFromDrag({ card, pos: { x: 150, y: -200 }, size: SIZE });
    ok("D5 拖到上方 → side=top", t.side === "top", t);

    /* ★ 拖回原位 → 与按方位算出的位置一致（幂等：不会越拖越偏）*/
    const pos0 = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
    const back = sideFromDrag({ card, pos: pos0, size: SIZE });
    const pos1 = lensPosAtSide({ card, size: SIZE, side: back.side, offset: back.offset, viewportW: VW, viewportH: VH });
    ok("D6 ★往返一致（拖到算法位置 → 再算回来位置不变）", pos1.x === pos0.x && pos1.y === pos0.y, { pos0, pos1 });
}

/* ═══ E 源码结构：不再跟框跑 ═══ */
{
    const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
    ok("E1 窗位置计算不再用框的坐标（marqueeRect.x/y）", !/r\.left \+ marqueeRect\.x/.test(img));
    ok("E2 用卡片矩形（closest [data-card-id]）", /closest\("\[data-card-id\]"\)/.test(img));
    ok("E3 用 pickLensSide 自动避让", /pickLensSide/.test(img));
    ok("E4 用 lensPosAtSide 按方位定位", /lensPosAtSide/.test(img));
    ok("E5 有 lensPref（方位偏好）", /const lensPref/.test(img));
    ok("E6 拖动能落库（updateNode 写 lensSide）", /lensSide/.test(img) && /lensOffset/.test(img));
    ok("E7 依赖不再含 marqueeRect（框动不重算）", !/\}, \[activeBox, marqueeRect/.test(img));

    const lens = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
    ok("E8 窗支持拖动（onMove）", /onMove\?:/.test(lens) && /onPointerDown/.test(lens));
    ok("E9 拖动有死区（防误拖）", /Math\.abs\(dx\) \+ Math\.abs\(dy\) < 3/.test(lens));
    ok("E10 点关闭按钮不会触发拖动", /closest\("button"\)/.test(lens));

    /* ★ 2026-11-20 第一版在这里栽了两次，断言锁死（当时整张卡渲染崩溃）*/
    ok("F1 ★用 data-card-id 找卡片（NodeCard L237 真实属性）", /data-card-id/.test(img), "写成 data-node-id = 属性不存在 → querySelector 抛错 → 整卡崩");
    ok("F2 ★不用不存在的 data-node-id", !/data-node-id/.test(img));
    ok("F3 ★不用 .node 类名（卡片根类由 node.classes 决定，不是固定 node）", !/closest\("\.node"\)/.test(img));
    ok("F4 ★布局避让有异常兜底（失败不让卡片崩）", /catch \{[\s\S]{0,120}side = "right"/.test(img));
    ok("F5 otherCards 内部有 try/catch 兜底", (() => { const m = img.match(/const otherCards = useCallback[\s\S]*?\}, \[doc, node\.id\]\);/); return !!m && /try \{/.test(m[0]) && /catch/.test(m[0]); })());
    ok("F6 用 instanceof 判元素（不是直接当 HTMLElement 用）", /instanceof HTMLElement/.test(img));
}

/* ═══ G 点击钉住框（用户 2026-11-20：甲 + A + 换图不定住）═══ */
{
    const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));

    ok("G1 有 pinnedAt 状态（钉住位置）", /const \[pinnedAt, setPinnedAt\]/.test(img));
    ok("G2 ★钉住是框的最高优先级（在 hoverAt 之前判）", (() => {
        const m = img.match(/const marqueeRect = useMemo[\s\S]*?\}, \[[^\]]*\]\);/);
        if (!m) return false;
        const iPin = m[0].indexOf("pinnedAt &&");
        const iHover = m[0].indexOf("hoverAt &&");
        return iPin >= 0 && iHover > iPin;
    })(), "钉住必须在悬停之前，否则鼠标一动就被覆盖");
    ok("G3 ★钉住时不再写 hoverAt（甲：框完全不动）", /if \(pinnedAt\) return;/.test(img));
    ok("G4 ★点击切换钉住/解除（A：再点一下）", /if \(pinnedAt\) \{[\s\S]{0,200}setPinnedAt\(null\)/.test(img));
    ok("G5 解除时无缝跟上鼠标（用 lastHoverRef）", /lastHoverRef\.current/.test(img));
    ok("G6 ★换图/换行清钉住（③：不要定住）", /setPinnedAt\(null\);\s*\n\s*lastHoverRef\.current = null;/.test(img));
    ok("G7 点在框/按钮上不算点图片", /closest\("\.image-highlight-box, button"\)/.test(img));
    ok("G8 ★图片区有 data-no-card-drag（否则 onClick 永远不触发）", /data-no-card-drag="1"[\s\S]{0,400}onClick=\{onWrapClick\}/.test(img));
    ok("G9 钉住位置夹在图片显示区内（不会跑出图）", /clampCenter/.test(img));
}

console.log(`[放大窗方位] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
