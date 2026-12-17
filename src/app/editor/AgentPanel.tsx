/**
 * 画布 Agent 面板 —— 照标的 `CanvasAgentPanel`（app-deobfuscated.js `ZV` L11024–L12562）复刻（2026-12-16 v2）
 *
 * 【v3 2026-12-16：外观对齐 DXOS runtime 1.0.5「画布助手」】
 *   源：CanvasApp-DHCUYfC0.js 组件 scope data-v-e0d58ec9（样式 C81vKEZw.css），外层 data-v-8a1dc621 覆盖底色。
 *   v2 照的是旧版 scope 925294b3（居中会话切换器、蓝色用户气泡、助手头像），已换成新版结构：
 *   header = .agent-brand（图标 + 画布助手 + 状态）+ .agent-header-actions（聊天记录 / 新建 / 收起）；
 *   助手消息 = .agent-tool-group（活动折叠）+ .agent-reply-bubble > .agent-answer + .agent-answer-actions（复制）；
 *   composer 顶部 = .agent-composer-caption（状态语 + 右侧「模型」开关，位置/样式 = 标的「参数」）；
 *   开关展开 composer 下方折叠区（标的 .agent-generation-preference-dock）：对话模型 / 识别模型。
 *   header 头像 + 副标题「<对话模型> · 与灵感同行」跟随对话模型（agent/modelBrand.ts）。
 *   【v4 用户 2026-12-16】取消「任务 / 对话」切换：始终按任务模式（带画布工具）跑，
 *   当前模型不支持工具调用时仍自动降级为只回答（原 probe 降级逻辑不变）。
 *   标的里本项目没有的能力（DeepSeek 品牌文案、连接诊断扳手、吉祥物、@ 素材 / Skill、参数、添加文本节点、
 *   重新连接任务）不做假按钮，待用户确认方案。
 *
 * 【v2：按标的前端还原】早期复刻时不用 Agent，面板被改造成"上传识别专用"（两个上传按钮、
 *   发送键旁模型按钮、自加关闭按钮、待发附件缩略图）。现在要用 Agent，结构回到标的，
 *   只在**本项目确实没有的功能**处替换，替换点都标在原位：
 *
 *   aside.canvas-agent-panel
 *   ├─ header.agent-header > .agent-brand + .agent-header-actions（记录/新建/收起）   = 标的 1.0.5（无扳手）
 *   ├─ .agent-history（heading 图标 o3 + 聊天记录 + N 个 / current / 其它 / 空提示）  = 标的
 *   ├─ main.agent-messages（welcome / message / activities / p / confirmation / ul / pending）= 标的
 *   └─ section.agent-composer
 *       ├─ .agent-composer-caption > span + label.agent-parameter-toggle「模型」     = 标的（参数 → 模型）
 *       ├─ .agent-files（本地附件：图标 + 名 + ×）                                = 标的
 *       ├─ .agent-canvas-node-references（缩略/字 + 名 + 移除节点）                = 标的（来源 = 框选批次 nodeSelectionBatch）
 *       ├─ D0 编辑器（key 自增重建；placeholder 原文）                             = 标的
 *       ├─ footer [框选画布节点][添加文件] spacer [发送|停止]                     = 标的去掉 素材库/Skill（无后端）
 *       └─ .agent-generation-preference-dock > .agent-parameter-kinds [对话模型][识别模型]
 *            + .agent-preference-settings.node-params > .np-bar > 模型 pill + 弹出列表     = 标的折叠区
 *
 *   面板右上角「收起助手」= 标的 1.0.5 header 的关闭键（emit close → 父层 onAgentToggle）；顶栏 Agent 按钮仍可切换。
 *
 * 【行为】照标的 setup L11066–L11850：线程本地持久化（每画布 30 个）、任务/对话（运行中不能切）、
 *   "再/继续/接着…"沿用上一轮节点、活动卡原位更新、候选确认（直接打字 = 确认失效）、停止 = abort、
 *   Enter 发送 / Shift+Enter 换行 / 输入法组合中不发、卸载/切画布 = 存线程 + abort。
 *   附件（图片 / DXF / 评审报告）→ agent/tools/import（与原面板同一份逻辑），**不经过模型**。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "../../styles/agent-panel.css";
import { PromptRichEditor } from "./nodes/prompt/PromptRichEditor";
import { attachmentPreviewUrl, kindOfPicked, REPORT_ACCEPT } from "./business/upload";
import { AVATAR, CHATS, CHECK, CHEVRON, CLOSE, COPY, FILE, IMAGE, PICK_NODES, PLUS, SEND, STOP, WELCOME } from "./nodes/agentIcons";
import { extractModelNumber } from "./business/extractModelNumber";
import type { ReportCanvasUpdate } from "./business/reviewReport";
import { getBackend, requestBase, type AiModelOption } from "../platform/backend";
import { getSettingsSnapshot, saveSite } from "../gallery/settingsStore";
import type { CanvasDocState } from "./state/useCanvasDoc";
import type { AgentActivity, AgentConfirmation, AgentInteractionMode, AgentMessage, AgentThread } from "./agent/types";
import { loadThreads, removeThread, saveThreads, threadTitleOf, upsertThread } from "./agent/threads";
import { createThreadStore, mergeThreads } from "./agent/threadStore";
import { importFiles, type ImportFile } from "./agent/tools/import";
import { runAgentTurn } from "./agent/orchestrator";
import { agentProbe, agentStepStream, type ProbeResult } from "./agent/client";
import { buildSnapshot, snapshotText, titleOfCard, ROLE_LABEL } from "./agent/snapshot";
import { brandOfModel } from "./agent/modelBrand";
import type { StageAgentApi } from "./agent/stageApi";
import { pickedImageSourceOf, pickedImageSourceKey, type PickedImageSource } from "./agent/pickedNodeImage";

/** 待发送附件 */
type Attach = ImportFile & { id: string };

/** 上下文轮数（标的 oe 默认 10；history 取 max(4, 轮数×2) 条）*/
const CONTEXT_TURNS = 10;
/** "接着上一轮"的开头词（标的 L11563）*/
const CONTINUE_RE = /^(再|继续|接着|另外|还要|再来|同样|基于上次|沿用)/;

const newId = () => globalThis.crypto?.randomUUID?.() || `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** 活动状态 → 图标 / 文案（标的 L12027 / L12030）*/
const STATUS_ICON: Record<AgentActivity["status"], string> = { running: "···", success: "✓", "needs-confirmation": "?", error: "!" };
const STATUS_TEXT: Record<AgentActivity["status"], string> = { running: "执行中", success: "已完成", "needs-confirmation": "等待确认", error: "失败" };
const KIND_TEXT: Record<AgentActivity["kind"], string> = { "canvas-tool": "画布工具", "system-capability": "系统能力", "functional-skill": "功能 Skill" };

/** 活动折叠组的摘要（标的 1.0.5 `qi()` 原文）*/
function toolGroupSummary(list: readonly AgentActivity[]): string {
    if (list.some((a) => a.status === "needs-confirmation")) return "等待你的确认";
    if (list.some((a) => a.status === "running")) return "正在处理画布…";
    if (list.some((a) => a.status === "error")) return "有操作需要留意";
    return `已完成 ${list.length} 项操作`;
}

/** 调用参数 / 返回结果的展示文本（>12000 字截断，标的 ln L11503）*/
function prettyOf(v: unknown): string {
    if (v === undefined) return "";
    try {
        const t = typeof v === "string" ? v : JSON.stringify(v, null, 2);
        return t.length > 12000 ? `${t.slice(0, 12000)}\n…内容过长，已截断` : t;
    } catch {
        return String(v);
    }
}

export function AgentPanel({
    open,
    onClose,
    doc,
    canvasId,
    canvasTitle = "无限画布",
    canEdit = true,
    onReportCanvasUpdated,
    stageApi = null,
    nodePicking = false,
    onPickCanvasNodes,
    nodeSelectionBatch = null,
}: {
    open: boolean;
    /** 「收起助手」（标的 1.0.5 header 关闭键 emit close）；父层 = 顶栏 Agent 按钮同一个切换 */
    onClose?: () => void;
    canvasId: string;
    canvasTitle?: string;
    /** 只读画布：不给任何写工具（设计 B1）*/
    canEdit?: boolean;
    onReportCanvasUpdated: (u: ReportCanvasUpdate) => void;
    doc: CanvasDocState;
    /** ★ P1：EditorStage 上报的画布操作能力（agent/stageApi.ts）；null = 编辑器未就绪，写工具会报未就绪 */
    stageApi?: StageAgentApi | null;
    /** 框选模式开着（标的 prop nodePicking；按钮高亮、title 变「正在框选画布节点」）*/
    nodePicking?: boolean;
    /** 点「框选画布节点」（标的 emit pick-canvas-nodes → 宿主 onPickCanvasNodes 切换）*/
    onPickCanvasNodes?: () => void;
    /** 宿主框选完交来的一批节点（标的 nodeSelectionBatch {revision, nodes}；revision 变才并入）*/
    nodeSelectionBatch?: { revision: number; ids: readonly string[] } | null;
}) {
    /* ── 线程（标的 z / q / G）── */
    const storage = typeof window !== "undefined" ? window.localStorage : null;
    const [threads, setThreads] = useState<AgentThread[]>(() => loadThreads(storage, canvasId));
    const [threadId, setThreadId] = useState<string>(() => threads[0]?.id ?? newId());
    /** 当前线程 id 的最新值（异步拉消息回来时判断用户是否已切走）*/
    const threadIdRef = useRef(threadId);
    threadIdRef.current = threadId;
    const [messages, setMessages] = useState<AgentMessage[]>(() => threads[0]?.messages ?? []);
    const [historyOpen, setHistoryOpen] = useState(false);
    /**
     * ★ 2026-12-16 线程存后端（/api/ai/sessions，scope=canvas-agent + canvasId）。
     *   localStorage 仍写一份当离线缓存；后端可达时以后端为准，本机旧线程首次上传一次。
     */
    const store = useMemo(() => createThreadStore((path, init) => requestBase("/api", path, init ?? {}), canvasId), [canvasId]);
    const [syncNote, setSyncNote] = useState("");
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const local = loadThreads(storage, canvasId);
                const remote = await store.list();
                const uploaded = await store.migrateLocal(local);
                if (!alive) return;
                setThreads(mergeThreads(remote, local));
                setSyncNote(uploaded ? `已把本机 ${uploaded} 个历史对话同步到账号` : "");
                /* 当前空白、本机也没有 → 打开最近的后端线程 */
                if (!messagesRef.current.length && !local.length && remote[0]) {
                    const msgs = await store.messages(remote[0].id);
                    if (!alive) return;
                    setThreadId(remote[0].id);
                    setMessages(msgs);
                }
            } catch (e) {
                if (alive) setSyncNote(`对话记录暂存本机（连不上服务器：${e instanceof Error ? e.message : String(e)}）`);
            }
        })();
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [store]);

    /* ── 输入 / 模式 / 运行态 ── */
    const [draft, setDraft] = useState("");
    /** 编辑器重建 key（标的 x L11074：发送后 +1，D0 以 key 重建 → 清空并聚焦）*/
    const [editorKey, setEditorKey] = useState(0);
    /** 本轮引用的画布节点（标的 dt：框选批次并入、× 移除 L11484、发送后清空 L11609）*/
    const [refIds, setRefIds] = useState<string[]>([]);
    const [attachments, setAttachments] = useState<Attach[]>([]);
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(busy);
    busyRef.current = busy;
    /** 待确认（标的 dn）*/
    const [pending, setPending] = useState<AgentConfirmation | null>(null);
    const [modelNumber, setModelNumber] = useState("");

    /* ── 模型（按网关分组；选中时带 providerId，不覆盖其他网关）── */
    type DockModel = AiModelOption & { providerId: string; providerName: string };
    const [visionModels, setVisionModels] = useState<DockModel[]>([]);
    const [visionModel, setVisionModel] = useState("");
    const [visionProviderId, setVisionProviderId] = useState("");
    /** 各网关汇总后的模型（对话可选全部；识别只列 vision）*/
    const [allModels, setAllModels] = useState<DockModel[]>([]);
    /** 画布助手实际用的对话模型 = 后端 buildModelMetaForUser(use:'text') 口径 */
    const [textModel, setTextModel] = useState("");
    const [textProviderId, setTextProviderId] = useState("");
    /** 「模型」折叠区（标的「参数」开关 Re）*/
    const [modelDockOpen, setModelDockOpen] = useState(false);
    const [modelDockTab, setModelDockTab] = useState<"text" | "vision">("text");
    /** 折叠区里模型 pill 的弹出列表 */
    const [modelPopOpen, setModelPopOpen] = useState(false);
    const modelFieldRef = useRef<HTMLDivElement | null>(null);
    const [probe, setProbe] = useState<ProbeResult | null>(null);

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const startedNestingRef = useRef<{ nodeId: string; bucketKey: string }[]>([]);
    /** 实时 doc（工具执行时读最新值，不读闭包里的旧值 —— 设计 B6）*/
    const docRef = useRef(doc);
    docRef.current = doc;
    /** 画布操作能力（最新值）*/
    const stageRef = useRef(stageApi);
    stageRef.current = stageApi;
    /** 当前线程的最新消息（异步回调里用）*/
    const messagesRef = useRef(messages);
    messagesRef.current = messages;

    /* ── 打开时：导入本地网关 → 拉各网关模型 → 检测当前对话模型是否支持工具 ── */
    useEffect(() => {
        if (!open) return;
        let alive = true;
        (async () => {
            try {
                const localSites = getSettingsSnapshot().sites;
                if (localSites.length) {
                    try {
                        await getBackend().importLocalAiProviders(
                            localSites.map((s) => ({
                                name: s.name,
                                base_url: s.base_url,
                                api_key: s.api_key,
                                protocol: s.protocol,
                                enabled: s.enabled,
                                models: s.models,
                            })),
                        );
                        // 导入后清掉本地明文 Key（服务端已有密文）
                        for (const s of localSites) {
                            if (s.api_key) saveSite({ ...s, api_key: "" });
                        }
                    } catch {
                        /* 导入失败不阻断：仍用服务端已有网关 */
                    }
                }
                const cfg = await getBackend().getAiConfig();
                const providers = (await getBackend().listAiProviders()).filter((p) => p.enabled !== false);
                if (!alive) return;
                setTextProviderId(cfg.text_provider_id || "");
                setVisionProviderId(cfg.vision_provider_id || "");
                setTextModel(cfg.text_model || cfg.vision_model || "");
                setVisionModel(cfg.vision_model || "");

                const collected: DockModel[] = [];
                await Promise.all(
                    providers.map(async (p) => {
                        try {
                            const list = await getBackend().listAiModels({ providerId: p.id });
                            for (const m of list) {
                                collected.push({ ...m, providerId: p.id, providerName: p.name });
                            }
                        } catch {
                            // 上游失败时退回该网关已存的 models 缓存
                            for (const sm of p.models || []) {
                                const id = sm.model;
                                if (!id) continue;
                                const caps = sm.caps || [];
                                const kind = caps.includes("image") ? "vision" : "text";
                                collected.push({ id, name: sm.name || id, kind, providerId: p.id, providerName: p.name });
                            }
                        }
                    }),
                );
                if (!alive) return;
                // 同一网关内按 id 去重
                const seen = new Set<string>();
                const uniq = collected.filter((m) => {
                    const key = m.providerId + "::" + m.id;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
                setAllModels(uniq);
                setVisionModels(uniq.filter((m) => m.kind === "vision"));
                // 若当前选用不在列表里，保持原 id（用户仍看得到 pill 上的名字）
            } catch {
                /* 未登录 / 未配置 Key：保持空列表 */
            }
        })();
        if (!probe) {
            agentProbe()
                .then((r) => alive && setProbe(r))
                .catch((e) => alive && setProbe({ supportsTools: false, reason: e instanceof Error ? e.message : String(e) }));
        }
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    /* ── 线程持久化（标的 $t/Dt）：消息变了就并入并存盘 ── */
    const persist = useCallback(
        (id: string, list: AgentMessage[]) => {
            setThreads((prev) => {
                const next = upsertThread(prev, id, list);
                saveThreads(storage, canvasId, next);
                return next;
            });
            /* 后端增量写（只写变了的消息；失败只提示、不打断）*/
            void store.save(id, list).then(() => setSyncNote(store.lastError ? `对话记录暂存本机（同步失败：${store.lastError}）` : ""));
        },
        [storage, canvasId, store],
    );

    /* 卸载 / 切画布：中止运行（标的 ld L11847）。EditorShell 按 canvasId 作 key 重挂载 → 天然隔离 */
    useEffect(() => () => abortRef.current?.abort(), []);

    /* 新消息滚到底 */
    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages, busy]);

    /**
     * 本轮引用的节点（标的 dt）—— 只来自「框选画布节点」，不再跟随普通选中
     *   （普通选中仍在快照里给模型看，只是不算"用户指定"）。
     *   按引用顺序；卡被删了自然消失（按 id 取最新节点）。
     */
    const pickedNodes = useMemo(() => {
        const byId = new Map(doc.nodes.map((n) => [n.id, n] as const));
        return refIds.map((id) => byId.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
    }, [refIds, doc.nodes]);

    /**
     * 框选节点在输入框胶囊里的圆形预览。
     * 「这张卡自己有没有图」由 pickedImageSourceOf 判定（不借用远景 lodImageOf：它会把
     * 核对表 inputs 里抄来的上游 blob: 地址当成图，刷新后失效 → 破图）。
     * 产品主图/模板图片的附件走 attachmentPreviewUrl，因为 <img> 带不了 Bearer。
     * 预览只在图片确实加载成功后才画；加载失败或没有图 → 胶囊只显示名字。
     */
    const pickedSources = useMemo(() => {
        const m = new Map<string, PickedImageSource>();
        for (const n of pickedNodes) {
            const src = pickedImageSourceOf(n);
            if (src) m.set(n.id, src);
        }
        return m;
    }, [pickedNodes]);
    const pickedImageKey = [...pickedSources].map(([id, src]) => id + "\t" + pickedImageSourceKey(src)).join("\n");
    const [pickedAttachUrls, setPickedAttachUrls] = useState<Record<string, string>>({});
    /** 已加载成功 / 已失败的预览地址（按 src 记，地址变了自然重新判定） */
    const [pickedThumbState, setPickedThumbState] = useState<Record<string, "ok" | "fail">>({});
    const pickedAttachRef = useRef<Record<string, { key: string; url: string }>>({});
    useEffect(() => {
        let alive = true;
        const wanted = new Map<string, { key: string; path: string; mimeType: string }>();
        for (const row of pickedImageKey ? pickedImageKey.split("\n") : []) {
            const [id, key] = row.split("\t");
            if (!id || !key || !key.startsWith("att:")) continue;
            const body = key.slice(4);
            const cut = body.lastIndexOf("|");
            wanted.set(id, { key, path: cut >= 0 ? body.slice(0, cut) : body, mimeType: (cut >= 0 ? body.slice(cut + 1) : "") || "image/png" });
        }
        // 不再需要、或附件已换的预览：释放并从状态里去掉（仍在用的不动，避免把正在显示的地址释放掉）
        const kept: Record<string, { key: string; url: string }> = {};
        for (const [id, hit] of Object.entries(pickedAttachRef.current)) {
            if (wanted.get(id)?.key === hit.key) kept[id] = hit;
            else URL.revokeObjectURL(hit.url);
        }
        pickedAttachRef.current = kept;
        const urlsOf = (m: Record<string, { key: string; url: string }>) => Object.fromEntries(Object.entries(m).map(([id, h]) => [id, h.url]));
        setPickedAttachUrls((prev) => {
            const next = urlsOf(kept);
            const ids = Object.keys(prev);
            return ids.length === Object.keys(next).length && ids.every((id) => prev[id] === next[id]) ? prev : next;
        });
        for (const [id, att] of wanted) {
            if (kept[id]) continue;
            attachmentPreviewUrl(att.path, att.mimeType)
                .then((url) => {
                    /* 已卸载，或这个节点已经不需要这份附件（期间又换了）→ 直接释放 */
                    if (!alive || wanted.get(id)?.key !== att.key) {
                        URL.revokeObjectURL(url);
                        return;
                    }
                    const old = pickedAttachRef.current[id];
                    if (old && old.url !== url) URL.revokeObjectURL(old.url);
                    pickedAttachRef.current = { ...pickedAttachRef.current, [id]: { key: att.key, url } };
                    setPickedAttachUrls((prev) => ({ ...prev, [id]: url }));
                })
                .catch(() => {
                    /* 取不到图 → 胶囊只显示名字 */
                });
        }
        return () => {
            alive = false;
        };
    }, [pickedImageKey]);
    /* 面板卸载时释放附件预览 */
    useEffect(
        () => () => {
            Object.values(pickedAttachRef.current).forEach((h) => URL.revokeObjectURL(h.url));
            pickedAttachRef.current = {};
        },
        [],
    );
    const pickedImageOf = (n: (typeof pickedNodes)[number]): string => {
        const src = pickedSources.get(n.id);
        if (!src) return "";
        return src.kind === "url" ? src.url : pickedAttachUrls[n.id] || "";
    };
    const markPickedThumb = (src: string, state: "ok" | "fail") =>
        setPickedThumbState((prev) => (prev[src] === state ? prev : { ...prev, [src]: state }));
    /* 框选批次并入（标的 L11835：revision 变了才并；同 id 不重复，追加到末尾）*/
    const lastBatchRev = useRef(nodeSelectionBatch?.revision ?? 0);
    useEffect(() => {
        if (!nodeSelectionBatch || nodeSelectionBatch.revision === lastBatchRev.current) return;
        lastBatchRev.current = nodeSelectionBatch.revision;
        setRefIds((prev) => [...prev, ...nodeSelectionBatch.ids.filter((id) => !prev.includes(id))]);
    }, [nodeSelectionBatch]);

    /* 模型弹出列表：点外面收起（标的 np-pop 同口径）。在 early return 之前（hooks 顺序）*/
    useEffect(() => {
        if (!modelPopOpen) return;
        const onDown = (e: PointerEvent) => {
            if (!modelFieldRef.current?.contains(e.target as Node)) setModelPopOpen(false);
        };
        window.addEventListener("pointerdown", onDown, true);
        return () => window.removeEventListener("pointerdown", onDown, true);
    }, [modelPopOpen]);

    /* 「复制」回答后的已复制态（标的 nn：按消息 id，1.6s 后复原）。必须在 early return 之前（hooks 顺序）*/
    const [copiedId, setCopiedId] = useState<string | null>(null);
    useEffect(() => {
        if (!copiedId) return;
        const t = setTimeout(() => setCopiedId(null), 1600);
        return () => clearTimeout(t);
    }, [copiedId]);

    /* 「模型」列表按网关分组。
       ★ 必须放在下面的 early return（if (!open) return null）之前：
         面板关闭时提前返回，若 hook 在其后，打开面板时 hooks 数量变化 →
         React 抛 "Rendered more hooks than during the previous render" → 整页白屏（2026-12-17 回归）。 */
    const dockModels = modelDockTab === "text" ? allModels : visionModels;
    const dockGroups = useMemo(() => {
        const map = new Map<string, DockModel[]>();
        for (const m of dockModels) {
            const key = m.providerName || m.providerId || "网关";
            const list = map.get(key) || [];
            list.push(m);
            map.set(key, list);
        }
        return [...map.entries()].map(([name, models]) => ({ name, models }));
    }, [dockModels]);

    if (!open) return null;

    /* ══════ 线程操作（标的 C / Ge / vt / Je）══════ */
    const startNewThread = () => {
        if (busy) return;
        persist(threadId, messagesRef.current);
        setThreadId(newId());
        setMessages([]);
        setPending(null);
        setDraft("");
        setHistoryOpen(false);
    };
    const openThread = (t: AgentThread) => {
        if (busy) return;
        persist(threadId, messagesRef.current);
        setThreadId(t.id);
        setMessages(t.messages.map((m) => ({ ...m })));
        setPending(null);
        setHistoryOpen(false);
        /* 后端有记录 → 拉最新（别的电脑 / 标签页可能续写过）；拉不到就用本机缓存 */
        if (t.remoteCount !== undefined) {
            void store
                .messages(t.id)
                .then((msgs) => {
                    /* 还停在这个线程、且这期间没发新消息 → 用后端的；否则保留本机正在进行的 */
                    if (msgs.length && threadIdRef.current === t.id && !busyRef.current) setMessages(msgs);
                })
                .catch(() => undefined);
        }
    };
    const deleteThread = (id: string) => {
        setThreads((prev) => {
            const next = removeThread(prev, id);
            saveThreads(storage, canvasId, next);
            return next;
        });
        void store.remove(id);
        if (id === threadId) {
            setThreadId(newId());
            setMessages([]);
            setPending(null);
        }
    };

    /* ══════ 附件 ══════ */
    const addFiles = (files: FileList | null) => {
        if (!files?.length) return;
        const next: Attach[] = [];
        for (const file of Array.from(files)) {
            const kind = kindOfPicked(file);
            next.push({ id: newId(), file, url: kind === "image" ? URL.createObjectURL(file) : "", kind });
        }
        if (next.length) setAttachments((prev) => [...prev, ...next].slice(0, 12));
    };
    const removeAttach = (id: string) =>
        setAttachments((prev) => {
            const hit = prev.find((a) => a.id === id);
            if (hit?.url) URL.revokeObjectURL(hit.url);
            return prev.filter((a) => a.id !== id);
        });

    /** 换了对话模型 → 重新检测工具能力（不支持则本轮自动降级为只回答）*/
    const reprobe = () => {
        setProbe(null);
        agentProbe()
            .then((r) => setProbe(r))
            .catch((e) => setProbe({ supportsTools: false, reason: e instanceof Error ? e.message : String(e) }));
    };

    /** 识别模型选中即保存（带所属网关；不改其他网关）*/
    const chooseVisionModel = async (id: string, providerId: string) => {
        setVisionModel(id);
        setVisionProviderId(providerId);
        try {
            const cfg = await getBackend().getAiConfig();
            await getBackend().saveAiConfig({
                vision_model: id,
                text_model: cfg.text_model || id,
                temperature: cfg.temperature,
                max_tokens: cfg.max_tokens,
                vision_provider_id: providerId,
                text_provider_id: cfg.text_provider_id || (cfg.text_model ? undefined : providerId),
            });
            if (!cfg.text_model) {
                setTextModel(id);
                setTextProviderId(providerId);
                reprobe();
            }
        } catch {
            /* 保存失败不打断对话 */
        }
    };

    /** 对话模型选中即保存（带所属网关；画布助手走该网关的 Key）*/
    const chooseTextModel = async (id: string, providerId: string) => {
        setTextModel(id);
        setTextProviderId(providerId);
        try {
            const cfg = await getBackend().getAiConfig();
            await getBackend().saveAiConfig({
                vision_model: cfg.vision_model,
                text_model: id,
                temperature: cfg.temperature,
                max_tokens: cfg.max_tokens,
                text_provider_id: providerId,
                vision_provider_id: cfg.vision_provider_id,
            });
            reprobe();
        } catch {
            /* 保存失败不打断对话 */
        }
    };

    /* ══════ 消息更新（按 id 原位替换，标的 onActivity L11659）══════ */
    const patchMessage = (id: string, fn: (m: AgentMessage) => AgentMessage) =>
        setMessages((prev) => prev.map((m) => (m.id === id ? fn(m) : m)));

    /* ══════ 发送（标的 Eo L11539）══════ */
    const send = async (opts?: { confirmNodeId?: string; text?: string }) => {
        if (busy) return;
        const text = (opts?.text ?? draft).trim();
        if (!text && !attachments.length) return;

        /* 只有点候选才算确认；直接打字发送 → 确认失效（标的 L11546-11550）*/
        const confirmation = opts?.confirmNodeId && pending ? pending : null;
        if (!confirmation) setPending(null);

        /* 指定节点：本轮选中；没有且以"再/继续…"开头 → 沿用上一条用户消息的节点 */
        const lastUser = [...messagesRef.current].reverse().find((m) => m.role === "user" && m.canvasNodeIds?.length);
        const nodeIds = pickedNodes.length ? pickedNodes.map((n) => n.id) : CONTINUE_RE.test(text) ? [...(lastUser?.canvasNodeIds ?? [])] : [];

        const sendingFiles = attachments;
        const userMsg: AgentMessage = {
            id: newId(),
            role: "user",
            text: text || "请处理这些文件",
            attachments: [
                ...sendingFiles.map((a) => a.file.name),
                ...pickedNodes.map((n) => `节点 · ${titleOfCard(n)}`),
            ],
            canvasNodeIds: nodeIds,
        };
        const asstId = newId();
        const asstMsg: AgentMessage = { id: asstId, role: "assistant", text: "", activities: [] };
        const nextMessages = [...messagesRef.current, userMsg, asstMsg];
        setMessages(nextMessages);
        setDraft("");
        setEditorKey((k) => k + 1);
        setAttachments([]);
        setRefIds([]);
        setBusy(true);

        startedNestingRef.current = [];
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        const lines: string[] = [];
        let suspended = false;
        try {
            /* ① 附件导入（不经过模型；与原面板同一份逻辑）*/
            if (sendingFiles.length) {
                const fromText = extractModelNumber(text);
                const effective = fromText || modelNumber;
                if (fromText) setModelNumber(fromText);
                const notes = await importFiles(sendingFiles, {
                    doc: docRef.current,
                    getNodes: () => docRef.current.nodes,
                    canvasId,
                    modelNumber: effective,
                    onReportCanvasUpdated,
                });
                for (const n of notes) lines.push(n.ok ? n.text : `⚠️ ${n.text}`);
                patchMessage(asstId, (m) => ({ ...m, text: lines.join("\n") }));
                /* 只传了文件、没写要求 → 到此为止（与原面板行为一致）*/
                if (!text) return;
            }

            /* ② 模型：始终按任务模式（带画布工具）；当前模型不支持工具调用则降级为只回答并说明 */
            const effectiveMode: AgentInteractionMode = probe && !probe.supportsTools ? "chat" : "task";
            const live = docRef.current;
            const snapshot = snapshotText(
                buildSnapshot({
                    canvasId,
                    canvasTitle,
                    canEdit,
                    nodes: live.nodes,
                    connections: live.connections,
                    selection: live.selection,
                    request: text,
                }),
            );
            const history = nextMessages
                .filter((m) => m.id !== asstId && !!m.text)
                .slice(-Math.max(4, CONTEXT_TURNS * 2))
                .map((m) => ({ role: m.role, content: m.text }));

            /* 一轮 Agent = 一次撤销（设计 v3 B5）：开始前落基线，结束时一次提交；finally 保证恢复 */
            stageRef.current?.historySuspend();
            suspended = true;
            const out = await runAgentTurn(agentStepStream, {
                request: text,
                mode: effectiveMode,
                history,
                nodeIds,
                snapshot,
                ctx: {
                    getNodes: () => docRef.current.nodes,
                    getConnections: () => docRef.current.connections,
                    getSelection: () => docRef.current.selection,
                    canEdit,
                    signal: ctrl.signal,
                    stage: stageRef.current,
                    /* 函数式写（在最新值上算）；与表格编辑器一样一次 setNodes 落整批 */
                    patchNodes: (fn) => docRef.current.setNodes((prev) => fn(prev)),
                    patchConnections: (fn) => docRef.current.setConnections((prev) => fn(prev)),
                    canvasId,
                    modelNumber,
                    onReportCanvasUpdated,
                },
                pendingConfirmation: confirmation,
                confirmationNodeId: opts?.confirmNodeId,
                signal: ctrl.signal,
                /*
                 * 流式文字（标的 vG 也是边生成边显示）：本轮已有的导入提示在前，模型当前这一步的文字接在后面。
                 *   每步重新开始（工具调用之间模型的旁白会被下一步替换）；结束后以最终结果为准。
                 */
                onText: (t) => patchMessage(asstId, (m) => ({ ...m, text: [...lines, t].filter(Boolean).join("\n\n") })),
                onActivity: (a) => {
                    if (a.name === "canvas_start_nesting" && a.status === "success") {
                        const nodeId = String((a.args as { nodeId?: string } | undefined)?.nodeId || "");
                        const keys = Array.isArray((a.args as { bucketKeys?: unknown } | undefined)?.bucketKeys)
                            ? ((a.args as { bucketKeys: unknown[] }).bucketKeys.map(String))
                            : [];
                        for (const bucketKey of keys) if (nodeId && bucketKey) startedNestingRef.current.push({ nodeId, bucketKey });
                    }
                    patchMessage(asstId, (m) => {
                        const list = m.activities ? m.activities.slice() : [];
                        const at = list.findIndex((x) => x.id === a.id);
                        if (at >= 0) list.splice(at, 1, a);
                        else list.push(a);
                        return { ...m, activities: list };
                    });
                },
            });
            const downgraded = effectiveMode === "chat" ? `（当前模型不支持工具调用，已按对话模式回答：${probe?.reason || "未知原因"}）\n` : "";
            lines.push(downgraded + (out.message || ""));
            patchMessage(asstId, (m) => ({ ...m, text: lines.filter(Boolean).join("\n\n"), ...(out.confirmation ? { confirmation: out.confirmation } : {}) }));
            setPending(out.confirmation ?? null);
        } catch (error) {
            const aborted = (error as { name?: string })?.name === "AbortError";
            lines.push(aborted ? "已停止。" : `⚠️ ${error instanceof Error ? error.message : String(error)}`);
            patchMessage(asstId, (m) => ({ ...m, text: lines.filter(Boolean).join("\n\n"), ...(aborted ? {} : { error: true }) }));
        } finally {
            if (suspended) stageRef.current?.historyResume();
            if (abortRef.current === ctrl) abortRef.current = null;
            setBusy(false);
            /* 存盘用最新消息（patchMessage 是异步 setState，下一帧再取）*/
            window.setTimeout(() => persist(threadId, messagesRef.current), 0);
        }
    };

    /** 点候选（标的 gn L11776）：自动发"确认所选节点" */
    const pickCandidate = (c: AgentConfirmation, nodeId: string) => {
        if (busy || pending?.id !== c.id) return;
        void send({ confirmNodeId: nodeId, text: "确认所选节点" });
    };

    /** 停止（标的 go L11787）*/
    const stop = () => {
        abortRef.current?.abort();
        const api = stageRef.current;
        for (const item of startedNestingRef.current.splice(0)) {
            try { api?.stopNesting(item.nodeId, item.bucketKey, "discard"); } catch { /* ignore */ }
        }
    };


    

    const canSend = !busy && (draft.trim().length > 0 || attachments.length > 0);
    const title = threadTitleOf(messages);
    const lastMessage = messages.length ? messages[messages.length - 1] : undefined;
    const lastIsEmptyAssistant = busy && lastMessage?.role === "assistant" && !lastMessage.text && !lastMessage.activities?.length;
    /** composer 状态语（标的 1.0.5 .agent-composer-caption 文案；"等待回答"一档换成本项目的候选确认）*/
    const captionText = pending
        ? "请在上方确认，助手会继续本轮。"
        : messages.length
          ? busy
              ? "我在认真处理，稍等一下…"
              : "我在，继续你的想法。"
          : "从一个想法开始";
    /** header 头像 / 副标题跟随画布助手实际用的对话模型 */
    const textModelOption = allModels.find((m) => m.id === textModel && (!textProviderId || m.providerId === textProviderId));
    const textModelName = textModelOption?.name || textModel;
    const textBrand = brandOfModel(textModel);
    const visionModelOption = visionModels.find((m) => m.id === visionModel && (!visionProviderId || m.providerId === visionProviderId));
    const dockProviderId = modelDockTab === "text" ? textProviderId : visionProviderId;
    const dockValue = modelDockTab === "text" ? textModel : visionModel;
    const dockName = (modelDockTab === "text" ? textModelName : visionModelOption?.name || visionModel) || "未配置模型";
    const chooseDockModel = (m: DockModel) => {
        setModelPopOpen(false);
        void (modelDockTab === "text" ? chooseTextModel(m.id, m.providerId) : chooseVisionModel(m.id, m.providerId));
    };
    const copyAnswer = (id: string, text: string) => {
        void navigator.clipboard?.writeText(text).then(
            () => setCopiedId(id),
            () => undefined,
        );
    };

    return (
        <aside className="canvas-agent-panel" aria-label="画布 Agent">
            {/* ── header（标的 1.0.5：.agent-brand + .agent-header-actions）── */}
            <header
                className="agent-header"
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => e.stopPropagation()}
            >
                <div className="agent-brand">
                    {/* 头像 = 对话模型厂商的标识（agent/modelBrand.ts：DXOS 1.0.5 自带 + LobeHub 官方标识）；认不出厂商的模型 id 才用项目机器人图标 */}
                    {textBrand.logo ? (
                        <span className="agent-brand-icon" title={textBrand.vendor}>
                            <img src={textBrand.logo} alt={textBrand.vendor} draggable={false} />
                        </span>
                    ) : (
                        <span className="agent-brand-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: AVATAR }} />
                    )}
                    <div>
                        <strong>画布助手</strong>
                        {/* 标的「DeepSeek · 与灵感同行」：DeepSeek 换成当前对话模型（用户 2026-12-16：选什么模型就与谁同行）*/}
                        <small title={textModel || undefined}>
                            <i className={busy ? "busy" : undefined} />
                            {busy ? "正在为你处理" : `${textModelName || "未配置模型"} · 与灵感同行`}
                        </small>
                    </div>
                </div>
                <div className="agent-header-actions">
                    <button
                        type="button"
                        className={`agent-header-action${historyOpen ? " on" : ""}`}
                        title="聊天记录"
                        aria-label="聊天记录"
                        aria-expanded={historyOpen}
                        onClick={() => setHistoryOpen((v) => !v)}
                    >
                        <span dangerouslySetInnerHTML={{ __html: CHATS }} />
                    </button>
                    <button type="button" className="agent-header-action" title="新建对话" aria-label="新建对话" onClick={startNewThread}>
                        <span dangerouslySetInnerHTML={{ __html: PLUS }} />
                    </button>
                    {onClose ? (
                        <button type="button" className="agent-header-action" title="收起助手" aria-label="收起助手" onClick={onClose}>
                            <span dangerouslySetInnerHTML={{ __html: CLOSE }} />
                        </button>
                    ) : null}
                </div>
            </header>

            {/* ── 聊天记录（标的 L11906–11972）── */}
            {historyOpen ? (
                <div
                    className="agent-history"
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => e.stopPropagation()}
                   
                >
                    <div className="agent-history-heading">
                        <span dangerouslySetInnerHTML={{ __html: CHATS }} />
                        <b>聊天记录</b>
                        <small>{threads.length} 个</small>
                    </div>
                    {syncNote ? <p>{syncNote}</p> : null}
                    <div className="agent-history-item current">
                        <span>
                            <b>{title}</b>
                            <small>{messages.length ? `当前对话 · ${messages.length} 条消息` : "当前对话 · 尚未发送消息"}</small>
                        </span>
                        {messages.length ? (
                            <button type="button" title="删除当前对话" onClick={(e) => { e.stopPropagation(); deleteThread(threadId); }}>
                                <span dangerouslySetInnerHTML={{ __html: CLOSE }} />
                            </button>
                        ) : null}
                    </div>
                    {threads
                        .filter((t) => t.id !== threadId)
                        .map((t) => (
                            <div
                                key={t.id}
                                className="agent-history-item"
                                role="button"
                                tabIndex={0}
                                onClick={() => openThread(t)}
                                onKeyDown={(e) => e.key === "Enter" && openThread(t)}
                               
                            >
                                <span>
                                    <b>{t.title}</b>
                                    <small>{new Date(t.updatedAt).toLocaleString()}</small>
                                </span>
                                <button type="button" title="删除对话" onClick={(e) => { e.stopPropagation(); deleteThread(t.id); }}>
                                    <span dangerouslySetInnerHTML={{ __html: CLOSE }} />
                                </button>
                            </div>
                        ))}
                    {threads.some((t) => t.id !== threadId) ? null : <p>还没有其他历史对话。</p>}
                </div>
            ) : null}

            {/* ── 消息区（标的 L11973–12121）── */}
            <main className={`agent-messages${messages.length ? "" : " is-empty"}`} ref={scrollRef}>
                {messages.length === 0 ? (
                    <section className="agent-welcome">
                        <span dangerouslySetInnerHTML={{ __html: WELCOME }} />
                        {/* 文案照标的 h2/p；p 里"拖入图片…@ 素材库 / Skill"换成本项目实有的入口 */}
                        <h2>直接告诉我想在画布上完成什么</h2>
                        <p>可以添加图纸图片、DXF 或评审报告；先在画布上选中卡片，再说要对它做什么。</p>
                        <div className="agent-suggestions">
                            <button type="button" onClick={() => setDraft("概览当前画布：有哪些卡，每张核对表各有多少行")}>
                                <span>概览当前画布</span>
                                <i>↗</i>
                            </button>
                            <button type="button" onClick={() => setDraft("型号：KS1267 识别这批图纸")}>
                                <span>识别图纸生成核对表</span>
                                <i>↗</i>
                            </button>
                            <button type="button" onClick={() => setDraft("选中的这张卡连着哪些上下游？")}>
                                <span>查看选中卡的上下游</span>
                                <i>↗</i>
                            </button>
                        </div>
                    </section>
                ) : null}

                {messages.map((m) =>
                    /* 标的 v-show：assistant 没文字也没活动时不显示（L12106）*/
                    m.role === "assistant" && !m.text && !m.activities?.length ? null : (
                        <article key={m.id} className={`agent-message ${m.role}`}>
                            {/* 标的 1.0.5：助手消息无头像、整行铺开；活动收进 .agent-tool-group 折叠 */}
                            <div>
                                {m.activities?.length ? (
                                    <details className="agent-tool-group">
                                        <summary>
                                            <i className={m.activities.some((a) => a.status === "error") ? "has-error" : undefined}>
                                                {m.activities.some((a) => a.status === "running") ? "◌" : m.activities.some((a) => a.status === "error") ? "!" : "✓"}
                                            </i>
                                            <span>{toolGroupSummary(m.activities)}</span>
                                            <b dangerouslySetInnerHTML={{ __html: CHEVRON }} />
                                        </summary>
                                    <div className="agent-activities">
                                        {m.activities.map((a) => (
                                            <details key={a.id} className={`agent-activity ${a.kind} ${a.status}`}>
                                                <summary>
                                                    <i>{STATUS_ICON[a.status]}</i>
                                                    <span>
                                                        <b>{a.title}</b>
                                                        <small>{`${KIND_TEXT[a.kind]} · ${STATUS_TEXT[a.status]}`}</small>
                                                    </span>
                                                    <em>查看</em>
                                                </summary>
                                                {a.args && Object.keys(a.args).length ? (
                                                    <section>
                                                        <b>调用参数</b>
                                                        <pre>{prettyOf(a.args)}</pre>
                                                    </section>
                                                ) : null}
                                                {a.result !== undefined ? (
                                                    <section>
                                                        <b>返回结果</b>
                                                        <pre>{prettyOf(a.result)}</pre>
                                                    </section>
                                                ) : null}
                                                {a.error ? (
                                                    <section>
                                                        <b>错误</b>
                                                        <pre>{a.error}</pre>
                                                    </section>
                                                ) : null}
                                            </details>
                                        ))}
                                    </div>
                                    </details>
                                ) : null}
                                {/* 标的 1.0.5：助手正文 = .agent-reply-bubble > .agent-answer（标的是 Markdown；本项目纯文本，保留换行）*/}
                                {m.text && m.role === "assistant" ? (
                                    <div className="agent-reply-bubble">
                                        <div className="agent-answer">
                                            <p className="agent-answer-plain">{m.text}</p>
                                        </div>
                                    </div>
                                ) : null}
                                {m.text && m.role === "assistant" ? (
                                    <div
                                        className="agent-answer-actions"
                                        role="group"
                                        aria-label="回答操作"
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onDoubleClick={(e) => e.stopPropagation()}
                                    >
                                        <button
                                            type="button"
                                            className="agent-copy-answer"
                                            aria-label={copiedId === m.id ? "已复制回答" : "复制回答"}
                                            title={copiedId === m.id ? "已复制回答" : "复制回答"}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                copyAnswer(m.id, m.text);
                                            }}
                                        >
                                            <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: copiedId === m.id ? CHECK : COPY }} />
                                            <b>{copiedId === m.id ? "已复制" : "复制"}</b>
                                        </button>
                                    </div>
                                ) : null}
                                {m.text && m.role !== "assistant" ? <p>{m.text}</p> : null}
                                {m.confirmation ? (
                                    <div className="agent-confirmation-choices">
                                        {m.confirmation.candidates.map((c) => (
                                            <button
                                                key={c.nodeId}
                                                type="button"
                                                className={c.previewUrl ? "has-preview" : undefined}
                                                disabled={busy || pending?.id !== m.confirmation!.id}
                                                onClick={() => pickCandidate(m.confirmation!, c.nodeId)}
                                               
                                            >
                                                {c.previewUrl ? <img src={c.previewUrl} alt={c.title} loading="lazy" decoding="async" /> : null}
                                                <span>
                                                    <b>{c.title}</b>
                                                    <small>
                                                        {c.kind === "confirm" || m.confirmation?.kind === "confirm-risk" ? "点击确认执行" : ROLE_LABEL[c.kind] ?? c.kind}
                                                        {c.summary ? ` · ${c.summary}` : ""}
                                                    </small>
                                                    {c.kind === "confirm" ? null : <em>{c.nodeId}</em>}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                ) : null}
                                {m.attachments?.length ? (
                                    <ul>
                                        {m.attachments.map((t, i) => (
                                            <li key={`${t}-${i}`}>
                                                <span dangerouslySetInnerHTML={{ __html: FILE }} />
                                                {t}
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </div>
                        </article>
                    ),
                )}

                {lastIsEmptyAssistant ? (
                    <article className="agent-message assistant pending">
                        <span className="agent-avatar" dangerouslySetInnerHTML={{ __html: AVATAR }} />
                        <div>
                            <span className="agent-thinking-label">正在想办法</span>
                            <i />
                            <i />
                            <i />
                        </div>
                    </article>
                ) : null}
            </main>

            {/* ── 输入区（标的 section.agent-composer L12122–12523）── */}
            <section className="agent-composer">
                {/* 标的 1.0.5 .agent-composer-caption：左 状态语，右 label.agent-parameter-toggle（标的「参数」→ 本项目「模型」）*/}
                <div className="agent-composer-caption">
                    <span>{captionText}</span>
                    <label className="agent-parameter-toggle" title={modelDockOpen ? "收起模型选择" : "展开模型选择"}>
                        <input
                            type="checkbox"
                            checked={modelDockOpen}
                            aria-label="模型选择"
                            onChange={() => {
                                setModelDockOpen((v) => !v);
                                setModelPopOpen(false);
                            }}
                        />
                        <i aria-hidden="true" />
                        <b>模型</b>
                    </label>
                </div>

                {/* 本地附件（标的 .agent-files L12201：i 图标 + b 文件名 + × 移除）*/}
                {attachments.length ? (
                    <div className="agent-files">
                        {attachments.map((a) => (
                            <span key={a.id}>
                                <i dangerouslySetInnerHTML={{ __html: a.kind === "image" ? IMAGE : FILE }} />
                                <b>{a.file.name}</b>
                                <button type="button" title="移除" onClick={() => removeAttach(a.id)}>
                                    ×
                                </button>
                            </span>
                        ))}
                    </div>
                ) : null}

                {/* 本轮画布节点（标的 .agent-canvas-node-references：圆形预览 + 名；× 悬停才出现）*/}
                {pickedNodes.length ? (
                    <div className="agent-canvas-node-references" aria-label="已框选画布节点">
                        {pickedNodes.slice(0, 12).map((n) => {
                            const thumb = pickedImageOf(n);
                            const shown = !!thumb && pickedThumbState[thumb] === "ok";
                            return (
                                <span key={n.id} title={titleOfCard(n)} className={shown ? undefined : "is-name-only"}>
                                    {thumb && pickedThumbState[thumb] !== "fail" ? (
                                        /* display:grid 的样式会盖掉 hidden 属性，所以用内联 display 控制 */
                                        <i style={shown ? undefined : { display: "none" }}>
                                            <img
                                                src={thumb}
                                                alt=""
                                                onLoad={() => markPickedThumb(thumb, "ok")}
                                                onError={() => markPickedThumb(thumb, "fail")}
                                            />
                                        </i>
                                    ) : null}
                                    <b>{titleOfCard(n)}</b>
                                    <button type="button" title="移除节点" onClick={() => setRefIds((prev) => prev.filter((id) => id !== n.id))}>
                                        ×
                                    </button>
                                </span>
                            );
                        })}
                    </div>
                ) : null}

                {/* 编辑器（标的 D0：key 自增重建 L12424；placeholder 原文随模式 L12431）*/}
                <PromptRichEditor
                    key={editorKey}
                    scope="agent-composer"
                    className="agent-prompt-editor"
                    text={draft}
                    placeholder="描述要执行的任务；可框选画布节点或添加文件…"
                    onChange={setDraft}
                    onKeyDown={(e) => {
                        /* Enter 发送 / Shift+Enter 换行 / 输入法组合中不发（标的 $n L11795）*/
                        if (e.key === "Enter" && !e.shiftKey && !(e.nativeEvent as KeyboardEvent).isComposing) {
                            e.preventDefault();
                            void send();
                        }
                    }}
                />

                {/*
                  底栏（标的 L12441–12517）：[框选画布节点][添加文件][调用素材库][/] spacer [发送|停止]
                  本项目：素材库 / Skill 无后端接口（隐藏）；
                         "添加文件"一个入口收图片 + DXF + 评审报告（标的也是一个 multiple 文件框）。
                */}
                <footer>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={`image/*,.dxf,${REPORT_ACCEPT}`}
                        multiple
                        hidden
                        onChange={(e) => {
                            addFiles(e.target.files);
                            e.target.value = "";
                        }}
                    />
                    <button
                        type="button"
                        className={nodePicking ? "on" : undefined}
                        title={nodePicking ? "正在框选画布节点" : "框选画布节点"}
                        onClick={() => onPickCanvasNodes?.()}
                       
                    >
                        <span dangerouslySetInnerHTML={{ __html: PICK_NODES }} />
                    </button>
                    <button type="button" title="添加文件" onClick={() => fileInputRef.current?.click()}>
                        <span dangerouslySetInnerHTML={{ __html: FILE }} />
                    </button>
                    <i className="agent-toolbar-spacer" />
                    {busy ? (
                        <button type="button" className="agent-send stop" title="停止" onClick={stop}>
                            <span dangerouslySetInnerHTML={{ __html: STOP }} />
                        </button>
                    ) : (
                        <button type="button" className="agent-send" title="发送" disabled={!canSend} onClick={() => void send()}>
                            <span dangerouslySetInnerHTML={{ __html: SEND }} />
                        </button>
                    )}
                </footer>

                {/*
                  模型折叠区（标的 .agent-generation-preference-dock：tabs .agent-parameter-kinds + slot generation-parameters
                  = .agent-preference-settings.node-params > .np-bar > .np-field > .np-pill.np-menu-pill + .np-pop）。
                  标的 tabs 是 图片/视频/音频（媒体生成参数）；本项目没有媒体生成，tabs 换成实有的两个模型槽位。
                */}
                {modelDockOpen ? (
                    <div className="agent-generation-preference-dock">
                        <div className="agent-parameter-kinds" role="tablist" aria-label="模型类型">
                            {(["text", "vision"] as const).map((k) => (
                                <button
                                    key={k}
                                    type="button"
                                    role="tab"
                                    aria-selected={modelDockTab === k}
                                    onClick={() => {
                                        setModelDockTab(k);
                                        setModelPopOpen(false);
                                    }}
                                >
                                    {k === "text" ? "对话模型" : "识别模型"}
                                </button>
                            ))}
                        </div>
                        <div className="agent-preference-settings node-params">
                            <div className="np-bar">
                                <div className="np-field np-model-field" ref={modelFieldRef}>
                                    <button
                                        type="button"
                                        className={`np-pill np-menu-pill ellipsis${modelPopOpen ? " on" : ""}`}
                                        disabled={busy || dockModels.length === 0}
                                        title={dockValue || "未配置模型"}
                                        aria-haspopup="listbox"
                                        aria-expanded={modelPopOpen}
                                        onClick={() => setModelPopOpen((v) => !v)}
                                    >
                                        <ModelBrandIcon modelId={dockValue} />
                                        <span>{dockName}</span>
                                    </button>
                                    {modelPopOpen ? (
                                        <div className="np-pop np-model-pop" role="listbox" aria-label={modelDockTab === "text" ? "对话模型" : "识别模型"}>
                                            <div className="np-pop-title">{modelDockTab === "text" ? "对话模型" : "识别模型"}</div>
                                            <div className="np-choice-list">
                                                {dockGroups.length === 0 ? (
                                                    <div className="np-choice-empty">还没有可用模型。请先在「新建 API」添加网关。</div>
                                                ) : (
                                                    dockGroups.map((g) => (
                                                        <div key={g.name} className="np-choice-group">
                                                            <div className="np-choice-group-title">{g.name}</div>
                                                            {g.models.map((m) => {
                                                                const selected = m.id === dockValue && m.providerId === dockProviderId;
                                                                return (
                                                                    <button
                                                                        key={m.providerId + "::" + m.id}
                                                                        type="button"
                                                                        role="option"
                                                                        aria-selected={selected}
                                                                        className={selected ? "on" : undefined}
                                                                        title={m.providerName + " · " + m.id}
                                                                        onClick={() => chooseDockModel(m)}
                                                                    >
                                                                        <ModelBrandIcon modelId={m.id} />
                                                                        <span>{m.name || m.id}</span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            </div>
                            <p className="np-hint">
                                {modelDockTab === "vision"
                                    ? "识别图纸时使用；按网关分组，选中即保存到对应网关。"
                                    : probe && !probe.supportsTools
                                      ? `当前模型不支持工具调用，只能回答、不能操作画布${probe.reason ? `（${probe.reason}）` : ""}。`
                                      : "画布助手用它理解需求、调用画布工具；选中即保存。"}
                            </p>
                        </div>
                    </div>
                ) : null}
            </section>
        </aside>
    );
}

/** 模型选项前的小头像（厂商标识；认不出厂商才用机器人图标）*/
function ModelBrandIcon({ modelId }: { modelId: string }) {
    const brand = brandOfModel(modelId);
    return brand.logo ? (
        <i className="np-icon" title={brand.vendor}>
            <img src={brand.logo} alt="" draggable={false} />
        </i>
    ) : (
        <i className="np-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: AVATAR }} />
    );
}
