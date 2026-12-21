/**
 * ImageGenNode.tsx — "Agent 生图" node body (added 2026-12-20).
 *
 * Scope note: unlike ImageBizNode.tsx (the shared body for product-image /
 * template-image, which has a dedicated magnifier/lens interaction tied to
 * the review workflow), this node is a brand new, intentionally simple UI:
 * connect input images (optional), type a prompt, pick a generation model,
 * click generate, see the result. No fancy interaction is implemented on
 * purpose — the delegated task explicitly asked for "simple and clear", not
 * a copy of the asset-card lens UX.
 *
 * Data model: the generated image is written into business.attachment (the
 * same shape ImageBizNode uses) so the existing imageProducer (flow/producers.ts)
 * can expose it as sourceKind:"image" without any new producer code — this is
 * the key design constraint from the delegated task (no 7th SourceKind).
 * Prompt/model/run-status live in business.imageGen (types.ts) — a separate
 * field so they never get confused with the "result" shape every other image
 * card relies on.
 */
import { useEffect, useMemo, useState } from "react";

import { V } from "@/shared/scopes";
import { useBodyDoc } from "../../nodes/BodyContext";
import type { NodeBodyProps } from "../../nodes/bodyRegistry";
import type { ConnectionModel } from "../../nodes/demoConnections";
import { businessOf, withBusiness, type BusinessImageGen, type ImageGenTraceStep } from "../types";
import { attachmentPreviewUrl, readImageMeta } from "../upload";
import { getBackend, ImageGenError, type AiProvider } from "../../../platform/backend";
import { sourcesAtPortOf } from "../flow/queries";
import { BizPanelShell } from "../panel/BizPanelShell";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";
import { CHEVRON } from "../../nodes/agentIcons";

/**
 * BodyDoc.connections() is a trimmed shape; contourNode.tsx's own asConnections()
 * does the same small upgrade to a full ConnectionModel for its own use — there is
 * no shared owner for this, each body file that needs it does this locally (same
 * precedent as contourNode.tsx).
 */
function asConnections(list: { from: string; to: string; toPort?: string; kind?: string }[]): ConnectionModel[] {
    return list.map((c, i) => ({
        id: `c-${i}`,
        from: c.from,
        to: c.to,
        fromPort: "",
        toPort: c.toPort ?? "",
        kind: c.kind === "ref" ? "ref" : "flow",
    }));
}

type ModelOption = { 
    providerId: string; 
    providerName: string; 
    model: string; 
    modelName?: string;
    hasImageGenCap?: boolean;
};

const FIELD_STYLE = { display: "flex", flexDirection: "column" as const, gap: 4, marginBottom: 8 };

/** 步骤耗时：<1s 显示毫秒（120ms），否则显示一位小数的秒（9.4s）。 */
function formatDuration(ms: number): string {
    if (!Number.isFinite(ms) || ms < 0) return "";
    return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

const TRACE_STATUS_ICON: Record<ImageGenTraceStep["status"], string> = { done: "✓", error: "!", skipped: "–" };

/**
 * 生图卡「生成过程」（2026-12-21）：展示后端返回的真实执行步骤（开始生成 / 网络通道 /
 * 调用生图模型 / 下载结果图 / 保存图片），不是模型的思考内容——Agnes 等生图接口不返回思考过程。
 * 折叠外观复用 Agent 面板的 .agent-tool-group（agent-panel.css），卡内排版见 canvas-app.css 的 .image-gen-trace*。
 * 成功默认折叠，失败默认展开；用户点过之后以用户的选择为准，直到下一次生成结束。
 */
function ImageGenTrace({ gen }: { gen: BusinessImageGen }) {
    const steps = gen.trace ?? [];
    const revised = (gen.revisedPrompt ?? "").trim();
    const failedStep = steps.find((s) => s.status === "error");
    const failed = gen.status === "failed" || Boolean(failedStep);
    const runKey = `${gen.status ?? ""}|${steps.map((s) => s.at).join(",")}`;
    const [userOpen, setUserOpen] = useState<boolean | null>(null);
    useEffect(() => setUserOpen(null), [runKey]);
    const open = userOpen ?? failed;
    if (!steps.length && !revised) return null;

    const timed = steps.filter((s) => typeof s.durationMs === "number");
    const totalMs = timed.reduce((sum, s) => sum + (s.durationMs ?? 0), 0);
    const summary = failed
        ? failedStep
            ? `失败于「${failedStep.label}」`
            : "失败"
        : [steps.length ? `${steps.length} 步` : "", timed.length ? formatDuration(totalMs) : ""].filter(Boolean).join(" · ");

    return (
        <details
            className="agent-tool-group image-gen-trace"
            open={open}
            onToggle={(e) => {
                const next = e.currentTarget.open;
                if (next !== open) setUserOpen(next);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            {...V}
        >
            <summary {...V}>
                <i className={failed ? "has-error" : undefined} {...V}>
                    {failed ? "!" : "✓"}
                </i>
                <span {...V}>生成过程</span>
                {summary ? (
                    <small className={failed ? "is-error" : undefined} {...V}>
                        {summary}
                    </small>
                ) : null}
                <b dangerouslySetInnerHTML={{ __html: CHEVRON }} {...V} />
            </summary>
            {steps.length ? (
                <ol className="image-gen-trace-steps" {...V}>
                    {steps.map((s, i) => (
                        <li key={`${s.id}-${i}`} className={`image-gen-trace-step is-${s.status}`} {...V}>
                            <i title={s.status === "done" ? "完成" : s.status === "error" ? "失败" : "未执行"} {...V}>
                                {TRACE_STATUS_ICON[s.status]}
                            </i>
                            <div {...V}>
                                <b {...V}>{s.label}</b>
                                {s.detail ? <small {...V}>{s.detail}</small> : null}
                            </div>
                            <em {...V}>{typeof s.durationMs === "number" ? formatDuration(s.durationMs) : ""}</em>
                        </li>
                    ))}
                </ol>
            ) : null}
            {revised ? (
                <div className="image-gen-revised" {...V}>
                    <span {...V}>模型改写提示词</span>
                    <p {...V}>{revised}</p>
                </div>
            ) : null}
        </details>
    );
}

export function ImageGenNode({ node }: NodeBodyProps) {
    const doc = useBodyDoc();
    const editable = doc.canEdit;
    const biz = businessOf(node);
    const attachment = biz?.attachment;
    const gen: BusinessImageGen = biz?.imageGen ?? {};

    /** Prompt textarea: local draft, committed on blur (same pattern as ImageBizNode's file-name editor). */
    const [promptDraft, setPromptDraft] = useState(gen.prompt ?? "");
    useEffect(() => setPromptDraft(gen.prompt ?? ""), [node.id]);

    /** Models with vision capability (relaxed filter), pulled from GET /api/ai/providers. */
    const [options, setOptions] = useState<ModelOption[]>([]);
    const [optionsError, setOptionsError] = useState("");
    const [selectedModelHasImageGen, setSelectedModelHasImageGen] = useState(false);
    useEffect(() => {
        let alive = true;
        getBackend()
            .listAiProviders()
            .then((providers: AiProvider[]) => {
                if (!alive) return;
                const out: ModelOption[] = [];
                for (const p of providers) {
                    for (const m of p.models ?? []) {
                        // 放宽筛选：默认展示有 vision 能力的模型（能生图的模型几乎必然支持视觉理解）
                        if ((m.caps ?? []).includes("vision") || (m.caps ?? []).includes("image")) {
                            out.push({ 
                                providerId: p.id, 
                                providerName: p.name, 
                                model: m.model, 
                                modelName: m.name,
                                hasImageGenCap: (m.caps ?? []).includes("image-gen")
                            });
                        }
                    }
                }
                // 按是否有 image-gen 标签排序：有的在前，没有的在后
                out.sort((a, b) => (b.hasImageGenCap ? 1 : 0) - (a.hasImageGenCap ? 1 : 0));
                setOptions(out);
            })
            .catch((e: unknown) => {
                if (alive) setOptionsError(e instanceof Error ? e.message : String(e));
            });
        return () => {
            alive = false;
        };
    }, []);
    const selectedKey = gen.providerId && gen.modelId ? `${gen.providerId}::${gen.modelId}` : "";

    // 当options加载完成后，检查已选中的模型是否有image-gen能力
    useEffect(() => {
        if (selectedKey && options.length > 0) {
            const selectedOption = options.find(opt => `${opt.providerId}::${opt.model}` === selectedKey);
            setSelectedModelHasImageGen(selectedOption?.hasImageGenCap ?? false);
        }
    }, [selectedKey, options]);

    /** Preview of the current result (same attachmentPreviewUrl pattern as ImageBizNode). */
    const [src, setSrc] = useState("");
    useEffect(() => {
        const path = String(attachment?.path || "");
        if (!path) {
            setSrc("");
            return;
        }
        let alive = true;
        let objectUrl = "";
        attachmentPreviewUrl(path, attachment?.mimeType || "image/png")
            .then((url) => {
                if (!alive) {
                    URL.revokeObjectURL(url);
                    return;
                }
                objectUrl = url;
                setSrc(url);
            })
            .catch(() => {
                if (alive) setSrc("");
            });
        return () => {
            alive = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [attachment?.path, attachment?.mimeType]);

    /**
     * Inbound images at this node's "image" input port (template-image / product-image
     * upstream). Read-only lookup via the single flow-layer entry point (flow/queries.ts),
     * same as contourNode.tsx does — never re-scans connections itself.
     */
    const inboundImagePaths = useMemo(() => {
        const sources = sourcesAtPortOf(doc.allNodes(), asConnections(doc.connections()), node.id, "image");
        const paths: string[] = [];
        for (const s of sources) {
            if (s.sourceKind !== "image") continue;
            const p = String((s.payload as { path?: string } | undefined)?.path || "").trim();
            if (p) paths.push(p);
        }
        return paths;
    }, [doc, node.id]);

    const patchGen = (patch: Partial<BusinessImageGen>) => {
        doc.updateNode(node.id, (cur) =>
            withBusiness(cur, { role: "image-generate", imageGen: { ...(businessOf(cur)?.imageGen ?? {}), ...patch } }),
        );
    };

    const commitPrompt = () => {
        if (promptDraft === (gen.prompt ?? "")) return;
        patchGen({ prompt: promptDraft });
    };

    const pickModel = (key: string) => {
        const [providerId, modelId] = key.split("::");
        const selectedOption = options.find(opt => `${opt.providerId}::${opt.model}` === key);
        setSelectedModelHasImageGen(selectedOption?.hasImageGenCap ?? false);
        patchGen({ providerId, modelId });
    };

    const busy = gen.status === "running";

    const onGenerate = async () => {
        if (!editable || busy) return;
        const prompt = promptDraft.trim();
        if (!prompt) {
            patchGen({ error: "请先输入提示词" });
            return;
        }
        if (!gen.providerId || !gen.modelId) {
            patchGen({ error: "请先选择生图模型" });
            return;
        }
        // 开始新一次生成：清掉上一次的执行过程与改写提示词，避免失败/成功后看到的是旧记录。
        patchGen({ prompt, status: "running", error: undefined, startedAt: Date.now(), trace: undefined, revisedPrompt: undefined });
        try {
            // 像抽卡一样：只关心最新一张。生成成功后会把这条旧路径清掉，先记下来。
            const previousPath = attachment?.path ? String(attachment.path) : "";
            const result = await getBackend().generateImage({
                prompt,
                providerId: gen.providerId,
                modelId: gen.modelId,
                inputPaths: inboundImagePaths,
            });
            let width = 0;
            let height = 0;
            try {
                const previewUrl = await attachmentPreviewUrl(result.path, result.mimeType || "image/png");
                const meta = await readImageMeta(previewUrl);
                width = meta.width;
                height = meta.height;
                URL.revokeObjectURL(previewUrl);
            } catch {
                /* Size probe failing doesn't block the card — it just means height stays unscaled. */
            }
            doc.updateNode(node.id, (cur) =>
                withBusiness(cur, {
                    role: "image-generate",
                    attachment: { path: result.path, fileName: "generated.png", mimeType: result.mimeType || "image/png", width, height },
                    imageGen: {
                        ...(businessOf(cur)?.imageGen ?? {}),
                        status: "done",
                        error: undefined,
                        trace: result.trace,
                        revisedPrompt: result.revisedPrompt,
                    },
                }),
            );
            // 尽力而为清理旧图：不等、不阻塞，失败也不影响新图已经展示出来。
            // 跳过内容相同的情况（同个 prompt 重复点生成、哈希一样时后端不重复写文件，也就不用删）。
            if (previousPath && previousPath !== result.path) {
                void getBackend().deleteGeneratedImage(previousPath);
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            // 失败也保留后端给出的执行过程（哪一步出错、后面哪些没执行）；没有 trace 的失败（校验/网络断开）就不显示。
            const trace = e instanceof ImageGenError ? e.trace : undefined;
            const revisedPrompt = e instanceof ImageGenError ? e.revisedPrompt : undefined;
            patchGen({ status: "failed", error: message, trace, revisedPrompt });
        }
    };

    const statusText =
        gen.status === "running" ? "生成中…" : gen.status === "failed" ? `失败：${gen.error || "未知错误"}` : gen.error ? gen.error : "";

    return (
        <BizPanelShell
            icon={QUICK_MENU_ICONS.AGENT}
            title="Agent 生图"
            status={gen.status === "done" ? "已生成" : undefined}
            statusTone={gen.status === "done" ? "ok" : undefined}
            settings={
                <>
                    <label style={FIELD_STYLE} {...V}>
                        <span {...V}>提示词</span>
                        <textarea
                            {...V}
                            value={promptDraft}
                            disabled={!editable}
                            onChange={(e) => setPromptDraft(e.target.value)}
                            onBlur={commitPrompt}
                            placeholder="描述想要生成的图片……"
                            rows={3}
                        />
                    </label>
                    <label style={FIELD_STYLE} {...V}>
                        <span {...V}>生图模型</span>
                        <select {...V} value={selectedKey} disabled={!editable} onChange={(e) => pickModel(e.target.value)}>
                            <option value="" {...V}>
                                {options.length ? "请选择模型" : optionsError ? "模型列表加载失败" : "暂无可用生图模型"}
                            </option>
                            {options.map((o) => (
                                <option key={`${o.providerId}::${o.model}`} value={`${o.providerId}::${o.model}`} {...V}>
                                    {o.providerName} · {o.modelName || o.model}{o.hasImageGenCap ? " ✓" : ""}
                                </option>
                            ))}
                        </select>
                    </label>
                    {!options.length ? (
                        <small {...V}>还没有配置视觉模型：去「模型」设置里给某个模型打上 vision 或 image 能力标签。</small>
                    ) : null}
                    {selectedKey && !selectedModelHasImageGen ? (
                        <small style={{ color: "var(--text-warning)" }} {...V}>
                            ⚠ 该模型未确认支持生图，调用可能失败
                        </small>
                    ) : selectedModelHasImageGen ? (
                        <small style={{ color: "var(--text-success)" }} {...V}>
                            ✓ 该模型已确认支持生图
                        </small>
                    ) : null}
                    <small {...V}>
                        {inboundImagePaths.length ? `已连接 ${inboundImagePaths.length} 张输入图（图生图）` : "未连接输入图——将作为文生图调用"}
                    </small>
                </>
            }
            media={
                src ? (
                    <img src={src} alt={attachment?.fileName || "生成结果"} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} {...V} />
                ) : (
                    <div style={{ fontSize: 12, opacity: 0.6, padding: "24px 0", textAlign: "center" }} {...V}>
                        还没有生成结果
                    </div>
                )
            }
            actions={
                (gen.trace && gen.trace.length > 0) || (gen.revisedPrompt ?? "").trim() ? <ImageGenTrace gen={gen} /> : undefined
            }
            note={statusText || undefined}
            noteWrap
            primary={{
                label: busy ? "生成中…" : "生成",
                onClick: onGenerate,
                disabled: !editable || busy,
            }}
        />
    );
}
