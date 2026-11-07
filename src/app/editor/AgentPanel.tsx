/**
 * 画布 Agent 面板 —— 内置业务 Agent（只做图纸识别 / DXF 解析）。
 *
 * 【结构与样式来源】反编译 app-deobfuscated.js
 *   `ZV = Do({ __name: "CanvasAgentPanel" })`  L11024–L12562
 *   根元素   aside.canvas-agent-panel（L11853）
 *   header   .agent-header > .agent-thread-switcher > button.agent-thread-current / .agent-thread-new
 *   消息区   .agent-messages（L11976 起）；空态 .agent-welcome + .agent-suggestions
 *   输入区   .agent-composer（L12424）> .agent-prompt-editor + footer
 *   消息气泡 .agent-message / .agent-message.user / .agent-avatar（标的 CSS 已移植）
 *   附件缩略 .agent-input-assets（标的 CSS 已移植）
 *   面板 CSS 全部挂在 [data-v-925294b3] 上 → 本文件每个元素都带该属性
 *
 * 【能力来源】CanvasStudio 的 builtin 引擎（lib/agent/builtin-agent.ts）：
 *   内置 Agent 只做两件事 —— 上传图片 → 建「模板图片」节点 → 触发识别；DXF → 本地解析 → 建节点。
 *   识别之后全走纯函数流程，不需要通用聊天能力。
 *
 * 【本轮改动（用户 2026-11-06 要求）】
 *   · 工具条只留「上传图片 / 上传文件」两个按钮，其余（框选画布节点 / 素材库 / Skill）删除
 *   · 发送键旁边加「模型选择」（识别用视觉模型，选中即写回后端配置）
 *   · 消息流：用户消息 + Agent 回执（含错误），附件以缩略图呈现
 *   · 会话历史不存（用户口径：先不存）
 *
 * 【节点创建】用户口径选 B：直接用本项目 creation 的 createCanvasNodeByType，
 *   不引入源项目的 ops 通道。画布状态由 EditorShell 提升后以 doc prop 传入。
 *
 * 【型号】照源项目 extractModelNumber（逐字抄自 CostPro-AI/src/utils/aiTools.js）：
 *   从用户输入里提取，识别时必填（后端强制）。
 *
 * 【未做】会话历史、附件拖拽、Skill、素材库
 */
import { useEffect, useRef, useState } from "react";
import { PromptRichEditor } from "./nodes/prompt/PromptRichEditor";
import { AVATAR, CHEVRON, CLOSE, FILE, IMAGE, PLUS, SEND, WELCOME } from "./nodes/agentIcons";
import { extractModelNumber } from "./business/extractModelNumber";
import { buildDxfBusiness } from "./business/dxf/dxf-business";
import { withBusiness } from "./business/types";
import { writeRowsIntoReviewNode } from "./business/sync";
import { runBatchRecognition, type CanvasOps, type RecognitionImageInput } from "./business/recognition";
import { applyReviewReport, type ReportCanvasUpdate } from "./business/reviewReport";
import { detectFromFileName } from "./business/dxf/name-category.js";
import { autoLinkConnections } from "./business/relations";
import { BUSINESS_NODE_TYPES } from "./business/plugin";
import { createCardOfRegisteredType } from "./creation";
import { getBackend, type AiModelOption } from "../platform/backend";
import type { CanvasDocState } from "./state/useCanvasDoc";
import type { NodeModel } from "./nodes/nodeModel";

/** 面板内所有元素都要带标的面板的 scopeId（CSS 规则全部形如 `.agent-xxx[data-v-925294b3]`） */
const S = { "data-v-925294b3": "" } as const;

/** 消息 */
type Msg = {
    id: string;
    role: "user" | "assistant" | "error";
    text: string;
    files?: { name: string; url?: string }[];
};

/** 待发送附件 */
type Attach = {
    id: string;
    file: File;
    /** 预览用的 object URL（仅图片） */
    url: string;
    kind: "image" | "dxf" | "report" | "file";
};

const newId = () => crypto.randomUUID?.() || `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** 按文件名判类型 */
function kindOf(file: File): Attach["kind"] {
    const name = file.name.toLowerCase();
    if (/\.dxf$/.test(name)) return "dxf";
    /**
     * 评审报告（.xlsx/.xls）：解析出型号/供应商/规格/尺寸/类别 + **产品主图**（不建报告卡）。
     * 判定不只看扩展名 —— 有些系统导出无扩展名或改了名，只能靠 MIME 认：
     *   .xlsx → application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
     *   .xls  → application/vnd.ms-excel
     * 两样都不中才落到 "file"（提示不支持）。
     */
    if (
        /\.xlsx?$/.test(name) ||
        file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        file.type === "application/vnd.ms-excel"
    ) {
        return "report";
    }
    if (file.type.startsWith("image/")) return "image";
    return "file";
}

/** 读图片原始像素尺寸（照源项目 lib/image-utils.ts readImageMeta 的口径） */
function readImageMeta(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const img = new window.Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({ width: 1024, height: 1024 });
        img.src = url;
    });
}

export function AgentPanel({ open, onClose, doc, canvasId, onReportCanvasUpdated }: { open: boolean; onClose: () => void; canvasId: string; onReportCanvasUpdated: (u: ReportCanvasUpdate) => void; doc: CanvasDocState }) {
    const [draft, setDraft] = useState("");
    const [messages, setMessages] = useState<Msg[]>([]);
    const [attachments, setAttachments] = useState<Attach[]>([]);
    /** 识别用视觉模型（来自后端 /ai/models，kind=vision） */
    const [visionModels, setVisionModels] = useState<AiModelOption[]>([]);
    const [visionModel, setVisionModel] = useState("");
    const [busy, setBusy] = useState(false);
    /** 上次提取到的型号（后端识别必填，本次会话内记住） */
    const [modelNumber, setModelNumber] = useState("");

    const imageInputRef = useRef<HTMLInputElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    /* 打开时拉一次模型列表（没配 API Key 会失败，静默忽略 —— 发送时会给出明确报错） */
    useEffect(() => {
        if (!open) return;
        let alive = true;
        (async () => {
            try {
                const cfg = await getBackend().getAiConfig();
                const list = await getBackend().listAiModels();
                if (!alive) return;
                const vision = list.filter((m) => m.kind === "vision");
                setVisionModels(vision);
                setVisionModel(vision.find((m) => m.id === cfg.vision_model)?.id ?? vision[0]?.id ?? "");
            } catch {
                /* 未登录 / 未配置 Key：保持空列表 */
            }
        })();
        return () => {
            alive = false;
        };
    }, [open]);

    /* 新消息滚到底 */
    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages, busy]);

    if (!open) return null;

    const addMsg = (m: Omit<Msg, "id">) => setMessages((prev) => [...prev, { ...m, id: newId() }]);

    /* 选中的模型写回后端（识别时后端只读已保存的 vision_model，所以选中即保存） */
    const chooseVisionModel = async (id: string) => {
        setVisionModel(id);
        try {
            const cfg = await getBackend().getAiConfig();
            await getBackend().saveAiConfig({
                vision_model: id,
                text_model: cfg.text_model || id,
                api_base_url: cfg.api_base_url,
                temperature: cfg.temperature,
                max_tokens: cfg.max_tokens,
            });
        } catch (reason) {
            addMsg({ role: "error", text: `保存模型选择失败：${reason instanceof Error ? reason.message : String(reason)}` });
        }
    };

    /** 收附件 */
    const addFiles = async (files: FileList | null, onlyImage: boolean) => {
        if (!files?.length) return;
        const next: Attach[] = [];
        for (const file of Array.from(files)) {
            const kind = kindOf(file);
            if (onlyImage && kind !== "image") continue;
            if (!onlyImage && kind === "image") continue;
            const url = kind === "image" ? URL.createObjectURL(file) : "";
            next.push({ id: newId(), file, url, kind });
        }
        if (next.length) setAttachments((prev) => [...prev, ...next]);
    };

    const removeAttach = (id: string) => {
        setAttachments((prev) => {
            const hit = prev.find((a) => a.id === id);
            if (hit?.url) URL.revokeObjectURL(hit.url);
            return prev.filter((a) => a.id !== id);
        });
    };

    /** 画布落点：放在已有节点右侧，避免叠在一起 */
    const nextPosition = () => {
        const rightmost = doc.nodes.reduce((m, n) => Math.max(m, n.x + n.w), 0);
        return { x: rightmost ? rightmost + 120 : 120, y: 120 };
    };

    /**
     * 上传图片 → 建「模板图片」业务节点（照源项目 `builtin-agent.ts`）：
     *   原图存后端附件仓库，节点只存 path；建完由关系层自动连到产品主图。
     *
     * 【为什么改】原来建 `builtin.image-asset` 走 `createCanvasNodeByType` ——
     *   那个函数等价标的 Qg，**只收 plugin 节点**，对内置类型返回 null，
     *   于是每次上传都报「画布不支持图片节点（注册表里找不到 builtin.image-asset）」。
     *   同时它写的 `params.businessRole/businessAttachment` 是**旧契约**，
     *   没有任何读取方会读到（DXF 卡/核对表/下游全读不到）。
     *   现在与 DXF 上传走同一套：createCardOfRegisteredType + withBusiness。
     */
    const handleImages = async (list: Attach[]): Promise<RecognitionImageInput[]> => {
        const inputs: RecognitionImageInput[] = [];
        const created: NodeModel[] = [];
        for (const a of list) {
            const meta = a.url ? await readImageMeta(a.url) : { width: 1024, height: 1024 };
            const up = await getBackend().uploadAttachment(a.file);
            if (!up.path) throw new Error(`${a.file.name} 上传失败：后端没有返回附件路径`);
            // 类别：文件名推（7 类闭集），认不出传空 —— 后端据此决定注入哪一类的专属识别规则

            const pos = nextPosition();
            const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.templateImage, pos.x, pos.y, {
                w: 340,
                h: 240,
                result: { kind: "image", url: a.url, w: meta.width, h: meta.height },
            });
            if (!base) throw new Error("画布不支持模板图片节点（注册表里找不到 infinite-canvas.template-image）");

            const nodeWithBiz = withBusiness(base, {
                    role: "template",
                    attachment: {
                        path: String(up.path),
                        fileName: a.file.name,
                        mimeType: a.file.type || "image/png",
                        width: meta.width,
                        height: meta.height,
                    },
                });
            created.push(nodeWithBiz);
            inputs.push({
                node: nodeWithBiz,
                ref: String(up.path),
                category: detectFromFileName(a.file.name).category,
            });
        }
        if (created.length) doc.setNodes((prev) => [...prev, ...created]);
        return inputs;
    };

    /**
     * DXF：本地解析（纯前端）→ 原图存后端 → 建**业务 DXF 节点**。
     *
     * 【为什么不再建 builtin.file-asset】两处错：
     *   ① `createCanvasNodeByType` 只对**插件节点**有效，对内置类型恒返回 null
     *      → 一上传就报「注册表里找不到 builtin.file-asset」（用户实测截图）
     *   ② 即使建出来，`builtin.file-asset` 也不是业务图纸卡，写进去的
     *      `params.businessRole/businessDxf` 是旧契约，与现在的 `params.business` 不通
     *
     * 现在与「DXF 卡自己上传」走**同一条路**：
     *   `buildDxfBusiness`（解析口径唯一实现）+ `withBusiness`（业务命名空间唯一入口）
     *   + `createCardOfRegisteredType`（业务节点唯一建卡入口）
     */
    const handleDxf = async (list: Attach[]) => {
        const summary: string[] = [];
        for (const a of list) {
            const bytes = new Uint8Array(await a.file.arrayBuffer());
            const up = await getBackend().uploadAttachment(a.file);
            if (!up.path) throw new Error(`${a.file.name} 上传失败：后端没有返回附件路径`);

            // 解析 + 预热几何缓存（与卡片上传共用同一份逻辑，不另写一套）
            const parsed = await buildDxfBusiness({
                bytes,
                fileName: a.file.name,
                mimeType: a.file.type || "application/dxf",
                path: String(up.path),
            });

            const pos = nextPosition();
            // ⚠ createCardOfRegisteredType 的坐标是**中心点**（内部 x = worldX - w/2），
            //   所以这里额外用 patch 覆盖 x/y，保证按「左上角」落位、两张卡不重叠。
            const base = createCardOfRegisteredType(BUSINESS_NODE_TYPES.dxf, pos.x, pos.y, { x: pos.x, y: pos.y });
            if (!base) throw new Error("画布不支持 DXF 图纸节点（注册表里找不到 infinite-canvas.dxf）");
            const dxfNode = withBusiness(base, { role: "dxf", ...parsed });

            /**
             * 源项目 `dxf-import.ts` L128-150：上传 DXF 后**自动在右侧建核对表并连线**，
             * 行是一次性落库的（DXF 本地解析，零 token）。
             * 这里同样自动建，并把行**直接写进核对表**（写的是标准表格模型）。
             * 连线若宿主提供 setConnections 就补上（图谱整洁），没有则只保证数据到位。
             */
            const GAP = 80;
            const reviewX = pos.x + (base.w ?? 360) + GAP;
            const reviewBase = createCardOfRegisteredType(BUSINESS_NODE_TYPES.review, reviewX, pos.y, {
                x: reviewX,
                y: pos.y,
            });
            const reviewNode = reviewBase
                ? writeRowsIntoReviewNode(
                      withBusiness(reviewBase, { role: "review" }),
                      parsed.rows.map((r) => r.c),
                      { fromCardId: base.id, fromSha: parsed.dxf.sourceSha256, at: Date.now() },
                  )
                : null;

            const added = reviewNode ? [dxfNode, reviewNode] : [dxfNode];
            doc.setNodes((prev) => [...prev, ...added]);
            /**
             * 一次性事件补线（源项目 dxf-import.ts L150 的 connect_nodes）。
             *
             * ⚠ 刻意**不在视图层每帧补**：连线是业务语义开关（连上=自动解析、删线=数据消失），
             *   每帧补会让用户删不掉线。规则本身仍只在 business/relations.ts 定义一处。
             */
            doc.setConnections?.((prev) => autoLinkConnections([...doc.nodes, ...added], prev) ?? prev);

            const partCount = parsed.dxf.stats?.partCount ?? 0;
            summary.push(
                `${a.file.name}：${partCount} 个裁片${parsed.dxf.warnings?.length ? `（${parsed.dxf.warnings.join("；")}）` : ""}`,
            );
        }
        return summary;
    };



    const send = async () => {
        if (busy) return;
        const text = draft.trim();
        if (!text && !attachments.length) return;

        addMsg({
            role: "user",
            text: text || `（${attachments.length} 个附件）`,
            files: attachments.map((a) => ({ name: a.file.name, url: a.url || undefined })),
        });
        setDraft("");
        const pending = attachments;
        setAttachments([]);
        setBusy(true);

        try {
            /**
             * 型号（2026-11-07 用户裁定）：**不再必填** —— 识别任务的归属由 canvasId 决定，
             * 型号只是随任务存一下的文档标签。用户消息里写了就带上（extractModelNumber），没写照常识别。
             */
            const fromText = extractModelNumber(text);
            const effectiveModel = fromText || modelNumber;
            if (fromText) setModelNumber(fromText);

            const images = pending.filter((a) => a.kind === "image");
            const dxfs = pending.filter((a) => a.kind === "dxf");
            const reports = pending.filter((a) => a.kind === "report");
            const others = pending.filter((a) => a.kind === "file");

            if (others.length) {
                addMsg({ role: "error", text: `暂不支持这类文件：${others.map((o) => o.file.name).join("、")}` });
            }

            // DXF：本地解析建节点
            if (dxfs.length) {
                const lines = await handleDxf(dxfs);
                addMsg({ role: "assistant", text: `已解析 ${dxfs.length} 个 DXF 并放入画布。\n${lines.join("\n")}` });
            }

            // 评审报告（.xlsx）：解析 → 写画布级身份 + 建/更新产品主图节点（**不建报告卡**）
            if (reports.length) {
                for (const rpt of reports) {
                    const applied = await applyReviewReport({
                        file: rpt.file,
                        canvasId,
                        ops: {
                            getNodes: () => doc.nodes,
                            getConnections: () => doc.connections ?? [],
                            patchNodes: (fn) => doc.setNodes(fn),
                            patchConnections: (fn) => doc.setConnections?.(fn),
                        },
                        position: nextPosition(),
                        onCanvasUpdated: (u) => onReportCanvasUpdated(u),
                    });
                    addMsg({ role: applied.ok ? "assistant" : "error", text: applied.message });
                }
            }

            // 图片：上传建节点 + 触发识别
            if (images.length) {
                const inputs = await handleImages(images);
                addMsg({ role: "assistant", text: `已放入 ${inputs.length} 张图纸，正在识别…` });
                /**
                 * 识别整条链路交给 business/recognition（一处收口）：
                 *   每张图各自建核对表 → 一个任务提交 → 按 itemId 分发回各自的表。
                 * canvasId = 任务归属；型号只作文档标签（可空，不参与行身份）。
                 */
                const ops: CanvasOps = {
                    getNodes: () => doc.nodes,
                    getConnections: () => doc.connections ?? [],
                    patchNodes: (fn) => doc.setNodes(fn),
                    patchConnections: (fn) => doc.setConnections?.(fn),
                };
                const summary = await runBatchRecognition({ images: inputs, ops, canvasId, modelNumber: effectiveModel });
                addMsg({ role: "assistant", text: summary.message });
            }
        } catch (reason) {
            addMsg({ role: "error", text: reason instanceof Error ? reason.message : String(reason) });
        } finally {
            setBusy(false);
        }
    };

    const canSend = !busy && (draft.trim().length > 0 || attachments.length > 0);

    return (
        <aside className="canvas-agent-panel" aria-label="画布 Agent" {...S}>
            <header className="agent-header" {...S} onPointerDown={(e) => e.stopPropagation()}>
                <div className="agent-thread-switcher" {...S}>
                    <button type="button" className="agent-thread-current" title="新的对话" {...S}>
                        <b {...S}>新的对话</b>
                        <i dangerouslySetInnerHTML={{ __html: CHEVRON }} {...S} />
                    </button>
                    <button
                        type="button"
                        className="agent-thread-new"
                        title="新建对话"
                        onClick={() => setMessages([])}
                        {...S}
                    >
                        <span dangerouslySetInnerHTML={{ __html: PLUS }} {...S} />
                    </button>
                </div>
            </header>

            <div className="agent-messages" ref={scrollRef} {...S}>
                {messages.length === 0 ? (
                    <section className="agent-welcome" {...S}>
                        <span dangerouslySetInnerHTML={{ __html: WELCOME }} {...S} />
                        <h2 {...S}>直接告诉我想在画布上完成什么</h2>
                        <p {...S}>上传图纸图片或 DXF，写上型号（如「型号：KS1267」），我会识别并生成核对表。</p>
                        <div className="agent-suggestions" {...S}>
                            <button type="button" onClick={() => setDraft("型号：KS1267 识别这批图纸")} {...S}>
                                识别图纸生成核对表
                            </button>
                            <button type="button" onClick={() => setDraft("解析 DXF 图纸")} {...S}>
                                解析 DXF 图纸
                            </button>
                        </div>
                    </section>
                ) : (
                    messages.map((m) => (
                        <article key={m.id} className={`agent-message ${m.role === "user" ? "user" : ""}`} {...S}>
                            {m.role !== "user" ? (
                                <span className="agent-avatar" {...S}>
                                    <span dangerouslySetInnerHTML={{ __html: AVATAR }} {...S} />
                                </span>
                            ) : null}
                            <div {...S}>
                                {m.files?.length ? (
                                    <div className="agent-files" {...S}>
                                        {m.files.map((f, i) => (
                                            <span key={i} {...S}>
                                                <i dangerouslySetInnerHTML={{ __html: IMAGE }} {...S} />
                                                {f.name}
                                            </span>
                                        ))}
                                    </div>
                                ) : null}
                                <span
                                    style={
                                        m.role === "error"
                                            ? { color: "var(--danger)", whiteSpace: "pre-wrap" }
                                            : { whiteSpace: "pre-wrap" }
                                    }
                                    {...S}
                                >
                                    {m.text}
                                </span>
                            </div>
                        </article>
                    ))
                )}
            </div>

            <div className="agent-composer" {...S}>
                {/* 待发送附件缩略图 */}
                {attachments.length ? (
                    <div className="agent-input-assets" {...S}>
                        {attachments.map((a) => (
                            <article key={a.id} title={a.file.name} {...S}>
                                {a.url ? (
                                    <img src={a.url} alt="" {...S} />
                                ) : (
                                    <i {...S}>{a.kind === "dxf" ? "DXF" : "FILE"}</i>
                                )}
                                <button
                                    type="button"
                                    aria-label={`移除 ${a.file.name}`}
                                    onClick={() => removeAttach(a.id)}
                                    style={{
                                        position: "absolute",
                                        top: 0,
                                        right: 0,
                                        width: 15,
                                        height: 15,
                                        border: 0,
                                        borderRadius: "0 8px 0 8px",
                                        background: "var(--ink)",
                                        color: "var(--solid)",
                                        fontSize: 9,
                                        lineHeight: 1,
                                        cursor: "pointer",
                                    }}
                                    {...S}
                                >
                                    ×
                                </button>
                            </article>
                        ))}
                    </div>
                ) : null}

                <PromptRichEditor
                    scope="agent-composer"
                    className="agent-prompt-editor"
                    text={draft}
                    placeholder="描述要执行的任务，写上型号后发送…"
                    onChange={setDraft}
                />

                <footer {...S}>
                    {/* 上传图片 */}
                    <button type="button" title="上传图片" onClick={() => imageInputRef.current?.click()} {...S}>
                        <span dangerouslySetInnerHTML={{ __html: IMAGE }} {...S} />
                    </button>
                    {/* 上传文件（DXF 等） */}
                    <button type="button" title="上传文件（DXF）" onClick={() => fileInputRef.current?.click()} {...S}>
                        <span dangerouslySetInnerHTML={{ __html: FILE }} {...S} />
                    </button>
                    <i className="agent-toolbar-spacer" {...S} />

                    {/*
                      模型选择：与旁边「上传图片 / 上传文件」**同款按钮**（footer 的直接子级 button，
                      现有 .agent-composer footer>button 规则直接生效：无边框、透明底、hover 变底色），
                      不另造外观。下拉用一层透明原生 select 覆盖按钮实现（点按钮即开原生列表）。
                      按钮内**只显示模型名、不放图标**（用户口径 2026-11-06）。
                    */}
                    <button
                        type="button"
                        className="agent-model-button"
                        title={visionModel ? `识别模型：${visionModel}` : "未配置识别模型"}
                        disabled={busy || visionModels.length === 0}
                        {...S}
                    >
                        <b {...S}>{visionModel || "未配置模型"}</b>
                        <select
                            className="agent-model-overlay"
                            aria-label="识别模型"
                            value={visionModel}
                            disabled={busy || visionModels.length === 0}
                            onChange={(e) => void chooseVisionModel(e.target.value)}
                            {...S}
                        >
                            {visionModels.length === 0 ? (
                                <option value="">未配置模型</option>
                            ) : (
                                visionModels.map((m) => (
                                    <option key={m.id} value={m.id} {...S}>
                                        {m.name || m.id}
                                    </option>
                                ))
                            )}
                        </select>
                    </button>

                    <button
                        type="button"
                        className="agent-send"
                        title={busy ? "处理中" : "发送"}
                        disabled={!canSend}
                        onClick={() => void send()}
                        {...S}
                    >
                        <span dangerouslySetInnerHTML={{ __html: SEND }} {...S} />
                    </button>
                </footer>

                {/* 隐藏的文件选择器 */}
                <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                        void addFiles(e.target.files, true);
                        e.target.value = "";
                    }}
                />
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".dxf"
                    multiple
                    hidden
                    onChange={(e) => {
                        void addFiles(e.target.files, false);
                        e.target.value = "";
                    }}
                />
            </div>

            {/*
              关闭按钮：源码里关闭由父层 onClose 把 Yo.value 置 false（L76041），
              面板自身没有关闭按钮 —— 这里的按钮是**复刻版自有**，用于鼠标上能收起。
            */}
            <button
                type="button"
                aria-label="关闭 Agent 面板"
                onClick={onClose}
                {...S}
                style={{ position: "absolute", top: 10, right: 8, width: 28, height: 28, border: 0, background: "transparent", color: "var(--ink-faint)", cursor: "pointer" }}
                dangerouslySetInnerHTML={{ __html: CLOSE }}
            />
        </aside>
    );
}
