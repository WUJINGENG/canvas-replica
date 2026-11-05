/**
 * patch-stage.mjs —— 一次性改装脚本：把 CanvasStage 里我自造的工具栏换成
 * 逐字照抄标的的 <CanvasTools/> 组件。
 *
 * 为什么用脚本改而不是手改：文件 700+ 行，避免手抄错行；脚本只做精确字符串替换，
 * 找不到锚点就报错退出，绝不"大概改一下"。
 */
import { readFileSync, writeFileSync } from "node:fs";

const p = "D:/应用盘/CanvasReplica/src/components/CanvasStage.tsx";
let s = readFileSync(p, "utf8");
const before = s.length;

/** ① 旧工具栏整块（我自造的那段）→ 换成标的的 CanvasTools */
const oldToolbar = `                <div className="canvas-tools" {...V}>
                    <button
                        type="button"
                        className={tool === "select" ? "on" : ""}
                        title="选择"
                        onClick={() => setTool("select")}
                        {...V}
                    >
                        选择
                    </button>
                    <button
                        type="button"
                        className={tool === "hand" ? "on" : ""}
                        title="手形（平移）"
                        onClick={() => setTool("hand")}
                        {...V}
                    >
                        平移
                    </button>
                    <button
                        type="button"
                        title="适应全部"
                        onClick={() => setViewport(fitAll(cards, stageSize.w, stageSize.h))}
                        {...V}
                    >
                        适应全部
                    </button>
                    <small {...V}>{Math.round(viewport.scale * 100)}%</small>
                </div>`;

const newToolbar = `                <CanvasTools
                    tool={tool}
                    onToolChange={setTool}
                    createOpen={createOpen}
                    onCreateToggle={() => setCreateOpen((v) => !v)}
                    historyOpen={historyOpen}
                    onHistoryToggle={() => setHistoryOpen((v) => !v)}
                    assetLibraryOpen={assetLibraryOpen}
                    onAssetLibraryToggle={() => setAssetLibraryOpen((v) => !v)}
                />`;
if (!s.includes(oldToolbar)) {
    console.error("✗ 找不到旧工具栏锚点");
    process.exit(1);
}
s = s.replace(oldToolbar, newToolbar);

/** ② 补 import */
const importAnchor = `import { NodeCard } from "./NodeCard";`;
if (!s.includes(importAnchor)) {
    console.error("✗ 找不到 import 锚点");
    process.exit(1);
}
s = s.replace(importAnchor, `${importAnchor}\nimport { CanvasTools } from "./CanvasTools";`);

/** ③ 补三个面板开关 state（标的 qn / _i / Sn 三个 ref） */
const stateAnchor = `    const [tool, setTool] = useState<"select" | "hand">("select");`;
if (!s.includes(stateAnchor)) {
    console.error("✗ 找不到 state 锚点");
    process.exit(1);
}
s = s.replace(
    stateAnchor,
    `${stateAnchor}
    /** 创建卡片面板开关（标的 qn.value） */
    const [createOpen, setCreateOpen] = useState(false);
    /** 历史资产面板开关（标的 _i.value） */
    const [historyOpen, setHistoryOpen] = useState(false);
    /** 资产库面板开关（标的 Sn.value） */
    const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);`,
);

writeFileSync(p, s, "utf8");
console.log(`✓ 改装完成 ${before} -> ${s.length} 字节`);
