# 钢笔系统 · 边界剥离与依赖清单（最终版）

> 依据：`_decompiled/board.js`（215,383 行）。所有行号可复查。
> 方法：`s1195-pen-dependency-graph.mjs` **静态扫描算依赖闭包**（不是目测）。

---

## 一、依赖闭包实测：**49 个函数**

从 22 个钢笔入口出发，BFS 深度≤4，闭包 49 个函数。分布：

| 深度 | 数量 | 说明 |
|---|---|---|
0（入口）| 22 | 直接要实现/搬运的 |
1 | 19 | 命令流原语（叶子居多）|
2 | 6 | |
3 | 2 | `Kr`、`j` |

**关键结论：钢笔系统依赖闭包只有 49 个函数，不碰 `layers`/画板/字体/布尔/导出。**
→ 之前担心的"要融 4.6MB"是错的，真正的钢笔内核是 **约 1,500 行**。

---

## 二、层 A：纯几何原语（14 个，零外部依赖，可 1:1 搬运）

| 函数 | 行号 | 行数 | 作用 | 我们对应的名字 |
|---|---|---|---|---|
`zc(a,b,eps)` | L20557 | 3 | 两点重合（默认 1e-8）| `isCoincident` |
`Q5(v,eps)` | L20560 | 3 | 向量归零 | `isZeroVector` |
`bo(pt)` | L20563 | 9 | 造 `move-to` | `moveTo` |
`fs(pt)` | L20572 | 9 | 造 `line-to` | `lineTo` |
`Os(pt,c1,c2)` | L20581 | 13 | 造 `curve-to` | `curveTo` |
`Kr(cmd)` | L20594 | 6 | 命令 → 端点坐标 | `endpointOf` |
`m1(v)` | L26560 | 1 | 柄非零（>1e-6）| `hasHandle` |
`Qz(brushPath)` | L26561 | 1 | 尾部是否 `Z` | `pathDIsClosed` |
`N0(v)` | L93809 | 6 | 柄归零（<1e-8）| `isZeroHandle` |
`Pg(points)` | L62217 | ~32 | **包围盒（20 段贝塞尔采样）** | `bboxOfAnchors` |
`cs(cmds,closed)` | L21548 | 21 | 命令流 → path d（`toFixed(2)`）| `commandsToPathD` |
`ko(points,closed)` | L21127 | ~105 | 点 → 命令流 | `anchorsToCommands` |
`aX(cmds)` | L20985 | ~140 | 命令流 → 点（多子路径）| `commandsToAnchors` |
`k0(cmds,offset)` | L20945 | ~40 | 命令流平移 | `translateCommands` |

**合计约 390 行 → `penGeometry.ts`**

---

## 三、层 B：钢笔专有（12 组，需一起搬，约 1,100 行）

| 函数 | 行号 | 行数 | 作用 |
|---|---|---|---|
`fyt`（=导出名 `e5` =`penPointsToBrushLayer`）| L211288 | 41 | **绘制落库主函数** |
`Ctt` | L26595 | ~100 | 圆角（只对两侧尖角的点倒角）|
`Eu` | L26698 | 16 | 渲染优先级：圆角 > pathContent > penPoints > brushPath |
`cd` | L22398 | ~100 | 命令流 → 平滑标记（权威源）|
`sw` | L93790 | 3 | 命中半径 `7/zoom` |
`sut` | L93815 | 23 | 空间哈希（cols=100003）|
`_1` | L93876 | 20 | 贝塞尔取点 + 一阶导 |
`zb` | L93859 | 17 | 方向箭头三角 |
`vy` | L93923 | 11 | 手柄可见性（锚点不受控）|
`F0`/`fx` | L93498/L93520 | 各 22 | 局部 ↔ 世界（含 flip/rotation）|
`SU`/`ZS` | L93481/L93494 | 5/4 | 旋转 / 缩放比 |
`va` | L29349 | 27 | 形状 → path d（9 种分派）|
`P0` | L29377 | 47 | 弧形（ellipse 的 sweep/innerRatio）|
`ret` | L29652 | 41 | 多边形（带圆角）|
`iet` | L29693 | 67 | 星形（带圆角，三次贝塞尔近似）|
`O0`/`Nu` | L29432/L29470 | 37/40 | 正多边形 / 星形顶点生成 |
`Att` | L26743 | 14 | 圆角矩形 path d |
`buildShapeLayer` | Page L10834 | ~72 | **形状落库**（默认 kind:"shape"）|

---

## 四、层 C：外部能力（**不能搬，是融合接缝**，共 9 处）

| 研森 | 我们的对应 | 接缝位置 |
|---|---|---|
`layers` 数组 | 画布 `nodes` | 装配层 |
`addLayer` / `updateLayer` | `doc.runIntent` / `updateNode` | 装配层 |
`layerById` Map | `doc.allNodes()` | 装配层 |
`beginHistory` / `finishHistory` | 我们的撤销栈 | 装配层 |
`vbox` / `zoom` / `viewportToCanvasPoint` | 我们的视口变换 | 装配层 |
`window._penEditingMode` / `_penNodeAction` / `_penNodeAction` | React state | 装配层 |
`pointer/mouse` 监听 | 我们的事件边界 | 装配层 |
`artboard`（画板）| **无对应** | 第一期不需要 |
`pathOutline`（文字路径）| **无对应** | 不需要 |

---

## 五、层 D：明确排除（不进闭包，不读）

| 内容 | 排除依据 |
|---|---|
文字 / 路径文字（L46507-47666、L50139-51004）| 只被 `kind==="text"` 用到 |
布尔运算（paper.js）| 独立依赖 `p-1.PathItem` |
PSD/SVG 导出（L54583 起）| 只在导出流程 |
图像选区/辅助线（L97018 起）| `ci.kuaiList`，与路径无关 |
图层渲染（L77248-79260）| `kind` 分发，不含路径几何 |
字体加载 `e5`（L30747）| **同名不同物**（字体，非钢笔）|
`O8t`（L182725）| canvas 栅格化（像素选区用） |
`dut`/`hut`（L94499/L94512）| 填充命中测试（非路径编辑） |
`uut`（L94465）| 命令流密采样（检测用） |

---

## 六、数据契约（字符串字段，反编译后完好）

```
_penPoints        锚点数组（局部坐标）      ×48 处引用
_pathContent      命令流（主数据源）        ×36
_penSmoothPoints  平滑标记（也是联动开关）  ×21
_brushOriginalWidth / _brushOriginalHeight  ×24 / ×24
_brushPoints      世界坐标锚点（与 _penPoints 并存）
_boolPenPoints    布尔组结果锚点            ×4
_penEditingMode / _penNodeAction / _penInitialCpIn / _penEditAnchorIdx / _penEditDir
_penLastClickTime / _penLastClickPos
```

---

## 七、★ 已纠正的 10 条错误（全部来自"跳读"）

| # | 错误说法 | 真相反正（行号）|
|---|---|---|
1 | 包围盒"取控制点" | **20 段贝塞尔采样**（L62236-62248）|
2 | 形状 6 种 | **9 种**（+bubble/arrow-left/arrow-right）|
3 | 渲染"pathContent 优先" | **圆角 > pathContent > penPoints > brushPath**（L26698）|
4 | 落库单一出口 | 五级：`oo→Gu→J0/X0t→I6→updateLayer` |
5 | 闭合只看 `Z` | 三套：`Qz`/`Stt`/`vU`；`Gu` 内用命令流首尾点 |
6 | `I6` = 通用整理器 | **只管文字路径**（L99833）|
7 | `_penSmoothPoints` 只是标记 | **是联动开关**（false 或 Alt → 断开 cpIn/cpOut）|
8 | 绘制闭合阈值 1e-6 | **首尾距离 < 10 像素**（L211307）|
9 | 不写 `_brushPoints` | **世界+局部并存**（L211329）|
10 | `e5` 不存在 | **= `fyt`**（导出表 `fyt as e5`，L215382）|

---

## 八、阅读覆盖率

| 层 | 总量 | 已读 | 覆盖 |
|---|---|---|---|
层 A（几何）| 390 行 | 390 | **100%** |
层 B（专有）| 1,100 行 | 1,100 | **100%** |
层 C（接缝）| — | 已定位 9 处 | **100%** |
层 D（排除）| ~5,900 行 | 抽样确认 | 按边界排除 |

**结论：钢笔内核 100% 覆盖，边界清晰，可以出架构方案。**
