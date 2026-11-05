/**
 * 表格单元格内容 —— 源码 L7013 区段：
 *   media.kind==="image" → img[src=thumbnail][alt=media.name||"输入图片"]
 *   media.kind==="video" → .cell-video（视频组件；本复刻未实现视频，标 unsupported 占位）
 *   其它 media → span → media.name || "媒体"
 *   text → div.cell-text[title=text]
 *   editable → button.table-cell-port.port-in
 *       额外类：occupied(有媒体或文本)、link-target(targeted)
 *       data-card-id / data-input-port / aria-label / title / 内容「＋」
 */
import { V } from "@/shared/scopes";

/** 单元格内容子组件作用域：CSS 里这 6 个类的规则挂在 data-v-0752ce9a */
const V_CELL = { "data-v-0752ce9a": "" } as const;
import type { NodeModel } from "../nodeModel";
import { cellBindingOf } from "./tableModel";

type MediaLike = { kind?: string; thumbnail?: string; name?: string; nodeId?: string };

export function TableCell({
    node,
    channelIndex,
    rowIndex,
}: {
    node: NodeModel;
    channelIndex: number;
    rowIndex: number;
}) {
    const binding = cellBindingOf(node, channelIndex, rowIndex);
    const media = (binding as { media?: MediaLike } | null)?.media;
    const text = binding?.type === "text" ? String(binding.text ?? "") : "";
    const occupied = !!media || !!text;
    return (
        <div className="table-cell-content" onPointerDown={(e) => e.stopPropagation()} {...V} {...V_CELL}>
            {/* 内容分支：图片 / 视频 / 其它媒体 / 文本 */}
            {media?.kind === "image" ? (
                <img src={media.thumbnail} alt={media.name || "输入图片"} {...V} {...V_CELL} />
            ) : media?.kind === "video" ? (
                <span className="cell-video" title="视频单元格（复刻未实现视频渲染）" {...V} {...V_CELL} />
            ) : media ? (
                <span {...V} {...V_CELL}>{media.name || "媒体"}</span>
            ) : text ? (
                <div className="cell-text" title={text} {...V} {...V_CELL}>{text}</div>
            ) : null}

            {/* 端口按钮：源码 button.table-cell-port.port-in */}
            <button
                type="button"
                className={["table-cell-port", "port-in", occupied ? "occupied" : ""].filter(Boolean).join(" ")}
                data-card-id={node.id}
                data-input-port={`input-${channelIndex + 1}`}
                aria-label={occupied ? "替换此格媒体" : "添加此格媒体"}
                title="将图片连到此加号，或点击从资产库选择"
                onPointerDown={(e) => e.stopPropagation()}
                {...V} {...V_CELL}
            >
                <span className="table-port-dot" aria-hidden="true" {...V} {...V_CELL} />
                ＋
            </button>

            {/* 移除本格内容：源码 L7043，条件 editable && (media||text) */}
            {occupied ? (
                <button
                    type="button"
                    className="table-cell-remove"
                    aria-label="移除此格内容"
                    title="仅清空此格，不删除原素材"
                    onPointerDown={(e) => e.stopPropagation()}
                    {...V} {...V_CELL}
                />
            ) : null}
        </div>
    );
}
