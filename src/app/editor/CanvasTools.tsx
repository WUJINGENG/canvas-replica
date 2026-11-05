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
import { V } from "@/shared/scopes";

/**
 * 工具取值 —— 全部来自活体实测（36-创建菜单到工具映射.txt，真实点击 13 个条目采集）：
 *   文本节点→prompt、上传文件→image、图像对比→image-compare、分组→group、
 *   转接点→junction、便签→sticky、生成卡片→generator、Agent 节点→llm、多维表格节点→table
 * 另有 4 个条目点完工具仍是 select（修复色调节点 / Midjourney / 3D 导演台 / 从历史资产选择），
 * 说明它们走的是另外的流程（弹窗/打开应用），不是"切工具"，未做。
 */
export type ToolId =
    | "select"
    | "hand"
    | "prompt"
    | "image"
    | "image-compare"
    | "mosaic"
    | "group"
    | "junction"
    | "sticky"
    | "generator"
    | "llm"
    | "table";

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
            <i {...V} />
            {item("history", APP_ICONS.TOOL_HISTORY, "历史", false, onHistory, "历史资产")}
            {item("assets", APP_ICONS.ASSET_LIBRARY, "资产库", false, onAssetLibrary, "资产库")}
        </nav>
    );
}
