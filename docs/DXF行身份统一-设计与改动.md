# DXF 行身份统一 —— 设计与改动

> 用户口径（2026-11-25）：「搞成一套，考虑边界、关联和引用、整体架构，不要补丁式」。
> 本文先列证据，再定方案；所有结论标明来源（代码行）或「推断，待实测」。

---

## 1. 现状：同一行有两套 rid

| 位置 | 生成方式 | 代码 |
|---|---|---|
| DXF 卡真身 `business.rows[i].rid` | `ridOfTaskRow(sha.slice(0,8), i)` | `dxf/dxf-business.ts:46` 传 `fileKey = sha 前 8 位` → `parse-dxf.ts:82` |
| 往下游发的行 `source.identity / payload.rid` | `ridOfTaskRow(sha, i)`（完整 sha），**按下标现算，不读真身 rid** | `flow/producers.ts:134-143` |
| Agent 上传直接建核对表 | `newTaskRow(columns, sha, i)` = 完整 sha | `sync.ts:72` |
| 核对表老数据归位 `dxf-<n>` | `ridOfTaskRow(上游 sha, n)` = 完整 sha | `flow/derivers/review.ts:54` |

`taskKeyOf` 对种子做 djb2 哈希（`tableModel.ts:191-200`），前 8 位与完整 sha 是两个字符串 → **两套 rid 永不相等**。

下游（核对表行、用料表行、轮廓 `partRowId`、用量账本 rid、`highlightedRid`）全部用的是**完整 sha 那套**。DXF 卡真身是孤立的另一套。

## 2. 由此产生的问题（不止"选中不联动"）

| # | 现象 | 证据链 | 状态 |
|---|---|---|---|
| A | 核对表选中行，DXF 卡不选中 | `highlightedRid`（完整 sha 套）在 `business.rows`（前 8 位套）里查不到 | 用户实测确认 |
| B | **核对表里改 DXF 来的行，改动写不回 DXF 真身** | `commit.ts:137 withCellsInOwner(owner, owner.rowId)` 按完整 sha 的 rid 在 `business.rows` 找 → 找不到 → 不写 | 代码推断，待实测 |
| C | **每次在这类核对表提交编辑，DXF 真身的行被整批追加一遍** | `commit.ts:156-161 appendRowsIntoRoot`：真身里没有这些 rid → 当作"新增行"追加（:250-251） | 代码推断，待实测（可查已有画布 DXF 卡 `business.rows.length` 是否 > 裁片数） |
| D | C 发生后，下游行数翻倍且身份错位 | `producers.ts:135` 按下标现算 rid：追加出来的第 N+k 行被发成 `ridOfTaskRow(sha, N+k)`，与它本来的 rid 无关 | 推断 |
| E | 核对表里**复制/插入**的行落到 DXF 真身后，下游身份也错 | 同 D：producer 不读真身 rid，复制行的用户 rid 被下标号替换 | 推断 |

> 结论：根因不是"联动没接好"，是**行身份有两个 owner**。图片那条链路是对的：真身存 rid，producer 原样发（`producers.ts:74-82`）。DXF 偏离了这个模式。

## 3. 方案：DXF 与图片同一个模型

**唯一真相 = 真身 `business.rows[i].rid`；唯一生成器 = `dxfRowIdOf(sha, i)`（完整 sha）。**

选完整 sha 那套（而不是前 8 位那套）的理由：下游所有已落库引用（核对表行、用料表行、轮廓 `partRowId`、账本）都是它；改真身一处，下游零迁移。

| 改动 | 文件 | 说明 |
|---|---|---|
| ① 唯一生成器 | 新增 `business/dxf/rowId.ts` | `dxfRowIdOf(sha, index) = ridOfTaskRow(sha, index)`；另导出 `legacyDxfRowIdOf(sha, index)`（前 8 位，**只给迁移用**） |
| ② 解析时用它 | `dxf/dxf-business.ts` | 行号种子改为完整 sha；`parseDxfBytes` 的第三参语义改名为 `rowSeed`（不改算法） |
| ③ producer 原样发真身 rid | `flow/producers.ts dxfProducer` | `rid = row.rid`；真身缺 rid（不应出现）才退回 `dxfRowIdOf(sha, i)` —— 与 imageProducer 同一写法 |
| ④ 老数据归位也用它 | `flow/derivers/review.ts rowIdOfSrc` | `ridOfTaskRow(sha, n)` → `dxfRowIdOf(sha, n)`（值不变，只收口 owner） |
| ⑤ 载入迁移 | `business/migrate.ts` 新增第六步 `migrateDxfRowIds` | 见 §4 |
| ⑥ DXF 卡认行回到单一来源 | `nodes/dxfNode.tsx` | 撤掉上一版的"两套都认"，只读 `business.rows` |
| ⑦ 排版卡导入容器 | `nodes/layoutNode.tsx:255` | 种子也用完整 sha（只用几何，不影响结果；统一口径） |

不动：`sync.ts`（已是完整 sha）、`part-link.ts`（映射逻辑）、`commit.ts`（逻辑本身是对的，身份统一后 B/C 自然消失）。

## 4. 迁移 `migrateDxfRowIds`（幂等）

对每个 `nodeType = dxf` 且有 `dxf.sourceSha256` 的节点：

1. **改号**：`rows[i].rid === legacyDxfRowIdOf(sha, i)` → 改成 `dxfRowIdOf(sha, i)`。别的 rid（用户复制/插入行）不动。
2. **去重（修 C 留下的脏数据）**：改号后同一 rid 出现多次 → 保留**第一次出现的位置**（下标与 `partIds/pieceKeys` 对齐），内容取**最后一次出现的那份**（追加的那份来自之后的编辑提交，是用户的最新改动）；`touched` 合并取并集；`box/splitOf` 以最后一份为准、缺则沿用第一份。
3. 无改动返回 null（不脏写）。

边界：
- 没有 sha（未解析完）→ 跳过。
- 行数 > 裁片数且多出来的 rid 是完整 sha 套、但对应下标的老号不存在（没有可合并的原行）→ 原样保留（是真新增行，不猜）。
- 复制画布：后端会重映射 rid（`sync.ts:68-70` 注释）；迁移在载入时跑，重映射后的 rid 不匹配老号 → 不动，安全。

## 5. 关联与引用核对表

| 引用方 | 用哪套 | 改后 |
|---|---|---|
| 核对表 rowCards.rid / src.rowId | 完整 sha | 不变 |
| 用料表行（经核对表） | 完整 sha | 不变 |
| 轮廓 `partRowId` | 完整 sha | 不变 |
| 用量账本 rid | 完整 sha | 不变 |
| `highlightedRid` | 完整 sha（核对表溯源上报） | DXF 卡直接命中 |
| `commitTableRows` 写回真身 | 按完整 sha 找真身行 | 能找到 → B/C 消失 |
| `dxf.waste`（按 pieceKey） | 与 rid 无关 | 不变 |
| `dxf.partIds / pieceKeys`（按下标） | 与 rid 无关 | 不变（迁移去重保留首位，下标不移） |

## 6. 已知未处理（如实登记）
- 「重新解析」会用解析结果**整体覆盖** `business.rows`（`reparse.ts:49`）：用户在核对表里写回真身的改动、复制行会被冲掉。这是既有行为，本次不改；身份统一后被冲掉的至少不再错位。如需保留，应另做"按 rid 合并"的重解析。

## 7. 测试
`scripts/assert-dxf-row-identity.ts`（`npm run check:dxfrid`）：
1. 解析出的真身 rid == producer 发出的 rid == `newTaskRow(..., sha, i).rid`
2. producer 发真身 rid：真身里一行改成用户 rid → 下游看到的就是这个 rid
3. 迁移：老号 → 新号；用户 rid 不动；幂等（跑两次第二次返回 null）
4. 迁移去重：`[老0, 老1, 新0(改过)]` → `[新0(改过内容), 新1]`，长度 = 裁片数
5. 无 sha 跳过；非 DXF 节点不动
6. `commitTableRows`：DXF→核对表，改一格提交 → 真身那一行内容更新、**行数不变**
7. `partIdForRow` 用真身 rows + 完整 sha rid 能认出裁片
