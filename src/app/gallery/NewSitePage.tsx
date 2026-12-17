/**
 * 新建站点页 —— 点击侧栏「新建 API」后，主区显示这个页面。
 *
 * 【和现有页面的关系】
 *   结构与「全部画布」页完全同构：`div.gallery-main > header.gallery-head > …`，
 *   标题行用 `.gallery-title-row / .gallery-eyebrow / h1 / .gallery-sub`，
 *   所以外观天然和别的页一致，**不需要另造一套页面外壳**。
 *
 * 【表单结构来源】ApiSettings-DgA4aHQ3.js 真实模板：
 *   div.field > label + input                    （名称）
 *   div.field.grow > label + input               （Base URL 列）
 *   div > label + select                         （连接协议列）
 *   p                                            （协议 summary）
 *   div.field > label + input.secret-input       （API Key）
 *   button.ghost.sm                              （验证协议 / 拉取模型）
 *   div.model-add > input + select.tsel + button.ghost.sm
 *   textarea                                     （快速测试）
 *
 * 【文案来源】标的 index bundle 的 api.* 键（已抽取 136 条），逐条对应：
 *   api.newProvider=新建站点 · api.name=名称 · api.nameExample=例如：OpenAI 官方 / 我的中转站
 *   api.siteProtocol=连接协议 · api.apiKeySaved=（已保存，留空则不修改）
 *   api.verifyProtocol=验证协议 · api.fetchModels=拉取模型
 *   api.models=模型 · api.modelTotal=（{count} 个）
 *   api.noModels=还没有模型。手动添加，或点击“拉取模型”。
 *   api.manualModel=手动添加模型名，回车确认 · api.add=添加
 *   api.quickTest=快速测试 · api.testPlaceholder=输入测试内容…
 *   api.enable=启用 · api.save=保存 · api.cancel=取消
 *
 * 【接线状态（2026-12-17 多网关）】
 *   拉取模型 → POST /api/ai/models（带本页草稿 Base URL + Key；返回 kind=vision|text → caps）
 *   验证协议 → 同样调 /api/ai/models 探活（通即协议可用）
 *   保存     → POST /api/ai/providers（新建网关；不切换当前正在用的网关）
 *              本地 settingsStore 只留名称/模型缓存，不再存明文 Key
 *
 * 【字段映射】模型列表按 caps 归类展示；真正选用在画布助手「模型」里按网关点选：
 *   caps 含 image → 可作识别模型
 *   caps 含 llm   → 可作对话模型
 *
 * 【输入框状态】所有输入框统一用本项目的 focus 样式（--accent 边框 + 13% 光晕），
 *   **不使用**标的的绿色引导态 `.field.guide-focus`（那是协议引导流程的当前焦点，
 *   源码触发条件为 `Xo.value && !Wo.value`，与输入校验无关）。
 */
import { useState } from "react";
import { V } from "@/shared/scopes";
import { getBackend } from "@/app/platform/backend";
import {
  SITE_PROTOCOLS,
  saveSite,
  type ModelCap,
  type SiteModel,
} from "./settingsStore";

/** 源码 tc("api.llm") / api.image / api.video / api.audio / api.other */
const CAP_OPTIONS: { value: ModelCap; label: string }[] = [
  { value: "llm", label: "LLM" },
  { value: "image", label: "图像" },
  { value: "video", label: "视频" },
  { value: "audio", label: "音频" },
  { value: "other", label: "其他" },
];

/** caps 原值 → 中文标签（模型行展示用；后端 kind=vision 映射为 image、kind=text 映射为 llm） */
const capLabelOf = (cap: ModelCap): string => CAP_OPTIONS.find((c) => c.value === cap)?.label ?? cap;

export function NewSitePage({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [protocol, setProtocol] = useState("openai");
  const [enabled, setEnabled] = useState(true);
  const [models, setModels] = useState<SiteModel[]>([]);
  const [draftModel, setDraftModel] = useState("");
  const [draftCap, setDraftCap] = useState<ModelCap>("llm");
  const [testInput, setTestInput] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"" | "pull" | "verify" | "save">("");

  const summary = SITE_PROTOCOLS.find((p) => p.id === protocol)?.summary;

  /** 后端 kind → 本页 caps（vision 对应「图像」，text 对应「LLM」） */
  const capsOfKind = (kind: "vision" | "text"): ModelCap[] => (kind === "vision" ? ["image"] : ["llm"]);

  /** 拉取模型：用本页草稿凭证探上游（尚未保存的新网关） */
  const pullModels = async () => {
    if (!baseUrl.trim() || !apiKey.trim()) {
      setNotice("拉取模型前请先填写 Base URL 和 API Key。");
      return;
    }
    setBusy("pull");
    setNotice("");
    try {
      const list = await getBackend().listAiModels({ apiBaseUrl: baseUrl.trim(), apiKey: apiKey.trim() });
      if (!list.length) {
        setNotice("上游没有返回模型。检查 Base URL 与 API Key 是否正确。");
        return;
      }
      const next: SiteModel[] = list.map((m) => ({
        model: m.id,
        name: m.name,
        caps: capsOfKind(m.kind),
      }));
      setModels(next);
      const v = next.filter((m) => m.caps.includes("image")).length;
      setNotice(`拉取到 ${next.length} 个模型（视觉 ${v} 个 / 文本 ${next.length - v} 个）。`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy("");
    }
  };

  /** 验证协议：同样用本页草稿凭证探活 */
  const verifyProtocol = async () => {
    if (!baseUrl.trim() || !apiKey.trim()) {
      setNotice("验证前请先填写 Base URL 和 API Key。");
      return;
    }
    setBusy("verify");
    setNotice("");
    try {
      const list = await getBackend().listAiModels({ apiBaseUrl: baseUrl.trim(), apiKey: apiKey.trim() });
      setNotice(`协议可用：成功读取到 ${list.length} 个模型。`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy("");
    }
  };

  const addModel = () => {
    const model = draftModel.trim();
    if (!model) return;
    if (models.some((m) => m.model === model)) {
      setNotice(`模型「${model}」已存在`);
      return;
    }
    setModels((prev) => [...prev, { model, caps: [draftCap] }]);
    setDraftModel("");
    setNotice("");
  };

  const submit = async () => {
    if (busy) return;
    if (!name.trim()) {
      setNotice("请填写名称");
      return;
    }
    // Base URL 必填：留空会把后端已存的地址覆盖成空串，接口直接不可用
    if (!baseUrl.trim()) {
      setNotice("请填写 Base URL（例如 https://api.xiaomimimo.com/v1）。");
      return;
    }
    if (!apiKey.trim()) {
      setNotice("请填写 API Key（新建网关必须提供密钥，密钥只保存在服务端）。");
      return;
    }
    // 模型列表可空：保存网关后可在画布助手里再拉；有列表则一并存到该网关
    setBusy("save");
    setNotice("");
    try {
      // ★ 2026-12-17：只新建网关，不调用 saveAiConfig，避免覆盖当前正在用的网关
      await getBackend().createAiProvider({
        name: name.trim(),
        api_base_url: baseUrl.trim(),
        api_key: apiKey.trim(),
        protocol,
        enabled,
        models,
      });
      // 本地只留展示缓存（不再存明文 Key；Key 已在服务端）
      saveSite({ name, base_url: baseUrl, api_key: "", protocol, enabled, models });
      onDone();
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
              <h1 {...V}>新建站点</h1>
            </div>
          </div>
          <p className="gallery-sub" {...V}>
            配置 Agent 可使用的模型服务与连接方式。
          </p>
        </div>
      </header>

      <div className="api-site-page" {...V}>
        <form
          className="api-site-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          {...V}
        >
          {/* 名称 */}
          <div className="field" {...V}>
            <label {...V}>
              名称
              <small {...V}>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  {...V}
                />
                启用
              </small>
            </label>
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
              placeholder="sk-..."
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
          {models.length ? (
            <div className="model-list" {...V}>
              {models.map((m) => (
                <div className="model-row" key={m.model} {...V}>
                  <div {...V}>
                    <strong {...V}>{m.name || m.model}</strong>
                    <small {...V}>{m.model}</small>
                  </div>
                  <em {...V}>{m.caps.map(capLabelOf).join(" / ")}</em>
                  <button
                    type="button"
                    className="ghost sm"
                    onClick={() =>
                      setModels((prev) =>
                        prev.filter((x) => x.model !== m.model),
                      )
                    }
                    {...V}
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="field-hint" {...V}>
              还没有模型。手动添加，或点击“拉取模型”。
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
              value={draftCap}
              onChange={(e) => setDraftCap(e.target.value as ModelCap)}
              {...V}
            >
              {CAP_OPTIONS.map((c) => (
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

          {/* 快速测试 */}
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

          <div className="field-actions" {...V}>
            <button type="submit" className="ghost" disabled={busy !== ""} {...V}>
              {busy === "save" ? "保存中…" : "保存"}
            </button>
            <button type="button" className="ghost" onClick={onDone} {...V}>
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
