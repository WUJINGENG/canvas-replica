/**
 * 表格 inputs 派生 —— 移植源码 `Tf`（L59741–59905，165 行，已整块读完）。
 *
 * 调用时机（源码）：`Op`（L60796）里 `e.kind === "table" → Tf(e)`；
 * 而 `Op` 在建线成功后调用（`Xi` 第 11 步 L61039）。
 * 所以本模块挂在"连线变化之后"，不是渲染期。
 *
 * 【已照抄的依赖（都读过原文）】
 *   to  L60502   卡片输出项
 *   Ts  L60511   包装成 role:"input"
 *   kr  L60523   文本推导（junction 递归 / table 行拼接 / llm textResult）
 *   XI  L59531   输出 feeds（group→_a、junction/prompt→inputs、其它→[to]）
 *   od  L6780    格口覆盖项（tableInputCellOverrides，key 需满足 ms）
 *   DH  L6796    格口连接 → 覆盖项（一格一素材）
 *   ms  L6766    格口 id：cell:<channelId>:<row>
 *   Sb  L59439   新增输入通道
 *   ZI  L59451   下一个通道序号
 *
 * 【显式未实现（依赖未读全，返回中性值并标注，不假装）】
 *   wr/_a（L60517/L60591）group 成员展开：依赖 g8/RH/p1/HH/Ru（未读）
 *     → 本版：group 卡不参与（O = [Ne]），真实文档里 group 才走这条
 *   E1（prompt/sticky 文本）：未读 → 返回 ""
 *   syncTableNodeSize（L58378）：依赖 LI/Ibe（未读全）→ 不改尺寸
 *   Mb/FI（llmGeneratedOutput 的钉住补线）：依赖 _a → 本版跳过该分支
 */

import { parseCellPort } from "./connectionGeometry";

/**
 * 源码 Hn(t)：表格配置。
 * ⚠ 不在这里定义读取口径 —— 由调用方注入 helpers.configOf（我们的 tableModel.tableConfigOf），
 *   否则会出现第二个 owner：本文件只认 protocolParams.table，而复刻的表格数据存在 data.columns/rows，
 *   读空后写回会把表格清空（本轮实测踩过）。
 */
export function tableConfigOfNode(node, helpers) {
    if (helpers?.configOf) return helpers.configOf(node);
    const pp = node.params?.protocolParams || {};
    const t = pp.table || {};
    return {
        kind: "table",
        version: 1,
        columns: Array.isArray(t.columns) ? t.columns : [],
        rows: Array.isArray(t.rows) ? t.rows : [],
        ...t,
    };
}

/** 源码 Kn(t)：输入通道（同样由 helpers.channelsOf 注入，避免第二口径） */
export function channelsOfNode(node, helpers) {
    if (helpers?.channelsOf) return helpers.channelsOf(node);
    const pp = node.params?.protocolParams || {};
    const list = pp.tableInputChannels;
    return Array.isArray(list) ? list : [];
}

/** 源码 od(n) L6780：格口覆盖表 */
export function cellOverrides(node) {
    const a = node.params?.protocolParams?.tableInputCellOverrides;
    if (!a || typeof a !== "object" || Array.isArray(a)) return {};
    return Object.fromEntries(Object.entries(a).filter(([d, p]) => parseCellPort(d) && p && typeof p === "object" && !Array.isArray(p)));
}

/** 源码 to(t) L60502 */
export function cardOutput(card, helpers) {
    if (card.kind === "llm" || card.kind === "table" || card.kind === "group" || helpers.isImageCompare(card)) return null;
    if (helpers.isMosaic(card) || helpers.isColorRestore(card) || helpers.isGenerator(card)) return card.result || null;
    return card.result || card.inputs?.[0] || null;
}

/** 源码 Ts(t) L60511 */
export function asInput(item) {
    return { ...item, role: "input" };
}

/** 源码 kr(t) L60523（E1 分支未实现：prompt/sticky 返回 ""） */
export function cardText(card, ctx, helpers, seen = new Set) {
    if (seen.has(card.id)) return "";
    const visited = new Set(seen);
    visited.add(card.id);
    if (card.kind === "junction" && ctx) {
        const parts = [];
        for (const k of ctx.connections.filter((M) => M.to === card.id)) {
            const M = ctx.cards.find((E) => E.id === k.from);
            if (!M) continue;
            const T = M.kind === "group" ? [] : [M]; // group 展开未实现
            for (const E of T) {
                const L = cardText(E, ctx, helpers, visited);
                if (L) parts.push(L);
            }
        }
        return [...new Set(parts)].join("\n");
    }
    if (card.kind === "prompt" || card.kind === "sticky") return ""; // E1 未读，不猜
    if (card.kind === "llm") return card.textResult?.text?.trim() || "";
    if (card.kind === "table") {
        const t = tableConfigOfNode(card, helpers);
        return t.rows.map((y) => y.filter(Boolean).join(" · ")).filter(Boolean).join("\n");
    }
    return card.textResult?.text?.trim() || "";
}

/** 源码 XI(t) L59531 */
export function outputFeeds(card, ctx, helpers) {
    if (card.kind === "group") return []; // _a 未实现
    if (card.kind === "junction" || card.kind === "prompt") return card.inputs || [];
    const one = cardOutput(card, helpers);
    return one ? [one] : [];
}

/** 源码 DH(n, doc, r) L6796：格口覆盖项 */
export function cellOverrideEntries(node, ctx, helpers) {
    const d = cellOverrides(node);
    const pinned = ctx.connections.filter((v) => v.to === node.id && parseCellPort(v.toPort));
    for (const [v, h] of Object.entries(d)) {
        if (h.sourceCardId && !pinned.some((b) => b.toPort === v && b.from === h.sourceCardId)) {
            d[v] = { item: null };
        }
    }
    const feeds = [];
    for (const v of pinned) {
        const h = ctx.cards.find((x) => x.id === v.from);
        const b = h ? outputFeeds(h, ctx, helpers) : [];
        const one = b.length === 1 ? { ...b[0], role: "input" } : undefined;
        d[v.toPort] = {
            item: one ? { type: "media", nodeId: one.nodeId } : null,
            ...(one ? { media: one } : {}),
            sourceCardId: v.from,
        };
        if (one) feeds.push(one);
    }
    return { overrides: d, feeds };
}

/** 源码 ZI(t) L59451 + Sf L59448 */
export function nextChannelIndex(channels) {
    return Math.max(0, ...channels.map((e, o) => Number(String(e.id).match(/(\d+)$/)?.[1]) || o + 1)) + 1;
}

/**
 * 源码 Tf(t) L59741：表格 inputs 派生（纯函数版，返回新节点；不改入参）
 */
export function deriveTableInputs(node, ctx, helpers) {
    if (!ctx || node.kind !== "table") return { changed: false, node };

    let channels = channelsOfNode(node, helpers);
    // 源码：空通道 → Sb(t) 先建一个
    if (!channels.length) {
        const created = [{ id: `input-${nextChannelIndex([])}`, items: [] }];
        channels = created;
    }

    const o = channels.map((ch) => ({ id: ch.id, mode: ch.mode, items: [] }));
    const s = [];
    const pp = node.params?.protocolParams || {};
    const u = pp.tableInputsConnectionDriven === true;
    const c = Array.isArray(pp.tablePinnedInputChannels) ? pp.tablePinnedInputChannels.filter((ye) => !u || !ye.cardId) : [];

    // 钉住通道（源码步骤 6）
    for (const ye of c) {
        const Ne = Math.max(0, channels.findIndex((ce) => ce.id === ye.id));
        for (const ce of Array.isArray(ye.nodeIds) ? ye.nodeIds.map(String) : []) {
            const O = node.inputs?.find((le) => le.nodeId === ce) || ctx.cards.map((le) => cardOutput(le, helpers)).find((le) => le?.nodeId === ce);
            if (O && o[Ne]) {
                o[Ne].items.push({ type: "media", nodeId: ce });
                s.push(asInput(O));
            }
        }
    }

    // llmGeneratedOutput 钉住（源码步骤 8-9）依赖 Mb/FI/_a → 本版跳过（已标注）

    const pinnedNodeIds = u || c.length ? [] : Array.isArray(pp.tablePinnedInputNodeIds) ? pp.tablePinnedInputNodeIds.map(String) : [];
    // 钉住节点进第 0 通道（源码步骤 10）
    for (const ye of pinnedNodeIds) {
        const Ne = node.inputs?.find((ce) => ce.nodeId === ye) || ctx.cards.map((ce) => cardOutput(ce, helpers)).find((ce) => ce?.nodeId === ye);
        if (Ne && o[0]) {
            o[0].items.push({ type: "media", nodeId: ye });
            s.push(asInput(Ne));
        }
    }

    // 主循环：所有指向本表的连接（源码步骤 11）
    for (const ye of ctx.connections.filter((Ne) => Ne.to === node.id)) {
        const Ne = ctx.cards.find((le) => le.id === ye.from);
        if (!Ne) continue;
        if (parseCellPort(ye.toPort)) continue; // 格口连接交给 DH
        if (ye.kind === "flow" && (Ne.kind === "llm" || (pp.pluginGeneratedOutput === true && false))) continue;
        const ce = Math.max(0, channels.findIndex((le) => le.id === ye.toPort));
        /*
         * ★ 2026-11-17 组展开（照标的 `Op` L60834-60855 的组分支）。
         *
         * 原来这里写死 `Ne.kind === "group" ? [] : [Ne]`（注释"group 展开未实现"）——
         * 后果：**组卡作为上游时一个输入都不产生**，于是
         *   · 组 → 生成图卡，生成卡拿不到任何参考图（数据从来没进来过）
         *   · 把图片从组里移出时也就谈不上"消失"（用户实测：标的会立刻反馈，我们的不会）
         *
         * 标的的做法（`_a(t)` = 组成员）：
         *   const M = _a(t);                            // 组成员
         *   e.inputs = [...e.inputs, ...缺的成员]
         *   e.inputs = HH(e.inputs, M);                 // 按组顺序规整
         * 即：**组在上游时，下游拿到的是"成员逐一的输出"，与逐条连线等价。**
         *
         * 成员顺序用 array 顺序（与标的 `_a` 一致；组内顺序的视觉化由 groupOrderOf 负责，
         * 那是排布层的事，不在这里重新发明）。
         */
        const O = Ne.kind === "group"
            ? ctx.cards.filter((c) => c.groupId === Ne.id && c.kind !== "group")
            : [Ne];
        for (const le of O) {
            const fe = cardOutput(le, helpers);
            if (fe) {
                o[ce].items.push({ type: "media", nodeId: fe.nodeId });
                s.push(asInput(fe));
                continue;
            }
            const Re = cardText(le, ctx, helpers);
            if (Re) o[ce].items.push({ type: "text", text: Re });
        }
    }

    // items 去重 + mode（源码步骤 12-13）
    for (const ye of o) {
        ye.items = ye.items.filter((Ne, ce, O) => {
            if (Ne.type === "media") return O.findIndex((le) => le.type === "media" && le.nodeId === Ne.nodeId) === ce;
            return O.findIndex((le) => le.type === "text" && le.text === Ne.text) === ce;
        });
        ye.mode = ye.items.length > 1 ? "sequence" : "shared";
    }

    // 格口覆盖（源码步骤 14）
    const k = tableConfigOfNode(node, helpers);
    const cell = cellOverrideEntries(node, ctx, helpers);
    s.push(...cell.feeds);

    // 行数补齐（源码步骤 15）
    const M = Math.max(0, ...o.map((ye) => ye.items.length), ...Object.keys(cell.overrides).map((ye) => (parseCellPort(ye)?.row ?? -1) + 1));
    const rows = [...k.rows];
    while (rows.length < M) rows.push(k.columns.map(() => ""));

    // inputs 去重（源码步骤 16）
    const inputs = s.filter((ye, Ne, ce) => ce.findIndex((O) => O.nodeId === ye.nodeId) === Ne);

    const next = {
        ...node,
        inputs,
        params: {
            ...(node.params || {}),
            protocolParams: {
                ...(node.params?.protocolParams || {}),
                // 源码 L59894-59896 写回只有这三项：
                //   table = k（rows 已补齐）、tableInputChannels = o、tableInputItems = undefined
                // DH 的格口修正只在内存对象上（od 返回的就是 protocolParams.tableInputCellOverrides 本体），
                // 所以这里**不回写** tableInputCellOverrides。
                table: { ...k, rows },
                tableInputChannels: o,
                tableInputItems: undefined,
            },
        },
    };
    // syncTableNodeSize 未实现（依赖 LI/Ibe，未读全）→ 不改 w/h
    /*
     * ★ 2026-11-17 **幂等保护**（照标的 `Op` L60837/L60846）。
     *
     * 原来这里恒 `return { changed: true }` —— 后果有两个：
     *   ① 上游没变也会被当成"变了"，每次都写回节点 → 触发再次重算 → 死循环
     *      这就是我上次把触发依赖扩到 nodes 后必须退回 connections 的原因；
     *   ② 现在组要支持"成员进出即时生效"，触发依赖必须扩到"组归属"，
     *      没有幂等保护就会无限循环。
     *
     * 标的的判据（L60837-60846）：
     *   const E = e.inputs.map(de => de.nodeId);          // 改动前的身份序列
     *   ...改写 inputs...
     *   const W = e.inputs.some((de, se) => de.nodeId !== E[se]);  // 逐位比较
     *   只有 W 为 true 才 Ru(e, E) 重算并返回 true
     *
     * 注意它比的是 **nodeId 序列（含顺序）**，不是内容 —— 与标的一致。
     * 内容层面的重算由各自的 deriver（review/sheet/...）负责，不在这里重复判。
     */
    const prevIds = (node.inputs || []).map((x) => x && x.nodeId);
    const nextIds = inputs.map((x) => x && x.nodeId);
    const identitiesChanged =
        prevIds.length !== nextIds.length || nextIds.some((id, i) => id !== prevIds[i]);
    if (!identitiesChanged) return { changed: false, node };
    return { changed: true, node: next };
}
