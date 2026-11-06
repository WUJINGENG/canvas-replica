/**
 * 端口推导 —— 由卡片模板的渲染条件归纳成数据表（每条有源码行号）。
 *
 * 【输入端口】模板分支（L68530-68729）：
 *   · kind==="table"      → N 个 `.node-port.port-in.table-channel-port`（每通道一个，data-input-port=通道id）
 *                          + 1 个 `.node-port.port-in.table-channel-add`（title `创建输入 ${ZI(l)}`）
 *   · Ii(l)（图像对比）    → 1 个 `.node-port.port-in.image-compare-port`，data-input-port="images"，
 *                          title「连接两张图片」（L68581-68603）
 *   · Gi(l)（修复色调）    → 1 个 `.node-port.port-in`，data-input-port="images"，
 *                          title「接入两张图片，按连接顺序作为 A、B」（L68604-68625）
 *   · Ss(l)（图片拼接）    → 2 个 `.node-port.port-in.mosaic-port`（images/texts，top 32%/68%，
 *                          title 连接图片节点/连接文字节点）（L68626-68655）
 *   · 通用（L68709）：`II(l) && kind!=="table" && !Gi && !Ss && !Ii && !To(l)`
 *                          → 1 个 `.node-port.port-in`，
 *                            title = `Nt(l)||kind==="junction" ? "添加转接点" : "输入连接"`
 *
 * 【输出端口】L68730：
 *   `Lp(l) && !To(l)` → 1 个 `.node-port.port-out`，`ready: kL(l)`，
 *   title = `kind==="group" ? `输出分组内容：${ux(l)}` : "拖拽连接到其他节点"`
 *
 * 【谓词】（逐个读闭合）
 *   II(t) L57997 = Nt || junction || llm || table || Ss || definition.inputs.length
 *   Lp(t) L58001 = !Ii && (Nt || junction || prompt || image || llm || table || group || !!zi(t) || definition.outputs.length)
 *   kL(t) L58008 = image-compare→false；prompt/llm→prompt.trim()||inputs>0；junction→inputs>0||kr(t)；
 *                  table/group→true；plugin→输出非空；否则 !!to(t)
 *   Nt=生成类；Ii=图像对比；Gi=修复色调；Ss=图片拼接
 *
 * 【未定位】`ZI(l)`（表格"创建输入 N"的 N）、`ux(l)`（分组输出标题里的内容摘要）、`to(l)`（是否有结果）
 *           —— 新卡这些值都是空，因此：channel-add 不写 title、group 输出标题不写后缀、ready=false
 */
import type { NodeKind, NodePort } from "./nodes/nodeModel";
import { canvasNodeRegistry } from "./canvasNodeRegistry";

type KindLike = { kind: string; nodeType?: string };

/**
 * 内置节点类型的 inputs/outputs 定义（源码 tX 数组，逐个抽取）：
 *   prompt [text]→[text]      sticky []→[text]        group []→[]
 *   junction [in]→[out]       llm [text,table]→[text,table]
 *   table [rows]→[table,rows] image-compare [images]→[]
 *   image-generator [images]→[images]  image-asset []→[image]  mosaic [images,texts]→[image]
 */
const IO_DEF: Record<string, { inputs: string[]; outputs: string[] }> = {
    "builtin.prompt": { inputs: ["text"], outputs: ["text"] },
    "builtin.sticky": { inputs: [], outputs: ["text"] },
    "builtin.group": { inputs: [], outputs: [] },
    "builtin.junction": { inputs: ["in"], outputs: ["out"] },
    "builtin.llm": { inputs: ["text", "table"], outputs: ["text", "table"] },
    "builtin.table": { inputs: ["rows"], outputs: ["table", "rows"] },
    "builtin.image-compare": { inputs: ["images"], outputs: [] },
    "builtin.image-generator": { inputs: ["images"], outputs: ["images"] },
    "builtin.image-asset": { inputs: [], outputs: ["image"] },
    "builtin.mosaic": { inputs: ["images", "texts"], outputs: ["image"] },
};

function ioOf(t: KindLike & { nodeType?: string }): { inputs: string[]; outputs: string[] } {
    const type = t.nodeType ?? "";
    const registered = IO_DEF[type];
    if (registered) return registered;
    // 内置类型且没登记在 IO_DEF → 维持原样（没有通用端口；端口由下面各 kind 分支决定）。
    // 这一条是「行为不变」的闸门：18 个内置类型的端口结果与改动前**逐字一致**。
    if (!type || type.startsWith("builtin.")) return { inputs: [], outputs: [] };
    // 自定义类型（业务节点，如 infinite-canvas.dxf）：端口声明**就在它的注册表定义里**。
    // 为什么这样接：上面的注释一直写的是「definition.inputs」（源码 II/Lp 本来就读定义），
    // 而实现却读了一张另写的 IO_DEF 表 —— 那是「同一件事两处声明」。
    // 业务节点不再往 IO_DEF 里加条目，直接以注册表定义为唯一真相。
    const definition = canvasNodeRegistry.get(type);
    return definition
        ? { inputs: definition.inputs.map((i) => i.id), outputs: definition.outputs.map((o) => o.id) }
        : { inputs: [], outputs: [] };
}

const isGenerator = (t: KindLike) => t.kind === "generator";
const isImageCompare = (t: KindLike) => t.kind === "image-compare" || t.nodeType === "builtin.image-compare";
const isColorRestore = (t: KindLike) => t.nodeType === "builtin.color-restore";
const isMosaic = (t: KindLike) => t.kind === "mosaic" || t.nodeType === "builtin.mosaic";

/** II(t)：有没有通用输入口（不含 table/特殊端口情形） */
function hasGenericInput(t: KindLike): boolean {
    return (
        isGenerator(t) ||
        t.kind === "junction" ||
        t.kind === "llm" ||
        t.kind === "table" ||
        isMosaic(t) ||
        ioOf(t as KindLike).inputs.length > 0 // definition.inputs（源码 II）
    );
}

/** Lp(t)：有没有输出口 */
function hasOutput(t: KindLike): boolean {
    if (isImageCompare(t)) return false;
    return (
        isGenerator(t) ||
        t.kind === "junction" ||
        t.kind === "prompt" ||
        t.kind === "image" ||
        t.kind === "llm" ||
        t.kind === "table" ||
        t.kind === "group" ||
        ioOf(t as KindLike).outputs.length > 0 // definition.outputs（源码 Lp 最后一项）；zi(t) 新卡无结果
    );
}

/** kL(t)：输出口是否 ready（新卡几乎都是 false） */
function outputReady(t: KindLike): boolean {
    if (isImageCompare(t)) return false;
    if (t.kind === "prompt" || t.kind === "llm") return false; // params.prompt 空、无 inputs
    if (t.kind === "junction") return false;
    if (t.kind === "table" || t.kind === "group") return true;
    return false;
}

const INNER_PLUS = "node-port-plus";

/** 源码 Sf(t,e)：通道 id 尾部数字，取不到就用 e+1（L59448） */
function Sf(id: string, index: number): number {
    const m = /(\d+)$/.exec(id);
    return Number(m?.[1]) || index + 1;
}

/** 源码 ZI(t)：下一通道号 = max(Sf)+1（L59451） */
function ZI(channels: { id: string }[]): number {
    return Math.max(0, ...channels.map((c, i) => Sf(c.id, i))) + 1;
}

/** 新卡默认端口（按 kind 推导，数据表而非 if 链式拼接） */
export function defaultPortsFor(node: KindLike & { channels?: { id: string }[] }): NodePort[] {
    const ports: NodePort[] = [];
    const push = (p: NodePort) => ports.push(p);

    // ---- 输入 ----
    if (isImageCompare(node)) {
        push({
            className: "node-port port-in image-compare-port",
            innerClassName: INNER_PLUS,
            title: "连接两张图片",
            dataInputPort: "images",
            hasCardId: true,
        });
    } else if (isColorRestore(node)) {
        push({
            className: "node-port port-in",
            innerClassName: INNER_PLUS,
            title: "接入两张图片，按连接顺序作为 A、B",
            dataInputPort: "images",
            hasCardId: true,
        });
    } else if (isMosaic(node)) {
        push({ className: "node-port port-in mosaic-port", innerClassName: INNER_PLUS, title: "连接图片节点", dataInputPort: "images", hasCardId: true, offsetY: undefined });
        push({ className: "node-port port-in mosaic-port", innerClassName: INNER_PLUS, title: "连接文字节点", dataInputPort: "texts", hasCardId: true, offsetY: 0 });
    } else if (node.kind === "table") {
        // 新表默认 1 个通道（params.protocolParams.tableInputChannels:[{id:"input-1",items:[]}]）
        const channels = node.channels ?? [{ id: "input-1" }];
        channels.forEach((c, i) => {
            push({
                className: "node-port port-in table-channel-port",
                innerClassName: undefined,
                title: i === 0 ? "输入 1（不可删除）" : `输入 ${i + 1}`,
                dataInputPort: c.id,
                hasCardId: true,
            });
        });
        push({
            className: "node-port port-in table-channel-add",
            innerClassName: INNER_PLUS,
            // 源码 title = `创建输入 ${ZI(l)}`（L68562），ZI 已读闭合
            title: `创建输入 ${ZI(channels)}`,
            hasCardId: false,
        });
    } else if (hasGenericInput(node)) {
        push({
            className: "node-port port-in",
            innerClassName: INNER_PLUS,
            title: isGenerator(node) || node.kind === "junction" ? "添加转接点" : "输入连接",
            hasCardId: true,
        });
    }

    // ---- 输出 ----
    if (hasOutput(node)) {
        const ready = outputReady(node);
        push({
            className: `node-port port-out${ready ? " ready" : ""}`,
            innerClassName: INNER_PLUS,
            // 源码 L68739：group → `输出分组内容：${ux(l)}`；ux 空分组返回「暂无可输出内容」（L60782）
            title: node.kind === "group" ? "输出分组内容：暂无可输出内容" : "拖拽连接到其他节点",
            hasCardId: true,
        });
    }

    return ports;
}

/** 供类型检查用：确保 kind 字符串在模型允许范围内 */
export type { NodeKind };
