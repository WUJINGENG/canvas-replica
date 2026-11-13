# 钢笔系统 · 行为规格表（第 0 步交付物）

> 依据：`C:\Users\17833\Desktop\0001\design-spec\_decompiled\board.js`（研森真实构建产物，
> 由 `_raw\js\infinite-board-tools-DjEmqG8m.js` 4.6MB 格式化而来，8.08MB / 21.5 万行）
> 规则：**只写读到的**。每条都带行号，可复查。变量名是压缩后的（t/e/n/r），
> 但**字符串字段名与常量值在反编译后是完好的** —— 那才是契约。
> 我们的目标：**单出口**（钢笔只产出轮廓节点），不引入第二套"图层"概念。

---

## 一、常量（L93789-93808）—— 全部原值，不得改

| 常量 | 源码名 | 值 | 用途 |
|---|---|---|---|
命中半径基数 | `K0t` | **7** | `sw(zoom) = 7 / max(zoom, 0.01)`（L93790-93792）|
锚点半径 | `J0t` | 5 | 绘制锚点圆 |
锚点悬停半径 | `Q0t` | 6 | hover 放大 |
线宽 | `Qu` | 1 | 路径描边 |
手柄半径 | `NL` | 3 | 控制柄圆点 |
手柄线宽 | `Rb` | 1 | 柄线 |
手柄色 | `Fb` | `#808080` | 灰色 |
端点半径 | `tut` | 7 | 开放路径端点 |
小缩放阈值 | `eut` / `IL` | 0.15 | 低于此简化锚点 |
命中区 | `rut` / `nut` | 9 / 12 | 命中范围 |
路径色 | `td` | `var(--path-accent, #b3b3b3)` | |
选中高亮 | `TL` | `#bcff3a` | 亮绿（研森标志色）|
填充色 | `D1` | `#FFFFFF` | |
删除态色 | — | `#ff4444` | |

**path d 精度：一律 `toFixed(2)`**（L21556-21562、L93874）

---

## 二、绘制态主分支（handleMouseDown，L179074-179324）

`selectedTool === "pen"` 时：

| # | 条件 | 行为 | 行号 |
|---|---|---|---|
1 | 空格按住 | 转临时抓手，`return` | L179075-179078 |
2 | Alt + 已有 ≥1 点 | 进入 `pen-edit`：按 **cpOut → cpIn → 锚点** 顺序命中（半径 `7/zoom`），命中则拖手柄 | L179079-179125 |
3 | — | 记录 `_penLastClickTime/_penLastClickPos`；**双击判定 = 距今 <400ms 且位移 <6px** | L179127-179132 |
4 | Shift + 已有 ≥1 点 | **吸附 45°**：`round(atan2/ (π/4)) * (π/4)`，长度保持 | L179138-179149 |
5 | 非双击 **且 点首点**（距首点 ≤ `7/zoom`）| **闭合** → `penPointsToBrushLayer(pts,{forceClosed:true})` → 退出到 `select` | L179150-179177 |
6 | 已有 ≥1 点 **且 是双击** | 结束当前路径（**不闭合**）→ 落库 → `setPenPreview(null)` | L179179-179199 |
7 | 已有 ≥2 点 **且 点末点** | 进入 `action:"pen"` 拖该点手柄；`_penInitialCpIn` 保留原 cpIn | L179200-179236 |
8 | 已有 ≥3 点 **且 点中间某点** | **删掉该点**后继续画 | L179238-179269 |
9 | 其余 | 追加新点，进入 `action:"pen"` 准备拖手柄 | L179271-179323 |

**保留预览开关**：`penBaoLiuYuLanRef`（L179153/L179180）为真时，闭合/结束**只更新预览不落库**。
第一期不做（默认 false = 立即落库）。

---

## 三、拖手柄（handleMouseMove，L179973-180057）

`action === "pen"` 时：

| # | 条件 | 行为 | 行号 |
|---|---|---|---|
1 | 拖动位移 < **20px** 且（`_penInitialCpIn` 未定义 或 该点无 cpOut）| **不生成手柄**，只更新橡皮筋线（鼠标位置） | L179979-179990 |
2 | Shift | 光标方向吸附 45° | L179993-180001 |
3 | `_breakCpOut === true` | **不写 cpOut**（转锐角标志）| L180004, L180027 |
4 | `_skipCpIn === true` | **不写 cpIn** | L180005, L180033 |
5 | cpIn 计算 | 原 cpIn 长度 `Bn > 0.01` 时：`cpIn = -cpOut 方向 × Bn`（**保原柄长**）<br>否则 `cpIn = -cpOut`（等长反向）| L180006-180023 |
6 | 写入 | `{...点, cpOut:{x,y}, cpIn?}`，删掉 `_skipCpIn`，回写 `penPoints[idx]` | L180025-180048 |

**Alt + 拖已有锚点**（`action==="pen-edit"`，L182402）：按 `_penEditDir` 只改 in / out / anchor 之一。

---

## 四、几何：点数组 ⇄ 命令流 ⇄ path d（纯函数）

### 4.1 `ko(points, closed)` — 点 → 命令流（L21127）
```
单点 → [{command:"move-to", params:{x,y}}]
相邻两点 A→B：
  A.cpOut 非零 且 B.cpIn 非零 → curve-to（c1 = A+cpOut, c2 = B+cpIn）
  否则                        → line-to
```
**handle 非零判定**：`N0(v) = |v.x|<1e-8 && |v.y|<1e-8`（L93809-93814）

### 4.2 `aX(commands)` — 命令流 → 点（L20985）
- `move-to` 数量 > 1 → **多子路径**，递归拆分
- 子路径闭合判定：`commands.length>=3` **且** 首尾坐标差 < `1e-6`（L21005）

### 4.3 `cs(commands, closed)` — 命令流 → path d（L21548）
```
move-to  → `M x y`
line-to  → `L x y`
curve-to → `C c1x c1y, c2x c2y, x y`
closed && 段数>1 → 末尾追加 `Z`
全部坐标 toFixed(2)
```

### 4.4 `Xd(pathD)` — path d → 命令流（L21323）
用于"加载已有 brush 图层时反推"（L23439-23449）。

---

## 五、落库：brush 图层字段（L30311-30323，唯一构造出口）

```js
{
  kind: "brush",
  brushPath:   cs(commands, closed),        // 字符串 path d
  _penPoints:  points,                      // 锚点数组（局部坐标）
  _penSmoothPoints: smoothFlags,            // 与 points 等长
  x, y, width, height,                      // 包围盒（局部最小点偏移）
  _brushOriginalWidth, _brushOriginalHeight,
  _pathContent: commands                    // ★ 主数据源（有它就用它渲染）
}
```

### ★ 包围盒计算（易错点，L182740-182768）
**控制点也参与包围盒**：
```
对每个点：纳入 (x,y)
         若 cpIn  存在 → 纳入 (x+cpIn.x,  y+cpIn.y)
         若 cpOut 存在 → 纳入 (x+cpOut.x, y+cpOut.y)
minX=floor(min), minY=floor(min)
width=ceil(maxX)-minX, height=ceil(maxY)-minY
若 width<=0 或 height<=0 → 返回 null（不落库）
```

### 编辑态写回（L101203-101223）
改动锚点后**重算全部字段**（brushPath/_penPoints/_penSmoothPoints/_pathContent/x/y/width/height/两个 Original），
一次 `updateLayer`，然后 `So(true)`（记录历史）。

---

## 六、形状（第二期用，先记录）

| 项 | 内容 | 行号 |
|---|---|---|
类型 | `rect / ellipse / line / polygon / star / triangle` | L68562-68578 |
拖动整形 | `action === "shape-draw"`；`pixelSnapEnabled` 时坐标取整 | L180058-180065 |
落库 | `buildShapeLayer(type, w, h, cornerRadius, sides, starInnerRatio)` | L29564 |
圆角 | 只对尖角倒角；上限 `min(w,h)/2` | L26701/26721/26739 |

---

## 七、渲染（Wy1，L93949，React.memo + SVG）

props（部分）：`points / zoom / editMode / selectedIndices / hoverIndex / draggingHandle /
isDraggingAnchor / isClosed / subpathInfo / smoothPoints / pathD / scaleX / scaleY / flipX / flipY`

| 事实 | 行号 |
|---|---|
锚点圆圈**对所有点无条件绘制**（`points.map` 里没有可见性门控）| L94409 附近 |
`vy`（可见性）**只门控手柄线与手柄圆** | L94383/L94392 |
性能降级：`points.length > 200` → 简化渲染 | L93978 |
命中加速：空间哈希 `sut(points, cellSize)`，`cols=100003` | L93815-93830 |
贝塞尔取点 `_1(p0, p1, t)`：标准三次贝塞尔 + 一阶导 | L93876-93888 |
方向箭头 `zb(x,y,dx,dy,size)`：三角，长 1.35×size，宽 0.85×size | L93859-93874 |

---

## 八、光标（T4，L68545-68600）

| 工具/状态 | 光标 |
|---|---|
`pen` + `editMode==="move"` | `pointer-hei` |
`pen` + 其他（draw） | `pen` |
`shape` + rect | `create-rectangle` |
`shape` + ellipse | `create-ellipse` |
`shape` + triangle/polygon | `create-polygon` |
`shape` + line | `create-xiantiao` |
`shape` + star | `create-xing` |
`hand` | `hand-zhua` |

---

## 九、我们的落点（单出口）

| 源 | 我们的 |
|---|---|
brush 图层的 `_pathContent` | `ContourData._pathContent`（**我们已有该字段**）|
`_penPoints` | `ContourData.points`（`BezierPoint = {x,y,cpIn?,cpOut?}`，**形状一致**）|
`_penSmoothPoints` | `ContourData._penSmoothPoints`（**我们已有**）|
绘制结束 | → 生成/更新**一个轮廓节点**（不造图层）|
编辑态 | 双击轮廓节点进入（我们已有 `nearestOnContour` 等基础）|

**结论：我们的 `ContourData` 与研森 brush 图层是同一套模型** —— 这是能单出口的前提。

---

## 十、本表之外（明确不做，记录备查）

- `O8t`（L182725）：Path2D → canvas → alpha 掩码（像素选区用）
- `potrace`（L19748 等 13 处）：位图转路径
- 布尔运算：依赖 paper.js
- 20+ 顶栏路径动作（描边转轮廓/展平/拆分子路径/反转/连接/拆分/锐角/圆角/对齐 8 种）
- 保留预览开关 `penBaoLiuYuLanRef`
- 18 种图层 kind 中非 brush 的部分
