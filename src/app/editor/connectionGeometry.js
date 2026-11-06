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

/**
 * to(t) L60502：卡片对**下游连接**暴露的输出项（与 zi 不同：llm/table/group/图像对比卡无输出媒体）。
 *   if (kind==="llm"||kind==="table"||kind==="group"||Ii(t)) return null;
 *   if (Ss(t) || Gi(t) || Nt(t)) return t.result;
 *   return t.result || t.inputs[0] || null;
 * ⚠ 此前 imageOutputs/br 引用了不存在的 to → 运行期 ReferenceError 整页白屏（实测 cards=0）。
 */
export function to(card) {
    if (card.kind === "llm" || card.kind === "table" || card.kind === "group" || isImageCompare(card)) return null;
    if (isMosaic(card) || isColorRestore(card) || isGenerator(card)) return card.result || null;
    return card.result || card.inputs?.[0] || null;
}

/** zi(t) */
export function zi(card) {
    if (isColorRestore(card)) {
        return card.result || null;
    }
    return card.result || card.inputs?.[0] || null;
}

/**
 * 卡片 → 连线几何投影的**唯一实现**（源码 Et.value 里的 card 形状）。
 *
 * 【为什么单点】这张投影以前在 EditorStage 里写了三遍（geoCtx / connDrag / Connections 层），
 *   三遍都漏了 pluginDefinition —— 于是业务卡（DXF/核对表）在连线层里
 *   producesOutput/acceptsInput 恒为 false，端口画出来了却**拖不动、磁不上、连不上**
 *   （用户实测「手动连线无法实现」的真因）。
 *   同一件事三处各写一遍，必然有一处漏改 —— 源项目 attachment-connections 的注释
 *   就是这个道理，照做。
 */
export function toGeoCard(node) {
    if (!node) return null;
    return {
        id: node.id,
        kind: node.kind,
        nodeType: node.nodeType,
        appId: node.appId,
        x: node.x,
        y: node.y,
        w: node.w,
        h: node.h,
        inputs: node.inputs,
        result: node.result,
        // 业务节点的端口有无/类型全靠这个定义快照，漏传 = 连线判据全瞎
        pluginDefinition: node.pluginDefinition ?? null,
    };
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

/** isMidjourney(t) L51738：Midjourney 生成卡（nodeType 或 appId 任一命中） */
export function isMidjourney(card) {
    return card.nodeType === "builtin.midjourney-generator" || card.appId === "canvas.generate.midjourney";
}

/** Fa(t, e, o = "") L51741：读 protocolParams[e]，null/空串 → 默认值，否则 String */
export function protocolParamString(card, key, fallback) {
    const s = card.params?.protocolParams?.[key];
    if (s == null || s === "") {
        return fallback;
    }
    return String(s);
}

/** fi(t) L62383：由 mode 判媒体类型（视频模式 → video，否则 image） */
export function fi(card) {
    const mode = card.params?.mode;
    if (["t2v", "i2v", "v2v", "ia2v"].includes(mode)) {
        return "video";
    }
    return "image";
}

/** Gt(t) L56495：生成媒体类型（appId 优先，否则 fi） */
export function Gt(card) {
    if (card.appId === "canvas.generate.audio") return "audio";
    if (card.appId === "canvas.generate.video") return "video";
    return fi(card);
}

/**
 * Ir(t) L60647：卡片的图片输出列表（源码 h4 用它筛"选中里前 2 张有图的"）。
 * 原文：
 *   e = kind==="group" ? _a(t) : (kind==="junction"||kind==="prompt") ? t.inputs : [to(t)].filter(Boolean)
 *   o = kind==="image" || nodeType==="builtin.image-asset" || nodeType==="builtin.image-generator" || (Nt(t) && Gt(t)==="image")
 *   return e.flatMap(s => (s.kind==="image" || (!s.kind && o)) ? [{...s, kind:"image"}] : [])
 * ⚠ group 分支依赖 _a（wr/g8/RH 未读全）→ 返回空数组并标注，不猜成员。
 */
export function imageOutputs(card) {
    const list =
        card.kind === "group"
            ? []
            : card.kind === "junction" || card.kind === "prompt"
                ? card.inputs || []
                : [to(card)].filter((s) => !!s);
    const isImageish =
        card.kind === "image" ||
        card.nodeType === "builtin.image-asset" ||
        card.nodeType === "builtin.image-generator" ||
        (isGenerator(card) && Gt(card) === "image");
    return list.flatMap((s) => (s.kind === "image" || (!s.kind && isImageish) ? [{ ...s, kind: "image" }] : []));
}

/**
 * br(t, e) L60450：某输入项是否仍由上游连接提供（是 → 不显示删除按钮 / 锁定引用）。
 * 原文分支：prompt / group / junction 各自递归，其余走 to(s)。
 * ⚠ group 分支依赖 _a（wr/g8/RH 未读全）→ 返回 false 并登记未定位，不猜成员。
 * helpers: { connections(): {to,from}[], nodeById(id) }
 */
export function br(card, item, helpers) {
    const list = (helpers && helpers.connections ? helpers.connections() : []) || [];
    return list.some((o) => {
        if (o.to !== card.id) return false;
        const s = helpers.nodeById(o.from);
        if (!s) return false;
        if (s.kind === "prompt" || s.kind === "junction") {
            return (s.inputs || []).some((c) => c.nodeId === item.nodeId);
        }
        if (s.kind === "group") return false; // _a 未定位
        const out = to(s);
        return !!(out && out.nodeId === item.nodeId);
    });
}

/**
 * Go(t) L46521：输入项/结果的缩略图地址。
 *   if (!t?.nodeId) return ''
 *   const e = Iu.value[t.nodeId]            // blob 缓存表（未定位）
 *   return e || (nodeId.startsWith('local-preview:') || /^(?:blob:|data:)/i.test(url) ? url || '' : up(nodeId))
 * Iu 与 up() 属后端 → 未注入 resolver 时用 url 原值。
 */
export function Go(item, resolve) {
    if (!item || !item.nodeId) return '';
    const url = item.url || '';
    if (item.nodeId.startsWith('local-preview:') || /^(?:blob:|data:)/i.test(url)) return url;
    return resolve ? resolve(item.nodeId) : url;
}

/**
 * findResultGroup(t, cardId) L50697 → iJ L32144：「这个生成节点的结果是否已被『生成结果』组卡接管」。
 *   找一张 kind==="group"、generatedFrom === cardId、generationEntity 为空或 "result-group"、
 *   且文档里存在 cardId → 该组 的连线的组卡；找到就返回它，找不到返回 undefined。
 */
export function findResultGroup(document, cardId) {
    if (!document || !Array.isArray(document.cards) || !Array.isArray(document.connections)) return undefined;
    return document.cards.find((card) => {
        const pp = card.params?.protocolParams || {};
        return (
            card.kind === 'group' &&
            pp.generatedFrom === cardId &&
            (!pp.generationEntity || pp.generationEntity === 'result-group') &&
            document.connections.some((conn) => conn.from === cardId && conn.to === card.id)
        );
    });
}

/** rL(t) L57423：源码 `return C.value ? findResultGroup(C.value, t.id) : undefined` */
export function rL(card, document) {
    return document ? findResultGroup(document, card.id) : undefined;
}

/**
 * Un(t) L56504：卡片「用于算比例的媒体」。
 *   if (pa(t) || kind==="junction" || (Nt(t) && protocolParams?.generationDisplayResult === false) || (Nt(t) && rL(t))) return null;
 *   if (Nt(t)) return t.result;
 *   return zi(t);
 * document 可选：只在传入时才能判 rL（源码这里的 rL 读全局画布 C.value）。
 */
export function Un(card, document) {
    if (card.nodeType === 'builtin.director-3d' || card.kind === 'junction') return null;
    if (isGenerator(card) && card.params?.protocolParams?.generationDisplayResult === false) return null;
    if (isGenerator(card) && rL(card, document)) return null;
    if (isGenerator(card)) return card.result || null;
    return zi(card);
}

/**
 * kr(t, seen) L60523：卡片可被下游引用的**文本**。
 *   junction          → 递归所有上游文本，去重后按换行连接
 *   prompt / sticky   → E1(t) = k7(params.prompt, inputs)（k7 未定位 → 退化为 prompt 原文）
 *   llm               → textResult?.text?.trim()
 *   table             → Hn(t).rows 每行 filter(Boolean).join(" · ")，行间换行
 *   其它              → textResult?.text?.trim()
 * helpers: { connections(), nodeById(), groupChildren?(card), tableRows?(card) }
 *   groupChildren/tableRows 由调用方注入各自唯一口径（表格 = tableModel.tableConfigOf）。
 */
export function kr(card, helpers, seen) {
    const visited = seen || new Set();
    if (visited.has(card.id)) return '';
    const next = new Set(visited).add(card.id);
    if (card.kind === 'junction') {
        const out = [];
        for (const conn of helpers.connections()) {
            if (conn.to !== card.id) continue;
            const from = helpers.nodeById(conn.from);
            if (!from) continue;
            const list = from.kind === 'group' ? (helpers.groupChildren ? helpers.groupChildren(from) : []) : [from];
            for (const item of list) {
                const text = kr(item, helpers, next);
                if (text) out.push(text);
            }
        }
        return [...new Set(out)].join('\n');
    }
    if (card.kind === 'prompt' || card.kind === 'sticky') {
        return String(card.params?.prompt || '').trim();
    }
    if (card.kind === 'llm') {
        return String(card.textResult?.text || '').trim();
    }
    if (card.kind === 'table') {
        const rows = helpers.tableRows ? helpers.tableRows(card) : [];
        return rows.map((r) => r.filter(Boolean).join(' · ')).filter(Boolean).join('\n');
    }
    return String(card.textResult?.text || '').trim();
}
