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
import { businessOf, withBusiness, type BusinessImageGen } from "../types";
import { attachmentPreviewUrl, readImageMeta } from "../upload";
import { getBackend, type AiProvider } from "../../../platform/backend";
import { sourcesAtPortOf } from "../flow/queries";
import { BizPanelShell } from "../panel/BizPanelShell";
import { QUICK_MENU_ICONS } from "../../quickMenuIcons";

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
        patchGen({ prompt, status: "running", error: undefined, startedAt: Date.now() });
        try {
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
                    imageGen: { ...(businessOf(cur)?.imageGen ?? {}), status: "done", error: undefined },
                }),
            );
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            patchGen({ status: "failed", error: message });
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
