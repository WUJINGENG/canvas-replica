/**
 * agent/modelBrand.ts —— 模型 id → 厂商头像（画布助手 header 头像、模型折叠里的选项图标）
 *
 * 【头像来源，都是厂商真实标识的原文件，拷到 public/model-brands/，不自己画】
 *   1) DXOS runtime 1.0.5 `ApiSettings-BZau09s7.js` 的 ProviderBrandIcon 映射（dist/assets 原文件）：
 *      openai / gemini / aliyun-bailian / minimax / xai / deepseek（DXOS 的 doubao.png 是豆包的人物形象，不是标识）
 *   2) 标的没收录的厂商：LobeHub Icons（npm @lobehub/icons-static-svg@1.107.0，MIT）里的官方标识：
 *      doubao（豆包官方标识）/ xiaomimimo（小米 MiMo）/ claude / zhipu（GLM）/ kimi / moonshot / qwen / hunyuan / wenxin /
 *      baichuan / stepfun / yi / spark / meta（Llama）/ mistral
 * 【判定口径】后端只给 OpenAI 兼容 /models 的 id（没有 provider 字段），只能按 id 关键词判；
 *   认不出的 id → logo:null，界面用项目原有机器人图标兜底（不借用别家头像）。
 */
export type ModelBrand = {
    /** 厂商键 */
    key: string;
    /** 厂商名（title / aria 用）*/
    vendor: string;
    /** 头像 URL；null = 认不出厂商，用机器人图标 */
    logo: string | null;
};

const B = (key: string, vendor: string, file: string): ModelBrand => ({ key, vendor, logo: `/model-brands/${file}` });

/** 顺序有意义：先具体后宽泛（如 mimo 先于 openai 的 o1/o3 规则）*/
const RULES: readonly [RegExp, ModelBrand][] = [
    [/mimo|xiaomi/, B("xiaomi-mimo", "小米 MiMo", "xiaomimimo.svg")],
    [/deepseek/, B("deepseek", "DeepSeek", "deepseek.svg")],
    [/doubao|skylark|seed-?\d/, B("doubao", "豆包", "doubao.svg")],
    [/gemini|gemma/, B("gemini", "Google Gemini", "gemini.svg")],
    [/grok|(^|\/)xai/, B("xai", "xAI", "xai.png")],
    [/minimax|abab/, B("minimax", "MiniMax", "minimax.ico")],
    [/qwen|qwq|tongyi/, B("qwen", "通义千问", "qwen.svg")],
    [/bailian|dashscope/, B("aliyun-bailian", "阿里云百炼", "aliyun-bailian.png")],
    [/claude|anthropic/, B("anthropic", "Claude（Anthropic）", "claude.svg")],
    [/glm|zhipu|cogview|cogvideo/, B("zhipu", "智谱 GLM", "zhipu.svg")],
    [/kimi/, B("kimi", "Kimi", "kimi.svg")],
    [/moonshot/, B("moonshot", "月之暗面", "moonshot.svg")],
    [/hunyuan/, B("hunyuan", "腾讯混元", "hunyuan.svg")],
    [/ernie|wenxin/, B("wenxin", "文心（百度）", "wenxin.svg")],
    [/baichuan/, B("baichuan", "百川", "baichuan.svg")],
    [/step-|stepfun/, B("stepfun", "阶跃星辰", "stepfun.svg")],
    [/(^|\/)yi-/, B("yi", "零一万物", "yi.svg")],
    [/spark|xunfei|iflytek/, B("spark", "讯飞星火", "spark.svg")],
    [/llama|(^|\/)meta/, B("meta", "Meta Llama", "meta.svg")],
    [/mistral|mixtral|codestral|pixtral/, B("mistral", "Mistral", "mistral.svg")],
    [/openai|chatgpt|(^|[^a-z])gpt-|(^|[^a-z0-9])o[134](-|$)|dall-e/, B("openai", "OpenAI", "openai.svg")],
];

const UNKNOWN: ModelBrand = { key: "unknown", vendor: "", logo: null };

export function brandOfModel(modelId: string | null | undefined): ModelBrand {
    const id = String(modelId || "").toLowerCase();
    if (!id) return UNKNOWN;
    for (const [re, brand] of RULES) if (re.test(id)) return brand;
    return UNKNOWN;
}
