/**
 * 编辑器外壳 —— `.canvas-app > .editor`（活体实测 1689.5×926 @0,0）。
 *
 * 【证据】
 *   活体 DOM：`.editor` 只带 `data-v-11564ed9`，子节点顺序为
 *     `div.topbar` → `div.top-actions` → `div.stage.tool-select`
 *   反编译代码：`.topbar` L67496、`.top-actions` L67526、`.stage` L67832-67866
 *   （三者是同一组件 render 返回数组里的兄弟节点）
 *
 * 【未定位】`.editor` 这个 class 字符串在应用 JS 里没搜到（`class: "editor"` 0 处），
 *   推测它由某个「无自身 scoped 样式的子组件」根节点产生（因此只继承父 scope）。
 *   结构以活体 DOM 为准，此项记录在案，不猜。
 */
import { V } from "@/shared/scopes";
import { EditorTopBar } from "./EditorTopBar";
import { EditorTopActions } from "./EditorTopActions";
import { EditorStage } from "./EditorStage";
import { AgentPanel } from "./AgentPanel";
import { useCanvasDoc } from "./state/useCanvasDoc";
import { registerAllKinds } from "./kinds";
import { bootstrapBusinessNodes } from "./business/bootstrap";

// 注册全部节点类型（执行一次；Map 赋值幂等）
registerAllKinds();
// 注册业务节点（一份声明 → 定义 / kind 能力 / 正文三处；幂等）
bootstrapBusinessNodes();

export type EditorShellProps = {
    /** 画布标题（标的 `C.value?.title`；复刻演示用固定值） */
    title: string;
    /** 只读态（标的 `C.value?.access === "read"`） */
    readOnly?: boolean;
    agentOpen: boolean;
    /** 外观当前态（唯一来源仍是 CanvasAppRoot，这里只透传） */
    appearanceMode: "light" | "dark";
    /** 外观两态切换（浅色 ↔ 深色） */
    onAppearanceToggle: () => void;
    onAgentToggle: () => void;
    /** 返回首页（标的 `Ny` L48560–L48590：关 Agent、清临时态、`Z.value = "gallery"`） */
    onBack: () => void;
};

export function EditorShell({
    title,
    readOnly,
    agentOpen,
    onAgentToggle,
    onBack,
    appearanceMode,
    onAppearanceToggle,
}: EditorShellProps) {
    /**
     * 画布文档状态在这里持有 —— Agent 面板与 EditorStage 是兄弟节点，
     * 提升到共同父级后两边共享同一份（Agent 才能往画布加节点）。
     */
    const doc = useCanvasDoc();
    return (
        <div className="editor" {...V}>
            <EditorTopBar title={title} readOnly={readOnly} onBack={onBack} />
            <EditorTopActions
                agentOpen={agentOpen}
                onAgentToggle={onAgentToggle}
                appearanceMode={appearanceMode}
                onAppearanceToggle={onAppearanceToggle}
            />
            <EditorStage doc={doc} />
            {/*
              Agent 面板（外壳）—— 源码 L76025 的挂载条件 `Yo.value && C.value && !bi.value`；
              复刻版无"画布文档存在"判据（C.value 常真），只按 agentOpen 渲染。
              `.editor` 是 flex row（CSS：flex-direction:row）→ 面板作为 stage 的兄弟节点占 420px。
            */}
            <AgentPanel open={agentOpen} onClose={onAgentToggle} doc={doc} />
        </div>
    );
}
