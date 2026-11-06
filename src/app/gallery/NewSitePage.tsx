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
 * 【接线状态（本轮）】
 *   拉取模型 → POST /api/ai/models（后端返回 kind=vision|text，前端映射为 caps）
 *   验证协议 → 同样调 /api/ai/models 探活（通即协议可用）
 *   保存     → POST /api/ai/config（vision_model / text_model / api_key / api_base_url）
 *              name 与 protocol 后端没有对应字段，只存本地（settingsStore）
 *
 * 【字段映射】后端只有两个模型槽位，本页多模型靠 caps 归类：
 *   caps 含 image → 作为 vision_model（识别用）
 *   caps 含 llm   → 作为 text_model（对话用）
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

  /** 拉取模型：POST /api/ai/models */
  const pullModels = async () => {
    setBusy("pull");
    setNotice("");
    try {
      const list = await getBackend().listAiModels();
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

  /** 验证协议：同样调 /api/ai/models 探活 */
  const verifyProtocol = async () => {
    setBusy("verify");
    setNotice("");
    try {
      const list = await getBackend().listAiModels();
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
      setNotice("请填写 Base URL（例如 https://api.deepseek.com/v1）。留空会覆盖后端已存的地址。");
      return;
    }
    // 后端只有两个模型槽位：识别必须有一个视觉模型
    const vision = models.find((m) => m.caps.includes("image"));
    if (!vision) {
      setNotice("识别需要至少一个视觉模型（分类选「图像」）。可点「拉取模型」自动识别。");
      return;
    }
    // 文本模型优先选真正的对话模型：后端把 asr/tts/embed/rerank 也归为 text，
    // 但那些不是对话模型，不能拿来当 text_model（否则对话链路会挂）
    const TEXT_EXCLUDE = /asr|tts|embed|rerank|voiceclone|speech/i;
    const textCandidates = models.filter((m) => m.caps.includes("llm") && !TEXT_EXCLUDE.test(m.model));
    // 没有任何「非语音」文本模型时，回退到视觉模型（视觉模型通常也能对话），
    // 不要回退到 asr/tts 这类语音专用模型 —— 那样对话链路会挂
    const text = textCandidates[0] ?? vision;
    setBusy("save");
    setNotice("");
    try {
      await getBackend().saveAiConfig({
        vision_model: vision.model,
        text_model: text.model,
        api_key: apiKey.trim() || undefined,
        api_base_url: baseUrl.trim(),
      });
      // name / protocol 后端没有对应字段，只存本地
      saveSite({ name, base_url: baseUrl, api_key: apiKey, protocol, enabled, models });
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
