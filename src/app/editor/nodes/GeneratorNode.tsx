/**
 * generator 卡正文 —— `div.node-visual` 里的「生成输入」面板。
 *
 * 【证据】活体 `26-generator.html`（4,845 字符，5 个 SVG）：
 *   div.node-visual
 *     div.generation-input-summary[data-generation-input-id=<卡片id>]
 *       header.generation-input-card-head
 *         b「生成输入」
 *         div.generation-input-mode.is-inline > span(svg) + b「图像生成」
 *       div.generation-input-badges（空）
 *       div.generation-input-card-empty「暂无输入素材」
 *       section.generation-public-panel
 *         div.generation-public-head
 *           span(svg) + div(b「素材传输」+ small「未启用」)
 *           button[type=button][role=switch][aria-checked=false][title="打开素材传输设置"] > em
 *       section.generation-public-panel.generation-compression-panel
 *         …（b「图片压缩」+ small「未启用」+ switch[title="打开输入图片压缩"]）
 *       p.generation-input-card-prompt「输入提示词或连接素材后开始生成」
 *     div.generation-card-actions
 *       button.generation-card-run[disabled][title="请先选择平台和模型"] > span(svg) + b「运行」
 *       button.generation-card-run.generation-card-graph-run[disabled]
 *              [title="从上游开始完整运行流程 1 次"] > span(svg) + b「一键运行」
 */
import { V } from "@/shared/scopes";
import { GenerationBody } from "./generation/GenerationStates";
import { GENERATOR_ICONS } from "./generatorIcons";
import type { NodeModel } from "./nodeModel";

export function GeneratorNode({ node }: { node: NodeModel }) {
    const id = node.id;
    return (
        <div className="node-visual" {...V}>
            <div className="generation-input-summary" data-generation-input-id={id} {...V}>
                <header className="generation-input-card-head" {...V}>
                    <b {...V}>生成输入</b>
                    <div className="generation-input-mode is-inline" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.MODE_IMAGE }} {...V} />
                        <b {...V}>图像生成</b>
                    </div>
                </header>

                <div className="generation-input-badges" {...V} />

                <div className="generation-input-card-empty" {...V}>
                    暂无输入素材
                </div>

                <section className="generation-public-panel" {...V}>
                    <div className="generation-public-head" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.TRANSFER }} {...V} />
                        <div {...V}>
                            <b {...V}>素材传输</b>
                            <small {...V}>未启用</small>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={false}
                            title="打开素材传输设置"
                            {...V}
                        >
                            <em {...V} />
                        </button>
                    </div>
                </section>

                <section className="generation-public-panel generation-compression-panel" {...V}>
                    <div className="generation-public-head" {...V}>
                        <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.COMPRESS }} {...V} />
                        <div {...V}>
                            <b {...V}>图片压缩</b>
                            <small {...V}>未启用</small>
                        </div>
                        <button type="button" role="switch" aria-checked={false} title="打开输入图片压缩" {...V}>
                            <em {...V} />
                        </button>
                    </div>
                </section>

                <p className="generation-input-card-prompt" {...V}>
                    输入提示词或连接素材后开始生成
                </p>
            </div>

            <div className="generation-card-actions" {...V}>
                <button type="button" className="generation-card-run" disabled title="请先选择平台和模型" {...V}>
                    <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.RUN }} {...V} />
                    <b {...V}>运行</b>
                </button>
                <button
                    type="button"
                    className="generation-card-run generation-card-graph-run"
                    disabled
                    title="从上游开始完整运行流程 1 次"
                    {...V}
                >
                    <span dangerouslySetInnerHTML={{ __html: GENERATOR_ICONS.GRAPH_RUN }} {...V} />
                    <b {...V}>一键运行</b>
                </button>
            </div>
            <GenerationBody node={node} />
        </div>
    );
}
