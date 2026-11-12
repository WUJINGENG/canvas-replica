/**
 * assert-image-upload.ts —— 图片卡上传入口 + 识别判据的断言
 *
 * 用户 2026-11-12 两条：
 *   ① 上传**产品主图**不该触发提取（主图的行来自评审报告解析，不是再喂一遍视觉模型）
 *   ② 只有卡片内的**上传图标**能上传，点卡体别处不行（对齐标的）
 *
 * 覆盖：
 *   A 识别判据（纯函数，真跑 imagesNeedingRecognition）
 *   B 上传入口结构（源码文本；点击行为按项目规则交用户手测）
 *   C 样式（卡体不再是手型、图标能接回事件、角标按钮存在）
 *   D 一个上传入口同时收图片与评审报告（标的只有一个图标）
 *   E 落点纯函数 nextFreePosition
 *   F 首页/历史的封面主图 + 历史点卡片跳转链路（四层都要通）
 */
import { readFileSync } from "node:fs";
import { imagesNeedingRecognition } from "@/app/editor/business/flow/queries";
import { BUSINESS_NODE_TYPES } from "@/app/editor/business/plugin";
import type { NodeModel } from "@/app/editor/nodes/nodeModel";

let pass = 0;
let fail = 0;
const ok = (n: string, c: boolean, extra?: unknown) => {
    if (c) pass += 1;
    else {
        fail += 1;
        console.log(`  ✗ ${n}${extra !== undefined ? "  " + JSON.stringify(extra) : ""}`);
    }
};

const ATT = { path: "uploads/a.png", fileName: "主图.png", mimeType: "image/png", width: 800, height: 600 };

const mk = (nodeType: string, role: string, extra: Record<string, unknown> = {}): NodeModel =>
    ({
        id: `n-${role}`,
        nodeType,
        params: { business: { role, attachment: ATT, ...extra } },
    }) as never;

/* ══════ A 识别判据 ══════ */
{
    /* A1 产品主图：有附件、没有 rows → 仍不该被识别 */
    const product = mk(BUSINESS_NODE_TYPES.productImage, "product");
    ok("A1 产品主图不参与识别", imagesNeedingRecognition([product]).length === 0);

    /* A2 模板图（图纸）：有附件、没有 rows → 要识别（原行为保持）*/
    const template = mk(BUSINESS_NODE_TYPES.templateImage, "template");
    const need = imagesNeedingRecognition([template]);
    ok("A2 图纸仍参与识别", need.length === 1 && need[0].nodeId === template.id, need);

    /* A3 图纸已有识别结果（business.rows）→ 不重复识别 */
    const done = mk(BUSINESS_NODE_TYPES.templateImage, "template", { rows: [{ rid: "r1", c: ["木方", "落叶松"] }] });
    ok("A3 已有 rows 的图纸不再识别", imagesNeedingRecognition([done]).length === 0);

    /* A4 没附件 → 无东西可识别 */
    const bare = { id: "n-bare", nodeType: BUSINESS_NODE_TYPES.templateImage, params: { business: { role: "template" } } } as never;
    ok("A4 没附件不识别", imagesNeedingRecognition([bare]).length === 0);

    /* A5 忙碌集合仍然生效（界面内存态那条判据没被改坏）*/
    ok("A5 skip 集合仍生效", imagesNeedingRecognition([template], new Set([template.id])).length === 0);

    /* A6 混合画布：只有图纸进队列 */
    const mixed = imagesNeedingRecognition([product, template]).map((x) => x.nodeId);
    ok("A6 主图+图纸同屏 → 只识别图纸", JSON.stringify(mixed) === JSON.stringify([template.id]), mixed);

    /*
     * A7 自证：产品主图**本来是能产出 image 的**（已注册、有附件、无 rows）。
     * 没有这条，A1/A6 可能只是因为"主图没注册生产方"而假通过 —— 那样判据根本没在起作用。
     */
    {
        const { SOURCE_PRODUCERS } = await import("@/app/editor/business/flow/producers");
        const produce = SOURCE_PRODUCERS.get("product-image");
        const sources = produce ? (produce as (n: never) => { sourceKind: string }[])(product as never) : [];
        ok("A7 产品主图确实能产出 image 形态（A1 不是假通过）",
            sources.some((s) => s.sourceKind === "image"), sources.map((s) => s.sourceKind));
    }
}

/* ══════ B 上传入口结构（源码文本）══════ */
{
    const src = readFileSync("src/app/editor/business/nodes/ImageBizNode.tsx", "utf8");

    /* B1 卡体不再有"点这里上传" */
    ok("B1 卡体没有 onClick 上传", !/className="asset-card-body"[\s\S]{0,200}onClick=\{\(\) => void onPick\(\)\}/.test(src));
    ok("B2 卡体不再吞 pointerdown（否则图片区拖不动卡片）", !/className="asset-card-body"\s*\n\s*onPointerDown/.test(src));

    /* B3 空态图标是按钮且就是上传入口 */
    ok("B3 上传入口是 button（标的也是 button）", /className="image-node-empty"[\s\S]{0,400}onClick=/.test(src));
    /* B3b 上传按钮 = 标的的 image-node-empty（逐字照 L70277-70290，不是自造空态块）*/
    ok("B3b 上传按钮用标的类 image-node-empty", /className="image-node-empty"/.test(src));
    ok("B4 该按钮点击调 onPick", /className="image-node-empty"[\s\S]{0,700}void onPick\(\)/.test(src));
    ok("B4b 图标用标的常量 pv（逐字，含 xmlns）", /const UPLOAD_ICON =\s*\n?\s*'<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256"/.test(src));

    /* B4b 有图时有更换角标 */
    ok("B5 有图时有「更换图片」角标按钮", /className="asset-card-replace"[\s\S]{0,600}void onPick\(\)/.test(src));

    /* B6 重新识别只给图纸链 */
    ok("B6 产品主图不渲染「重新识别」", /attachment\?\.path && !isProduct && doc\.reRecognize/.test(src));

    /* B7 上传仍只有一个写入口（onPick），没被拆成两处 */
    ok("B8 上传只有一个入口函数 onPick", (src.match(/const onPick = async/g) || []).length === 1);
    ok("B9 上传走公共口 upload.ts", /from "\.\.\/upload"/.test(src) && /pickFiles\(/.test(src));
}

/* ══════ C 样式 ══════ */
{
    const css = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const body = (needle: string): string => {
        const i = css.indexOf(needle);
        if (i < 0) return "";
        const open = css.indexOf("{", i);
        return css.slice(open + 1, css.indexOf("}", open)).replace(/\s+/g, " ");
    };

    ok("C1 卡体光标不是手型", !/cursor:\s*pointer/.test(body(".asset-card-body[data-v-11564ed9]")));
    /* 上传按钮样式直接用标的 .image-node-empty（42×42 / radius 11 / accent 底）*/
    const emptyBtn = body(".image-node-empty[data-v-11564ed9]");
    ok("C2 上传按钮 = 标的 .image-node-empty 样式", /width:42px/.test(emptyBtn) && /height:42px/.test(emptyBtn) && /border-radius:11px/.test(emptyBtn), emptyBtn.slice(0, 120));
    ok("C3 按钮底色/文字走 accent 令牌", /var\(--accent\)/.test(emptyBtn));
    ok("C3b 按钮 hover 有反馈（标的原样 17% + scale）", /image-node-empty\[data-v-11564ed9\]:hover/.test(css) && /scale\(1\.05\)/.test(css));
    ok("C3c 自造的 .asset-empty-* 已清干净", !/\.asset-empty-|\.asset-card-empty/.test(css));
    ok("C4 角标按钮存在且默认隐藏、hover 显形", /asset-card-replace\[data-v-11564ed9\] \{[^}]*opacity:\s*0/.test(css)
        && /asset-card-body\[data-v-11564ed9\]:hover \.asset-card-replace/.test(css));
    ok("C5 角标底色走令牌（照 .thumb-x 的 strong/strong-text）", /var\(--strong\)/.test(body(".asset-card-replace[data-v-11564ed9]")));
}

/* ══════ D 一个上传入口同时收图片与评审报告（用户 2026-11-12：要按标的图标，一个入口）══════
 *
 * 我上一版加了第二个图标（表格图标 + 报告角标），那是自己加的东西 —— 标的卡上
 * 只有那一个上传图标。现在改成：同一个图标、同一次选择，按文件类型分流。
 */
{
    const CARD = readFileSync("src/app/editor/business/nodes/ImageBizNode.tsx", "utf8");
    const AGENT = readFileSync("src/app/editor/AgentPanel.tsx", "utf8");
    const STAGE = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
    const SHELL = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
    const UPLOAD = readFileSync("src/app/editor/business/upload.ts", "utf8");
    const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

    /* D1 卡上只有一个上传图标：没有第二个图标、没有报告角标 */
    ok("D1 没有第二个上传图标（表格图标已撤）", !CARD.includes("REPORT_ICON") && !CARD.includes("asset-card-report"));
    ok("D2 CSS 里报告角标/双图标容器已删", !CSS.includes(".asset-card-report") && !CSS.includes(".asset-empty-actions"));
    const iconButtons = (CARD.match(/className="image-node-empty"/g) || []).length;
    ok("D3 上传按钮只有 1 个", iconButtons === 1, iconButtons);

    /* D4 一个入口按类型分流 */
    ok("D4 入口 accept 同时含图片与报告", /pickFiles\(canReport \? `image\/\*,\$\{REPORT_ACCEPT\}` : "image\/\*"\)/.test(CARD));
    ok("D5 分流用公共口判定，卡里不重写规则", /kindOfPicked\(file\) === "report"/.test(CARD) && !/xlsx\?\$/.test(CARD));
    ok("D6 只有产品主图卡收报告", /const canReport = isProduct && Boolean\(doc\.uploadReviewReport\)/.test(CARD));

    /* D7 判定与落点都是单点 */
    ok("D7 判定实现只在 upload.ts", /export function kindOfPicked/.test(UPLOAD) && !/function kindOf\(/.test(AGENT));
    ok("D8 落点规则只在 placement.ts", /export function nextFreePosition/.test(readFileSync("src/app/editor/placement.ts", "utf8"))
        && !/rightmost \+ 120/.test(AGENT));

    /* D9 解析链只有一处实现，两处调用（Agent 窗口 + 卡片回调）*/
    const implFiles = [
        ["business/reviewReport.ts", /export async function applyReviewReport/],
    ] as const;
    ok("D10 解析实现唯一", implFiles.every(([f, re]) => new RegExp(re.source).test(readFileSync(`src/app/editor/${f}`, "utf8"))));
    ok("D11 卡片回调走同一实现（EditorStage 不重写解析）", /await applyReviewReport\(\{/.test(STAGE) && !/uploadReviewReport\(canvasId/.test(STAGE));
    ok("D12 画布级同步仍汇到 EditorShell 那一份", /onReportCanvasUpdated=\{handleReportCanvasUpdated\}/.test(SHELL));
}

/* ══════ E 落点纯函数真跑一遍 ══════ */
{
    const { nextFreePosition } = await import("@/app/editor/placement");
    const empty = nextFreePosition([]);
    ok("E1 空画布落点 (120,120)", JSON.stringify(empty) === JSON.stringify({ x: 120, y: 120 }), empty);
    const busy = nextFreePosition([{ x: 0, w: 300 }, { x: 500, w: 360 }, { x: 100, w: 200 }]);
    ok("E2 落点 = 最右边界 + 120", JSON.stringify(busy) === JSON.stringify({ x: 980, y: 120 }), busy);
}

/* ══════ F 首页/历史都能显示产品主图 + 历史点卡片真跳转 ══════
 *
 * 用户 2026-11-12 三条：
 *   ① 首页「全部画布」没有产品主图     → thumbUrl 断链在 projectAdapter
 *   ② 历史卡片要 上图 + 下名（照标的） → 结构断言
 *   ③ 历史点卡片必须真进画布           → 回调必须从根一路传到面板（我上一轮漏了 Shell/Root）
 */
{
    const ADAPTER = readFileSync("src/app/gallery/projectAdapter.ts", "utf8");
    const CARD = readFileSync("src/app/gallery/ProjectCard.tsx", "utf8");
    const TYPES = readFileSync("src/app/gallery/types.ts", "utf8");
    const PANEL = readFileSync("src/app/editor/view/CanvasHistoryPanel.tsx", "utf8");
    const STAGE = readFileSync("src/app/editor/EditorStage.tsx", "utf8");
    const SHELL = readFileSync("src/app/editor/EditorShell.tsx", "utf8");
    const ROOT = readFileSync("src/app/CanvasAppRoot.tsx", "utf8");
    const CSS = readFileSync("src/styles/canvas-app.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

    /* F1-F3 首页封面（断链修复）*/
    ok("F1 适配层把 thumbnailPath 转成 thumbPath", /thumbPath:\s*p\.thumbnailPath/.test(ADAPTER));
    ok("F2 GalleryProject 有 thumbPath 字段", /thumbPath\?:\s*string/.test(TYPES));
    ok("F3 卡片用 thumbPath 取图（不是只看 thumbUrl）", /project\.thumbPath/.test(CARD) && /attachmentPreviewUrl\(/.test(CARD));

    /* F4-F5 历史卡片结构：上图 + 下名 */
    ok("F4 历史卡片有 thumb 容器 + body 容器", /canvas-history-thumb/.test(PANEL) && /canvas-history-body/.test(PANEL));
    /* F5 历史卡片 CSS：thumb 有标的比例、body 有标的內边距（分属两条规则，各自检查）*/
    const ruleOf = (needle: string): string => {
        const i = CSS.indexOf(needle);
        if (i < 0) return "";
        const open = CSS.indexOf("{", i);
        if (open < 0) return "";
        return CSS.slice(open + 1, CSS.indexOf("}", open)).replace(/\s+/g, " ");
    };
    const thumbRule = ruleOf(".canvas-history-thumb");
    const bodyRule = ruleOf(".canvas-history-body");
    ok(
        "F5 历史卡片 CSS 是 上图比例 + 下 body 内边距",
        /aspect-ratio:\s*251\.9\s*\/\s*157\.43/.test(thumbRule) && /padding:\s*10px 12px/.test(bodyRule),
        { thumbRule: thumbRule.slice(0, 80), bodyRule: bodyRule.slice(0, 80) },
    );

    /* F6-F9 跳转链路：根 → 壳 → 舞台 → 面板，四层都要通（少一层就是死代码）*/
    ok("F6 根把 openProject 交给壳", /onOpenCanvas=\{\(id\) => void openProject\(id\)\}/.test(ROOT));
    ok("F7 壳声明并解构 onOpenCanvas", /onOpenCanvas\?: \(canvasId: string\) => void/.test(SHELL) && /^\s*onOpenCanvas,$/m.test(SHELL));
    ok("F8 壳把它传给舞台", /onOpenCanvas=\{onOpenCanvas\}/.test(SHELL));
    ok("F9 舞台收到后交给面板（面板点击才调）", /onOpenCanvas\?: \(canvasId: string\) => void/.test(STAGE)
        && /<CanvasHistoryPanel[\s\S]{0,300}onOpen=/.test(STAGE)
        && /onOpenCanvas\?\.\(id\)/.test(STAGE));

    /* F10 面板点卡片确实调 onOpen（关面板由父级 onOpen 回调负责，见 F9）*/
    ok("F10 面板点击调 onOpen(p.id)", /onOpen\(p\.id\)/.test(PANEL) && /disabled=\{here\}/.test(PANEL));

    /* F11 首页卡片点 thumb 也能进（这条本来就有，防回归）*/
    ok("F11 首页卡片点封面进画布", /className="thumb"\s+onClick=\{onOpen\}/.test(CARD));
}
console.log(`\n[图片卡上传与识别] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
