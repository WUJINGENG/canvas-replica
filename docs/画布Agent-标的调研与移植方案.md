# 画布 Agent —— 标的调研与移植方案（2026-12-16，只调研，未改代码）

> 行号口径：标的 `13-画布应用反编译/app-deobfuscated.js`（UTF-8 按 `\n` 切分）。
> 我方代码：`CanvasReplica/src/app/editor`、`CostPro-Backend-V2/src`。

---

## 一、标的 Agent 是怎么工作的（4 个部件）

### 1. 执行循环：模型在后端想，工具在浏览器做
`OS()` L19041–19136：
1. 前端把「对话 + 画布快照 + 工具清单」POST 给 `/api/agent/gateway/run-stream`（`YW()` L18966，SSE 流式）。
2. 后端调模型，返回 `toolCalls`（要调哪些工具、参数是什么）。
3. **前端在本地执行每个工具**（`executeTool`，直接改画布数据），把结果作为 `observations` 发回去。
4. 循环，直到模型不再要工具（`terminal`）。支持中途取消（`AbortSignal` + `s3(runId)`）。

要点：**画布修改全部发生在前端**，后端只负责"想"。所以撤销、保存、渲染都走画布原有逻辑。

### 2. 画布快照：每轮告诉模型"画布上现在有什么"
`Xh` L41257–41405，一段 JSON：
| 字段 | 内容 |
|---|---|
| `canvas` | id / 标题 / 权限 / 版本 |
| `selection` | 当前选中的卡 id |
| `cards` | 前 120 张卡：id、类型、标题、是否选中、提示词、运行状态等（`omittedCardCount` 记被截掉多少张） |
| `connections` | 前 240 条线：from/to/端口 |
| `nodeCapabilities` | **画布上出现过的每种卡**能做什么（别名、操作清单、端口） |
| `availableNodeTypes` | 注册表里允许 Agent 新建的卡类型（`agent.discoverable !== false`） |
| `requestMatches` | 按用户这句话里的关键词先搜出的候选卡（`WP` L41406） |

超出 120 张的卡，模型用 `canvas_find_nodes` / `canvas_get_nodes` 再查（像"按路径读文件"）。

### 3. 工具清单（L19600–20900，共 19 个）
| 类别 | 工具 | 说明 |
|---|---|---|
| 查找 | `canvas_find_nodes` / `canvas_get_nodes` | 按标题/文件名搜；按 id 读详情 |
| 结构 | `canvas_create_node` / `canvas_delete_nodes` | 删除：**只在用户明确要求时**（写在工具说明里） |
| 连线 | `canvas_connect_nodes` / `canvas_disconnect_nodes` | 重复连接幂等忽略 |
| 分组 | `canvas_group_nodes` / `canvas_ungroup_nodes` | 解组：成员归到父组 |
| 布局 | `canvas_move_node` / `canvas_resize_node` / `canvas_rename_node` / `canvas_arrange` | arrange 只在用户要求整理时 |
| **卡片内容** | `canvas_operate_node` | 按"卡片能力清单"读写卡片内容（见下） |
| 运行 | `canvas_execute_node` / `canvas_run_workflow` / `canvas_run_batch_workflow` / `canvas_compose_workflow` | 跑生成/LLM 节点、跑声明好的复合工作流 |
| 其他 | `canvas_director3d_*` | 3D 导演台（与我们无关） |

定位卡片：可传 nodeId，也可传「当前标题 / 是否选中 / 类型」；**找到不止一个就报 `CANVAS_NODE_AMBIGUOUS`，让用户选**（可读源码 `01-可读源码-TS/canvasAgentNodeTools.ts` 的 `resolveCanvasAgentNode`）。

### 4. 卡片能力清单（capability manifest）—— 卡片内容修改的核心
每种卡在注册表里声明 `operations[]`（L29495 表格、L29794 提示词、L29918 便签）：
```
{ id: "set_cell", title: "修改单元格", kind: "mutation",
  inputSchema: { row, column|columnName, value },
  reads/writes: ["params.protocolParams.table"],
  risk: "low" | "medium",           // 删行 = medium
  confirmation: "on-ambiguity" | "on-risk",
  idempotency: "keyed",
  executorBinding: "canvas.table.set_cell" }
```
- 表格：`read_table / set_cell / append_row / delete_row / add_column / delete_column`
- 提示词、便签：`read_text / append_text / replace_text / clear_text`
- 插件卡：交给插件自己的 Adapter 执行（L43265），带 `requestId` **防重放**（同一请求执行过就直接返回）。

模型**不需要知道卡片内部数据结构**，只看清单挑操作、填参数；执行器按 `executorBinding` 去做。这是能把 Agent 扩展到我们业务卡的关键。

另：工具带 `x_dx_capability`（领域 + 意图，L20824 起）+ `capability_discover`，是"按需加载工具"的机制。工具只有 20 个左右时不需要。

---

## 二、我们项目现在有什么

| 已有 | 位置 | 能直接给 Agent 用吗 |
|---|---|---|
| 意图单入口 `dispatchIntent`：移动、改尺寸、写参数、表格增删改、连线（含单值口拒第二根线） | `interaction/intents.ts` | ✅ 直接用 |
| 按类型建卡 `createCardOfRegisteredType` | `creation.ts:569` | ✅ |
| 删卡 / 打组 / 解组 | `EditorStage.tsx` 里的 `deleteCards`、`groupSelection`、`ungroupSelection` | ⚠ 是组件内闭包，且只认"当前选中"，要抽成按 id 调用的函数 |
| 自动整理 | `organizeStrategies.arrangeByStrategy`、`groupArrange.*` | ✅ |
| 连线规则（谁能接谁） | `business/businessFlow.ts` `BUSINESS_FLOW` + 端口契约 | ✅ 连线前先校验 |
| 撤销 | `CanvasHistory`：内容变化 280ms 后自动落快照 | ✅ Agent 改的东西自动可撤销（粒度见风险 3） |
| 业务数据写入口 | `flow/commit.writeRowCellFromRoot`、`transformParams.setTransformOps`、`mergeTransformOpWithOutcome` 等 | ✅ 卡片内容修改必须走这些，不能直接改字段 |
| 业务卡注册表 | `business/nodes/index.tsx` `BUSINESS_NODE_SPECS` | ⚠ 没有 `operations` 能力清单 |
| Agent 面板 | `AgentPanel.tsx`（只有外壳，见 `70-Agent面板外壳.md`） | ⚠ 没有消息流、没有发送逻辑 |
| 后端模型代理 `/ai/proxy` | `proxyController.js` | ❌ 只透传 `model/messages/temperature/max_tokens`，**不透传 `tools`**；而且要求前端在请求体里带 `apiKey` |
| 后端已存模型配置 | `buildModelMetaForUser`（`/ai/models` 已在用） | ✅ Agent 接口可以复用（服务端取 key） |

**没有的**：工具注册表、画布快照、卡片定位器、Agent 执行循环、业务卡能力清单、确认机制。

---

## 三、能移植什么（按价值和难度分）

### A. 画布通用操作 —— 直接照搬，难度低
| 标的工具 | 我们的实现落点 |
|---|---|
| find_nodes / get_nodes | 新写：按标题、类型、业务角色搜；读详情时附上业务摘要（行数、状态） |
| create_node | `createCardOfRegisteredType`；**只开放业务卡类型**（核对表/用料表/轮廓/排版/变换/BOM 等）+ 分组 + 便签 |
| connect / disconnect | `dispatchIntent(connection.add/remove)`；连之前用 `BUSINESS_FLOW` + 端口契约校验，不合法直接报错给模型 |
| delete_nodes | 抽出按 id 删卡的函数；**必须用户确认** |
| group / ungroup | 抽出按 id 的版本（现在绑定"当前选中"） |
| move / resize / rename / arrange | `dispatchIntent(node.move/resize)`、改标题、`arrangeByStrategy` |

### B. 卡片内容修改 —— 要给业务卡写"能力清单"，难度中
照标的 `operations[]` 的格式，每种业务卡声明能做什么，执行器调**该卡已有的唯一写入口**：
| 卡 | 建议首批操作 | 走哪个写入口 |
|---|---|---|
| 核对表 / 用料表 | 读行（按 rid + 列名）、改单元格、追加行、删行 | `flow/commit` 一类入口（保证真身与投影一致）—— **需先确认表格卡该走哪条入口**，不能直接用 `table.setCell` 绕过业务层 |
| 变换卡 | 列出操作（含未生效诊断）、添加操作、删除第 N 条 | `mergeTransformOpWithOutcome` / `setTransformOps`，诊断用 `diagnoseTransforms` |
| 排版卡 | 读参数与结果、改门幅/边距/旋转等参数 | `layout/params` 现有写法 |
| BOM 卡 | 读结果、读是否过期 | 只读 |
| 产品主图 | 读规格/尺寸 | 只读 |

### C. 运行类 —— 有副作用或耗时，难度中高，放后面
| 操作 | 说明 |
|---|---|
| 开始/停止排版 | 长任务，要能等、能取消；结果写回走 `persistOutcome` |
| 开始核算 | 一次后端请求；会覆盖旧结果 → 确认 |
| 提取轮廓 | **会替换整帧轮廓（包括手画的）** → 必须确认 |

### D. 不移植
媒体生成工作流（文生图、视频、批量变体）、Midjourney、ComfyUI、3D 导演台、按需加载工具（`capability_discover`）——我们的业务用不到，工具数量也少，没必要。

---

## 四、要先想清楚的风险

1. **后端接口**：现有 `/ai/proxy` 不带 `tools`、要前端传明文 key。需要一个新接口：服务端取已保存的 key、透传 `tools`/`tool_choice`。另外**模型本身要支持工具调用**（function calling），要先确认你配置的是哪家模型。
2. **不能绕过业务写入口**：本项目大量不变式（rid 唯一、派生数据不写源节点、真身/投影一致）都靠"唯一写入口"保证。Agent 的每个修改操作只能调这些入口，不能直接改 `params`。
3. **撤销粒度**：历史是"内容变化后 280ms 落一次快照"。Agent 连续做 5 步，可能被合并成 1 次撤销，也可能拆成多次。最好做成"Agent 一次任务 = 一次可撤销"。
4. **和用户同时操作**：Agent 执行期间用户也在拖卡、改表。标的每个工具执行前都按 id 重新取最新数据；我们也要这样，并在 Agent 运行时提示"Agent 正在操作"。
5. **确认策略**：删卡、删行、提取轮廓、核算这类，照标的 `risk/confirmation` 字段做"先问再做"。
6. **快照大小**：卡多时只给摘要（前 N 张 + 连线），细节用查找工具按需取，不要把整张用料表塞进快照。

---

## 五、建议的实施顺序

| 阶段 | 内容 | 完成后能做什么 |
|---|---|---|
| P0 基础 | 后端 Agent 接口（带 tools）；前端执行循环、工具注册表、画布快照、卡片定位器；Agent 面板消息流 | 能对话，能看懂画布 |
| P1 画布操作 | A 类工具（查找、建卡、连线、删、组、移动、改名、整理） | "建一张变换卡接在用料表后面再连到 BOM" |
| P2 卡片内容 | B 类：表格行、变换操作、排版参数的能力清单 | "把海绵的利用率改成 85%" "删掉中单" |
| P3 运行 | C 类：排版、核算、提取轮廓（带确认、可取消） | "排完版再核算一下" |
