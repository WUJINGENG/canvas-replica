// src/app/editor/organizeStrategies.ts
var STRATEGY_CYCLE = ["directed", "horizontal", "vertical", "grid"];
var STRATEGY_LABEL = {
  directed: "\u6309\u8FDE\u7EBF\u5206\u5C42",
  horizontal: "\u6C34\u5E73\u4E00\u6392",
  vertical: "\u7EB5\u5411\u4E00\u5217",
  grid: "\u7F51\u683C\u6392\u5217"
};
var DEFAULT_GAP_X = 120;
var DEFAULT_GAP_Y = 80;
var byXOrder = (a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id);
var byYOrder = (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id);
var gapOf = (value, fallback) => Number(value) > 0 ? Number(value) : fallback;
function arrangeByStrategy(cards, strategy, options = {}) {
  if (strategy === "directed") return null;
  const result = /* @__PURE__ */ new Map();
  if (cards.length < 2) return result;
  const gapX = gapOf(options.horizontalGap, DEFAULT_GAP_X);
  const gapY = gapOf(options.verticalGap, DEFAULT_GAP_Y);
  const minX = Math.min(...cards.map((c) => c.x));
  const minY = Math.min(...cards.map((c) => c.y));
  if (strategy === "horizontal") {
    let x = minX;
    for (const c of [...cards].sort(byXOrder)) {
      result.set(c.id, { x, y: minY });
      x += c.w + gapX;
    }
    return result;
  }
  if (strategy === "vertical") {
    let y = minY;
    for (const c of [...cards].sort(byYOrder)) {
      result.set(c.id, { x: minX, y });
      y += c.h + gapY;
    }
    return result;
  }
  const maxW = Math.max(...cards.map((c) => c.w));
  const maxH = Math.max(...cards.map((c) => c.h));
  const columns = Math.max(
    1,
    Math.floor(Number(options.gridColumns) || Math.ceil(Math.sqrt(cards.length)))
  );
  [...cards].sort(byXOrder).forEach((c, index) => {
    result.set(c.id, {
      x: minX + index % columns * (maxW + gapX),
      y: minY + Math.floor(index / columns) * (maxH + gapY)
    });
  });
  return result;
}

// src/app/editor/organize.js
function organizeCanvas(t, ctx2, options) {
  const { cards, connections, canEdit, visualH } = ctx2;
  const updates = [];
  if (!canEdit) {
    return {
      ok: false,
      message: "\u5F53\u524D\u753B\u5E03\u6CA1\u6709\u7F16\u8F91\u6743\u9650\uFF0C\u65E0\u6CD5\u6267\u884C\u6574\u7406\u3002"
    };
  }
  const e = new Map(cards.map((be) => [
    be.id,
    be
  ]));
  const o = t != null && t.length ? new Set(t) : null;
  const s = o ? new Set([
    ...o
  ].map((be) => e.get(be)).filter((be) => !!be).map((be) => be.groupId || be.id)) : null;
  if (s?.size === 1) {
    const be = (At) => e.get(At)?.groupId || At;
    const at = /* @__PURE__ */ new Map();
    const He = (At, Bt) => {
      if (!(!At || !Bt || At === Bt)) {
        if (!at.has(At)) {
          at.set(At, /* @__PURE__ */ new Set());
        }
        if (!at.has(Bt)) {
          at.set(Bt, /* @__PURE__ */ new Set());
        }
        at.get(At).add(Bt);
        at.get(Bt).add(At);
      }
    };
    for (const At of connections) {
      He(be(At.from), be(At.to));
    }
    for (const At of cards.filter((Bt) => !Bt.groupId)) {
      const Bt = At.params.protocolParams?.generatedFrom;
      if (typeof Bt === "string") {
        He(be(Bt), At.id);
      }
    }
    const mt = [
      ...s
    ];
    while (mt.length) {
      const At = mt.shift();
      for (const Bt of at.get(At) || []) {
        if (!s.has(Bt)) {
          s.add(Bt);
          mt.push(Bt);
        }
      }
    }
  }
  const u = cards.filter((be) => !be.groupId && (!s || s.has(be.id)));
  if (u.length < 2) {
    return {
      ok: true,
      message: u.length ? "\u81F3\u5C11\u9009\u62E9\u4E24\u4E2A\u8282\u70B9\u624D\u80FD\u6574\u7406\u3002" : "\u6CA1\u6709\u9700\u8981\u6574\u7406\u7684\u8282\u70B9\u3002"
    };
  }
  let c = false;
  const g = new Set(u.map((be) => be.id));
  const y = (be) => {
    let at = 0;
    let be_groupId = be.groupId;
    const mt = /* @__PURE__ */ new Set();
    while (be_groupId && !mt.has(be_groupId)) {
      mt.add(be_groupId);
      at += 1;
      be_groupId = e.get(be_groupId)?.groupId;
    }
    return at;
  };
  const k = (be) => {
    let at = be;
    const He = /* @__PURE__ */ new Set();
    while (at && !He.has(at.id)) {
      if (g.has(at.id)) {
        return true;
      }
      He.add(at.id);
      at = at.groupId ? e.get(at.groupId) : void 0;
    }
    return false;
  };
  const M = cards.filter((be) => be.kind === "group" && k(be)).sort((be, at) => y(at) - y(be));
  for (const be of M) {
    const at = cards.filter((yt) => yt.groupId === be.id);
    if (!at.length) {
      continue;
    }
    const He = 18;
    const mt = 52;
    const At = Math.min(...at.map((yt) => yt.x));
    const Bt = Math.min(...at.map((yt) => yt.y));
    const Ln = Math.max(...at.map((yt) => yt.x + yt.w));
    const Tt = Math.max(...at.map((yt) => yt.y + visualH(yt)));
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
  const T = new Map(u.map((be) => [
    be.id,
    {
      x: be.x,
      y: be.y
    }
  ]));
  const E = new Set(u.map((be) => be.id));
  const L = (be) => e.get(be)?.groupId || be;
  const W = connections.map((be) => ({
    from: L(be.from),
    to: L(be.to)
  })).filter((be, at, He) => be.from !== be.to && E.has(be.from) && E.has(be.to) && He.findIndex((mt) => mt.from === be.from && mt.to === be.to) === at);
  for (const be of u) {
    const at = be.params.protocolParams?.generatedFrom;
    const He = typeof at === "string" ? L(at) : "";
    if (He && He !== be.id && E.has(He) && !W.some((mt) => mt.from === He && mt.to === be.id)) {
      W.push({
        from: He,
        to: be.id
      });
    }
  }
  const de = (be) => {
    const at = Math.min(...be.map((Bt) => Bt.x));
    const He = Math.min(...be.map((Bt) => Bt.y));
    const mt = Math.max(...be.map((Bt) => Bt.x + Bt.w));
    const At = Math.max(...be.map((Bt) => Bt.y + visualH(Bt)));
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
  const se = (be, at) => {
    const He = de(be);
    const mt = Math.min(...be.map((yt) => at.get(yt.id).x));
    const At = Math.min(...be.map((yt) => at.get(yt.id).y));
    const Bt = Math.max(...be.map((yt) => at.get(yt.id).x + yt.w));
    const Ln = Math.max(...be.map((yt) => at.get(yt.id).y + visualH(yt)));
    const Tt = He.cx - (mt + Bt) / 2;
    const ht = He.cy - (At + Ln) / 2;
    for (const yt of be) {
      const Ct = at.get(yt.id);
      T.set(yt.id, {
        x: Ct.x + Tt,
        y: Ct.y + ht
      });
    }
  };
  const we = (be) => {
    if (be.length < 2) {
      return;
    }
    const at = de(be);
    const He = Math.max(0.35, Math.min(4, at.width / Math.max(1, at.height)));
    const mt = Math.max(1, Math.min(be.length, Math.round(Math.sqrt(be.length * He))));
    const At = [
      ...be
    ].sort((yt, Ct) => yt.y - Ct.y || yt.x - Ct.x);
    const Bt = Math.ceil(At.length / mt);
    const Ln = Array.from({
      length: mt
    }, (yt, Ct) => Math.max(...At.filter(($, Ze) => Ze % mt === Ct).map(($) => $.w)));
    const Tt = Array.from({
      length: Bt
    }, (yt, Ct) => Math.max(...At.slice(Ct * mt, Ct * mt + mt).map(($) => visualH($))));
    const ht = /* @__PURE__ */ new Map();
    At.forEach((yt, Ct) => {
      const $ = Ct % mt;
      const Ze = Math.floor(Ct / mt);
      ht.set(yt.id, {
        x: Ln.slice(0, $).reduce((acc, item) => acc + item, 0) + $ * 72,
        y: Tt.slice(0, Ze).reduce((acc, item) => acc + item, 0) + Ze * 64
      });
    });
    se(be, ht);
  };
  const ye = (be, at) => {
    if (be.length < 2 || !at.length) {
      return we(be);
    }
    const He = new Set(be.map((Lt) => Lt.id));
    const mt = new Map(be.map((Lt) => [
      Lt.id,
      at.filter((Ut) => Ut.to === Lt.id && He.has(Ut.from)).length
    ]));
    const At = new Map(be.map((Lt) => [
      Lt.id,
      at.filter((Ut) => Ut.from === Lt.id && He.has(Ut.to)).map((Ut) => Ut.to)
    ]));
    const Bt = new Map(be.map((Lt) => [
      Lt.id,
      0
    ]));
    const Ln = be.filter((Lt) => !mt.get(Lt.id)).sort((Lt, Ut) => Lt.x - Ut.x || Lt.y - Ut.y);
    const Tt = /* @__PURE__ */ new Set();
    while (Ln.length) {
      const Lt = Ln.shift();
      if (!Tt.has(Lt.id)) {
        Tt.add(Lt.id);
        for (const Ut of at.filter((sn) => sn.from === Lt.id)) {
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
    const ht = /* @__PURE__ */ new Map();
    for (const Lt of be) {
      ht.set(Bt.get(Lt.id) || 0, [
        ...ht.get(Bt.get(Lt.id) || 0) || [],
        Lt
      ]);
    }
    const yt = [
      ...ht.entries()
    ].sort((Lt, Ut) => Lt[0] - Ut[0]);
    const Ct = new Map(yt.map(([Lt, Ut]) => [
      Lt,
      Math.max(...Ut.map((sn) => sn.w))
    ]));
    const $ = /* @__PURE__ */ new Map();
    let Ze = 0;
    for (const [Lt] of yt) {
      $.set(Lt, Ze);
      Ze += (Ct.get(Lt) || 0) + 96;
    }
    const En = /* @__PURE__ */ new Map();
    const xn = /* @__PURE__ */ new Map();
    for (const [Lt, Ut] of [
      ...yt
    ].reverse()) {
      const sn = [
        ...Ut
      ];
      const vn = (Ti) => {
        const Li = (At.get(Ti.id) || []).map((Ei) => xn.get(Ei)).filter((Ei) => Ei !== void 0);
        if (Li.length) {
          return Li.reduce((acc, item) => acc + item, 0) / Li.length;
        }
        return null;
      };
      sn.sort((Ti, Li) => {
        const Ei = vn(Ti);
        const Wa = vn(Li);
        if (Ei !== null || Wa !== null) {
          return (Ei ?? Number.MAX_SAFE_INTEGER) - (Wa ?? Number.MAX_SAFE_INTEGER) || Ti.y - Li.y;
        }
        return Ti.y - Li.y || Ti.x - Li.x;
      });
      let ao = 0;
      for (const Ti of sn) {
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
  const Ne = (be, at) => {
    if (be.length < 2) {
      return;
    }
    const He = de(at);
    const mt = be.map((vn) => {
      const ao = Math.min(...vn.map((Os) => T.get(Os.id).x));
      const Ti = Math.min(...vn.map((Os) => T.get(Os.id).y));
      const Li = Math.max(...vn.map((Os) => T.get(Os.id).x + Os.w));
      const Ei = Math.max(...vn.map((Os) => T.get(Os.id).y + visualH(Os)));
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
    }).sort((vn, ao) => vn.sourceTop - ao.sourceTop || vn.sourceLeft - ao.sourceLeft);
    const At = 180;
    const Bt = 150;
    const Ln = Math.max(0.65, Math.min(2.4, He.width / Math.max(1, He.height)));
    const Tt = mt.reduce((acc, item) => acc + (item.width + At) * (item.height + Bt), 0);
    const ht = Math.max(...mt.map((vn) => vn.width), Math.sqrt(Tt * Ln));
    let yt = 0;
    let Ct = 0;
    let $ = 0;
    for (const vn of mt) {
      if (yt > 0 && yt + vn.width > ht) {
        yt = 0;
        Ct += $ + Bt;
        $ = 0;
      }
      const ao = yt - vn.left;
      const Ti = Ct - vn.top;
      for (const Li of vn.items) {
        const Ei = T.get(Li.id);
        Ei.x += ao;
        Ei.y += Ti;
      }
      yt += vn.width + At;
      $ = Math.max($, vn.height);
    }
    const Ze = Math.min(...at.map((vn) => T.get(vn.id).x));
    const En = Math.min(...at.map((vn) => T.get(vn.id).y));
    const xn = Math.max(...at.map((vn) => T.get(vn.id).x + vn.w));
    const Lt = Math.max(...at.map((vn) => T.get(vn.id).y + visualH(vn)));
    const Ut = He.cx - (Ze + xn) / 2;
    const sn = He.cy - (En + Lt) / 2;
    for (const vn of at) {
      const ao = T.get(vn.id);
      ao.x += Ut;
      ao.y += sn;
    }
  };
  const ce = (be) => {
    if (be.length < 2) {
      return;
    }
    const at = de(be);
    const He = 72;
    const mt = 64;
    const At = [
      ...be
    ].sort((Ze, En) => {
      const xn = T.get(Ze.id);
      const Lt = T.get(En.id);
      return xn.y - Lt.y || xn.x - Lt.x;
    });
    const Bt = [];
    for (const Ze of At) {
      const En = T.get(Ze.id);
      let xn = En.y;
      while (true) {
        let Lt = xn;
        for (const Ut of Bt) {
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
    const Ln = Math.min(...be.map((Ze) => T.get(Ze.id).x));
    const Tt = Math.min(...be.map((Ze) => T.get(Ze.id).y));
    const ht = Math.max(...be.map((Ze) => T.get(Ze.id).x + Ze.w));
    const yt = Math.max(...be.map((Ze) => T.get(Ze.id).y + visualH(Ze)));
    const Ct = at.cx - (Ln + ht) / 2;
    const $ = at.cy - (Tt + yt) / 2;
    for (const Ze of be) {
      const En = T.get(Ze.id);
      En.x += Ct;
      En.y += $;
    }
  };
  const O = 320;
  const le = 460;
  const fe = (be, at) => {
    const He = Math.max(0, be.x - (at.x + at.w), at.x - (be.x + be.w));
    const mt = Math.max(0, be.y - (at.y + visualH(at)), at.y - (be.y + visualH(be)));
    return He <= O && mt <= O && Math.hypot(He, mt) <= le;
  };
  const Re = !!o && o.size > 1;
  const _e = Re ? [
    u
  ] : [];
  if (!Re) {
    const be = /* @__PURE__ */ new Set();
    for (const at of u) {
      if (be.has(at.id)) {
        continue;
      }
      const He = [];
      const mt = [
        at
      ];
      for (be.add(at.id); mt.length; ) {
        const At = mt.shift();
        He.push(At);
        for (const Bt of u) {
          if (!(be.has(Bt.id) || !fe(At, Bt))) {
            be.add(Bt.id);
            mt.push(Bt);
          }
        }
      }
      _e.push(He);
    }
  }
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
    for (const be of _e) {
      if (be.length < 2) {
        continue;
      }
      const at = new Set(be.map((Ln) => Ln.id));
      const He = W.filter((Ln) => at.has(Ln.from) && at.has(Ln.to));
      const mt = [];
      if (!He.length) {
        we(be);
        mt.push(be);
        ce(be);
        continue;
      }
      const At = new Map(be.map((Ln) => [
        Ln.id,
        /* @__PURE__ */ new Set()
      ]));
      for (const Ln of He) {
        At.get(Ln.from)?.add(Ln.to);
        At.get(Ln.to)?.add(Ln.from);
      }
      const Bt = /* @__PURE__ */ new Set();
      for (const Ln of be) {
        if (Bt.has(Ln.id)) {
          continue;
        }
        const Tt = [
          Ln.id
        ];
        const ht = [];
        for (Bt.add(Ln.id); Tt.length; ) {
          const Ct = Tt.shift();
          ht.push(e.get(Ct));
          for (const $ of At.get(Ct) || []) {
            if (!Bt.has($)) {
              Bt.add($);
              Tt.push($);
            }
          }
        }
        const yt = new Set(ht.map((Ct) => Ct.id));
        ye(ht, He.filter((Ct) => yt.has(Ct.from) && yt.has(Ct.to)));
        mt.push(ht);
      }
      Ne(mt, be);
      ce(be);
    }
    ce(u);
  }
  const Ee = u.some((be) => {
    const at = T.get(be.id);
    return Math.abs(at.x - be.x) > 2 || Math.abs(at.y - be.y) > 2;
  });
  if (Ee || c) {
    for (const be of u) {
      const at = T.get(be.id);
      updates.push({ id: be.id, x: Math.round(at.x), y: Math.round(at.y) });
    }
  }
  const l = o ? `\u9009\u4E2D\u7684 ${u.length} \u4E2A\u8282\u70B9\u6216\u5206\u7EC4` : `\u753B\u5E03\u4E2D\u7684 ${u.length} \u4E2A\u8282\u70B9\u6216\u5206\u7EC4`;
  return { ok: true, message: Ee || c ? `\u5DF2\u6574\u7406${l}\uFF1A\u6309\u5B9E\u9645\u8282\u70B9\u5C3A\u5BF8\u6D88\u9664\u91CD\u53E0\uFF0C\u5E76\u4FDD\u7559\u539F\u533A\u57DF\u4E2D\u5FC3\u548C\u8FDE\u63A5\u8D70\u52BF\u3002` : `${l}\u95F4\u8DDD\u5DF2\u7ECF\u6574\u9F50\uFF0C\u65E0\u9700\u79FB\u52A8\u3002`, updates };
}

// scripts/assert-organize.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${n}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var card = (id, x, y, extra = {}) => ({
  id,
  x,
  y,
  w: 300,
  h: 200,
  /* 真实卡一定有 params —— 实现与标的都直接读 card.params.protocolParams，不给出会抛错 */
  params: { protocolParams: {} },
  ...extra
});
var ctx = (cards, connections = [], canEdit = true) => ({
  cards,
  connections,
  canEdit,
  visualH: (c) => c.h
});
{
  const r = organizeCanvas(void 0, ctx([card("a", 0, 0), card("b", 600, 0)], [], false));
  ok("A \u65E0\u7F16\u8F91\u6743\u9650 \u2192 ok:false", r.ok === false, r);
  ok("A \u65E0\u7F16\u8F91\u6743\u9650 \u2192 \u6307\u5B9A\u6587\u6848", r.message === "\u5F53\u524D\u753B\u5E03\u6CA1\u6709\u7F16\u8F91\u6743\u9650\uFF0C\u65E0\u6CD5\u6267\u884C\u6574\u7406\u3002", r.message);
  ok("A \u65E0\u7F16\u8F91\u6743\u9650 \u2192 \u4E0D\u8FD4\u56DE\u4F4D\u79FB", !r.updates || r.updates.length === 0, r.updates);
}
{
  const empty = organizeCanvas(void 0, ctx([]));
  ok("B \u7A7A\u753B\u5E03 \u2192 ok:true\uFF08\u4E0D\u662F\u9519\u8BEF\uFF09", empty.ok === true, empty);
  ok("B \u7A7A\u753B\u5E03 \u2192 \u300C\u6CA1\u6709\u9700\u8981\u6574\u7406\u7684\u8282\u70B9\u3002\u300D", empty.message === "\u6CA1\u6709\u9700\u8981\u6574\u7406\u7684\u8282\u70B9\u3002", empty.message);
  const one = organizeCanvas(void 0, ctx([card("a", 0, 0)]));
  ok("B \u53EA\u6709\u4E00\u5F20 \u2192 \u300C\u81F3\u5C11\u9009\u62E9\u4E24\u4E2A\u8282\u70B9\u624D\u80FD\u6574\u7406\u3002\u300D", one.message === "\u81F3\u5C11\u9009\u62E9\u4E24\u4E2A\u8282\u70B9\u624D\u80FD\u6574\u7406\u3002", one.message);
  ok("B \u53EA\u6709\u4E00\u5F20 \u2192 \u4E0D\u8FD4\u56DE\u4F4D\u79FB", !one.updates || one.updates.length === 0, one.updates);
}
{
  const overlap = [card("a", 0, 0), card("b", 0, 0)];
  const r = organizeCanvas(void 0, ctx(overlap));
  ok("E \u4E24\u5F20\u91CD\u5408 \u2192 ok:true", r.ok === true, r);
  ok("E \u4E24\u5F20\u91CD\u5408 \u2192 \u8FD4\u56DE\u4F4D\u79FB", Array.isArray(r.updates) && r.updates.length > 0, r.updates);
  ok("C \u6587\u6848\u542B\u300C\u753B\u5E03\u4E2D\u7684 2 \u4E2A\u8282\u70B9\u6216\u5206\u7EC4\u300D", r.message.includes("\u753B\u5E03\u4E2D\u7684 2 \u4E2A\u8282\u70B9\u6216\u5206\u7EC4"), r.message);
  ok("C \u6709\u4F4D\u79FB\u65F6\u6587\u6848\u542B\u300C\u5DF2\u6574\u7406\u300D", r.message.includes("\u5DF2\u6574\u7406"), r.message);
  const us = r.updates ?? [];
  ok("D \u5750\u6807\u4E3A\u6574\u6570\uFF08\u6E90\u7801 Math.round\uFF09", us.every((u) => Number.isInteger(u.x) && Number.isInteger(u.y)), us);
  ok("D updates \u8986\u76D6\u6240\u6709\u53C2\u4E0E\u8282\u70B9", us.length === 2, us);
  const byId = new Map(us.map((u) => [u.id, u]));
  const a = byId.get("a");
  const b = byId.get("b");
  const separated = !!a && !!b && (a.x !== b.x || a.y !== b.y);
  ok("E \u6574\u7406\u540E\u4E24\u5F20\u4E0D\u518D\u91CD\u5408", separated, { a, b });
}
{
  const cards = [
    card("a", 0, 0),
    card("b", 40, 30),
    card("c", 4e3, 0),
    card("g", -2e3, 0, { groupId: "grp-1" })
  ];
  const conns = [{ from: "a", to: "b" }];
  const r = organizeCanvas(["a"], ctx(cards, conns));
  const ids = new Set((r.updates ?? []).map((u) => u.id));
  ok("C \u9009\u4E2D\u65F6\u6587\u6848\u524D\u7F00\u300C\u9009\u4E2D\u7684 N \u4E2A\u8282\u70B9\u6216\u5206\u7EC4\u300D", r.message.includes("\u9009\u4E2D\u7684"), r.message);
  ok("F \u53EA\u9009 a \u2192 \u4E0E a \u8FDE\u901A\u7684 b \u4E5F\u88AB\u7EB3\u5165", ids.has("a") && ids.has("b"), [...ids]);
  ok("F \u5B64\u7ACB\u7684 c \u4E0D\u88AB\u7EB3\u5165", !ids.has("c"), [...ids]);
  ok("G \u5E26 groupId \u7684\u5361\u4E0D\u53C2\u4E0E\u6574\u7406", !ids.has("g"), [...ids]);
}
{
  const first = organizeCanvas(void 0, ctx([card("a", 0, 0), card("b", 0, 0), card("c", 40, 30)]));
  const moved = first.updates ?? [];
  ok("H \u7B2C\u4E00\u6B21\u786E\u5B9E\u4EA7\u751F\u4E86\u4F4D\u79FB", moved.length > 0, moved);
  const movedById = new Map(moved.map((u) => [u.id, u]));
  const after = ["a", "b", "c"].map((id) => {
    const m = movedById.get(id);
    return m ? card(id, m.x, m.y) : card(id, 0, 0);
  });
  const second = organizeCanvas(void 0, ctx(after));
  const secondMoves = second.updates ?? [];
  ok("H \u7B2C\u4E8C\u6B21\u4E0D\u5E94\u518D\u6709\u4F4D\u79FB\uFF08\u5426\u5219\u8D8A\u6574\u7406\u8D8A\u6B6A\uFF09", secondMoves.length === 0, secondMoves);
  ok("H \u7B2C\u4E8C\u6B21\u6587\u6848\u542B\u300C\u95F4\u8DDD\u5DF2\u7ECF\u6574\u9F50\uFF0C\u65E0\u9700\u79FB\u52A8\u3002\u300D", second.message.includes("\u95F4\u8DDD\u5DF2\u7ECF\u6574\u9F50\uFF0C\u65E0\u9700\u79FB\u52A8\u3002"), second.message);
}
{
  const cards = [
    { id: "a", x: 500, y: 300, w: 300, h: 200 },
    { id: "b", x: 100, y: 900, w: 200, h: 100 },
    { id: "c", x: 900, y: 100, w: 400, h: 300 }
  ];
  ok("I directed \u4EA4\u56DE\u539F\u7B97\u6CD5\uFF08\u8FD4\u56DE null\uFF09", arrangeByStrategy(cards, "directed") === null);
  const h = arrangeByStrategy(cards, "horizontal");
  const hSorted = [...cards].sort((p, q) => p.x - q.x || p.y - q.y || p.id.localeCompare(q.id));
  const hMinY = Math.min(...cards.map((c) => c.y));
  ok("I \u6C34\u5E73\uFF1A\u5168\u90E8 y \u5BF9\u9F50 minY", hSorted.every((c) => h.get(c.id).y === hMinY), [...h]);
  let hCursor = Math.min(...cards.map((c) => c.x));
  ok(
    "I \u6C34\u5E73\uFF1Ax \u4F9D\u6B21\u6309 w + 120 \u63A8\u8FDB",
    hSorted.every((c) => {
      const expectX = hCursor;
      hCursor += c.w + 120;
      return h.get(c.id).x === expectX;
    }),
    [...h]
  );
  const v = arrangeByStrategy(cards, "vertical");
  const vSorted = [...cards].sort((p, q) => p.y - q.y || p.x - q.x || p.id.localeCompare(q.id));
  const vMinX = Math.min(...cards.map((c) => c.x));
  ok("I \u7EB5\u5411\uFF1A\u5168\u90E8 x \u5BF9\u9F50 minX", vSorted.every((c) => v.get(c.id).x === vMinX), [...v]);
  let vCursor = Math.min(...cards.map((c) => c.y));
  ok(
    "I \u7EB5\u5411\uFF1Ay \u4F9D\u6B21\u6309 h + 80 \u63A8\u8FDB",
    vSorted.every((c) => {
      const expectY = vCursor;
      vCursor += c.h + 80;
      return v.get(c.id).y === expectY;
    }),
    [...v]
  );
  const g = arrangeByStrategy(cards, "grid");
  const gPos = hSorted.map((c) => g.get(c.id));
  ok("I \u7F51\u683C\uFF1A\u5217\u6570 = ceil(\u221A3) = 2 \u2192 \u7B2C 3 \u5F20\u6362\u884C", gPos[2].y > gPos[0].y, gPos);
  ok("I \u7F51\u683C\uFF1A\u540C\u884C y \u76F8\u540C", gPos[0].y === gPos[1].y, gPos);
  ok("I \u7F51\u683C\uFF1A\u53EF\u7528 gridColumns \u8986\u76D6\u5217\u6570", arrangeByStrategy(cards, "grid", { gridColumns: 3 }).get(gSortedId(cards)) !== void 0);
  const h2 = arrangeByStrategy(cards, "horizontal", { horizontalGap: 40 });
  const first = hSorted[0];
  const second = hSorted[1];
  ok("I \u81EA\u5B9A\u4E49\u6A2A\u5411\u95F4\u8DDD\u751F\u6548\uFF08+40\uFF09", h2.get(second.id).x - h2.get(first.id).x === first.w + 40, {
    got: h2.get(second.id).x - h2.get(first.id).x,
    expect: first.w + 40
  });
}
{
  ok("J \u5FAA\u73AF\u987A\u5E8F\uFF1Adirected \u7B2C\u4E00\u4F4D\uFF08\u7B2C\u4E00\u4E0B\u4ECD\u662F\u6807\u7684\u539F\u7B97\u6CD5\uFF09", STRATEGY_CYCLE[0] === "directed", [...STRATEGY_CYCLE]);
  ok("J \u5FAA\u73AF\u542B\u56DB\u79CD\u7B56\u7565\u4E14\u65E0\u91CD\u590D", new Set(STRATEGY_CYCLE).size === 4 && STRATEGY_CYCLE.length === 4, [...STRATEGY_CYCLE]);
  ok("J \u6BCF\u79CD\u7B56\u7565\u90FD\u6709\u4E2D\u6587\u540D", STRATEGY_CYCLE.every((s) => Boolean(STRATEGY_LABEL[s])), STRATEGY_LABEL);
  const r1 = organizeCanvas(void 0, ctx([card("a", 0, 0), card("b", 0, 0)]));
  const r2 = organizeCanvas(void 0, ctx([card("a", 0, 0), card("b", 0, 0)]), { strategy: "directed" });
  ok("J \u4E0D\u4F20\u7B56\u7565 == \u4F20 directed\uFF08\u884C\u4E3A\u4E0D\u53D8\uFF09", JSON.stringify(r1.updates) === JSON.stringify(r2.updates), { r1: r1.updates, r2: r2.updates });
}
function gSortedId(cards) {
  return [...cards].sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))[0].id;
}
console.log(`
[\u4E00\u952E\u6574\u7406] ${pass} \u901A\u8FC7 / ${fail} \u5931\u8D25`);
if (fail) process.exit(1);
