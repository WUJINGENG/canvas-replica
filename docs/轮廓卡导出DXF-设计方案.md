# 轮廓卡「导出 DXF」设计方案

> 状态：**已实现（2026-11-25），待跑 `npm run check:contourdxf` 与手工验证**。依据 = 源项目 `D:\应用盘\CostPro-AI` 实读 + CanvasReplica 现状实读。
> 文中 `源:` 指 CostPro-AI，`新:` 指 CanvasReplica。

## 0. 已定口径（用户 2026-11-25）

| # | 口径 | 实现 |
|---|---|---|
| Q1 缩放 | ~~长短边分别缩放，外框 = 卡上宽×高 mm~~ → **GB-16（2026-11-26）改为：摆正 → 外接框 → 等比出 mm**（本图校准优先，否则按行尺寸长边定比例）；行尺寸只核对 | `geometry.ts partShapeOf`：按最小外接矩形旋正 → 量旋正后实测外接框 → 等比缩放；**排版与导出共用这一个实现** |
| Q1′ 尺寸核对 | ~~拉伸 > 2% 提示~~ → 几何与行尺寸差超过 **max(±2%, ±3mm)**（长对长、短对短）在导出提示里点名，照常按几何导出 | `PartShape.check`（`checkSize`）；`planSummary` 列前 2 条 |
| Q4 未标定 | 既没校准本图、也没有参考尺寸（行 / 卡上）→ 跳过 + 提示 | `reason: "uncalibrated"` |
| Q5 范围 | 全部帧 | `allContours(frames)` |
| Q2/Q3 | 按名称分桶；Area 不扣孔 | 照源 |

**代价（如实登记）**：卡上宽高比 ≠ 图形自身比例时，形状（曲线、孔位）随之非等比变形；外框始终一致。正常提取的轮廓两者一致，只有手改宽/高且未锁比例才明显——由 Q1′ 提示兜住。近正方形件长短边易互换，可能出图转 90°，外框尺寸不受影响。

**文件清单**：`business/contour/export/{gbk,dxfWrite,naming,geometry,annotate,saveBlobAs,exportContourDxf}.ts`；`nodes/contourNode.tsx`（底部「导出 DXF」按钮）；`scripts/assert-contour-dxf.ts`；`package.json` `check:contourdxf`。

---

## 1. 源项目怎么做的（证据）

| 关注点 | 源项目做法 | 位置 |
|---|---|---|
| 入口 | Contour 页按钮 `handleExportDXF`，只导 `status==='preview' && contours>0` 的作业；提取中导出要 confirm | 源: `contourforge/components/ImageProcessor.tsx:3936-3955` |
| 分桶 | **按名称 `partName` 分桶**，一桶一个 DXF（2026-10-05 由「名称+类别」改成只按名称，避免撞名 `-2`） | 同上 `:3957-4010` |
| DXF 文件名 | 模板固定 `{name}` → `9MM.dxf`；非法字符 `\/:*?"<>|`+控制符过滤；全空兜底 `parts`；同名加 `-2/-3` | 源: `utils/dxfNaming.js`、`ImageProcessor.tsx:4259-4268` |
| ZIP 名 | 单桶直接 `.dxf`；多桶 `型号编码.zip`（`splitSheetKey(model).code`，缺失 `DXF.zip`） | `ImageProcessor.tsx:4312-4321` |
| 图层 | **图层名 = 子部件名称 `label`**（空→`partName`→`轮廓`），ET 排料按图层认片名 | `:4033` |
| 件内文字 | TEXT，同图层，**形心处**居中，字高 = `min(物理宽,高)×0.04`，行距 1.5×，自上而下 4 行：①物料名称 `partName`（有才写）②`片名: 宽x高 cm`（物理 mm÷10，1 位小数）③`Qty: 件数` ④`Area: x.xx m2`（或 `sq ft`，按作业 areaUnit；面积=轮廓多边形真实面积） | `:4133-4174` |
| 件数 | `copyCount` 份逐个复制，横向间距 `1.3×件宽`；每条轮廓一行，行距 `1.5×max(上一行高, 本行高)`，`containerH` 下限 `min(物理宽高)×0.2` | `:4011-4090` |
| 几何 | 外轮廓：`contourToExportPolyline(c,20)`（含**圆角 cornerRadius**、贝塞尔 20 段采样）；按**最小外接矩形 rect** 旋正，长边/短边**分别**缩放到物理长/短；y 翻转 | `:1062`、`:4017-4064` |
| 孔洞 | 同一套变换，**反转成顺时针**，同图层写 POLYLINE | `:4094-4130` |
| 字节格式 | **R12（AC1009）+ `$DWGCODEPAGE ANSI_936` + GBK 字节**；`$INSUNITS=4`（mm）；**不写 TABLES 段**；POLYLINE+VERTEX+SEQEND（不用 LWPOLYLINE）；无依赖 GBK 反查表，查不到写 `?` | 源: `contourforge/lib/dxfWrite.ts` |
| 保存 | `saveBlobAs`：优先 `showSaveFilePicker`，取消=静默返回，失败回退 `<a download>` | 源: `utils/saveBlobAs.js` |
| 附加 | 导出体检日志；送 Layout 待排箱（切片 ≤9000 实体、切片不写 TEXT）；反查用料表 rid | `:4196-4438` |

> 每一条 ★ 注释都是用户实测后定的口径（乱码、单位、撞名、TABLES 导致实体丢失），**全部照搬，不重新发明**。

---

## 2. 新项目现状（与源的差异）

| 项 | 新项目 | 影响 |
|---|---|---|
| 轮廓数据 | `contourNode` 多帧 `frames[].contours[]`，字段 `label/partName/partRowId/partCategory/sizeText/copyCount/physicalWidth/physicalHeight/holes/visible/rect/cornerRadius` 与源同名 | 可直接复用 |
| 几何换算 | ~~`layout/contourParts.ts`（4 段采样、只按宽缩放、不处理孔/圆角/旋正）~~ **GB-16 已删**，排版改用 `geometry.partShapeOf` | — |
| 型号 | 画布级 `CanvasDoc.modelNumber`（`business/types.ts:17,97`），BOM 导出已在用 | 用于 ZIP 名 |
| 依赖 | 已有 `fflate`（bomExport 在用），无 GBK 编码器、无 DXF 写出器、无 saveBlobAs | 需新增两个纯模块 |
| 按钮区 | 卡底 `contour-footer-actions`：提取轮廓 / 生成轮廓 / 自动·手动 | 导出按钮加在这里 |
| 排版待排箱 | 新项目排版走「排版卡 ← 轮廓卡连线」，**没有待排箱** | 源的「送待排箱、切片、反查 rid」**不移植** |

---

## 3. 架构

```
contourNode.tsx  ──(点「导出 DXF」)──▶ business/contour/export/exportContourDxf.ts   ← 编排（唯一入口）
                                          │
                ┌─────────────────────────┼──────────────────────────────┐
                ▼                         ▼                              ▼
 contour/export/geometry.ts     contour/export/naming.ts      contour/export/dxfWrite.ts
 轮廓→mm 折线(外轮廓+孔)        DXF名/ZIP名/图层名/安全化     R12+GBK 字节流（源文件逐字搬）
 rect 旋正+长短边分别缩放        （源 dxfNaming 逐字口径）     + gbk.ts（反查表）
 圆角+20段采样，孔反向
                ▼
 contour/export/annotate.ts   件内 4 行文字（位置/字高/内容）
                                          │
                                          ▼
                              util/saveBlobAs.ts（源逐字搬，通用）+ fflate.zipSync
```

**原则**
- 全部是**纯函数**（除 saveBlobAs），可在 esbuild 断言里直接测；按钮只调 `exportContourDxf(frames, ctx)`。
- ~~不改 `layout/contourParts.ts`~~ **GB-16 已改口**：两套几何让排版与导出尺寸不一致（斜放件、圆角件、高不对都查不出），用户定「几何是尺寸唯一来源」→ 删 contourParts，排版与导出共用 `partShapeOf`。代价：已有排版结果的几何会变，需要重排（P4 过期判定会标出来）。
- 导出是**只读动作**：不写节点数据、不触发 flow 传播、不影响排版卡。

### 3.1 模块职责与接口

```ts
// geometry.ts
export type MmPolyline = Array<{ x: number; y: number }>;
export type ExportShape = { outer: MmPolyline; holes: MmPolyline[]; wMm: number; hMm: number; areaMm2: number; calibrated: boolean };
export function contourToExportShape(c: ContourLike, samplesPerCurve = 20): ExportShape | null;

// naming.ts
export const DXF_NAME_TEMPLATE = "{name}";
export function safeName(s: string): string;                 // \/:*?"<>| + 控制符
export function dxfFileNameOf(name: string): string;          // 空 → "parts.dxf"
export function zipFileNameOf(modelNumber: string): string;   // 编码段大写；空 → "DXF.zip"
export function layerNameOf(c: ContourLike, index: number): string; // label → partName → `轮廓 n`
export function uniqueName(used: Set<string>, base: string, ext: string): string; // -2/-3

// annotate.ts
export function annotationLines(c, shape, areaUnit): string[];      // 4 行
export function annotationPlacement(shape, physW, physH): { x; y; height; lineGap };

// dxfWrite.ts —— 源 buildDxfBytes 原样
export function buildDxfBytes(input: { polylines; texts }): Uint8Array;

// exportContourDxf.ts
export type ExportPlan = { files: Array<{ fileName; bytes; contours: number }>; skipped: SkipItem[]; downloadName: string };
export function planContourDxf(frames, ctx: { modelNumber: string; areaUnit: "m2" | "ft2" }): ExportPlan;   // 纯
export async function exportContourDxf(frames, ctx): Promise<{ ok; canceled?; plan }>;           // 打包+保存
```

---

## 4. 命名规则（照源，固定，不做配置）

| 对象 | 规则 | 例 |
|---|---|---|
| 分桶键 | `partName.trim()`（物料名称） | 9MM |
| DXF 文件 | `safeName(partName)` + `.dxf`；空 → `parts.dxf`；重名 → `-2`、`-3` | `9MM.dxf` |
| 单桶 | 直接下载该 `.dxf` | `SG304真皮.dxf` |
| 多桶 | ZIP，名 = 型号编码（`splitSheetKey` 取编码段，大写，去非法字符） | `KS1234.zip` |
| 型号缺失 | `DXF.zip` | |
| 图层 | `label || partName || 轮廓 n`（`safeName` 后；空 → `0`） | 靠背 |

> 新项目需要 `splitSheetKey`：先查新项目是否已有同名工具（BOM 导出的 `buildBomFileName` 可能已带），有则复用，没有则从源 `utils/sheetKey.js` 搬，**只一处**。

---

## 5. 件内文字（照源）

- 图层 = 该件图层；TEXT 水平居中（72=1，对齐点 11/21）。
- 位置：外轮廓**多边形形心**（面积为 0 时退到件外接框中心）；首行 y = 形心 + 1.5×字高，逐行下移 1.5×字高。
- 字高 = `min(物理宽, 物理高) × 0.04`（mm）。
- 内容：
  1. `partName`（为空则省略此行）
  2. `{label}: {宽/10}x{高/10} cm`（物理 mm，1 位小数）
  3. `Qty: {copyCount}`
  4. `Area: {面积/1e6 两位} m2` 或 `sq ft`（面积 = 外轮廓真实面积，**不扣孔**，照源）
- 每个复制件都写一套文字（源如此）。
- 中文：GBK 编码；GBK 表里没有的字（如生僻字、emoji）写 `?`，并计入导出提示。

> ⚠ 待确认：第 4 行源用的是外轮廓面积（不扣孔），与新项目「净面积」口径可能不一致——默认照源，见 §8 Q3。

---

## 6. 导出范围与边界

| 情况 | 处理 | 理由 |
|---|---|---|
| 多帧 | 所有帧的轮廓**合在一起**按名称分桶（源按作业遍历同理）；行间按帧顺序排 | 与排版卡取数一致 |
| `visible===false` | **跳过**，计入 skipped「已隐藏」 | 与排版 `contourToPart` 同口径；隐藏=不要 |
| 点数 <3 / 面积≈0 | 跳过，skipped「几何无效」 | 源体检同口径 |
| `physicalWidth/Height` 缺（=0） | **跳过**，skipped「未标定物理尺寸」 | 像素当 mm 导出会产生错误尺寸的 CAD 文件，比少一件更危险；源在这种情况下会算出 NaN/Infinity |
| `partName` 空 | 归入 `parts` 桶（文件 `parts.dxf`），提示条数 | 源兜底口径 |
| 未绑定行（无 `partRowId`） | **照常导出**，提示「n 条未绑定」 | 导出只要几何+名称，不依赖绑定；但提醒用户名称可能不是用料表的 |
| `copyCount` 非法 | `max(1, round)` | 与卡片输入同口径 |
| 提取中（busy） | 按钮禁用，title 说明 | 新项目单卡提取是同步状态，不必像源那样 confirm 部分导出 |
| 全部被跳过 | 不下载，notice 列出原因分布 | 不出空文件 |
| 用户取消另存为 | 静默返回，不报错 | 源口径 |
| `showSaveFilePicker` 不可用/异常 | 回退 `<a download>` | 源口径 |
| 只读/无编辑权限 | **允许导出**（导出不改数据） | 与 BOM 导出一致；与「提取轮廓」需 editable 不同 |
| 实体数很大 | 不切片（磁盘文件给 CAD 用，无上限）；仅在 >10000 时 notice 提示「原版 sparrow 导入有 1 万实体上限」 | 源结论：切片只给 sparrow 用，新项目没有这条链 |
| 文件名含 Windows 保留名（CON、PRN、AUX、NUL、COM1…） | 加前缀 `_` | 源未处理，属 Windows 真实边界，补上（纯命名层，不影响口径） |
| 坐标非有限数 | `num()` 写 `0`（源逐字） | 不写坏字节 |

导出完成 notice：`已导出 3 个 DXF（38 件）· 跳过：隐藏 2、未标定 1 · 未绑定 4`。

---

## 7. 关联与引用（会碰到 / 不会碰到）

**新增**
- `business/contour/export/{geometry,annotate,naming,dxfWrite,gbk,exportContourDxf}.ts`
- `util/saveBlobAs.ts`（通用；BOM 导出以后可改用，本次不动 BOM）
- `scripts/assert-contour-dxf.ts` + `package.json` 脚本 `check:contourdxf`

**修改**
- `business/nodes/contourNode.tsx`：`contour-footer-actions` 加一颗「导出 DXF」按钮（disabled = 无可导轮廓 || busy；title 写清会导出多少、跳过多少）；结果写 notice。
- 型号来源：`BodyDoc.canvasIdentity`（BOM 已用 `id?.modelNumber`，`BomNode.tsx:177`）——不新增传参链路。
- `areaUnit`：先查轮廓参数（新 `contourPipeline.ts:173` 有 `areaUnit`），取卡片参数，缺省 `m2`。

**不动（显式声明）**
- 排版卡、用量账本、flow derivers：导出是只读旁路（GB-16 起与排版共用几何函数，但导出仍不写节点）。
- 后端：纯前端完成（源也是前端）；不新增接口。
- 不移植源的「送待排箱 / 切片 / 反查 rid / 已导出标记」：新项目没有这些消费者，搬过来就是死代码。

**复用而非复制**
- 贝塞尔采样：`geometry.ts` 需要 20 段 + 圆角。先查新项目 `pen/corners.ts`（`cornerRadius` 圆角已有实现）与 `contour/render.ts` 是否已有「锚点→命令→采样」函数，有则引用；`contourParts.flattenContour` 只能做 4 段且无圆角，不复用。
- `minAreaRect`：新 `contour/algo/autoAlign.ts:74` 已有（未导出），改为导出复用；轮廓上已有 `rect` 时优先用 `rect`（源 `c.rect || getMinAreaRect`）。

---

## 8. 待你确认的口径

| # | 问题 | 默认（照源） |
|---|---|---|
| Q1 | 缩放口径：源按 rect **长短边分别**缩放到物理长/短（可能轻微非等比），排版按**宽度等比**。导出跟源？ | 跟源（CAD 尺寸与卡上「宽/高 mm」严格一致） |
| Q2 | 分桶：只按名称（同名不同类别混一个文件）？ | 只按名称 |
| Q3 | Area 行用外轮廓面积（不扣孔）？ | 不扣孔 |
| Q4 | 未标定物理尺寸的轮廓：跳过（我的建议）还是按像素导出？ | 跳过 + 提示 |
| Q5 | 范围：导**全部帧**，还是只导**当前帧**？ | 全部帧 |

---

## 9. 测试（`scripts/assert-contour-dxf.ts`）

1. **字节格式**：HEADER 含 `AC1009`、`ANSI_936`、`$INSUNITS/70/4`；无 `TABLES`；POLYLINE/VERTEX/SEQEND 配对；以 `EOF` 结尾。
2. **GBK**：`9MM夹板` → 字节用 `TextDecoder('gbk')` 解回原文；emoji → `?`。
3. **与源逐字节一致**：同一组轮廓（固定输入）喂源 `buildDxfBytes` 与新 `buildDxfBytes`，字节完全相等（esbuild 直接引源文件，类似 netusage 测试引后端）。
4. **几何**：矩形轮廓 物理 600×400 → 外接框 600×400（±0.01）；旋转 30° 的矩形旋正后同上；带孔 → 孔为顺时针、在外轮廓内；圆角 r>0 → 点数 > 锚点数。
5. **命名**：`a/b:c` → `abc.dxf`；空 → `parts.dxf`；重名 → `-2`；`CON` → `_CON.dxf`；`KS1234 · 功能沙发` → `KS1234.zip`；空型号 → `DXF.zip`。
6. **文字**：4 行内容、字高 = min×0.04、首行 y = 形心 + 1.5h；partName 空 → 3 行。
7. **边界**：隐藏/未标定/点数不足 → 进入 skipped 且不出现在字节里；全部跳过 → 不产生文件。
8. **件数**：copyCount=3 → 3 份外轮廓 + 3 套文字，横向间距 1.3×件宽。
9. **手工**：导出后用 AutoCAD/ET 打开：中文图层与文字不乱码、单位 mm、尺寸与卡片一致；再把文件拖回新项目 DXF 卡解析（回环，源曾遇到 TABLES 导致解析 0 实体）。
