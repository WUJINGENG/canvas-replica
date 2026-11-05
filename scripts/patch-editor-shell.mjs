/**
 * patch-editor-shell.mjs —— 把 CanvasStage 改造成活体实测的 `.canvas-app > .editor` 结构。
 *
 * 依据（全部实测，不是设计）：
 *   活体快照 `baseline/daemon-editor-empty.json`：
 *     .editor(1689.5×926) > .topbar(110×40@12,12) + .top-actions(376×34@1301.5,12) + .stage.tool-select
 *     .stage > .canvas-tools(242×54@723.75,854) + .minimap-cluster(242×134@1433.5,778) + .stage-hint
 *   渲染代码 `app-deobfuscated.js` L67496（topbar）/ L67526（top-actions）/ L67832-67866（stage）
 *
 * 只做精确替换，锚点找不到就退出。
 */
import { readFileSync, writeFileSync } from "node:fs";

const p = "D:/应用盘/CanvasReplica/src/components/CanvasStage.tsx";
let s = readFileSync(p, "utf8");
const before = s.length;

/* ① import */
const importAnchor = `import { CanvasTools } from "./CanvasTools";`;
if (!s.includes(importAnchor)) {
    console.error("✗ 找不到 CanvasTools import");
    process.exit(1);
}
s = s.replace(importAnchor, `${importAnchor}\nimport { EditorTopBar, EditorTopActions, StageHint, CanvasMinimap } from "./EditorChrome";`);

/* ② 状态：agent 面板开合、小地图折叠、画布标题 */
const stateAnchor = `    const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);`;
if (!s.includes(stateAnchor)) {
    console.error("✗ 找不到 state 锚点");
    process.exit(1);
}
s = s.replace(
    stateAnchor,
    `${stateAnchor}
    /** Agent 侧栏开关（标的 Yo.value） */
    const [agentOpen, setAgentOpen] = useState(false);
    /** 小地图折叠（标的 Na.value，实测初始为展开） */
    const [minimapCollapsed, setMinimapCollapsed] = useState(false);
    /** 画布标题（标的 C.value?.title；复刻演示用固定值） */
    const [canvasTitle] = useState("基准画布");`,
);

/* ③ 外层加 .editor + 顶栏 */
const openAnchor = `    return (
        <div className="canvas-app" {...V}>
            <div
                ref={stageRef}`;
if (!s.includes(openAnchor)) {
    console.error("✗ 找不到 return 开头锚点");
    process.exit(1);
}
s = s.replace(
    openAnchor,
    `    return (
        <div className="canvas-app" {...V}>
            {/* .editor 是活体实测的外层容器；它内部才是 topbar / top-actions / stage */}
            <div className="editor" {...V}>
                <EditorTopBar title={canvasTitle} />
                <EditorTopActions
                    onCloudSync={noop}
                    onExtension={noop}
                    onCodex={noop}
                    onShare={noop}
                    onAgent={() => setAgentOpen((v) => !v)}
                    agentOpen={agentOpen}
                />
            <div
                ref={stageRef}`,
);

/* ④ stage 内补 minimap + 空态提示，并闭合 .editor */
const tailAnchor = `                <CanvasTools
                    tool={tool}
                    onToolChange={setTool}
                    createOpen={createOpen}
                    onCreateToggle={() => setCreateOpen((v) => !v)}
                    historyOpen={historyOpen}
                    onHistoryToggle={() => setHistoryOpen((v) => !v)}
                    assetLibraryOpen={assetLibraryOpen}
                    onAssetLibraryToggle={() => setAssetLibraryOpen((v) => !v)}
                />
            </div>
        </div>
    );
}`;
if (!s.includes(tailAnchor)) {
    console.error("✗ 找不到尾部锚点");
    process.exit(1);
}
s = s.replace(
    tailAnchor,
    `                <CanvasTools
                    tool={tool}
                    onToolChange={setTool}
                    createOpen={createOpen}
                    onCreateToggle={() => setCreateOpen((v) => !v)}
                    historyOpen={historyOpen}
                    onHistoryToggle={() => setHistoryOpen((v) => !v)}
                    assetLibraryOpen={assetLibraryOpen}
                    onAssetLibraryToggle={() => setAssetLibraryOpen((v) => !v)}
                />
                <CanvasMinimap
                    collapsed={minimapCollapsed}
                    onToggle={() => setMinimapCollapsed((v) => !v)}
                    onOrganize={noop}
                />
                {/* 空画布提示：活体有卡片时不渲染（实测 .stage-hint 在空画布时才出现） */}
                {cards.length === 0 ? <StageHint /> : null}
            </div>
            </div>
        </div>
    );
}

/** 复刻阶段还没接的功能先挂空实现，避免"看起来能点其实没接"被误当已实现 */
function noop() {}`,
);

writeFileSync(p, s, "utf8");
console.log(`✓ 编辑器外壳接线完成 ${before} -> ${s.length} 字节`);
