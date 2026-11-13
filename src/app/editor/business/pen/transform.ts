/**
 * transform.ts —— 局部 ↔ 世界坐标变换（层 L2）
 *
 * ⚠ 纯函数层：不许 import React / 不许碰 DOM。
 *
 * 来源：board.js
 *   SU   绕点旋转             L93481
 *   ZS   缩放比               L93494
 *   F0   局部 → 世界          L93498
 *   fx   世界 → 局部（F0 逆） L93520
 *   X0t  包围盒重算           L93542
 *   CL   四角世界包围盒       L93571
 *
 * ★为什么需要这一层（乙方案的前提）：
 *   研森的锚点存**图层局部坐标**，图层另有 x/y/width/height/rotation/flipX/flipY。
 *   只有经过这套变换才能得到画布真实位置；反过来改锚点也要换算回局部。
 *
 * ★顺序很重要（这是互逆成立的唯一写法，照源码）：
 *   F0：缩放 → 翻转 → 旋转 → 平移
 *   fx：平移 → 旋转(取负) → 翻转 → 缩放
 *   若两边顺序写成一样，翻转+旋转同时存在时就会算错（有断言覆盖）。
 */

import type { Vec2 } from "./geometry";

/** 参与变换的最小图层描述（只取需要的字段，不依赖任何项目类型）*/
export type TransformBox = {
    x: number;
    y: number;
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
    rotation?: number;
    flipX?: boolean;
    flipY?: boolean;
};

/** 包围盒（世界坐标）*/
export type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** 旋转的零判定（源码 L93482 `Math.abs(n) < 1e-12`）*/
const ROT_EPS = 1e-12;

/**
 * 绕中心点旋转。
 * 源码：L93481 `const SU = (t, e, n)`
 * 角度是**弧度**；为 0 时直接返回原点（源码 L93482-93484）。
 */
export function rotateAround(p: Vec2, center: Vec2, rad: number): Vec2 {
    if (Math.abs(rad) < ROT_EPS) return p;
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
        x: center.x + dx * cos - dy * sin,
        y: center.y + dx * sin + dy * cos,
    };
}

/**
 * 缩放比 = 实际尺寸 / 原始尺寸。
 * 源码：L93494 `const ZS = (t) => ({ x: originalWidth>0 ? width/originalWidth : 1, ... })`
 * ⚠ 原始尺寸 <= 0 时返回 1（不是 0，也不是 NaN）。
 */
export function scaleOf(box: Pick<TransformBox, "width" | "height" | "originalWidth" | "originalHeight">): Vec2 {
    return {
        x: box.originalWidth > 0 ? box.width / box.originalWidth : 1,
        y: box.originalHeight > 0 ? box.height / box.originalHeight : 1,
    };
}

/**
 * 局部坐标 → 画布世界坐标。
 * 源码：L93498 `const F0 = (t, e)`
 *
 * 严格顺序（照源码逐行）：
 *   ① 乘缩放比
 *   ② flipX → x = width - x；flipY → y = height - y
 *   ③ 绕 {width/2, height/2} 旋转 rotation 度（转弧度）
 *   ④ 加上图层 x/y
 */
export function toWorld(local: Vec2, box: TransformBox): Vec2 {
    const scale = scaleOf(box);
    const center = { x: box.width / 2, y: box.height / 2 };
    let s: Vec2 = { x: local.x * scale.x, y: local.y * scale.y };
    if (box.flipX) s.x = box.width - s.x;
    if (box.flipY) s.y = box.height - s.y;
    s = rotateAround(s, center, ((box.rotation || 0) * Math.PI) / 180);
    return { x: box.x + s.x, y: box.y + s.y };
}

/**
 * 画布世界坐标 → 局部坐标（`toWorld` 的逆）。
 * 源码：L93520 `const fx = (t, e)`
 *
 * ★注意顺序与 `toWorld` **相反**，这是互逆成立的关键：
 *   ① 减图层 x/y
 *   ② 绕中心旋转 **负角度**
 *   ③ flipX → x = width - x；flipY → y = height - y
 *   ④ 除以缩放比
 */
export function toLocal(world: Vec2, box: TransformBox): Vec2 {
    const scale = scaleOf(box);
    const center = { x: box.width / 2, y: box.height / 2 };
    let s: Vec2 = { x: world.x - box.x, y: world.y - box.y };
    s = rotateAround(s, center, -((box.rotation || 0) * Math.PI) / 180);
    if (box.flipX) s.x = box.width - s.x;
    if (box.flipY) s.y = box.height - s.y;
    return {
        x: Math.abs(scale.x) > 1e-12 ? s.x / scale.x : 0,
        y: Math.abs(scale.y) > 1e-12 ? s.y / scale.y : 0,
    };
}

/** 重算后的图层几何（含变换六件套 + 原始尺寸）*/
export type RecomputedBox = {
    x: number;
    y: number;
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
    rotation?: number;
    flipX?: boolean;
    flipY?: boolean;
};

/**
 * 给定新包围盒，重算图层的 x/y/width/height/original*。
 * 源码：L93542 `const X0t = (t, e)`
 *
 * ⚠⚠ `target` 里的 minX/minY 是**局部坐标**（相对该图层自己的原点），不是画布坐标！
 *    这是最容易误解的一点（2026-11-13 写断言时自己也踩了）：
 *    · 传 {minX:0, minY:0, maxX:w, maxY:h} → "包围盒没变"，新 x/y 等于旧 x/y
 *    · 传 {minX:100, ...} → 意思是"局部 100 处"，原点要跟着移到 旧x+100
 *
 * 算法（两次变换相减，为什么）：
 *   ① 新原始尺寸 = 包围盒宽高（下限 1e-6）
 *   ② 新实际尺寸 = 新原始尺寸 × **旧缩放比**（缩放比在编辑中不变）
 *   ③ a = toWorld(包围盒左上, **旧图层**)   ← 该点在画布上的当前位置
 *      c = toWorld({0,0},         **新尺寸图层**) ← 新局部原点在画布上的位置
 *   ④ 新 x = a.x - c.x；新 y = a.y - c.y
 *   因为包围盒变了 ⇒ 局部原点相对画布的位置也变了，必须把这段位移补掉。
 */
export function recomputeBox(target: Box, box: TransformBox): RecomputedBox {
    const scale = scaleOf(box);
    const origW = Math.max(0.000001, target.maxX - target.minX);
    const origH = Math.max(0.000001, target.maxY - target.minY);

    const next: RecomputedBox = {
        x: 0,
        y: 0,
        width: origW * scale.x,
        height: origH * scale.y,
        originalWidth: origW,
        originalHeight: origH,
        rotation: box.rotation,
        flipX: box.flipX,
        flipY: box.flipY,
    };

    const a = toWorld({ x: target.minX, y: target.minY }, box);
    const c = toWorld({ x: 0, y: 0 }, next as TransformBox);

    return { ...next, x: a.x - c.x, y: a.y - c.y };
}

/**
 * 图层在画布上的四角世界包围盒（旋转/翻转后取外接矩形）。
 * 源码：L93571 `const CL = (t)` —— 把 4 个角经 F0 变换后取 min/max。
 */
export function worldCorners(box: TransformBox): { left: number; top: number; right: number; bottom: number } {
    const corners = [
        toWorld({ x: 0, y: 0 }, box),
        toWorld({ x: box.originalWidth, y: 0 }, box),
        toWorld({ x: box.originalWidth, y: box.originalHeight }, box),
        toWorld({ x: 0, y: box.originalHeight }, box),
    ];
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    return {
        left: Math.min(...xs),
        top: Math.min(...ys),
        right: Math.max(...xs),
        bottom: Math.max(...ys),
    };
}
