/**
 * 图片/上传卡正文 —— 源码模板 L70237 起取证：
 *   div.image-node
 *     · 空态：div.image-node-empty（拖拽上传，事件 dragover/drop/click）
 *     · 有图：img.canvas-image-thumbnail / img.canvas-image-original
 *   事件（源码）：pointerdown / dblclick / dragover / drop / load / error / click
 * 空态（L70279 已定位）：是 **button 元素** `button.image-node-empty`，
 *   内部只有一个图标 `<span innerHTML={pv}>`（**没有中文文案**），
 *   onClick → `O9(l)`（选择/上传文件），onPointerdown 有 stop。
 *   图标 SVG 已按源码常量 `pv` 原文取出。
 */
import type { NodeBodyProps } from "./bodyRegistry";

/** 空态图标：源码常量 `pv` 原文 */
const IMAGE_EMPTY_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-42.34-77.66a8,8,0,0,1-11.32,11.32L136,139.31V184a8,8,0,0,1-16,0V139.31l-10.34,10.35a8,8,0,0,1-11.32-11.32l24-24a8,8,0,0,1,11.32,0Z\"/></svg>";

export function ImageNode({ node }: NodeBodyProps) {
    const url = node.result?.url;
    return (
        <div className="image-node" data-v-11564ed9="">
            {url ? (
                <img className="canvas-image-thumbnail" src={url} alt="" data-v-11564ed9="" />
            ) : (node.inputs ?? []).length ? (
                <div className="canvas-image-stack" data-v-11564ed9="">
                    {(node.inputs ?? []).map((input, i) =>
                        (input as { url?: string; thumbnail?: string }).thumbnail || (input as { url?: string }).url ? (
                            <img
                                key={i}
                                className="canvas-image-thumbnail"
                                src={(input as { thumbnail?: string }).thumbnail || (input as { url?: string }).url}
                                alt=""
                                data-v-11564ed9=""
                            />
                        ) : null,
                    )}
                </div>
            ) : (
                <button
                    type="button"
                    className="image-node-empty"
                    title="上传图片"
                    onPointerDown={(e) => e.stopPropagation()}
                    data-v-11564ed9=""
                >
                    <span dangerouslySetInnerHTML={{ __html: IMAGE_EMPTY_ICON }} data-v-11564ed9="" />
                </button>
            )}
        </div>
    );
}
