import { arrangeByStrategy } from "./organizeStrategies";
        /**
         * 一键整理。
         *
         * @param t      选中的节点 id（空 = 全部）
         * @param ctx    { cards, connections, canEdit, visualH }
         * @param options 可选：{ strategy, horizontalGap, verticalGap, gridColumns }
         *                strategy 缺省 = "directed"（标的原算法：按连线分层），
         *                此时行为与以前**完全一致**；其余三种是补充的整齐排布。
         */
        export function organizeCanvas(t, ctx, options) {
            const { cards, connections, canEdit, visualH } = ctx;
            const updates = [];
            if (!canEdit) {
                return {
                    ok: false,
                    message: "当前画布没有编辑权限，无法执行整理。"
                };
            }
            const e = new Map(cards.map((be)=>[
                    be.id,
                    be
                ]));
            const o = t != null && t.length ? new Set(t) : null;
            const s = o ? new Set([
                ...o
            ].map((be)=>e.get(be)).filter((be)=>!!be).map((be)=>be.groupId || be.id)) : null;
            if (s?.size === 1) {
                const be = (At)=>e.get(At)?.groupId || At;
                const at = new Map;
                const He = (At, Bt)=>{
                    if (!(!At || !Bt || At === Bt)) {
                        if (!at.has(At)) {
                            at.set(At, new Set);
                        }
                        if (!at.has(Bt)) {
                            at.set(Bt, new Set);
                        }
                        at.get(At).add(Bt);
                        at.get(Bt).add(At);
                    }
                };
                for (const At of connections){
                    He(be(At.from), be(At.to));
                }
                for (const At of cards.filter((Bt)=>!Bt.groupId)){
                    const Bt = At.params.protocolParams?.generatedFrom;
                    if (typeof Bt === "string") {
                        He(be(Bt), At.id);
                    }
                }
                const mt = [
                    ...s
                ];
                while(mt.length){
                    const At = mt.shift();
                    for (const Bt of at.get(At) || []){
                        if (!s.has(Bt)) {
                            s.add(Bt);
                            mt.push(Bt);
                        }
                    }
                }
            }
            const u = cards.filter((be)=>!be.groupId && (!s || s.has(be.id)));
            if (u.length < 2) {
                return {
                    ok: true,
                    message: u.length ? "至少选择两个节点才能整理。" : "没有需要整理的节点。"
                };
            }
            let c = false;
            const g = new Set(u.map((be)=>be.id));
            const y = (be)=>{
                let at = 0;
                let be_groupId = be.groupId;
                const mt = new Set;
                while(be_groupId && !mt.has(be_groupId)){
                    mt.add(be_groupId);
                    at += 1;
                    be_groupId = e.get(be_groupId)?.groupId;
                }
                return at;
            };
            const k = (be)=>{
                let at = be;
                const He = new Set;
                while(at && !He.has(at.id)){
                    if (g.has(at.id)) {
                        return true;
                    }
                    He.add(at.id);
                    at = at.groupId ? e.get(at.groupId) : undefined;
                }
                return false;
            };
            const M = cards.filter((be)=>be.kind === "group" && k(be)).sort((be, at)=>y(at) - y(be));
            for (const be of M){
                const at = cards.filter((yt)=>yt.groupId === be.id);
                if (!at.length) {
                    continue;
                }
                const He = 18;
                const mt = 52;
                const At = Math.min(...at.map((yt)=>yt.x));
                const Bt = Math.min(...at.map((yt)=>yt.y));
                const Ln = Math.max(...at.map((yt)=>yt.x + yt.w));
                const Tt = Math.max(...at.map((yt)=>yt.y + visualH(yt)));
                const ht = {
                    x: At - He,
                    y: Bt - mt - He,
                    w: Math.max(280, Ln - At + He * 2),
                    h: Math.max(180, Tt - Bt + mt + He * 2)
                };
                if (!(Math.abs(be.x - ht.x) <= 1 && Math.abs(be.y - ht.y) <= 1 && Math.abs(be.w - ht.w) <= 1 && Math.abs(be.h - ht.h) <= 1)) {
                    Object.assign(be, ht, {
                        updatedAt: Date.now()
                    });
                    c = true;
                }
            }
            const T = new Map(u.map((be)=>[
                    be.id,
                    {
                        x: be.x,
                        y: be.y
                    }
                ]));
            const E = new Set(u.map((be)=>be.id));
            const L = (be)=>e.get(be)?.groupId || be;
            const W = connections.map((be)=>({
                    from: L(be.from),
                    to: L(be.to)
                })).filter((be, at, He)=>be.from !== be.to && E.has(be.from) && E.has(be.to) && He.findIndex((mt)=>mt.from === be.from && mt.to === be.to) === at);
            for (const be of u){
                const at = be.params.protocolParams?.generatedFrom;
                const He = typeof at === "string" ? L(at) : "";
                if (He && He !== be.id && E.has(He) && !W.some((mt)=>mt.from === He && mt.to === be.id)) {
                    W.push({
                        from: He,
                        to: be.id
                    });
                }
            }
            const de = (be)=>{
                const at = Math.min(...be.map((Bt)=>Bt.x));
                const He = Math.min(...be.map((Bt)=>Bt.y));
                const mt = Math.max(...be.map((Bt)=>Bt.x + Bt.w));
                const At = Math.max(...be.map((Bt)=>Bt.y + visualH(Bt)));
                return {
                    left: at,
                    top: He,
                    right: mt,
                    bottom: At,
                    cx: (at + mt) / 2,
                    cy: (He + At) / 2,
                    width: mt - at,
                    height: At - He
                };
            };
            const se = (be, at)=>{
                const He = de(be);
                const mt = Math.min(...be.map((yt)=>at.get(yt.id).x));
                const At = Math.min(...be.map((yt)=>at.get(yt.id).y));
                const Bt = Math.max(...be.map((yt)=>at.get(yt.id).x + yt.w));
                const Ln = Math.max(...be.map((yt)=>at.get(yt.id).y + visualH(yt)));
                const Tt = He.cx - (mt + Bt) / 2;
                const ht = He.cy - (At + Ln) / 2;
                for (const yt of be){
                    const Ct = at.get(yt.id);
                    T.set(yt.id, {
                        x: Ct.x + Tt,
                        y: Ct.y + ht
                    });
                }
            };
            const we = (be)=>{
                if (be.length < 2) {
                    return;
                }
                const at = de(be);
                const He = Math.max(0.35, Math.min(4, at.width / Math.max(1, at.height)));
                const mt = Math.max(1, Math.min(be.length, Math.round(Math.sqrt(be.length * He))));
                const At = [
                    ...be
                ].sort((yt, Ct)=>yt.y - Ct.y || yt.x - Ct.x);
                const Bt = Math.ceil(At.length / mt);
                const Ln = Array.from({
                    length: mt
                }, (yt, Ct)=>Math.max(...At.filter(($, Ze)=>Ze % mt === Ct).map(($)=>$.w)));
                const Tt = Array.from({
                    length: Bt
                }, (yt, Ct)=>Math.max(...At.slice(Ct * mt, Ct * mt + mt).map(($)=>visualH($))));
                const ht = new Map;
                At.forEach((yt, Ct)=>{
                    const $ = Ct % mt;
                    const Ze = Math.floor(Ct / mt);
                    ht.set(yt.id, {
                        x: Ln.slice(0, $).reduce((acc, item)=>acc + item, 0) + $ * 72,
                        y: Tt.slice(0, Ze).reduce((acc, item)=>acc + item, 0) + Ze * 64
                    });
                });
                se(be, ht);
            };
            const ye = (be, at)=>{
                if (be.length < 2 || !at.length) {
                    return we(be);
                }
                const He = new Set(be.map((Lt)=>Lt.id));
                const mt = new Map(be.map((Lt)=>[
                        Lt.id,
                        at.filter((Ut)=>Ut.to === Lt.id && He.has(Ut.from)).length
                    ]));
                const At = new Map(be.map((Lt)=>[
                        Lt.id,
                        at.filter((Ut)=>Ut.from === Lt.id && He.has(Ut.to)).map((Ut)=>Ut.to)
                    ]));
                const Bt = new Map(be.map((Lt)=>[
                        Lt.id,
                        0
                    ]));
                const Ln = be.filter((Lt)=>!mt.get(Lt.id)).sort((Lt, Ut)=>Lt.x - Ut.x || Lt.y - Ut.y);
                const Tt = new Set;
                while(Ln.length){
                    const Lt = Ln.shift();
                    if (!Tt.has(Lt.id)) {
                        Tt.add(Lt.id);
                        for (const Ut of at.filter((sn)=>sn.from === Lt.id)){
                            Bt.set(Ut.to, Math.max(Bt.get(Ut.to) || 0, (Bt.get(Lt.id) || 0) + 1));
                            mt.set(Ut.to, Math.max(0, (mt.get(Ut.to) || 0) - 1));
                            if (!mt.get(Ut.to)) {
                                Ln.push(e.get(Ut.to));
                            }
                        }
                    }
                }
                if (Tt.size !== be.length) {
                    return we(be);
                }
                const ht = new Map;
                for (const Lt of be){
                    ht.set(Bt.get(Lt.id) || 0, [
                        ...ht.get(Bt.get(Lt.id) || 0) || [],
                        Lt
                    ]);
                }
                const yt = [
                    ...ht.entries()
                ].sort((Lt, Ut)=>Lt[0] - Ut[0]);
                const Ct = new Map(yt.map(([Lt, Ut])=>[
                        Lt,
                        Math.max(...Ut.map((sn)=>sn.w))
                    ]));
                const $ = new Map;
                let Ze = 0;
                for (const [Lt] of yt){
                    $.set(Lt, Ze);
                    Ze += (Ct.get(Lt) || 0) + 96;
                }
                const En = new Map;
                const xn = new Map;
                for (const [Lt, Ut] of [
                    ...yt
                ].reverse()){
                    const sn = [
                        ...Ut
                    ];
                    const vn = (Ti)=>{
                        const Li = (At.get(Ti.id) || []).map((Ei)=>xn.get(Ei)).filter((Ei)=>Ei !== undefined);
                        if (Li.length) {
                            return Li.reduce((acc, item)=>acc + item, 0) / Li.length;
                        }
                        return null;
                    };
                    sn.sort((Ti, Li)=>{
                        const Ei = vn(Ti);
                        const Wa = vn(Li);
                        if (Ei !== null || Wa !== null) {
                            return (Ei ?? Number.MAX_SAFE_INTEGER) - (Wa ?? Number.MAX_SAFE_INTEGER) || Ti.y - Li.y;
                        }
                        return Ti.y - Li.y || Ti.x - Li.x;
                    });
                    let ao = 0;
                    for (const Ti of sn){
                        const Li = visualH(Ti);
                        const Ei = vn(Ti);
                        const Wa = Math.max(ao, Ei === null ? ao : Ei - Li / 2);
                        En.set(Ti.id, {
                            x: $.get(Lt) || 0,
                            y: Wa
                        });
                        xn.set(Ti.id, Wa + Li / 2);
                        ao = Wa + Li + 64;
                    }
                }
                se(be, En);
            };
            const Ne = (be, at)=>{
                if (be.length < 2) {
                    return;
                }
                const He = de(at);
                const mt = be.map((vn)=>{
                    const ao = Math.min(...vn.map((Os)=>T.get(Os.id).x));
                    const Ti = Math.min(...vn.map((Os)=>T.get(Os.id).y));
                    const Li = Math.max(...vn.map((Os)=>T.get(Os.id).x + Os.w));
                    const Ei = Math.max(...vn.map((Os)=>T.get(Os.id).y + visualH(Os)));
                    const Wa = de(vn);
                    return {
                        items: vn,
                        left: ao,
                        top: Ti,
                        width: Li - ao,
                        height: Ei - Ti,
                        sourceTop: Wa.top,
                        sourceLeft: Wa.left
                    };
                }).sort((vn, ao)=>vn.sourceTop - ao.sourceTop || vn.sourceLeft - ao.sourceLeft);
                const At = 180;
                const Bt = 150;
                const Ln = Math.max(0.65, Math.min(2.4, He.width / Math.max(1, He.height)));
                const Tt = mt.reduce((acc, item)=>acc + (item.width + At) * (item.height + Bt), 0);
                const ht = Math.max(...mt.map((vn)=>vn.width), Math.sqrt(Tt * Ln));
                let yt = 0;
                let Ct = 0;
                let $ = 0;
                for (const vn of mt){
                    if (yt > 0 && yt + vn.width > ht) {
                        yt = 0;
                        Ct += $ + Bt;
                        $ = 0;
                    }
                    const ao = yt - vn.left;
                    const Ti = Ct - vn.top;
                    for (const Li of vn.items){
                        const Ei = T.get(Li.id);
                        Ei.x += ao;
                        Ei.y += Ti;
                    }
                    yt += vn.width + At;
                    $ = Math.max($, vn.height);
                }
                const Ze = Math.min(...at.map((vn)=>T.get(vn.id).x));
                const En = Math.min(...at.map((vn)=>T.get(vn.id).y));
                const xn = Math.max(...at.map((vn)=>T.get(vn.id).x + vn.w));
                const Lt = Math.max(...at.map((vn)=>T.get(vn.id).y + visualH(vn)));
                const Ut = He.cx - (Ze + xn) / 2;
                const sn = He.cy - (En + Lt) / 2;
                for (const vn of at){
                    const ao = T.get(vn.id);
                    ao.x += Ut;
                    ao.y += sn;
                }
            };
            const ce = (be)=>{
                if (be.length < 2) {
                    return;
                }
                const at = de(be);
                const He = 72;
                const mt = 64;
                const At = [
                    ...be
                ].sort((Ze, En)=>{
                    const xn = T.get(Ze.id);
                    const Lt = T.get(En.id);
                    return xn.y - Lt.y || xn.x - Lt.x;
                });
                const Bt = [];
                for (const Ze of At){
                    const En = T.get(Ze.id);
                    let xn = En.y;
                    while(true){
                        let Lt = xn;
                        for (const Ut of Bt){
                            const sn = T.get(Ut.id);
                            const vn = En.x < sn.x + Ut.w + He && En.x + Ze.w + He > sn.x;
                            const ao = xn < sn.y + visualH(Ut) + mt && xn + visualH(Ze) + mt > sn.y;
                            if (vn && ao) {
                                Lt = Math.max(Lt, sn.y + visualH(Ut) + mt);
                            }
                        }
                        if (Lt === xn) {
                            break;
                        }
                        xn = Lt;
                    }
                    En.y = xn;
                    Bt.push(Ze);
                }
                const Ln = Math.min(...be.map((Ze)=>T.get(Ze.id).x));
                const Tt = Math.min(...be.map((Ze)=>T.get(Ze.id).y));
                const ht = Math.max(...be.map((Ze)=>T.get(Ze.id).x + Ze.w));
                const yt = Math.max(...be.map((Ze)=>T.get(Ze.id).y + visualH(Ze)));
                const Ct = at.cx - (Ln + ht) / 2;
                const $ = at.cy - (Tt + yt) / 2;
                for (const Ze of be){
                    const En = T.get(Ze.id);
                    En.x += Ct;
                    En.y += $;
                }
            };
            const O = 320;
            const le = 460;
            const fe = (be, at)=>{
                const He = Math.max(0, be.x - (at.x + at.w), at.x - (be.x + be.w));
                const mt = Math.max(0, be.y - (at.y + visualH(at)), at.y - (be.y + visualH(be)));
                return He <= O && mt <= O && Math.hypot(He, mt) <= le;
            };
            const Re = !!o && o.size > 1;
            const _e = Re ? [
                u
            ] : [];
            if (!Re) {
                const be = new Set;
                for (const at of u){
                    if (be.has(at.id)) {
                        continue;
                    }
                    const He = [];
                    const mt = [
                        at
                    ];
                    for(be.add(at.id); mt.length;){
                        const At = mt.shift();
                        He.push(At);
                        for (const Bt of u){
                            if (!(be.has(Bt.id) || !fe(At, Bt))) {
                                be.add(Bt.id);
                                mt.push(Bt);
                            }
                        }
                    }
                    _e.push(He);
                }
            }
            /*
             * ★ 排布策略分派：非 directed 时直接用纯函数算坐标并就地写入，
             *   **跳过**下面的分层解算（那段是标的 Qh 的原算法，一字未改）。
             *   directed 时 placed 为 null → 走原算法 → 行为与以前完全一致。
             */
            const placed = arrangeByStrategy(u, options?.strategy ?? "directed", options ?? {});
            if (placed) {
                for (const be of u) {
                    const p = placed.get(be.id);
                    if (p) {
                        be.x = p.x;
                        be.y = p.y;
                    }
                }
            } else {
            for (const be of _e){
                if (be.length < 2) {
                    continue;
                }
                const at = new Set(be.map((Ln)=>Ln.id));
                const He = W.filter((Ln)=>at.has(Ln.from) && at.has(Ln.to));
                const mt = [];
                if (!He.length) {
                    we(be);
                    mt.push(be);
                    ce(be);
                    continue;
                }
                const At = new Map(be.map((Ln)=>[
                        Ln.id,
                        new Set
                    ]));
                for (const Ln of He){
                    At.get(Ln.from)?.add(Ln.to);
                    At.get(Ln.to)?.add(Ln.from);
                }
                const Bt = new Set;
                for (const Ln of be){
                    if (Bt.has(Ln.id)) {
                        continue;
                    }
                    const Tt = [
                        Ln.id
                    ];
                    const ht = [];
                    for(Bt.add(Ln.id); Tt.length;){
                        const Ct = Tt.shift();
                        ht.push(e.get(Ct));
                        for (const $ of At.get(Ct) || []){
                            if (!Bt.has($)) {
                                Bt.add($);
                                Tt.push($);
                            }
                        }
                    }
                    const yt = new Set(ht.map((Ct)=>Ct.id));
                    ye(ht, He.filter((Ct)=>yt.has(Ct.from) && yt.has(Ct.to)));
                    mt.push(ht);
                }
                Ne(mt, be);
                ce(be);
            }
            ce(u);
            }
            const Ee = u.some((be)=>{
                const at = T.get(be.id);
                return Math.abs(at.x - be.x) > 2 || Math.abs(at.y - be.y) > 2;
            });
            if (Ee || c) {
                for (const be of u){
                    const at = T.get(be.id);
                    updates.push({ id: be.id, x: Math.round(at.x), y: Math.round(at.y) });
                }
            }
            const l = o ? `选中的 ${u.length} 个节点或分组` : `画布中的 ${u.length} 个节点或分组`;
            return { ok: true, message: Ee || c ? `已整理${l}：按实际节点尺寸消除重叠，并保留原区域中心和连接走势。` : `${l}间距已经整齐，无需移动。`, updates };
        }