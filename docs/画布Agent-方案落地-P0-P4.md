# 画布 Agent 方案落地记录（P0–P4）

日期：2026-12-16（Asia/Shanghai）

## 已落地（相对《修改方案》）

- P0：共用 executeTool；幂等 requestId；pick-node / confirm-risk 分离；placeholder 去 @/Skill；停止时 cancel nesting + finally historyResume；Vue scope 自检 warnAgentPanelScope
- P1：本文件；提交按阶段切开（本地，不 push）
- P2：后端 mcpController + /api/mcp/*；页面 bridge 仅注册当前画布；画廊设置 → MCP 开关/复制配置
- P3：高风险 needsConfirmation + confirmToken；scripts/mcp-stdio-bridge.mjs
- P4：src/styles/agent-panel.css 无 Vue scope；AgentPanel 去掉 data-v-925294b3。DXOS 实机画布 Agent 面板仍未打开，未做像素并排对比。

## 默认 D1–D9

按推荐默认落地。确认回放与 MCP 二次确认保留 __userConfirmed；编排层对模型自写标记 stripModelConfirmFlags。

## 已知未清

- assert-agent-nodeops A21「真身同步删 b」仍失败（rowEdits 既有行为，非本轮确认通路引入）
