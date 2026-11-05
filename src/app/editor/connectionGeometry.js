/**
 * 连线几何 —— 逐行移植源码，公式一字未改。
 *
 * 【来源】
 *   _w  L66624–66635  端口纵向偏移（仅插件端口）
 *   r0  L66641–66646  输出锚点
 *   u0  L66647–66700  输入锚点（7 个分支，顺序即优先级）
 *   TC  L66701–66713  贝塞尔路径
 *   cx  L61159–61174  删除按钮位置（两锚点中点）
 *   ms  L6766–6779    格口端口 id：cell:<channelId>:<row>（row<5000）
 *   谓词 Gi L52712 / Ss L54367 / Ii L58427 / To L56520 / II L57997 / Lp L58001 / Nt L56492
 *
 * 【注入】rn(t)（源码视觉高度）→ ctx.visualH；格口 DOM 实测 → ctx.cellRectOf（缺省走后续分支，与源码 Nc 未命中时一致）
 */

/** ms(n)：格口 id 解析 */
export function parseCellPort(portId) {
    const a = /^cell:([^:]+):(\d+)$/.exec(portId || "");
    if (!a || Number(a[2]) >= 5000) {
        return null;
    }
    try {
        return { channelId: decodeURIComponent(a[1]), row: Number(a[2]) };
    } catch {
        return null;
    }
}

/** Gi(t) */
export function isColorRestore(card) {
    return card.nodeType === "builtin.color-restore";
}

/** Ss(t) */
export function isMosaic(card) {
    return card.kind === "mosaic" || card.nodeType === "builtin.mosaic";
}

/** Ii(t) */
export function isImageCompare(card) {
    return card.kind === "image-compare" || card.nodeType === "builtin.image-compare";
}

/** To(t)：插件定义（复刻暂无插件系统 → null，与源码非插件卡一致） */
export function pluginDefinition(card) {
    return card.pluginDefinition ?? null;
}

/** Nt(t) */
export function isGenerator(card) {
    return card.kind === "generator" || card.appId?.startsWith("canvas.generate.") === true;
}

/** zi(t) */
export function zi(card) {
    if (isColorRestore(card)) {
        return card.result || null;
    }
    return card.result || card.inputs?.[0] || null;
}

/** II(t)：是否有通用输入口 */
export function acceptsInput(card) {
    return isGenerator(card) || card.kind === "junction" || card.kind === "llm" || card.kind === "table" || isMosaic(card) || !!(pluginDefinition(card)?.inputs?.length);
}

/** Lp(t)：是否有通用输出口 */
export function producesOutput(card) {
    if (isImageCompare(card)) {
        return false;
    }
    return (
        isGenerator(card) ||
        card.kind === "junction" ||
        card.kind === "prompt" ||
        card.kind === "image" ||
        card.kind === "llm" ||
        card.kind === "table" ||
        card.kind === "group" ||
        !!zi(card) ||
        !!(pluginDefinition(card)?.outputs?.length)
    );
}

/** _w(t, e, o) L66624：插件端口纵向偏移 */
export function portOffset(card, portId, dir, visualH) {
    const def = pluginDefinition(card);
    const list = dir === "input" ? def?.inputs : def?.outputs;
    if (!list?.length || !portId) {
        return 0;
    }
    const idx = list.findIndex((g) => g.id === portId);
    if (idx < 0) {
        return 0;
    }
    return (idx - (list.length - 1) / 2) * Math.min(52, Math.max(30, visualH(card) / (list.length + 1)));
}

/** r0(t, e) L66641：输出锚点 */
export function outputAnchor(card, portId, visualH) {
    return {
        x: card.x + card.w,
        y: card.y + visualH(card) / 2 + portOffset(card, portId, "output", visualH),
    };
}

/** u0(t, e) L66647：输入锚点（分支顺序照源码） */
export function inputAnchor(card, portId, ctx) {
    const { visualH, channelsOf, cellRectOf } = ctx;

    // 1) 表格格口：DOM 实测（源码 Nc.get(`${id}:${portId}`)）
    if (card.kind === "table" ? parseCellPort(portId) : null) {
        const got = cellRectOf?.(`${card.id}:${portId}`);
        if (got) {
            // 源码：c=格口 rect, g=卡片 rect, y = g.width / t.w
            const y = got.cardWidth / card.w || 1;
            return {
                x: card.x + (got.cellLeft + got.cellWidth / 2 - got.cardLeft) / y,
                y: card.y + (got.cellTop + got.cellHeight / 2 - got.cardTop) / y,
            };
        }
    }

    // 2) Gi：color-restore
    if (isColorRestore(card)) {
        return { x: card.x, y: card.y + visualH(card) / 2 };
    }

    // 3) To：插件
    if (pluginDefinition(card)) {
        return { x: card.x, y: card.y + visualH(card) / 2 + portOffset(card, portId, "input", visualH) };
    }

    // 4) Ss：mosaic 两口
    if (isMosaic(card)) {
        return { x: card.x, y: card.y + visualH(card) * (portId === "texts" ? 0.68 : 0.32) };
    }

    // 5) Ii：image-compare
    if (isImageCompare(card)) {
        return { x: card.x, y: card.y + visualH(card) / 2 };
    }

    // 6) 表格通道口：(idx-(n-1)/2)*56
    if (card.kind === "table" && portId) {
        const list = channelsOf ? channelsOf(card) : [];
        const idx = list.findIndex((c) => c.id === portId);
        if (idx >= 0) {
            return { x: card.x, y: card.y + visualH(card) / 2 + (idx - (list.length - 1) / 2) * 56 };
        }
    }

    // 7) 兜底
    return { x: card.x, y: card.y + visualH(card) / 2 };
}

/** TC(from, to, toPort, fromPort) L66701：路径字符串 */
export function connectionPath(fromCard, toCard, toPort, fromPort, ctx) {
    if (!fromCard || !toCard) {
        return "";
    }
    const a = outputAnchor(fromCard, fromPort, ctx.visualH);
    const b = inputAnchor(toCard, toPort, ctx);
    const L = Math.max(40, Math.abs(b.x - a.x) / 2);
    return `M ${a.x} ${a.y} C ${a.x + L} ${a.y}, ${b.x - L} ${b.y}, ${b.x} ${b.y}`;
}

/** cx(t) L61159：删除按钮位置 */
export function connectionMidpoint(conn, cardById, ctx) {
    const from = cardById(conn.from);
    const to = cardById(conn.to);
    if (!from || !to) {
        return { x: 0, y: 0 };
    }
    const a = outputAnchor(from, conn.fromPort, ctx.visualH);
    const b = inputAnchor(to, conn.toPort, ctx);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** d0() L66714：正向 draft —— 从输出口锚点到指针世界坐标 */
export function draftForward(fromCard, fromPort, pointerX, pointerY, visualH) {
    if (!fromCard) {
        return "";
    }
    const a = outputAnchor(fromCard, fromPort, visualH);
    const L = Math.max(40, Math.abs(pointerX - a.x) / 2);
    return `M ${a.x} ${a.y} C ${a.x + L} ${a.y}, ${pointerX - L} ${pointerY}, ${pointerX} ${pointerY}`;
}

/** eN() L66714 后：反向 draft —— 从指针世界坐标到输入口锚点 */
export function draftReverse(toCard, toPort, pointerX, pointerY, ctx) {
    if (!toCard) {
        return "";
    }
    const b = inputAnchor(toCard, toPort, ctx);
    const s = Math.max(40, Math.abs(b.x - pointerX) / 2);
    return `M ${pointerX} ${pointerY} C ${pointerX + s} ${pointerY}, ${b.x - s} ${b.y}, ${b.x} ${b.y}`;
}
