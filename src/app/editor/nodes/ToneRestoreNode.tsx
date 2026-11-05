/**
 * image 卡正文（实为「修复色调」节点）—— `div.tone-restore-node > section.tone-node`。
 *
 * 【证据】活体 `26-image.html`（1,558 字符）：
 *   div.tone-restore-node[data-v-11564ed9]
 *     section.tone-node[data-v-d0306df9][data-v-11564ed9]   ← 双 scope！子组件根同时拿父 scope
 *       header.tone-drag-handle[title="拖动移动节点"]
 *         b「修复色调」
 *         button.tone-swap[title="当前目标图 A，另一张作为色调参考；点击切换目标图"]
 *                        [aria-label="切换目标图"] → 文本「目标图 A」+ span「⇄」
 *       div.tone-preview
 *         span.tone-empty「从左侧接入两张图片」
 *         small.tone-preview-label「等待输入」
 *       div.tone-params
 *         label.tone-strength「强度 」+ input[range][min=0][max=100][value=99] + span「99%」
 *         div.tone-actions
 *           label.tone-lightness[title="同时匹配参考图的亮度与对比度"]
 *             input[checkbox][checked]「匹配亮度」
 *           button.tone-run[disabled]「修复色调」
 *
 * 该正文没有任何 SVG 图标（实测 0 个）。
 */
import { V } from "@/shared/scopes";
import type { NodeBodyProps } from "./bodyRegistry";

/** 子组件 scope：d0306df9（反编译里 wrapper=SX / inner=$X） */
const V_TONE = { "data-v-d0306df9": "" } as const;

export function ToneRestoreNode({ node }: NodeBodyProps) {
    return (
        <div className="tone-restore-node" {...V}>
            {/* 双 scope：子组件根元素同时带自己的 scope 与父组件 scope（活体实测） */}
            <section className="tone-node" {...V_TONE} {...V}>
                <header className="tone-drag-handle" title="拖动移动节点" {...V_TONE}>
                    <b {...V_TONE}>修复色调</b>
                    <button
                        type="button"
                        className="tone-swap"
                        title="当前目标图 A，另一张作为色调参考；点击切换目标图"
                        aria-label="切换目标图"
                        {...V_TONE}
                    >
                        目标图 A<span {...V_TONE}>⇄</span>
                    </button>
                </header>

                <div className="tone-preview" {...V_TONE}>
                    <span className="tone-empty" {...V_TONE}>
                        从左侧接入两张图片
                    </span>
                    <small className="tone-preview-label" {...V_TONE}>
                        等待输入
                    </small>
                </div>

                <div className="tone-params" {...V_TONE}>
                    <label className="tone-strength" {...V_TONE}>
                        强度{" "}
                        <input type="range" min={0} max={100} defaultValue={99} {...V_TONE} />
                        <span {...V_TONE}>99%</span>
                    </label>
                    <div className="tone-actions" {...V_TONE}>
                        <label className="tone-lightness" title="同时匹配参考图的亮度与对比度" {...V_TONE}>
                            <input type="checkbox" defaultChecked {...V_TONE} />
                            匹配亮度
                        </label>
                        <button type="button" className="tone-run" disabled {...V_TONE}>
                            修复色调
                        </button>
                    </div>
                </div>
            </section>
            {node.run?.status === "error" ? (
                <div className="tone-error" role="alert" {...V} />
            ) : null}
        </div>
    );
}
