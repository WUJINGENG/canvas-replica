/**
 * corners.ts —— 圆角与渲染优先级（层 L5）
 *
 * 来源：board.js
 *   Ctt   圆角命令流（只对两侧皆尖角的点）  L26595
 *   Eu    渲染优先级（四种来源）            L26698
 *
 * 圆角规则（实测）：
 *   对第 i 个点，取前后邻点 → 求夹角半角 → 切线长 = min(radius / tan(半角), 邻边 × 0.49)
 *   只有「前点 cpOut 与自身 cpIn 都为空」且「自身 cpOut 与后点 cpIn 都为空」的点才倒角。
 *
 * 渲染优先级（Eu，L26698-26713）：
 *   ① 闭合 && cornerRadius > 0 && 点数≥3 → 现算圆角
 *   ② 有 _pathContent                    → 用它
 *   ③ 有 _penPoints                      → 用 ko 重建
 *   ④ 兜底                               → brushPath 原字符串
 */

export {};
