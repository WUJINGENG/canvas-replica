/**
 * flow/producers.ts —— 「源头节点产出哪些原始数据」的唯一注册表。
 *
 * ══════════ 定义 ══════════
 *
 * 一个节点要么是**源头**（产出原始数据），要么是**接收方**（消费原始数据），
 * 少数节点两者都是（核对表：接收图片/DXF，同时把自己的行作为原始数据给用料表/轮廓）。
 *
 * 本文件只回答"源头产出什么"，不回答"接收方怎么用"（那是 derive.ts 的事）。
 *
 * 三份真实身份（全链路不变，下游就是靠它派生自己的身份）：
 *   · 图片   identity = 附件路径（`attachments/xxx.png`）
 *              —— 与后端识别 itemId `p|<路径>` 同源，所以结果能精确回到这张图
 *   · 图纸   identity = 图纸 sha256
 *              —— 同一份图纸重复解析得到同一身份，行号因此稳定
 *   · 表格行 identity = 行 rid（一行 = 一份原始数据）
 *              —— 用料表按行拼接、轮廓按行绑定，都靠它
 */
import type { NodeModel } from "../../nodes/nodeModel";
import { businessOf } from "../types";
import { tableConfigOf } from "../../nodes/table/tableModel";
import type { SourceProducer } from "./source";
import { nodeTypeOf } from "./source";

/** 图片（产品主图 / 模板图片）：一份原始数据 = 一个附件 */
const imageProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as { attachment?: { path?: string; mimeType?: string } } | undefined;
    const path = String(biz?.attachment?.path ?? "").trim();
    if (!path) return []; // 还没上传 → 没有原始数据（不造空壳）
    return [
        {
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "image",
            identity: path,
            payload: { path, mimeType: String(biz?.attachment?.mimeType ?? "image/png") },
        },
    ];
};

/** 图纸 DXF：一份原始数据 = 一份图纸（rows 是解析出来的行，随身份一起走）*/
const dxfProducer: SourceProducer = (node) => {
    const biz = businessOf(node) as { dxf?: { sourceSha256?: string }; rows?: { c?: string[] }[] } | undefined;
    const sha = String(biz?.dxf?.sourceSha256 ?? "").trim();
    if (!sha) return []; // 还没解析 → 没有原始数据
    const rows = (biz?.rows ?? []).map((r) => (Array.isArray(r?.c) ? r.c.map((x) => String(x ?? "")) : []));
    return [
        {
            fromNodeId: node.id,
            fromPort: "",
            sourceKind: "dxf",
            identity: sha,
            payload: { sha256: sha, rows },
        },
    ];
};

/**
 * 表格（核对表 / 用料表）：**每行就是一份原始数据**。
 *
 * 为什么按行而不是按表：用料表要"一行对一行"拼接、轮廓要"哪一行绑哪个部件"，
 * 都需要行级身份。按表给就得下游自己再拆一遍，等于让每个接收方重复实现同一件事。
 */
const rowsProducer: SourceProducer = (node) => {
    const cards = tableConfigOf(node).rowCards;
    return cards.map((card) => ({
        fromNodeId: node.id,
        fromPort: "",
        sourceKind: "rows" as const,
        identity: String(card.rid ?? ""),
        payload: { rid: String(card.rid ?? ""), c: card.c.slice(), ...(card.box ? { box: card.box } : {}) },
    }));
};

/** 全项目唯一的源头注册表：节点类型短名 → 产出实现 */
export const SOURCE_PRODUCERS: ReadonlyMap<string, SourceProducer> = new Map<string, SourceProducer>([
    ["product-image", imageProducer],
    ["template-image", imageProducer],
    ["dxf", dxfProducer],
    ["review", rowsProducer],
    ["sheet", rowsProducer],
]);

/** 这个节点会不会产出原始数据（= 能不能当上游）*/
export function isSourceNode(node: NodeModel): boolean {
    return SOURCE_PRODUCERS.has(nodeTypeOf(node));
}
