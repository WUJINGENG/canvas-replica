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
    ok("B3 空态图标是 button", /className="asset-empty-icon"[\s\S]{0,400}onClick=/.test(src));
    ok("B4 空态图标点击调 onPick", /className="asset-empty-icon"[\s\S]{0,600}void onPick\(\)/.test(src));

    /* B4b 有图时有更换角标 */
    ok("B5 有图时有「更换图片」角标按钮", /className="asset-card-replace"[\s\S]{0,600}void onPick\(\)/.test(src));

    /* B6 重新识别只给图纸链 */
    ok("B6 产品主图不渲染「重新识别」", /attachment\?\.path && !isProduct && doc\.reRecognize/.test(src));

    /* B7 上传仍只有一个写入口（onPick），没被拆成两处 */
    ok("B8 上传只有一个入口函数 onPick", (src.match(/const onPick = async/g) || []).length === 1);
    ok("B9 上传走公共口 upload.ts", /from "\.\.\/upload"/.test(src) && /pickFiles\("image\/\*"\)/.test(src));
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
    const icon = body(".asset-empty-icon[data-v-11564ed9]");
    ok("C2 空态图标能接回点击（父级 pointer-events:none）", /pointer-events:\s*auto/.test(icon) && /border:\s*0/.test(icon));
    ok("C3 图标 hover 有反馈", /asset-empty-icon\[data-v-11564ed9\]:hover/.test(css));
    ok("C4 角标按钮存在且默认隐藏、hover 显形", /asset-card-replace\[data-v-11564ed9\] \{[^}]*opacity:\s*0/.test(css)
        && /asset-card-body\[data-v-11564ed9\]:hover \.asset-card-replace/.test(css));
    ok("C5 角标底色走令牌（照 .thumb-x 的 strong/strong-text）", /var\(--strong\)/.test(body(".asset-card-replace[data-v-11564ed9]")));
}

console.log(`\n[图片卡上传与识别] 通过 ${pass} 条${fail ? `，失败 ${fail} 条` : ""}`);
if (fail) process.exit(1);
