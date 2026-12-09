/**
 * 卡片端口生成 —— 按源码渲染块 L68500–68800（301 行，已整块读完）的 7 个分支与顺序。
 *
 * 【标准 = 源码】顺序（互斥靠顺序保证）：
 *   1  je && kind==="table"        → 通道口循环 Kn(l) + 新增口
 *   2  je && Ii(l)                 → image-compare 口（data-input-port="images"）
 *   3  je && Gi(l)                 → 通用 in（data-input-port="images"）
 *   4  je && Ss(l)                 → mosaic 双口（images 32% / texts 68%）
 *   5  je && To(l)                 → 插件 in/out（带 <b> 标签）
 *   6  je && II(l) && !table && !Gi && !Ss && !Ii && !To → 通用 in
 *   7  je && Lp(l) && !To(l)                            → 通用 out
 *
 * 注：格口端口（.table-cell-port）在源码里由单元格组件渲染（L7023 区），
 *     不属于卡片端口列表，因此不在本函数内。
 *
 * 【读取口径全部注入】helpers：configOf/channelsOf/…（机制十三：禁止在此另写读法）
 */

import { cardOutput } from "../deriveTableInputs";
import {
    acceptsInput,
    producesOutput,
    isMosaic,
    isImageCompare,
    isColorRestore,
    isGenerator,
    portOffset,
} from "../connectionGeometry";
import { definitionOfNode } from "../nodeDefinition";
import { toGeoCard } from "../cardProjections";

/** 生成的端口描述（供 NodeCard 渲染） */
export type CardPort = {
    key: string;
    dir: "in" | "out";
    cls: string[];
    flags: Record<string, boolean>;
    style?: Record<string, string>;
    data: Record<string, string>;
    title: string;
    innerText?: string;
    /** 内层 span 的类（通道口 = table-port-dot，其余 = node-port-plus） */
    innerClass?: string;
    label?: string;
    action?: { type: string; portId?: string; channelId?: string; index?: number };
};

/** 源码 QL(l, i) L59454：通道口纵向位置 */
export function channelPortTop(index: number, channelCount: number) {
    return `calc(50% + ${(index - (channelCount - 1) / 2) * 56}px)`;
}

/** 源码 e7(l) L59460：新增通道口位置 */
export function addChannelPortTop(channelCount: number) {
    return `calc(50% + ${channelCount ? (channelCount - 1) / 2 * 56 + 60 : 0}px)`;
}

/** 源码 Sf(ch, i) L59448：通道序号 */
export function channelNumber(ch: { id: string }, index: number) {
    return Number(String(ch.id).match(/(\d+)$/)?.[1]) || index + 1;
}

/** 源码 ZI(l) L59451：下一个通道序号 */
export function nextChannelNumber(channels: { id: string }[]) {
    return Math.max(0, ...channels.map((e, o) => channelNumber(e, o))) + 1;
}

/** 源码 Pf(l, ch) L59510：待删态标识（armed key） */
export function channelArmKey(cardId: string, ch: { id: string }) {
    return `${cardId}:${ch.id}`;
}

/**
 * 生成卡片端口表。
 * @param node   卡片（NodeModel）
 * @param helpers 注入的读取器与状态：
 *   editable: boolean（源码 je.value）
 *   channelsOf(node) → [{id, items}]（源码 Kn）
 *   armedChannelId: string | null（源码 Da.value 命中本卡时的通道 id）
 *   linkTarget: { cardId, portId } | null（源码 ka/es）
 *   outputsOf(node) → [{id,title,type}] / inputsOf(node) → [{id,title,type}]（插件端口，未接插件时为空）
 *   readyOfOutput(node) → boolean（源码 kL）
 *   groupSummary(node) → string（源码 ux，group 卡的输出口文案）
 */
export function portsForCard(node: any, helpers?: any) {
    const {
        editable = true,
        channelsOf,
        armedChannelId = null,
        linkTarget = null,
        inputsOf = () => [],
        outputsOf = () => [],
        readyOfOutput,
        groupSummary = "",
    } = helpers || {};

    // ★ 2026-09-12 几何判据统一走 GeoCard 投影（端口定义来自当前注册表，不是节点快照）
    const geo = toGeoCard(node);

    const out: CardPort[] = [];
    if (!editable) return out;

    const chs = node.kind === "table" ? channelsOf?.(node) ?? [] : [];
    const isTargetCard = linkTarget?.cardId === node.id;

    // 1) 表格：通道口 + 新增口
    //   业务表（核对表）例外：它有插件端口（12 列固定、单条 rows 入/出），不走「每通道一列」那套。
    //   ★ 2026-12-09 判据改为「是不是业务卡」：原来用"卡上带定义快照"判断，
    //     而快照已删（定义唯一来源 = 注册表当前定义，见 nodeDefinition.ts）——
    //     继续读快照会恒为"没带"，业务表就会被错误地按通道渲染/改写端口。
    //     用业务角色表判断，与连线判定（useConnectionDrag）同一口径。
    if (node.kind === "table" && !definitionOfNode(node)) {
        chs.forEach((ch: { id: string }, i: number) => {
            const armed = i > 0 && armedChannelId === ch.id;
            out.push({
                key: `table-channel:${ch.id}`,
                dir: "in",
                cls: ["node-port", "port-in", "table-channel-port"],
                flags: {
                    "link-target": isTargetCard && linkTarget?.portId === ch.id,
                    "delete-armed": armed,
                },
                style: { top: channelPortTop(i, chs.length) },
                data: { "data-card-id": node.id, "data-input-port": ch.id },
                title: armed
                    ? `再次单击删除输入 ${channelNumber(ch, i)}`
                    : i > 0
                        ? `单击准备删除输入 ${channelNumber(ch, i)}`
                        : "输入 1（不可删除）",
                // 源码通道口内层是静态 vnode Xne（L36121）：class="table-port-dot" aria-hidden="true"，
                // 待删态文本 ×（L68556）
                innerClass: "table-port-dot",
                innerText: armed ? "×" : "",
                action: { type: "channel", channelId: ch.id, index: i },
            });
        });
        out.push({
            key: "table-channel-add",
            dir: "in",
            cls: ["node-port", "port-in", "table-channel-add"],
            flags: {},
            style: { top: addChannelPortTop(chs.length) },
            data: { "data-card-id": node.id },
            title: `创建输入 ${nextChannelNumber(chs)}`,
            action: { type: "channel-add" },
        });
    }

    // 2) image-compare
    if (isImageCompare(node)) {
        out.push({
            key: "image-compare",
            dir: "in",
            cls: ["node-port", "port-in", "image-compare-port"],
            flags: { "link-target": isTargetCard && linkTarget?.portId === "images" },
            style: { top: "50%" },
            data: { "data-card-id": node.id, "data-input-port": "images" },
            title: "连接两张图片",
            action: { type: "port", portId: "images" },
        });
    }

    // 3) color-restore（Gi）
    if (isColorRestore(node)) {
        out.push({
            key: "dual-image",
            dir: "in",
            cls: ["node-port", "port-in"],
            flags: { "link-target": isTargetCard && !linkTarget?.portId },
            style: undefined,
            data: { "data-card-id": node.id, "data-input-port": "images" },
            title: "接入两张图片，按连接顺序作为 A、B",
            action: { type: "port", portId: "images" },
        });
    }

    // 4) mosaic 双口
    if (isMosaic(node)) {
        for (const port of ["images", "texts"]) {
            out.push({
                key: `mosaic-${port}`,
                dir: "in",
                cls: ["node-port", "port-in", "mosaic-port"],
                flags: { "link-target": isTargetCard && linkTarget?.portId === port },
                style: { top: port === "texts" ? "68%" : "32%" },
                data: { "data-card-id": node.id, "data-input-port": port },
                title: port === "images" ? "连接图片节点" : "连接文字节点",
                action: { type: "port", portId: port },
            });
        }
    }

    // 5) 插件端口（带文字标签）
    /*
     * ★ 2026-12-09 判据改为「是不是业务卡」（不再看卡上有没有定义快照）。
     *   原因：快照已取消（端口定义唯一来源 = 注册表当前定义，见 nodeDefinition.ts）。
     *   用业务角色表判断，与 connectionSnap 的端口清单同一口径。
     */
    const plugin = definitionOfNode(node);
    if (plugin) {
        for (const x of inputsOf(node)) {
            out.push({
                key: `sdk-in:${x.id}`,
                dir: "in",
                cls: ["node-port", "port-in", "sdk-node-port"],
                flags: { "link-target": isTargetCard && linkTarget?.portId === x.id },
                // 端口纵向位置 = **卡片垂直中心 + 该端口的偏移**
                // portOffset 返回的是「相对中心的偏移」（单端口 = 0），
                // 直接当 top 用会让端口跑到卡片顶边（实测：DXF 出端口在右上角、磁吸对不上、连不上）。
                // CSS 默认 top 是 calc(var(--node-visual-h)/2)，这里必须用同一基准再加偏移。
                style: { top: `calc(var(--node-visual-h, 340px) / 2 + ${portOffset(geo as never, x.id, "input", helpers.visualH ?? (() => node.h))}px)` },
                data: { "data-card-id": node.id, "data-input-port": x.id },
                title: `输入 · ${x.title} (${x.type})`,
                label: x.title,
                action: { type: "port", portId: x.id },
            });
        }
        /*
         * ★ 2026-11-20（用户口径定稿）：组内成员**照常渲染自己的插件输出口**。
         *
         * 语义：「打组、入组、出组，组内成员原有连线不动」—— 组是**容器**，
         *   不再"代表成员输出"，所以成员出口不该被隐藏。带 pluginDefinition 的业务卡
         *   走这一支，原来用 `if (!node.groupId)` 藏掉成员出口，是"折叠丢路由"的一环，已废除。
         */
        for (const x of outputsOf(node)) {
            out.push({
                key: `sdk-out:${x.id}`,
                dir: "out",
                cls: ["node-port", "port-out", "sdk-node-port"],
                flags: { ready: !!x.ready },
                // 同上：中心 + 偏移（不能裸当 top 用）
                style: { top: `calc(var(--node-visual-h, 340px) / 2 + ${portOffset(geo as never, x.id, "output", helpers.visualH ?? (() => node.h))}px)` },
                data: { "data-card-id": node.id },
                title: `输出 · ${x.title} (${x.type})`,
                label: x.title,
                action: { type: "output", portId: x.id },
            });
        }
    }

    // 6) 通用输入（源码条件：II && kind!=="table" && !Gi && !Ss && !Ii && !To）
    if (
        acceptsInput(geo as never) &&
        node.kind !== "table" &&
        !isColorRestore(node) &&
        !isMosaic(node) &&
        !isImageCompare(node) &&
        !plugin
    ) {
        out.push({
            key: "generic-in",
            dir: "in",
            cls: ["node-port", "port-in"],
            flags: { "link-target": isTargetCard && !linkTarget?.portId },
            style: undefined,
            data: { "data-card-id": node.id },
            // 源码：Nt(l) || kind==="junction" ? "添加转接点" : "输入连接"
            title: isGenerator(node) || node.kind === "junction" ? "添加转接点" : "输入连接",
            action: { type: "port" },
        });
    }

    /*
     * 7) 通用输出（源码条件：Lp && !To）
     *
     * ★ 2026-11-20（用户口径定稿）：组内成员**照常有自己的输出口**。
     *
     * 语义：「打组、入组、出组，组内成员原有连线不动」—— 组是**容器**，不再"代表成员输出"。
     *   原来用 `!node.groupId` 藏掉成员出口，是"折叠丢路由"的一环（把 N 条成员线压成
     *   1 条组线，导致一对一连线串数据），已随折叠语义一起废除。
     *   想"整组喂一个下游"，用户手动从组卡拉一条组线即可（组线 = 当前全部成员，
     *   由 groupProducer 产出，进组数据出现、出组数据消失）。
     */
    if (producesOutput(geo as never) && !plugin) {
        out.push({
            key: "generic-out",
            dir: "out",
            cls: ["node-port", "port-out"],
            flags: { ready: readyOfOutput ? !!readyOfOutput(node) : false },
            style: undefined,
            data: { "data-card-id": node.id },
            title: node.kind === "group" ? `输出分组内容：${groupSummary}` : "拖拽连接到其他节点",
            action: { type: "output" },
        });
    }

    return out;
}

/**
 * 源码 kL(t) L58008–58028：输出口是否 ready。
 * 字段读取与源码一致（params.prompt / inputs / pluginState.outputs / to(t)）；
 * 复刻侧部分卡缺 params（快照未带），这里做空值防御并返回 false，不猜真实值。
 */
export function outputReady(node: any, helpers: { outputOf: (n: any) => unknown; textOf?: (n: any) => string } = { outputOf: () => null }): boolean {
    if (isImageCompare(node)) return false;
    const prompt = node?.params?.prompt;
    if (node?.kind === "prompt" || node?.kind === "llm") {
        return !!(typeof prompt === "string" && prompt.trim()) || (Array.isArray(node?.inputs) && node.inputs.length > 0);
    }
    if (node?.kind === "junction") {
        return (Array.isArray(node?.inputs) && node.inputs.length > 0) || !!(helpers.textOf?.(node) ?? "");
    }
    // 源码：table / group 恒为 ready
    if (node?.kind === "table" || node?.kind === "group") return true;
    if (node?.nodeType && !String(node.nodeType).startsWith("builtin.")) {
        const o = node?.pluginState?.outputs;
        if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) return true;
    }
    return !!helpers.outputOf(node);
}

/**
 * 封装：NodeCard 只需给状态，谓词与读取口径在这里内部组装（都来自既有单点）。
 * 源码对应：渲染块 L68500–68800 的分支条件用的就是这些谓词。
 */
export function buildCardPorts(
    node: any,
    state: {
        editable: boolean;
        channelsOf: (n: any) => { id: string; items?: unknown[] }[];
        linkTargetCard: boolean;
        linkTargetPort?: string | null;
        armedChannelId?: string | null;
        visualH: number;
    },
) {
    const helpers: Record<string, unknown> = {
        isImageCompare,
        isMosaic,
        isColorRestore,
        isGenerator,
        /*
         * ★ 2026-12-09：注入项改成「查注册表当前定义」。
         *   connectionGeometry.pluginDefinition(card) 读的是 card 上的字段，
         *   而 GeoCard 的该字段已由 cardProjections.toGeoCard 从注册表填充 ——
         *   这里保留同一个 helper 名字，是为了不改 connectionGeometry 的契约（它只是"读卡上字段"）。
         */
        pluginDefinition: definitionOfNode,
    };
    return portsForCard(node, {
        editable: state.editable,
        channelsOf: state.channelsOf,
        linkTarget: state.linkTargetCard ? { cardId: node.id, portId: state.linkTargetPort ?? null } : null,
        armedChannelId: state.armedChannelId ?? null,
        visualH: () => state.visualH,
        readyOfOutput: (n: any) => outputReady(n, { outputOf: (x: any) => cardOutput(x as never, helpers as never) }),
        // 插件端口（分支 5）读的就是这两个注入项。
        // ★ 2026-12-09：来源改为注册表当前定义（快照已取消），端口增删立刻生效。
        inputsOf: (n: any) => definitionOfNode(n)?.inputs ?? [],
        outputsOf: (n: any) =>
            (definitionOfNode(n)?.outputs ?? []).map((port: any) => ({
                ...port,
                // ready 决定端口是否显示「可拖出」态；判定沿用既有 outputReady（不另写一套）
                ready: !!outputReady(n, { outputOf: (x: any) => cardOutput(x as never, helpers as never) }),
            })),
    } as never);
}
