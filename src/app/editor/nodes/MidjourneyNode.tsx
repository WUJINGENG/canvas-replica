/**
 * Midjourney 卡正文 —— 源码 L71527–71777 整块读完后的等价实现。
 *
 * 【位置事实（关键）】源码正文大链里 MJ 是 `isMidjourney(l) ? g("", true) : node-visual`
 *   （L70587）—— MJ 卡**不渲染 node-visual**；正文是 Fragment 第 13 项：
 *   `je.value && isMidjourney(l) && ir(l) ? div.midjourney-card-body`（L71527）
 *   因此不能走 bodyRegistry 按 kind=generator 注册的那条（会错渲染成生成卡片正文）。
 *
 * 【ir(l) L46182】`Nt(t) || kind==="llm"` → MJ 卡 kind="generator" → Nt 为真 → 恒 true
 *
 * 【职责边界（机制：同一种手势只有一个 owner）】
 *   源码 MJ 正文根 div 的 onPointerdown 是 DE（L64856：只选中不拖卡），
 *   header.mj-head 的是 Ai（L64744：拖卡）。
 *   本复刻里**选中与拖卡由舞台层 useViewportInteraction 统一处理**（命中 article.node 即拖+选），
 *   所以正文不重复实现 —— 否则两处抢同一手势。
 *   ⚠ 偏差登记：源码 DE 只选中不拖卡，我们这边 MJ 卡根区也能拖卡（行为比标的宽松一项）。
 *
 * 【后端接缝（未接时走源码自身的空值分支，不是编的兜底）】
 *   · 引擎列表 x.midjourneyEngines → doc.midjourneyEngines()（未注入 = 空数组）
 *     源码 L71568：列表为空 → option「未配置 MJ 协议」
 *   · 生成 runMidjourney → doc.runMidjourney（未注入 = 不发起）
 *     源码 L71708：disabled = running || !params.engine || !params.model
 *     → 无引擎时 engine 为空，按钮天然禁用，与源码一致
 *   · 参考图选择 Lf → doc.openAssetPicker（属资产面板层，未注入则按钮无动作）
 *
 * 【未定位（不假装）】
 *   · br(l, item) L60450 的 group 分支依赖 _a（未读全）→ 该分支返回 false
 *   · Hp L59884 的输入清理（n3/Ru/qi/fi 未全读）→ 只写 prompt
 *   · e6(l.id) ref（L71530）用途未读
 */
import { V } from "@/shared/scopes";
import { APP_ICONS } from "@/shared/icons";

/**
 * 源码 u2（L34849）：MJ 生成按钮图标。
 * ⚠ 这条不放进 shared/icons.ts —— 那个文件是**活体 DOM 自动生成物**（生成器 gen-live-icons.mjs），
 *   而当时画布上没有 MJ 卡，活体取不到；此值来自反编译源码原文，来源不同就分开存。
 *   path d 与原文一致（已核对）。
 */
const MJ_GENERATE_ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M229.5,113,166.06,89.94,143,26.5a16,16,0,0,0-30,0L89.94,89.94,26.5,113a16,16,0,0,0,0,30l63.44,23.07L113,229.5a16,16,0,0,0,30,0l23.07-63.44L229.5,143a16,16,0,0,0,0-30ZM157.08,152.3a8,8,0,0,0-4.78,4.78L128,223.9l-24.3-66.82a8,8,0,0,0-4.78-4.78L32.1,128l66.82-24.3a8,8,0,0,0,4.78-4.78L128,32.1l24.3,66.82a8,8,0,0,0,4.78,4.78L223.9,128Z\"/></svg>";
import type { NodeModel } from "./nodeModel";
import { useBodyDoc } from "./BodyContext";
import { protocolParamString, isMidjourney } from "../connectionGeometry";

/** 源码 gf(t) L51756：模式归一（非 edit/blend 一律 imagine） */
function mjMode(node: NodeModel): "imagine" | "edit" | "blend" {
    const e = protocolParamString(node as never, "mjMode", "imagine");
    return e === "edit" || e === "blend" ? e : "imagine";
}

/**
 * 源码 Go(t) L46521：缩略图地址。
 *   if (!t?.nodeId) return "";
 *   const e = Iu.value[t.nodeId];         // 已解析的 blob 缓存表
 *   return e || (nodeId.startsWith("local-preview:") || /^(?:blob:|data:)/i.test(url) ? url || "" : up(nodeId));
 * Iu 缓存表与 up()（raw url 拼装）属后端 → 未注入时取 url 原值。
 */
function thumbUrl(item: { nodeId?: string; url?: string } | undefined, resolve?: (nodeId: string) => string): string {
    if (!item?.nodeId) return "";
    const url = item.url || "";
    if (item.nodeId.startsWith("local-preview:") || /^(?:blob:|data:)/i.test(url)) return url;
    return resolve ? resolve(item.nodeId) : url;
}

/**
 * 源码 br(t, e) L60450：该输入项是否仍由上游连接提供（是 → 不给删除按钮）。
 * ⚠ group 分支依赖 _a（wr/g8/RH 未读全）→ 返回 false 并标注。
 */
function inputBoundByConnection(node: NodeModel, item: { nodeId?: string }, doc: ReturnType<typeof useBodyDoc>): boolean {
    return doc.connections().some((o) => {
        if (o.to !== node.id) return false;
        const s = doc.nodeById(o.from);
        if (!s) return false;
        if (s.kind === "prompt" || s.kind === "junction") {
            return (s.inputs || []).some((c) => c.nodeId === item.nodeId);
        }
        if (s.kind === "group") return false; // _a 未定位
        const out = s.result || (s.inputs || [])[0];
        return (out as { nodeId?: string } | undefined)?.nodeId === item.nodeId;
    });
}

/** 源码 L71602–71613：模式页签（原文照抄） */
const MODE_TABS = [
    { id: "imagine", label: "Imagine" },
    { id: "edit", label: "Edit" },
    { id: "blend", label: "Blend" },
] as const;

/** 源码 L71668–71674 比例选项、L71692–71702 速度选项（原文照抄） */
const RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16"] as const;
const SPEEDS = [
    { value: "relax", label: "Relax" },
    { value: "fast", label: "Fast" },
    { value: "turbo", label: "Turbo" },
] as const;

export function MidjourneyNode({ node }: { node: NodeModel }) {
    const doc = useBodyDoc();
    const params = (node.params || {}) as { prompt?: string; engine?: string; model?: string };
    const run = node.run || { status: "idle" };
    const mode = mjMode(node);
    const images = (node.inputs || []).filter((i) => (i.kind || "image") === "image").slice(0, 4);
    const taskId = protocolParamString(node as never, "mjTaskId", "");
    const engines = doc.midjourneyEngines ? doc.midjourneyEngines() : [];
    const models = params.engine ? engines.filter((e) => e.providerId === params.engine) : engines;
    // 源码 L71708：disabled = running || !engine || !model
    const generateDisabled = run.status === "running" || !params.engine || !params.model;
    // 源码 L71559 状态文案 / L71714 按钮文案
    const stateText = run.status === "running" ? "生成中" : run.status === "error" ? "失败" : "就绪";
    const actionText = run.status === "running" ? "正在生成…" : run.status === "error" ? "重试" : "生成";
    const placeholder = mode === "blend" ? "Blend 可不填提示词" : "描述希望 Midjourney 生成的画面…";
    const emptyHint = mode === "blend" ? "连接 2–4 张图片" : mode === "edit" ? "至少连接 1 张图片" : "可选参考图片";

    /** 源码 Xg L51748（写 protocolParams 某键）→ 走意图层 */
    const setParam = (key: string, value: string) => doc.runIntent({ type: "node.setProtocolParam", id: node.id, key, value });
    /** 源码 runMidjourney(l, action?, index?, extra?) */
    const start = (action?: string, index?: number, extra?: Record<string, unknown>) => doc.runMidjourney?.(node.id, action, index, extra);

    return (
        <div className="midjourney-card-body" {...V}>
            {/* header.mj-head（L71540–71560）：图标 vi + 标题两行 + 最新结果 + 状态 */}
            <header className="mj-head" title="拖动 Midjourney 卡片" {...V}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: APP_ICONS.MINIMAP_ORGANIZE }} {...V} />
                <div {...V}>
                    <b {...V}>Midjourney</b>
                    <small {...V}>专用 V2 任务协议</small>
                </div>
                {node.result ? <img src={thumbUrl(node.result as { nodeId?: string; url?: string }, doc.resolveAssetUrl)} alt="最新结果" {...V} /> : null}
                <i className={`state-${run.status}`} {...V}>
                    {stateText}
                </i>
            </header>

            {/* div.mj-row.mj-engine-row（L71561–71599）：平台 / 模型 */}
            <div className="mj-row mj-engine-row" {...V}>
                <label {...V}>
                    <span {...V}>平台</span>
                    <select
                        value={params.engine ?? ""}
                        onChange={(e) => {
                            // 源码 QA L51769：换引擎时 model 同步为该引擎的 model（无则空串）
                            const picked = engines.find((x) => x.providerId === e.target.value);
                            doc.runIntent({ type: "node.setParam", id: node.id, key: "engine", value: e.target.value });
                            doc.runIntent({ type: "node.setParam", id: node.id, key: "model", value: picked?.model || "" });
                        }}
                        {...V}
                    >
                        {engines.length ? null : <option {...V}>未配置 MJ 协议</option>}
                        {engines.map((e) => (
                            <option key={e.providerId} value={e.providerId} {...V}>
                                {e.providerName}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>模型</span>
                    <select
                        value={params.model ?? ""}
                        onChange={(e) => doc.runIntent({ type: "node.setParam", id: node.id, key: "model", value: e.target.value })}
                        {...V}
                    >
                        {models.length ? null : <option {...V}>未配置</option>}
                        {models.map((m) => (
                            <option key={`${m.providerId}:${m.model}`} value={m.model} {...V}>
                                {m.modelName || m.model}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {/* div.mj-mode-tabs（L71600–71621） */}
            <div className="mj-mode-tabs" {...V}>
                {MODE_TABS.map((t) => (
                    <button key={t.id} type="button" className={mode === t.id ? "on" : ""} onClick={() => setParam("mjMode", t.id)} {...V}>
                        {t.label}
                    </button>
                ))}
            </div>

            {/* div.mj-input-strip（L71622–71649）：加参考图 + 前 4 张缩略 + 空提示 */}
            <div className="mj-input-strip" {...V}>
                <button type="button" className="mj-add" title="添加参考图片或遮罩" onClick={() => doc.openAssetPicker?.(node.id, "composer")} {...V}>
                    <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: APP_ICONS.TOOL_CREATE }} {...V} />
                </button>
                {images.map((item, i) => (
                    <div key={item.nodeId} {...V}>
                        <img src={thumbUrl(item, doc.resolveAssetUrl)} alt="" {...V} />
                        <b {...V}>{i + 1}</b>
                        {/* 源码 L71642：br 为真（仍由上游连接提供）→ 不显示删除按钮 */}
                        {inputBoundByConnection(node, item, doc) ? null : (
                            <button type="button" onClick={() => doc.unbindInput?.(node.id, item.nodeId!)} {...V}>
                                ×
                            </button>
                        )}
                    </div>
                ))}
                {(node.inputs || []).length ? null : <small {...V}>{emptyHint}</small>}
            </div>

            {/* textarea.mj-prompt（L71650–71660）：源码 onInput 调 Hp(l, l.params.prompt) */}
            <textarea
                className="mj-prompt"
                placeholder={placeholder}
                value={params.prompt ?? ""}
                onChange={(e) => doc.runIntent({ type: "node.setPrompt", id: node.id, prompt: e.target.value })}
                {...V}
            />

            {/* div.mj-settings（L71661–71705）：比例 / 版本 / 速度 */}
            <div className="mj-settings" {...V}>
                <label {...V}>
                    <span {...V}>比例</span>
                    <select value={protocolParamString(node as never, "mjSize", "1:1")} onChange={(e) => setParam("mjSize", e.target.value)} {...V}>
                        {RATIOS.map((r) => (
                            <option key={r} value={r} {...V}>
                                {r}
                            </option>
                        ))}
                    </select>
                </label>
                <label {...V}>
                    <span {...V}>版本</span>
                    <input value={protocolParamString(node as never, "mjVersion", "6.1")} onChange={(e) => setParam("mjVersion", e.target.value)} {...V} />
                </label>
                <label {...V}>
                    <span {...V}>速度</span>
                    <select value={protocolParamString(node as never, "mjSpeed", "relax")} onChange={(e) => setParam("mjSpeed", e.target.value)} {...V}>
                        {SPEEDS.map((s) => (
                            <option key={s.value} value={s.value} {...V}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {/* button.mj-generate（L71706–71715）：图标 u2 */}
            <button type="button" className="mj-generate" disabled={generateDisabled} onClick={() => start()} {...V}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: MJ_GENERATE_ICON }} {...V} />
                {actionText}
            </button>

            {/* section.mj-actions（L71716–71775）：仅当有 mjTaskId */}
            {taskId ? (
                <section className="mj-actions" {...V}>
                    <div className="mj-task" {...V}>
                        <span {...V}>任务</span>
                        <code {...V}>{taskId}</code>
                    </div>
                    <div className="mj-action-grid" {...V}>
                        {[1, 2, 3, 4].map((i) => (
                            <button key={`u${i}`} type="button" onClick={() => start("upscale", i)} {...V}>
                                U{i}
                            </button>
                        ))}
                        {[1, 2, 3, 4].map((i) => (
                            <button key={`v${i}`} type="button" onClick={() => start("variation", i)} {...V}>
                                V{i}
                            </button>
                        ))}
                    </div>
                    <div className="mj-action-grid secondary" {...V}>
                        <button type="button" onClick={() => start("reroll")} {...V}>
                            Reroll
                        </button>
                        <button type="button" onClick={() => start("low_variation", 1)} {...V}>
                            Low V
                        </button>
                        <button type="button" onClick={() => start("high_variation", 1)} {...V}>
                            High V
                        </button>
                        <button type="button" onClick={() => start("inpaint")} {...V}>
                            Inpaint
                        </button>
                    </div>
                    <div className="mj-action-grid secondary" {...V}>
                        <button type="button" onClick={() => start("pan", undefined, { direction: "left" })} {...V}>
                            ← Pan
                        </button>
                        <button type="button" onClick={() => start("pan", undefined, { direction: "right" })} {...V}>
                            Pan →
                        </button>
                        <button type="button" onClick={() => start("zoom", undefined, { zoom_ratio: 1.5 })} {...V}>
                            Zoom 1.5×
                        </button>
                        <button type="button" onClick={() => start("zoom", undefined, { zoom_ratio: 2 })} {...V}>
                            Zoom 2×
                        </button>
                    </div>
                    <div className="mj-action-grid remix" {...V}>
                        <button type="button" onClick={() => start("remix_subtle", 1)} {...V}>
                            Remix Subtle
                        </button>
                        <button type="button" onClick={() => start("remix_strong", 1)} {...V}>
                            Remix Strong
                        </button>
                    </div>
                </section>
            ) : null}

            {/* 源码 L71776：错误行 */}
            {run.status === "error" ? <p className="mj-error" {...V}>{(run as { error?: string }).error}</p> : null}
        </div>
    );
}

/** 该卡是否应渲染 MJ 正文（源码 L71527 条件：je && isMidjourney && ir；ir 对 MJ 恒真） */
export function showsMidjourneyBody(node: NodeModel, editable: boolean): boolean {
    return editable && isMidjourney(node as never);
}
