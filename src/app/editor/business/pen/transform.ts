/**
 * transform.ts —— 局部 ↔ 世界坐标变换（层 L2）
 *
 * ⚠ 纯函数层：不许 import React / 不许碰 DOM。
 *
 * 来源：board.js
 *   ZS  缩放比         L93494
 *   SU  绕点旋转       L93481
 *   F0  局部 → 世界    L93498
 *   fx  世界 → 局部    L93520
 *   X0t 包围盒重算     L93542
 *   CL  四角世界包围盒 L93571
 *
 * 为什么需要这一层（乙方案的前提）：
 *   研森的锚点存的是**图层局部坐标**，图层另有 6 件套（x/y/width/height/rotation/flipX/flipY）。
 *   只有经过这套变换才能得到画布真实位置；反过来改锚点也要能换算回局部。
 *   我们 `ContourData.points` 现有的含义是画布绝对坐标，加字段后两套并存（见 S6）。
 */

import type { Vec2 as PenVec2 } from "./geometry";

/** 参与变换的最小图层描述（只有需要的字段，不依赖任何项目类型）*/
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

/** 本层对外用的点类型（与几何层一致；S2 实现时使用）*/
export type Vec2 = PenVec2;

export {};
