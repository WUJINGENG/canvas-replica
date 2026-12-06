# Release v0.0.1 · 首次推送 GitHub

- **时间**：2026-12-06 12:52
- **类型**：push（首次）
- **Git**：`master@166ad67` → `origin/master`（https://github.com/WUJINGENG/canvas-replica）

## 处理过程

1. 历史中 2 个超 150MB 的浏览器缓存文件（`_xyq_p2/`，AI 模型 + 扩展缓存）被 GitHub 拒收（GH001）
2. 已用 `git filter-branch --index-filter` 从全部 549 个提交中移除 `_xyq_p2/`，悬垂对象已 gc
3. 重写前完整备份：`D:\应用盘\_canvas-backups\canvas-replica-before-filter-20261206-1241.bundle`（547.3MB）

## 变更摘要（最新提交）

- feat(contour): 轮廓中段加减（cut-and-spread）+ 拉取反馈可见 + 全屏操作条布局修复

## 验证清单

- [x] 类型检查（tsc 0 错）
- [x] 构建（vite 12.7s）
- [x] 断言（中段加减 31/31、钢笔 8 组全过）
- [x] 远程与本地 HEAD 一致（166ad67）
- [ ] 可用性未测（ISO 9241-11：D）—— 中段加减交互待真人手测
