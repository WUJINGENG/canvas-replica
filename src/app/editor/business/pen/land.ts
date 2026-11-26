/**
 * land.ts —— 落库判定（层 L3，纯函数）
 *
 * 只剩两条规则（新建与编辑回写都用）：
 *   · shouldCloseOnFinish —— 结束路径时要不要连回首点（"自动闭合"对勾）
 *   · initialSmoothFlags  —— 锚点 → 平滑标记（geometry.smoothFlagOf，全项目一个口径）
 *
 * ★2026-11-26 删除了研森 brush 图层的"局部坐标快照"一族（buildBrushSnapshot / patchPathSnapshot /
 *   smoothFlagsFromCommands / shouldAutoClose / transform.ts）：轮廓节点的点是**帧图像像素绝对坐标**，
 *   新建走 commitContour.commitPenContour，编辑回写走 contour/writeback.applyContourGeometry，
 *   那套局部坐标从没接上，留着就是第二套口径。
 */

import { type Anchor, smoothFlagOf } from "./geometry";

/**
 * 结束路径时要不要闭合（"自动闭合路径"对勾的判定）。
 *
 * ★这个开关**源码里没有** —— 已确认：三个反编译文件全搜 `自动闭合` / `闭合` /
 *   `autoClose` 都是零命中。源码只有两条相关行为，且都已实现：
 *     · 绘制时点回首点闭合（现由 draft.nearFirstPoint 按屏幕像素命中判）
 *     · 端点高亮（L94416）
 *   所以本函数是**按用户要求新增**的（用户 2026-11-13："自动闭合路径对勾没有做"）。
 *
 * 语义：开着对勾时，用「双击 / 回车」结束路径会**把末点连回首点**（形成闭合轮廓）；
 *       关掉则结束为开放路径。
 *
 * 为什么放在纯函数层：这是一条规则，不是界面细节；能被断言覆盖就不该散在组件里。
 *
 * @param autoClose 对勾是否打开
 * @param pointCount 当前锚点数
 */
export function shouldCloseOnFinish(autoClose: boolean, pointCount: number): boolean {
    /* 少于 2 点连线段都构不成，闭合没有意义 */
    return autoClose === true && pointCount >= 2;
}

/**
 * 锚点 → 平滑标记（新建落库与编辑回写共用）。
 *   · 锚点带显式 smooth（编辑已有轮廓时从 point.type 来）→ 用它
 *   · 没有（绘制草稿）→ 源码 L211339：两柄方向相反、长度相当（和向量接近零）才算平滑
 */
export function initialSmoothFlags(points: Anchor[]): boolean[] {
    return points.map(smoothFlagOf);
}
