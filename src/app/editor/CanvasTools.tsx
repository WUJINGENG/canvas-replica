/**
 * 画布工具条 —— `.stage > nav.canvas-tools`。
 *
 * 【证据】活体快照 `baseline/daemon-editor-empty.json`：
 *   nav.canvas-tools 242×54 @723.75,854
 *   button.create-trigger 40×40（内含 span 20×20 图标 + small "创建"，small 位于按钮上方 y=834）
 *   i（分隔线）1×24
 *   button.on "框选" / button "抓手" / i / button "历史" / button "资产库"
 *   图标 span 20×20；small 高度 22
 *
 * 【文案与语义顺序】来自活体实测（select 为当前工具 → class 带 on）
 * 图标：shared/icons.ts 的 TOOL_*（活体 innerHTML 原文）
 */
import { APP_ICONS } from "@/shared/icons";
/* 钢笔图标是手写的（不在自动生成的 icons.ts 里，见 shared/penIcon.ts 的原因）*/
import { PEN_TOOL_ICON } from "@/shared/penIcon";
import { V } from "@/shared/scopes";

/**
 * 工具清单的类型 —— ★唯一真相在 `state/useCanvasToolState.ts`（那里持有 tool 状态本身）。
 *
 * 【为什么原先这里有一份重复定义、现在删掉了】
 *   原先本文件抄了第二份 `export type ToolId = ...`（与状态层那份逐字相同），
 *   于是加一个工具必须同时改两处：漏一处就出现"状态层认识、UI 层不认识"的类型错
 *   （2026-11-13 接钢笔时正是这样炸的：tsc 报两个不同文件路径的同名 ToolId 不能互赋）。
 *   改为**转发**后：定义只剩一处；已有的 4 个
 *   `import type { ToolId } from "./CanvasTools"`（creation.ts:25 / placement.ts:19 /
 *   useViewportInteraction.ts:23 / 本文件）继续可用，不用一起改；
 *   依赖方向也顺了 —— UI 组件不再反向定义状态层的类型。
 *
 * 【这份清单的事实来源】（记录在状态层，此处只说明出处）
 *   工具取值全部来自活体实测（36-创建菜单到工具映射.txt，真实点击 13 个条目采集）：
 *     文本节点→prompt、上传文件→image、图像对比→image-compare、分组→group、
 *     转接点→junction、便签→sticky、生成卡片→generator、Agent 节点→llm、多维表格节点→table
 *   另有 4 个条目点完工具仍是 select（修复色调节点 / Midjourney / 3D 导演台 / 从历史资产选择），
 *   说明它们走的是另外的流程（弹窗/打开应用），不是"切工具"，未做。
 */
export type { ToolId } from "./state/useCanvasToolState";
import type { ToolId } from "./state/useCanvasToolState";

type Props = {
    tool: ToolId;
    onToolChange: (t: ToolId) => void;
    onCreate: () => void;
    /** 创建菜单是否展开（活体实测触发器会多 on / expanded 两个类） */
    createOpen?: boolean;
    onHistory: () => void;
    onAssetLibrary: () => void;
};

export function CanvasTools({ tool, onToolChange, onCreate, onHistory, onAssetLibrary, createOpen = false }: Props) {
    // title 文案全部来自活体（实测：创建卡片 / 框选 (V) / 抓手 (按住空格临时启用) / 历史资产 / 资产库）
    const item = (key: string, icon: string, label: string, on: boolean | undefined, onClick: (() => void) | undefined, title: string) => (
        <button
            key={key}
            type="button"
            className={on ? "on" : ""}
            title={title}
            onClick={onClick}
            {...V}
        >
            <span dangerouslySetInnerHTML={{ __html: icon }} {...V} />
            <small {...V}>{label}</small>
        </button>
    );

    return (
        <nav className="canvas-tools" {...V}>
            <button
                type="button"
                className={["create-trigger", createOpen ? "on expanded" : ""].filter(Boolean).join(" ")}
                title="创建卡片"
                onClick={onCreate}
                {...V}
            >
                <span dangerouslySetInnerHTML={{ __html: APP_ICONS.TOOL_CREATE }} {...V} />
                <small {...V}>创建</small>
            </button>
            <i {...V} />
            {item("select", APP_ICONS.TOOL_SELECT, "框选", tool === "select", () => onToolChange("select"), "框选 (V)")}
            {item("hand", APP_ICONS.TOOL_HAND, "抓手", tool === "hand", () => onToolChange("hand"), "抓手 (按住空格临时启用)")}
            {/*
              钢笔（S10-1）。
              ★绘制面不是整张画布，而是**当前选中轮廓卡的当前帧预览**：
                那里 viewBox 就是图像像素空间（ContourPreview.tsx:164），
                屏幕→像素的换算已有唯一实现（同文件 L172-177 的 getScreenCTM().inverse()）。
              所以没选中轮廓卡时点钢笔不会有反应 —— 由 contourNode 侧给提示，不在这里猜。

              ⚠ 这里**故意不写快捷键**（如"钢笔 (P)"）：
                本项目目前没有实现任何工具单键切换 —— 全仓搜 key==="v" 只命中
                useViewportInteraction.ts:702 的 `mod && key === "v"`，那是 Ctrl+V **粘贴**，
                不是 V 切框选。所以旁边那个「框选 (V)」提示其实是抄源项目抄来的空头文案。
                要加快捷键请单独开一步：在 keydown 里加统一分派，并把现有两处文案一起落实。
            */}
            {item("pen", PEN_TOOL_ICON, "钢笔", tool === "pen", () => onToolChange("pen"), "钢笔 · 在选中的轮廓卡上画轮廓")}
            <i {...V} />
            {item("history", APP_ICONS.TOOL_HISTORY, "历史", false, onHistory, "历史资产")}
            {item("assets", APP_ICONS.ASSET_LIBRARY, "资产库", false, onAssetLibrary, "资产库")}
        </nav>
    );
}
