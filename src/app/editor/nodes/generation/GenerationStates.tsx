/**
 * 生成卡四态 —— 类名与条件逐条对应源码：
 *   pending: generation-pending
 *   running: generation-running-overlay[data-generation-started-at] + generation-running-progress
 *   result : generation-result > generation-output-images > 图片 + generation-output-download
 *   error  : generation-preview-error[role=alert] / gen-err
 */
import { V } from "@/shared/scopes";
import type { NodeModel } from "../nodeModel";
import { errorOf, outputsOf, phaseOf, startedAtOf } from "./generationModel";

export function GenerationBody({ node }: { node: NodeModel }) {
    const phase = phaseOf(node);
    // 就绪态：卡内原有按钮区已经表达，不额外渲染状态块
    if (phase === "idle") return null;
    if (phase === "pending") {
        return <div className="generation-pending" {...V} />;
    }
    if (phase === "running") {
        const startedAt = startedAtOf(node);
        return (
            <div
                className="generation-running-overlay"
                {...(startedAt ? { "data-generation-started-at": startedAt } : {})}
                {...V}
            >
                <div className="generation-running-progress" {...V} />
            </div>
        );
    }
    if (phase === "error") {
        return (
            <div className="generation-preview-error" role="alert" {...V}>
                {errorOf(node)}
            </div>
        );
    }
    const outputs = outputsOf(node);
    return (
        <article className="generation-result" {...V}>
            <div className="generation-output-images" {...V}>
                {outputs.map((o, i) =>
                    o.url ? (
                        <div key={i} {...V}>
                            {/* 预览按钮：源码 L18760 */}
                            <button
                                type="button"
                                className="generation-output-preview"
                                aria-label={`预览生成图片 ${o.name || ""}`}
                                {...V}
                            >
                                <img src={o.url} alt={o.name || "生成结果"} {...V} />
                            </button>
                        </div>
                    ) : null,
                )}
            </div>
            <button type="button" className="generation-output-download" title="下载" {...V} />
        </article>
    );
}
