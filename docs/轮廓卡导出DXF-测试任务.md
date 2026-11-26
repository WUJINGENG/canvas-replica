# 给测试 Agent 的任务：轮廓卡「导出 DXF」编译 + 断言 + 手工验证

> 交付物：`docs/轮廓卡导出DXF-测试报告.md`（格式见文末）。
> 设计依据：`docs/轮廓卡导出DXF-设计方案.md`（先通读 §0、§6、§9）。

---

## 0. 硬规则（违反任何一条，本次测试作废）

1. **所有文件一律 UTF-8 读写**。本仓库文件含中文；Windows 默认 GBK 会把文件写成乱码（2026-11-25 已发生过一次：`exportContourDxf.ts` 注释整段乱码、吞掉一个右括号）。
   - PowerShell：`Get-Content -Encoding UTF8` / `Set-Content -Encoding UTF8`；Node：`fs.readFileSync(p, "utf8")`；Python：`open(p, encoding="utf-8")`。
   - 禁止用编辑器"另存为"或任何未显式指定编码的方式改文件。
2. **只测不改**。下列文件**不许修改**；编译/断言失败时只记录（文件、行号、原文报错、你的判断），不要自己修：
   - `src/app/editor/business/contour/export/*.ts`
   - `src/app/editor/business/nodes/contourNode.tsx`
   - `scripts/assert-contour-dxf.ts`
   - `docs/轮廓卡导出DXF-设计方案.md`
   - 唯一例外：若失败原因**明确是测试脚本的构建参数**（如 esbuild 找不到 `../../CostPro-AI/...`），可以只改 `package.json` 里 `check:contourdxf` 那一行，并在报告里写明改了什么、为什么。
3. **证据优先**：每一条结论都贴原始输出（命令 + 输出原文），不要只写"通过"。不能执行的项写"未执行 + 原因"，不得推测结果。
4. 不要 `git checkout` / `git stash` / `git reset` 任何文件。

---

## 1. 开始前：确认文件完好（防上次的事故）

在 `D:\应用盘\CanvasReplica` 下执行并贴输出：

```powershell
git status --short -- src/app/editor/business/contour/export src/app/editor/business/nodes/contourNode.tsx scripts/assert-contour-dxf.ts package.json docs/轮廓卡导出DXF-设计方案.md
git diff --stat -- src/app/editor/business/nodes/contourNode.tsx package.json
```

再用 Node 检查乱码与括号（贴输出）：

```powershell
node -e "const fs=require('fs'),p='src/app/editor/business/contour/export/';for(const f of fs.readdirSync(p)){const t=fs.readFileSync(p+f,'utf8');const bad=(t.match(/[锛銆鐨涓鍙浠璁绠鏄鈥鍚閿]/g)||[]).length;console.log(f,t.length,'乱码字符',bad,'()',(t.match(/\(/g)||[]).length,(t.match(/\)/g)||[]).length,'{}',(t.match(/\{/g)||[]).length,(t.match(/\}/g)||[]).length)}"
```

期望：7 个文件（annotate / dxfWrite / exportContourDxf / gbk / geometry / naming / saveBlobAs），乱码字符全为 0，括号两两相等。**不满足就停下，直接出报告**。

---

## 2. 编译与构建

```powershell
npx tsc --noEmit
npm run build
```

- 贴完整报错（若有）。重点关注：
  - `geometry.ts` 里 `roundedCornerCommands(...)` → `sampleCommands(...)` 的类型转换；
  - `contourNode.tsx` 新增的 `onExportDxf` / `exportableCount` / 按钮。
- 若 `tsc` 报的错**在本次新增文件之外**（历史遗留），单独列出，注明"与本次无关"的证据（例如 `git stash` 不允许 → 改为：指出报错文件不在本次改动清单中，且 `git log -1 -- <文件>` 早于今天）。

---

## 3. 断言

```powershell
npm run check:contourdxf
```

- 期望最后一行：`轮廓导出 DXF：N 通过 / 0 失败`。
- 失败的每条贴原文（脚本会打印 `✗ 名称` + 实际值）。
- 断言分组（便于定位）：1 字节格式 / 2 GBK / 3 与源项目逐字节一致 / 4 几何（外框 = 宽×高、旋转、竖放、曲线、孔、圆角、拉伸量、失败原因）/ 5 命名 / 6 文字 / 7 编排。
- 第 3 组直接引 `../../CostPro-AI/src/contourforge/lib/dxfWrite.ts`；若因路径/打包失败，按 §0.2 例外处理并说明。

回归（确认没碰坏既有链路，贴最后几行）：

```powershell
npm run check:netusage
npm run check:utilcontract
```

---

## 4. 手工验证（需要浏览器 + 后端 :3001）

> AGENTS.md 规定 AI 不能代替真实点击；做不到就写"未执行"，交给用户。能做的写清用的什么工具。

准备：一张画布，含模板图片 → 轮廓卡（已提取，≥2 种物料名称、≥1 条带孔或圆角、≥1 条 copyCount=2），画布有型号（如 KS1234）。

| # | 操作 | 期望 |
|---|---|---|
| M1 | 看轮廓卡底部 | 有「导出 DXF」按钮；悬停 title 显示「导出 DXF（n 条，全部图）…」 |
| M2 | 把所有轮廓隐藏 | 按钮禁用，title「没有可导出的轮廓：轮廓被隐藏，或没填「宽/高 mm」」 |
| M3 | 恢复显示，点导出 | 弹系统另存为，默认名 `KS1234.zip`（多物料）或 `<物料名>.dxf`（单物料） |
| M4 | 另存为点取消 | 无报错提示，卡片无变化 |
| M5 | 导出完成 | 底部提示「已导出 x 个 DXF（y 件）…」，跳过/未绑定数量与实际一致 |
| M6 | 未绑定轮廓：把高 mm 改成明显不同比例（解锁比例），再导出 | 提示含「⚠ 1 条几何尺寸与行尺寸超出容差：<片名>（几何 … · 卡上 … ⚠ 短边差 … mm）」，形状不被拉伸 |
| M7 | 只读打开画布（无编辑权限） | 按钮仍可用，能导出 |
| M8 | 解压 ZIP | 每个物料一个 `.dxf`；同名出现 `-2`；无 `.dxf` 空名文件 |
| M9 | AutoCAD / ET / LibreCAD 打开任一 DXF | 中文图层名、文字不乱码；单位 mm；某件外框（测量）= 卡上宽×高（±0.1 mm）；孔可见；每件 3–4 行文字在件中心 |
| M10 | 把导出的 DXF 拖进新项目的 DXF 卡 | 能解析出零件（实体数 > 0），零件数 = 导出件数 |
| M11 | 打开浏览器控制台 | 导出全过程无红色报错 |

M9 没有 CAD 软件时：用 Node 读字节验证（贴输出）：

```powershell
node -e "const b=require('fs').readFileSync(process.argv[1]);const t=new TextDecoder('gbk').decode(b);console.log(t.slice(0,200));console.log('POLYLINE',(t.match(/\nPOLYLINE\n/g)||[]).length,'TEXT',(t.match(/\nTEXT\n/g)||[]).length,'TABLES',t.includes('TABLES'))" <导出的.dxf路径>
```

---

## 5. 报告格式（`docs/轮廓卡导出DXF-测试报告.md`，UTF-8）

```
# 轮廓卡导出 DXF 测试报告
日期 / 执行者 / 环境（Node 版本、浏览器、CAD 软件）

## 结论
一句话：可交付 / 有阻断问题（列编号）

## 1. 文件完好性   ✅/❌  + 原始输出
## 2. tsc / build   ✅/❌  + 原始输出（错误逐条：文件:行 原文 判断）
## 3. check:contourdxf  N/N  + 失败条目原文
## 3b. 回归 netusage / utilcontract  + 最后几行
## 4. 手工 M1–M11   每条 ✅/❌/未执行（原因）+ 截图或观察
## 5. 问题清单
| 编号 | 严重度(阻断/一般/建议) | 位置 | 现象 | 证据 | 你的判断 |
## 6. 你改过的文件（应只有 package.json 或为空）
```
