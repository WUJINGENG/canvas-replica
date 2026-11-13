# 钢笔工具 · 分步实施方案（每步可验证、可回退）

> 依据：`docs/pen-boundary.md`（依赖闭包实测）、`docs/pen-spec.md`（行为规格）。
> 口径：**乙方案**（第一期就带旋转/翻转/缩放六件套），**单出口**（只产轮廓节点）。
> 铁律：**每一步都是一个独立提交，能跑断言、能回退；不做"先写后面再补"。**

---

## 总览

| 步 | 产出 | 依赖 | 验证方式 | 预计量 |
|---|---|---|---|---|
S0 | 目录骨架 + 断言脚手架 | — | 空断言跑通 | 3 文件 |
S1 | `geometry.ts` 纯几何 14 原语 | — | 40 条断言 | ~390 行 |
S2 | `transform.ts` 变换 5 函数 | S1 | 20 条断言 | ~80 行 |
S3 | `land.ts` 落库（Wc/cd/J0/fyt 等价） | S1,S2 | 25 条断言 | ~250 行 |
S4 | `shapes.ts` 9 种形状 | S1 | 30 条断言 | ~350 行 |
S5 | `corners.ts` 圆角 | S1 | 10 条断言 | ~120 行 |
S6 | `ContourData` 加 5 个可选字段 | — | tsc + 兼容断言 | 1 文件 |
S7 | `draft.ts` 状态机（纯函数） | S1 | 20 条断言 | ~200 行 |
S8 | `commitContour.ts` 唯一写入口 | S3,S6 | 10 条断言 | ~70 行 |
S9 | `PenOverlay.tsx` SVG 预览 | S7 | tsc+build+手看 | ~250 行 |
S10 | `usePenTool.ts` + `ToolId` 接入 | S7,S8,S9 | tsc+build+hook断言 | ~180 行 |

**S1-S5 是纯函数层，完全不碰现有代码**（只新增文件）。
**S6 是唯一一处改现有文件**（加可选字段）。
**S7-S10 才开始接线。**

---

## S0 · 目录骨架与断言脚手架

### 做什么
```
src/app/editor/business/pen/
├── geometry.ts        （空导出，占位）
├── transform.ts
├── land.ts
├── shapes.ts
├── corners.ts
├── draft.ts
├── commitContour.ts
├── PenOverlay.tsx
└── usePenTool.ts
scripts/assert-pen.mjs        （统一断言入口，按 --layer 分跑）
```

### 验证命令
```powershell
cd D:\应用盘\CanvasReplica
node scripts/assert-pen.mjs --layer=all      # 应输出「0 条断言，通过」
npx tsc --noEmit                              # exit 0
```

### 通过标准
- 目录建好、9 个空文件存在
- 断言脚本能跑（0 条也不算失败）
- tsc 通过

### 回退
删除 `src/app/editor/business/pen/` 与 `scripts/assert-pen.mjs` 即可。

---

## S1 · `geometry.ts`（纯几何 14 原语）

### 做什么
| 函数 | 源码 | 断言点 |
|---|---|---|
`isCoincident(a,b,eps=1e-8)` | `zc` L20557 | 相等/边界/不等 |
`isZeroVector(v,eps=1e-8)` | `Q5` L20560 | 零/非零/边界 |
`moveTo(pt)` | `bo` L20563 | 结构 `{command:"move-to",params}` |
`lineTo(pt)` | `fs` L20572 | 同上 |
`curveTo(pt,c1,c2)` | `Os` L20581 | 参数顺序 c1x/c1y/c2x/c2y |
`endpointOf(cmd)` | `Kr` L20594 | 三种命令都能取 x/y |
`hasHandle(v)` | `m1` L26560 | >1e-6 才算有柄 |
`pathDIsClosed(d)` | `Qz` L26561 | `/z\s*$/i` |
`isZeroHandle(v)` | `N0` L93809 | <1e-8；`null/undefined` → true |
`bboxOfAnchors(pts)` | `Pg` L62217 | **20 段贝塞尔采样**（不是取控制点） |
`commandsToPathD(cmds,closed)` | `cs` L21548 | `toFixed(2)`、闭合加 `Z` |
`anchorsToCommands(pts,closed)` | `ko` L21127 | 双柄→curve，否则 line |
`commandsToAnchors(cmds)` | `aX` L20985 | 多子路径拆分 |
`translateCommands(cmds,map)` | `k0` L20945 | c1/c2 一起偏移 |

### 关键断言（必须有，否则这步不算过）
```
1. bboxOfAnchors：一条明显鼓起的曲线，采样包围盒 < 控制点包围盒
   （证明用的是采样，不是取控制点）
2. commandsToPathD：坐标小数位恰为 2（如 12.3456 → "12.35"）
3. anchorsToCommands：两点都无柄 → line-to；两点都有柄 → curve-to
4. commandsToAnchors：两条 move-to → 得到两个子路径
5. isZeroHandle(null) === true          // L93813 的兜底
6. translateCommands：c1x/c1y/c2x/c2y 全部跟着偏移
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=geometry     # 40 条
npx tsc --noEmit
```

### 通过标准
- 40 条全过
- **不改任何现有文件**

### 回退
单文件删除，无副作用。

---

## S2 · `transform.ts`（变换 5 函数）

### 做什么
| 函数 | 源码 | 说明 |
|---|---|---|
`scaleOf(layer)` | `ZS` L93494 | `{x:width/origW, y:height/origH}`，origW<=0 → 1 |
`rotateAround(p, center, rad)` | `SU` L93481 | 标准旋转 |
`toWorld(local, layer)` | `F0` L93498 | 缩放→翻转→旋转→平移 |
`toLocal(world, layer)` | `fx` L93520 | 逆运算 |
`recomputeBox({minX,minY,maxX,maxY}, layer)` | `X0t` L93542 | 新 x/y/w/h/origW/origH |

### 关键断言
```
1. toWorld / toLocal 互逆（4 组随机点 × 4 种变换 = 16 组，误差 <1e-6）
2. 无变换层：toWorld(p) = p + {layer.x, layer.y}
3. 旋转 90° 的中心点不变
4. flipX：x 镜像（x + w - x）
5. recomputeBox 无变换：新 x = 旧 x + minX
6. recomputeBox 旋转 90°：宽高互换后 x/y 补偿正确
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=transform    # 20 条
```

### 通过标准
- 20 条全过
- 互逆性 16 组全部误差 <1e-6

### 回退
单文件删除。

---

## S3 · `land.ts`（落库）

### 做什么
| 函数 | 源码 | 说明 |
|---|---|---|
`bboxOfCommands(cmds)` | `Wc` L20887 | 命令流包围盒（贝塞尔采样） |
`smoothFlagsOf(cmds, pts)` | `cd` L22398 | 从命令流反推每个点是否平滑 |
`commitPath(layer, cmds, extra)` | `J0` L99703 | **落库总线**：平移→锚点→重算变换→全字段 |
`buildBrushLayer(points, opts)` | `fyt` L211288 | **绘制落库**：包围盒→局部化→闭合判定 |

### 关键断言（这步最重要）
```
1. buildBrushLayer 闭合判定：首尾距离 9px → 闭合；11px → 不闭合   // L211307 阈值 10
2. buildBrushLayer 输出字段齐全（12 个）：id/kind/title/brushPath/fillColor/
   strokeColor/strokeWidth/x/y/width/height/_brushOriginalWidth/
   _brushOriginalHeight/_brushPoints/_penPoints/_penSmoothPoints/_pathContent
3. _penPoints 是局部坐标（最小点 = 0,0）而 _brushPoints 是世界坐标
4. _penSmoothPoints 初值：两柄反向等长(|sum|<0.5) → true，否则 false
5. commitPath 输出 _penPoints 与 _pathContent 一致（aX(pathContent) == penPoints）
6. commitPath 在旋转层上：x/y 用两次变换相减补偿（同 X0t）
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=land         # 25 条
```

### 通过标准
- 25 条全过
- 闭合阈值边界 9px/11px 都测到

### 回退
单文件删除。

---

## S4 · `shapes.ts`（9 种形状）

### 做什么
| 函数 | 源码 |
|---|---|
`shapePathD(type, w, h, opts)` | `va` L29349 分派 |
`arcPathD(w,h,sweep,ratio,startAngle)` | `P0` L29377 |
`roundedPolygonPathD(w,h,sides,radius)` | `ret` L29652 |
`roundedStarPathD(w,h,points,innerRatio,radius)` | `iet` L29693 |
`polygonVertices(w,h,n)` | `O0` L29432 |
`starVertices(w,h,n,ratio)` | `Nu` L29470 |
`roundedRectPathD(w,h,r)` | `Att` L26743 |
`buildShape(type, opts)` | `buildShapeLayer` Page L10834 |

### 9 种形状（源码实证，比最初统计多 3 种）
`rect` / `ellipse` / `line` / `triangle` / `polygon` / `star` / `bubble` / `arrow-left` / `arrow-right`

### 关键断言
```
1. 9 种形状各生成合法 path d（以 M 开头，rect/ellipse 等闭合带 Z）
2. 圆角矩形 r=0 时是 4 段直线，r>0 时含 Q 命令
3. 多边形 sides=3/5/30 顶点数正确；sides 越界夹到 3-30
4. 星形 starInnerRatio=0.45 时 10 个顶点交替半径
5. 圆角上限：rect 的 r 被夹到 min(w,h)/2
6. ellipse 的 arcSweep<360 时是扇形（含 A 命令）
7. buildShape 输出 kind:"shape"、cornerRadius:0、triangle/polygon 带 sides
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=shapes        # 30 条
```

### 通过标准
- 30 条全过
- 9 种形状的 path d 全部是合法 SVG

### 回退
单文件删除。

---

## S5 · `corners.ts`（圆角）

### 做什么
`roundedCornerCommands(points, closed, radius)` ← `Ctt` L26595
`renderPathD(layer)` ← `Eu` L26698（四种优先级）

### 关键断言
```
1. 只对「两侧都是尖角」的点倒角（有柄的点跳过）
2. 切线长 = min(radius/tan(半角), 邻边×0.49)
3. 半径 0 → 等于不加圆角
4. renderPathD 优先级：圆角>0且闭合 → 圆角；否则 pathContent；否则 penPoints；否则 brushPath
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=corners       # 10 条
```

---

## S6 · `ContourData` 加字段（唯一改现有文件的一步）

### 做什么
`contour/algo/contourPipeline.ts` 的 `ContourData` 增加 **5 个可选字段**：
```ts
rotation?: number;      // 旋转角度（度）
flipX?: boolean;        // 水平镜像
flipY?: boolean;        // 垂直镜像
sx?: number; sy?: number;   // 缩放比（实际尺寸/原始尺寸）
originalWidth?: number; originalHeight?: number;
worldPoints?: BezierPoint[]; // 世界坐标锚点（与 points 局部坐标并存）
```
**全部可选**，老数据读到 `undefined` → 按"无变换"处理。

### 验证命令
```powershell
npx tsc --noEmit                       # 必须 0 错误
node scripts/assert-pen.mjs --layer=compat    # 兼容断言
```

### 关键断言
```
1. 不含新字段的旧 ContourData 对象仍能满足类型（tsc 证明）
2. 有新字段时 toWorld/toLocal 正确
3. 读旧数据 → 按无变换换算，位置与字段缺失前一致
```

### 通过标准
- tsc 0 错误
- 现有 20 个 golden 用例**全部仍通过**（`node test/costing-golden/compare.mjs`）
- 现有轮廓相关断言仍通过

### 回退
删掉那 5 行字段定义。

---

## S7 · `draft.ts`（状态机，纯函数）

### 做什么
```ts
type PenDraft = { points; closed; hover; draggingIndex; editDir; lastClickTime; lastClickPos };
type PenEvent = down | move | up | dblclick | esc | enter;
reducePen(draft, event, ctx): { draft, commit?: PenResult }
```

### 关键断言（10 条交互规则，全部来自源码）
```
1. 单击 → 加一个点
2. Shift+单击 → 方向吸附 45°（L179138-179149）
3. 点首点（距首点 ≤ 7/zoom）→ 闭合（L179150）
4. 点末点 → 拖手柄状态
5. 点中间点 → 删掉该点（L179238）
6. 双击（<400ms 且 <6px）→ 结束不闭合（L179127-179132）
7. 拖 <20px 且新点无柄 → 不生成手柄（L179979）
8. 拖 handle 时 cpIn = -cpOut 反向等长（L180006-180024）
9. 拖 handle + Shift → 45° 吸附（L179993）
10. Esc → 取消整个 draft
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=draft         # 20 条
```

### 通过标准
- 20 条全过
- 状态机可回放（同样事件序列 → 同样结果）

---

## S8 · `commitContour.ts`（唯一写入口）

### 做什么
```ts
toContourData(penResult, canvasCtx): ContourData   // 唯一造 ContourData 的地方
```

### 关键断言
```
1. 输出字段与 ContourData 定义一致
2. closed 状态正确写入
3. 局部坐标进 points、世界坐标进 worldPoints
4. rotation/flipX/flipY/sx/sy 正确写入
5. 12 列以外的字段不丢
```

### 验证命令
```powershell
node scripts/assert-pen.mjs --layer=commit        # 10 条
```

---

## S9 · `PenOverlay.tsx`（SVG 预览）

### 做什么
照 `Wy1`（L93949）实现：
- 路径轮廓线
- 锚点圆（5/6px，随 zoom 缩放）
- 手柄线与柄圆（3px）
- 橡皮筋线（到鼠标位置）
- 闭合指示（高亮首点）
- `points>200` 降级（L93978）

### 验证命令
```powershell
npx tsc --noEmit
npm run build
node _tools/s1160-hook-order.mjs  # hook 顺序
```

### 通过标准
- tsc/build 通过
- hook 顺序断言通过
- 视觉需人工看（**不模拟鼠标**）

---

## S10 · `usePenTool.ts` + 工具接入

### 做什么
1. `useCanvasToolState.ts` 的 `ToolId` 加 `"pen"`
2. `CanvasTools.tsx` 加钢笔按钮
3. `EditorStage.tsx` 挂 `PenOverlay` + 事件
4. 装配：事件 → `reducePen` → `commitContour` → 生成/更新轮廓节点

### 验证命令
```powershell
npx tsc --noEmit
npm run build
node _tools/s1160-hook-order.mjs
node scripts/assert-pen.mjs --layer=all
node scripts/assert-asset-library.mjs
```

### 通过标准
- 全部断言通过
- **需要你手测**（按项目规矩，我不模拟鼠标）

---

## 关键风险与对策

| 风险 | 对策 |
|---|---|
L1 断言写不出来 | 说明源码没读透 → 回去读，不许"看着对" |
S6 改动导致现有功能坏 | 只加可选字段；跑 20 个 golden 用例 |
S10 事件与现有工具抢 | 只在 `tool === "pen"` 时接管，事件边界显式判断 |
视觉不对 | 交你手测截图，我按像素改 |

## 提交纪律

每步一个 commit，commit message 写明：
- 对应源码行号
- 断言条数
- 是否改现有文件
