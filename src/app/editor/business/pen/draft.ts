/**
 * draft.ts —— 绘制状态机（层 L6，纯函数）
 *
 * ⚠ 纯函数层：状态机不碰 DOM / 不碰 React。上层把真实事件转成 PenEvent 喂进来，
 *    它就吐出「新的草稿」和「是否该落库」。这样每个交互规则都能被 node 断言回放。
 *
 * 来源：board.js 绘制态主分支 L179074-179324
 *   空格按住       → 转抓手（L179075）           —— 由上层处理，不进状态机
 *   Alt + 已有点   → 拖手柄（L179079-179125）
 *   Shift + 点击   → 吸附 45°（L179138-179149）
 *   点首点         → 闭合（L179150-179177）
 *   双击           → 结束不闭合（L179127-179132）
 *   点末点         → 拖该点手柄（L179200-179236）
 *   点中间点       → 删点（L179238-179269）
 */

import type { Anchor } from "./geometry";

/** 命中半径基数（源码 L93789 K0t=7），实际半径 = 7 / max(zoom, 0.01) */
export const HIT_BASE = 7;

/** 双击判定：间隔 < 400ms 且位移 < 6px（源码 L179127-179130）*/
export const DOUBLE_CLICK_MS = 400;
export const DOUBLE_CLICK_DIST = 6;

/** 拖动手柄的死区：位移 < 20px 且新点无柄 → 不生成手柄（源码 L179979）*/
export const HANDLE_DRAG_DEADZONE = 20;

/** 45° 吸附步长 */
export const SNAP_STEP = Math.PI / 4;

/** 绘制草稿 */
export type PenDraft = {
    points: Anchor[];
    closed: boolean;
    /** 鼠标当前位置（画橡皮筋线用；null = 已离开/未知）*/
    hover: Vec2 | null;
    /** 正在拖柄的点下标（null = 没在拖）*/
    draggingIndex: number | null;
    /** 上一次点击的时间与位置（判双击用）*/
    lastClickTime: number;
    lastClickPos: Vec2 | null;
};

type Vec2 = { x: number; y: number };

/** 空白草稿 */
export const emptyDraft = (): PenDraft => ({
    points: [],
    closed: false,
    hover: null,
    draggingIndex: null,
    lastClickTime: 0,
    lastClickPos: null,
});

/** 命中半径（随缩放反比；源码 L93790）*/
export const hitRadius = (zoom: number): number => HIT_BASE / Math.max(zoom, 0.01);

export {};
