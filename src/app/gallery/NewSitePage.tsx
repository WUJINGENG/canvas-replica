/**
 * 「新建 API」页 —— 点击侧栏「新建 API」后，主区显示这个页面。
 *
 * ★ 2026-12-20 重做（UI 重做 + 模型识别 bug 修复的前端那一半）：
 *   这页从「只能新建一个站点的单页表单」改成「左侧站点列表 + 右侧详情」的管理页，
 *   支持对已保存网关的增删改查，不再只是一次性创建表单。入口/文件名不变
 *   （GalleryView.tsx 仍然 `active === "newApi" ? <NewSitePage onDone .../> : ...`），
 *   只是这个组件现在承担了"管理所有站点"的职责。
 *
 * 【和现有页面的关系】
 *   外壳延续 `.gallery-main > header.gallery-head > …` 这套结构（和画布列表页、MCP 设置页
 *   同构）；右侧详情区仍然复用 `.api-site-page / .api-site-form / .field / .ghost` 这些
 *   已有样式（见 src/styles/new-site.css），新增的左侧栏、详情头、模型表格样式追加在
 *   同一个 CSS 文件里，颜色/字体继续 100% 走 theme.css 令牌，不新增任何硬编码色值。
 *
 * 【参照设计】用户提供的真实截图（DXOS ApiSettings 风格）还原的结构：
 *   左侧栏：站点列表（图标 + 名称 + "N 个模型"），当前选中高亮。
 *   右侧头部：Logo（可上传）+ 名称（大标题，可编辑）+ 启用站点勾选 + 删除站点 + 保存站点。
 *   基础信息：名称 / Base URL + 连接协议并排 / API Key（已保存则显示遮罩提示，留空不改）。
 *   操作行：验证协议 / 拉取模型。
 *   模型表格：模型 / 分类（图像·视频·LLM…可手动改，改了标记"已确认"）/ 独立协议（占位，
 *   只有"默认协议"一项）/ 输出规格与价格（占位，一个"计价"勾选 + "未配置"）/ 操作（移除）。
 *   表格下：手动添加模型（文本 + 分类 + 添加）。
 *   底部：快速测试（纯 UI 占位，不接真实调用——这不是这次改动的重点）。
 *
 * 【模型识别 bug 修复后的前端落地】
 *   后端 services/modelKind.js 的 inferModelCaps() 现在能把 `agnes-image-2.1-flash` /
 *   `agnes-video-2.5` 这类命名正确识别成 caps:['image-gen','image'] / ['video-gen','video']，
 *   不再整批掉进默认的 text。但识别结果只是"默认建议值"：
 *     · 「拉取模型」用 mergeFetchedModels() 合并——已经被用户手动确认/修改过
 *       （userConfirmed:true）的模型保留原样，没确认过的用最新识别结果刷新。
 *     · 手动在「分类」下拉里改一个模型，或在下面手动添加一个模型，都会把它标记成
 *       userConfirmed:true，之后「拉取模型」不会再碰它。
 *   这意味着：之前已经保存过、被旧正则误判成 text 的 Agnes 这 5 个模型，只要用户没有手动
 *   改过它们的分类，重新点一次「拉取模型」→「保存站点」就能被新识别结果正确更新——
 *   不需要额外的数据库迁移脚本。
 *
 * 【保存语义】保存是整体提交（PUT /api/ai/providers/:id 把整个 models 数组覆盖写库），
 *   不是逐条即时提交——这是后端 aiProviders.js 已有的语义（createProviderForUser /
 *   updateProviderForUser 都是整份 models 一起写），所以表格里的「移除」按钮只改本地
 *   state，真正生效要等用户点「保存站点」；没有为了这次改动另起一套"点哪条就立刻调接口
 *   删哪条"的新模式。
 *
 * 【简化/占位，不是这次要做的事】
 *   · Logo 上传：只做本地预览缓存（settingsStore.ApiSite.logo，data URL），后端
 *     user_ai_providers 表没有这个字段，不在这次改动里加列——这是已知简化点，Logo
 *     本身不是业务数据，换设备/清缓存会丢失预览图，不影响网关本身的配置。
 *   · 独立协议：下拉目前只有"默认协议"一项，不做 Gemini/Midjourney 的差异化调用。
 *   · 输出规格与价格：只有一个"计价"勾选占位 + "未配置"文字，不做真实计价配置。
 *   · 快速测试：只有文本框 UI，不接后端。
 */
import { useEffect, useRef, useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend, type AiModelOption, type AiProvider } from "@/app/platform/backend";
import { brandOfModel } from "@/app/editor/agent/modelBrand";
import { AVATAR } from "@/app/editor/nodes/agentIcons";
import {
    SITE_PROTOCOLS,
    saveSite,
    removeSite,
    setSiteLogo,
    findSiteLogoByBaseUrl,
    type ModelCap,
    type SiteModel,
} from "./settingsStore";

/** 侧栏「新建站点」被选中时的占位 id（不是真实网关 id，不会提交给后端） */
const NEW_SITE_ID = "__new__";

/**
 * 模型表格里「分类」下拉的选项——源码 tc("api.llm"/"api.image"/"api.video"/"api.other")
 * 外加 "vision"（能看图但未确认能生图）这一档，caps 是选中这一项后要写回模型的能力数组。
 * 和后端 inferModelCaps() 的分组一一对应，没有另起一套概念。
 */
type CategoryValue = "llm" | "vision" | "image-gen" | "video-gen" | "audio" | "other";
const CATEGORY_OPTIONS: { value: CategoryValue; label: string; caps: ModelCap[] }[] = [
    { value: "llm", label: "LLM", caps: ["llm"] },
    { value: "image-gen", label: "图像", caps: ["image-gen", "image"] },
    { value: "video-gen", label: "视频", caps: ["video-gen", "video"] },
    { value: "vision", label: "视觉（看图）", caps: ["vision", "image"] },
    { value: "audio", label: "音频", caps: ["audio"] },
    { value: "other", label: "其他", caps: ["other"] },
];

/** 由模型当前的 caps 反查表格里该显示哪个分类（优先级：生成 > 视觉 > 对话 > 其他） */
function categoryOfCaps(caps: ModelCap[]): CategoryValue {
    if (caps.includes("image-gen")) return "image-gen";
    if (caps.includes("video-gen")) return "video-gen";
    if (caps.includes("vision")) return "vision";
    if (caps.includes("llm")) return "llm";
    if (caps.includes("audio")) return "audio";
    return "other";
}

/** 后端 kind 二选一兜底映射（只在某次响应没带 caps 字段时才会用到，正常都走 caps） */
function capsOfKind(kind: "vision" | "text"): ModelCap[] {
    return kind === "vision" ? ["vision", "image"] : ["llm"];
}

/** AiProvider.models（caps 是宽松 string[]）→ 表单用的 SiteModel[]（caps 收口成 ModelCap[]） */
function toSiteModels(list: AiProvider["models"]): SiteModel[] {
    return list.map((m) => ({
        model: m.model,
        name: m.name,
        caps: (m.caps && m.caps.length ? (m.caps as ModelCap[]) : ["llm"]),
        userConfirmed: m.userConfirmed,
        protocolOverride: m.protocolOverride,
        pricingEnabled: m.pricingEnabled,
    }));
}

/**
 * 「拉取模型」结果并入当前模型列表：
 *   · 已标记 userConfirmed 的模型原样保留（用户手动确认/改过的，不被自动识别结果覆盖）。
 *   · 其余的用这次拉取的最新 caps 刷新（这正是修复历史错误分类数据的关键一步）。
 *   · 本地已有、但这次没拉到的模型（比如手动加的）照样保留，不做"同步式删除"。
 */
function mergeFetchedModels(existing: SiteModel[], fetched: AiModelOption[]): SiteModel[] {
    const byId = new Map(existing.map((m) => [m.model, m]));
    const seen = new Set<string>();
    const next: SiteModel[] = [];
    for (const f of fetched) {
        seen.add(f.id);
        const prev = byId.get(f.id);
        if (prev && prev.userConfirmed) {
            next.push(prev);
            continue;
        }
        const caps = f.caps && f.caps.length ? (f.caps as ModelCap[]) : capsOfKind(f.kind);
        next.push({ model: f.id, name: f.name || prev?.name, caps, userConfirmed: false });
    }
    for (const m of existing) {
        if (!seen.has(m.model)) next.push(m);
    }
    return next;
}

export function NewSitePage({ onDone }: { onDone: () => void }) {
    /** 左侧栏：已保存的网关列表（GET /api/ai/providers） */
    const [providers, setProviders] = useState<AiProvider[]>([]);
    const [listLoading, setListLoading] = useState(true);
    const [listError, setListError] = useState("");
    const [selectedId, setSelectedId] = useState<string>(NEW_SITE_ID);

    /** 右侧详情：表单草稿（新建时都是空白；选中已有站点时从 providers 里灌入） */
    const [name, setName] = useState("");
    const [baseUrl, setBaseUrl] = useState("");
    const [apiKey, setApiKey] = useState("");
    const [protocol, setProtocol] = useState("openai");
    const [enabled, setEnabled] = useState(true);
    const [models, setModels] = useState<SiteModel[]>([]);
    const [logoDraft, setLogoDraft] = useState("");
    const [draftModel, setDraftModel] = useState("");
    const [draftCategory, setDraftCategory] = useState<CategoryValue>("llm");
    const [testInput, setTestInput] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState<"" | "pull" | "verify" | "save" | "delete">("");

    const logoInputRef = useRef<HTMLInputElement | null>(null);

    const isEditing = selectedId !== NEW_SITE_ID;
    const selectedProvider = providers.find((p) => p.id === selectedId);
    const summary = SITE_PROTOCOLS.find((p) => p.id === protocol)?.summary;

    /** 打开页面：拉一次已保存网关列表，默认选中第一个（没有就停在"新建"草稿） */
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const list = await getBackend().listAiProviders();
                if (!alive) return;
                setProviders(list);
                if (list.length) setSelectedId(list[0].id);
            } catch (e) {
                if (alive) setListError(e instanceof Error ? e.message : String(e));
            } finally {
                if (alive) setListLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, []);

    /** 切换左侧选中项：把表单草稿换成对应站点的数据（或清空成新建草稿） */
    useEffect(() => {
        setNotice("");
        setApiKey("");
        if (selectedId === NEW_SITE_ID) {
            setName("");
            setBaseUrl("");
            setProtocol("openai");
            setEnabled(true);
            setModels([]);
            setLogoDraft("");
            return;
        }
        const p = providers.find((x) => x.id === selectedId);
        if (!p) return;
        setName(p.name);
        setBaseUrl(p.api_base_url);
        setProtocol(p.protocol || "openai");
        setEnabled(p.enabled !== false);
        setModels(toSiteModels(p.models));
        setLogoDraft(findSiteLogoByBaseUrl(p.api_base_url) || "");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId, providers]);

    /** 拉取模型：已保存过 Key 时不强制重填，直接按 providerId 让服务端解密已存配置 */
    const pullModels = async () => {
        if (!baseUrl.trim()) {
            setNotice("拉取模型前请先填写 Base URL。");
            return;
        }
        const useSavedKey = isEditing && Boolean(selectedProvider?.has_api_key) && !apiKey.trim();
        if (!apiKey.trim() && !useSavedKey) {
            setNotice("拉取模型前请先填写 API Key（或先保存一次网关，再用已存密钥拉取）。");
            return;
        }
        setBusy("pull");
        setNotice("");
        try {
            const list = await getBackend().listAiModels(
                useSavedKey ? { providerId: selectedId } : { apiBaseUrl: baseUrl.trim(), apiKey: apiKey.trim() },
            );
            if (!list.length) {
                setNotice("上游没有返回模型。检查 Base URL 与 API Key 是否正确。");
                return;
            }
            const merged = mergeFetchedModels(models, list);
            setModels(merged);
            const genCount = merged.filter((m) => m.caps.includes("image-gen") || m.caps.includes("video-gen")).length;
            setNotice(`拉取到 ${list.length} 个模型（确认可生成 ${genCount} 个）。未手动确认过的模型分类已按最新规则刷新。`);
        } catch (reason) {
            setNotice(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setBusy("");
        }
    };

    /** 验证协议：同样用本页草稿凭证（或已存配置）探活，不落盘 */
    const verifyProtocol = async () => {
        if (!baseUrl.trim()) {
            setNotice("验证前请先填写 Base URL。");
            return;
        }
        const useSavedKey = isEditing && Boolean(selectedProvider?.has_api_key) && !apiKey.trim();
        if (!apiKey.trim() && !useSavedKey) {
            setNotice("验证前请先填写 API Key。");
            return;
        }
        setBusy("verify");
        setNotice("");
        try {
            const list = await getBackend().listAiModels(
                useSavedKey ? { providerId: selectedId } : { apiBaseUrl: baseUrl.trim(), apiKey: apiKey.trim() },
            );
            setNotice(`协议可用：成功读取到 ${list.length} 个模型。`);
        } catch (reason) {
            setNotice(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setBusy("");
        }
    };

    /** 手动添加一个模型：分类即时生效，并标记"已确认"，往后拉取模型不会再碰它 */
    const addModel = () => {
        const model = draftModel.trim();
        if (!model) return;
        if (models.some((m) => m.model === model)) {
            setNotice(`模型「${model}」已存在`);
            return;
        }
        const opt = CATEGORY_OPTIONS.find((c) => c.value === draftCategory) ?? CATEGORY_OPTIONS[0];
        setModels((prev) => [...prev, { model, caps: opt.caps, userConfirmed: true }]);
        setDraftModel("");
        setNotice("");
    };

    /** 表格里改分类：同样标记"已确认"，保护用户的修改不被下次拉取覆盖 */
    const setModelCategory = (modelId: string, cat: CategoryValue) => {
        const opt = CATEGORY_OPTIONS.find((c) => c.value === cat);
        if (!opt) return;
        setModels((prev) => prev.map((m) => (m.model === modelId ? { ...m, caps: opt.caps, userConfirmed: true } : m)));
    };

    const setModelPricing = (modelId: string, on: boolean) => {
        setModels((prev) => prev.map((m) => (m.model === modelId ? { ...m, pricingEnabled: on } : m)));
    };

    const removeModelRow = (modelId: string) => {
        setModels((prev) => prev.filter((m) => m.model !== modelId));
    };

    const onLogoPick = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            const url = typeof reader.result === "string" ? reader.result : "";
            if (!url) return;
            setLogoDraft(url);
            if (isEditing) setSiteLogo(selectedId, url);
        };
        reader.readAsDataURL(file);
    };

    /** 保存：新建走 POST（成功后和之前一样 onDone() 返回画布列表）；
     *  编辑走 PUT 整体覆盖提交，成功后留在本页继续管理——这才是"管理页"该有的样子。 */
    const submit = async () => {
        if (busy) return;
        if (!name.trim()) {
            setNotice("请填写名称");
            return;
        }
        if (!baseUrl.trim()) {
            setNotice("请填写 Base URL（例如 https://api.xiaomimimo.com/v1）。");
            return;
        }
        if (!isEditing && !apiKey.trim()) {
            setNotice("请填写 API Key（新建网关必须提供密钥，密钥只保存在服务端）。");
            return;
        }
        setBusy("save");
        setNotice("");
        try {
            if (isEditing) {
                const updated = await getBackend().updateAiProvider(selectedId, {
                    name: name.trim(),
                    api_base_url: baseUrl.trim(),
                    api_key: apiKey.trim() || undefined,
                    protocol,
                    enabled,
                    models,
                });
                setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                saveSite({
                    id: updated.id,
                    name: updated.name,
                    base_url: updated.api_base_url,
                    api_key: "",
                    protocol: updated.protocol,
                    enabled: updated.enabled,
                    models: toSiteModels(updated.models),
                    logo: logoDraft,
                });
                setNotice("已保存。");
            } else {
                const created = await getBackend().createAiProvider({
                    name: name.trim(),
                    api_base_url: baseUrl.trim(),
                    api_key: apiKey.trim(),
                    protocol,
                    enabled,
                    models,
                });
                setProviders((prev) => [...prev, created]);
                saveSite({
                    id: created.id,
                    name: created.name,
                    base_url: created.api_base_url,
                    api_key: "",
                    protocol: created.protocol,
                    enabled: created.enabled,
                    models: toSiteModels(created.models),
                    logo: logoDraft,
                });
                setSelectedId(created.id);
                onDone();
            }
        } catch (reason) {
            setNotice(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setBusy("");
        }
    };

    /** 删除站点：确认后调用 DELETE，成功后从列表移除并选中下一个（或回到新建草稿） */
    const deleteSite = async () => {
        if (!isEditing || busy) return;
        const target = selectedProvider;
        if (!target) return;
        if (!window.confirm(`确定删除网关「${target.name || "未命名"}」吗？此操作不可撤销。`)) return;
        setBusy("delete");
        setNotice("");
        try {
            await getBackend().deleteAiProvider(selectedId);
            removeSite(selectedId);
            const next = providers.filter((p) => p.id !== selectedId);
            setProviders(next);
            setSelectedId(next.length ? next[0].id : NEW_SITE_ID);
        } catch (reason) {
            setNotice(reason instanceof Error ? reason.message : String(reason));
        } finally {
            setBusy("");
        }
    };

    return (
        <div className="gallery-main" {...V}>
            {/* 标题行：完全复用现有页面的 .gallery-head 结构 */}
            <header className="gallery-head" {...V}>
                <div {...V}>
                    <div className="gallery-title-row" {...V}>
                        <div {...V}>
                            <span className="gallery-eyebrow" {...V}>
                                API
                            </span>
                            <h1 {...V}>新建 API</h1>
                        </div>
                    </div>
                    <p className="gallery-sub" {...V}>
                        配置 Agent 可使用的模型服务与连接方式，支持对已保存网关的增删改查。
                    </p>
                </div>
            </header>

            <div className="api-site-page api-site-shell" {...V}>
                {/* 左侧栏：站点列表 */}
                <aside className="api-site-sidebar" {...V}>
                    <button
                        type="button"
                        className="api-site-sidebar-add"
                        onClick={() => setSelectedId(NEW_SITE_ID)}
                        {...V}
                    >
                        ＋ 新建站点
                    </button>
                    {listLoading ? (
                        <p className="field-hint" {...V}>
                            加载中…
                        </p>
                    ) : listError ? (
                        <p className="field-hint" {...V}>
                            {listError}
                        </p>
                    ) : providers.length ? (
                        <ul className="api-site-sidebar-list" {...V}>
                            {providers.map((p) => {
                                {/* 2026-12-20 用户反馈：不用手动传 Logo，直接复用 Agent 对话框模型下拉已有的
                                    brandOfModel 识别逻辑——拿这个站点第一个模型的 id 去识别厂商，认不出来
                                    （比如 Agnes AI 这种自定义服务商）就用通用机器人头像兜底，不再用字母占位 */}
                                const firstModelId = p.models?.[0]?.model || p.name || "";
                                const brand = brandOfModel(firstModelId);
                                return (
                                    <li key={p.id} {...V}>
                                        <button
                                            type="button"
                                            className={selectedId === p.id ? "on" : ""}
                                            onClick={() => setSelectedId(p.id)}
                                            {...V}
                                        >
                                            <span className="api-site-sidebar-icon" {...V}>
                                                {brand.logo ? (
                                                    <img src={brand.logo} alt="" {...V} />
                                                ) : (
                                                    <span dangerouslySetInnerHTML={{ __html: AVATAR }} {...V} />
                                                )}
                                            </span>
                                            <span className="api-site-sidebar-text" {...V}>
                                                <strong {...V}>{p.name || "未命名"}</strong>
                                                <small {...V}>{`${p.models?.length ?? 0} 个模型`}</small>
                                            </span>
                                            {p.enabled === false ? (
                                                <em className="api-site-sidebar-off" {...V}>
                                                    已停用
                                                </em>
                                            ) : null}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="field-hint" {...V}>
                            还没有站点，点上面新建一个。
                        </p>
                    )}
                </aside>

                {/* 右侧：详情 */}
                <div className="api-site-detail" {...V}>
                    <div className="api-site-detail-head" {...V}>
                        <div className="api-site-detail-logo" {...V}>
                            {/* 同侧边栏：优先用用户手动传的 logoDraft；没传就按当前第一个模型的 id
                                识别厂商（brandOfModel），认不出来用机器人头像，不再用字母占位 */}
                            <span className="api-site-detail-logo-preview" {...V}>
                                {logoDraft ? (
                                    <img src={logoDraft} alt="" {...V} />
                                ) : brandOfModel(models[0]?.model || name).logo ? (
                                    <img src={brandOfModel(models[0]?.model || name).logo!} alt="" {...V} />
                                ) : (
                                    <span dangerouslySetInnerHTML={{ __html: AVATAR }} {...V} />
                                )}
                            </span>
                            <button
                                type="button"
                                className="ghost sm"
                                onClick={() => logoInputRef.current?.click()}
                                {...V}
                            >
                                上传 Logo
                            </button>
                            <input
                                ref={logoInputRef}
                                type="file"
                                accept="image/*"
                                className="api-site-logo-input"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) onLogoPick(file);
                                    e.target.value = "";
                                }}
                                {...V}
                            />
                        </div>
                        <input
                            className="api-site-detail-title"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="站点名称"
                            spellCheck={false}
                            {...V}
                        />
                        <div className="api-site-detail-head-actions" {...V}>
                            <label className="api-site-detail-enable" {...V}>
                                <input
                                    type="checkbox"
                                    checked={enabled}
                                    onChange={(e) => setEnabled(e.target.checked)}
                                    {...V}
                                />
                                启用站点
                            </label>
                            {isEditing ? (
                                <button
                                    type="button"
                                    className="api-site-btn-danger"
                                    disabled={busy !== ""}
                                    onClick={() => void deleteSite()}
                                    {...V}
                                >
                                    {busy === "delete" ? "删除中…" : "删除站点"}
                                </button>
                            ) : null}
                            <button
                                type="button"
                                className="api-site-btn-primary"
                                disabled={busy !== ""}
                                onClick={() => void submit()}
                                {...V}
                            >
                                {busy === "save" ? "保存中…" : "保存站点"}
                            </button>
                        </div>
                    </div>

                    <form
                        className="api-site-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            void submit();
                        }}
                        {...V}
                    >
                        {/* 名称 */}
                        <div className="field" {...V}>
                            <label {...V}>名称</label>
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="例如：OpenAI 官方 / 我的中转站"
                                spellCheck={false}
                                {...V}
                            />
                        </div>

                        {/* Base URL + 连接协议 */}
                        <div className="field-row" {...V}>
                            <div className="field grow" {...V}>
                                <label {...V}>Base URL</label>
                                <input
                                    value={baseUrl}
                                    onChange={(e) => setBaseUrl(e.target.value)}
                                    placeholder="https://api.openai.com"
                                    spellCheck={false}
                                    {...V}
                                />
                            </div>
                            <div className="field" {...V}>
                                <label {...V}>连接协议</label>
                                <select
                                    value={protocol}
                                    onChange={(e) => setProtocol(e.target.value)}
                                    {...V}
                                >
                                    {SITE_PROTOCOLS.map((p) => (
                                        <option key={p.id} value={p.id} {...V}>
                                            {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        {summary ? (
                            <p className="field-hint" {...V}>
                                {summary}
                            </p>
                        ) : null}

                        {/* API Key */}
                        <div className="field" {...V}>
                            <label {...V}>API Key</label>
                            <input
                                className="secret-input"
                                type="text"
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                placeholder={
                                    isEditing && selectedProvider?.has_api_key
                                        ? "●●●●●●●（已保存，留空则不修改）"
                                        : "sk-..."
                                }
                                autoComplete="one-time-code"
                                name="provider-api-token"
                                spellCheck={false}
                                {...V}
                            />
                        </div>

                        <div className="field-actions" {...V}>
                            <button
                                type="button"
                                className="ghost sm"
                                disabled={busy !== ""}
                                onClick={() => void verifyProtocol()}
                                {...V}
                            >
                                {busy === "verify" ? "验证中…" : "验证协议"}
                            </button>
                            <button
                                type="button"
                                className="ghost sm"
                                disabled={busy !== ""}
                                onClick={() => void pullModels()}
                                {...V}
                            >
                                {busy === "pull" ? "拉取中…" : "拉取模型"}
                            </button>
                        </div>

                        {/* 模型 */}
                        <div className="field-label" {...V}>
                            模型
                            <span {...V}>{`（${models.length} 个）`}</span>
                        </div>
                        <p className="field-hint" {...V}>
                            拉取后自动按命名规则归类（图像/视频/LLM 等），仅作默认建议；可在下面「分类」里手动改——
                            手动改过或手动添加的模型不会被「拉取模型」覆盖。
                        </p>
                        {models.length ? (
                            <div className="model-table-wrap" {...V}>
                                <table className="model-table" {...V}>
                                    <thead {...V}>
                                        <tr {...V}>
                                            <th {...V}>模型</th>
                                            <th {...V}>分类</th>
                                            <th {...V}>独立协议</th>
                                            <th {...V}>输出规格与价格</th>
                                            <th {...V}>操作</th>
                                        </tr>
                                    </thead>
                                    <tbody {...V}>
                                        {models.map((m) => {
                                            const category = categoryOfCaps(m.caps);
                                            return (
                                                <tr key={m.model} {...V}>
                                                    <td {...V}>
                                                        {/* 2026-12-20 用户给了真实对比截图：参照设计模型名只有一行、
                                                            字重不加粗、没有图标——上一版按"侧栏同款图标"加的图标和
                                                            重复的第二行都是画蛇添足，这次照对比图改回纯文本单行 */}
                                                        <span className="model-table-name" {...V}>{m.name || m.model}</span>
                                                        {m.userConfirmed ? (
                                                            <em className="model-table-confirmed" {...V}>
                                                                已确认
                                                            </em>
                                                        ) : null}
                                                    </td>
                                                    <td {...V}>
                                                        <select
                                                            value={category}
                                                            onChange={(e) =>
                                                                setModelCategory(m.model, e.target.value as CategoryValue)
                                                            }
                                                            {...V}
                                                        >
                                                            {CATEGORY_OPTIONS.map((c) => (
                                                                <option key={c.value} value={c.value} {...V}>
                                                                    {c.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td {...V}>
                                                        <select value="default" disabled {...V}>
                                                            <option value="default" {...V}>
                                                                默认协议
                                                            </option>
                                                        </select>
                                                    </td>
                                                    <td {...V}>
                                                        <label className="model-table-pricing" {...V}>
                                                            <input
                                                                type="checkbox"
                                                                checked={m.pricingEnabled ?? false}
                                                                onChange={(e) => setModelPricing(m.model, e.target.checked)}
                                                                {...V}
                                                            />
                                                            计价
                                                        </label>
                                                        <small {...V}>未配置</small>
                                                    </td>
                                                    <td {...V}>
                                                        <button
                                                            type="button"
                                                            className="model-table-remove"
                                                            onClick={() => removeModelRow(m.model)}
                                                            {...V}
                                                        >
                                                            移除
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="field-hint" {...V}>
                                还没有模型。手动添加，或点击"拉取模型"。
                            </p>
                        )}

                        <div className="model-add" {...V}>
                            <input
                                value={draftModel}
                                onChange={(e) => setDraftModel(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        addModel();
                                    }
                                }}
                                placeholder="手动添加模型名，回车确认"
                                {...V}
                            />
                            <select
                                value={draftCategory}
                                onChange={(e) => setDraftCategory(e.target.value as CategoryValue)}
                                {...V}
                            >
                                {CATEGORY_OPTIONS.map((c) => (
                                    <option key={c.value} value={c.value} {...V}>
                                        {c.label}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                className="ghost sm"
                                onClick={addModel}
                                disabled={!draftModel.trim()}
                                {...V}
                            >
                                添加
                            </button>
                        </div>

                        {/* 快速测试：纯 UI 占位 */}
                        <div className="field-label" {...V}>
                            快速测试
                        </div>
                        <div className="field" {...V}>
                            <textarea
                                rows={5}
                                value={testInput}
                                onChange={(e) => setTestInput(e.target.value)}
                                placeholder="输入测试内容…"
                                aria-label="测试内容"
                                {...V}
                            />
                        </div>

                        {notice ? (
                            <p className="field-hint" {...V}>
                                {notice}
                            </p>
                        ) : null}
                    </form>
                </div>
            </div>
        </div>
    );
}
