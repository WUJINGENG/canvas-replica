/**
 * usePenTool.ts —— 钢笔工具装配层（层 L10）
 *
 * 这是**唯一碰 React 与画布事件**的一层，它只做三件事：
 *   ① 把真实指针/键盘事件翻译成 PenEvent
 *   ② 调 draft.ts 的 reducePen 得到新草稿
 *   ③ 需要落库时调 commitContour.ts
 *
 * 接缝（研森 → 我们）：
 *   layers / addLayer / updateLayer  → doc.runIntent / updateNode
 *   layerById                        → doc.allNodes()
 *   beginHistory / finishHistory     → 我们的撤销栈
 *   vbox / zoom / viewportToCanvasPoint → 我们的视口变换
 *   window._penEditingMode 等全局     → React state
 */

export {};
