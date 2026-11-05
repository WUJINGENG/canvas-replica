// src/canvas/evidence.ts
var WHEEL_DELTA_LINE_PX = 16;
var WHEEL_CLAMP = 180;
var WHEEL_EXP = 165e-5;
var WHEEL_EXP_FINE = 2e-3;
var WHEEL_FINE_THRESHOLD = 40;
var MIN_SCALE = 1e-3;
var SNAP_TOLERANCE_PX = 7;
var MAGNET_RADIUS = 96;
var MAGNET_BASE_SCALE = 0.58;
var MAGNET_SCALE_ADD = 0.52;
var MAGNET_SCALE_EXP = 0.65;
var MAGNET_MOVE_EXP = 0.72;
var MAGNET_MOVE_K = 0.46;
var MAGNET_CLAMP = 18;
var BEZIER_MIN_T = 40;
var LOD_ENTER = 0.24;
var LOD_EXIT = 0.32;
var LOD_MIN_CARDS = 80;
var FIXED_UI_PORT_BASE = 24;
var FIXED_UI_MENU_BASE = 8;
var FIXED_UI_SCALE_MAX = 1.8;
var FIXED_UI_MENU_MAX = 3;
var menuUiFactor = (scale) => Math.min(FIXED_UI_MENU_MAX, Math.max(1, 1 / Math.max(Number.MIN_VALUE, scale)));
var portUiFactor = (scale) => Math.min(FIXED_UI_SCALE_MAX, 1 / Math.max(Number.MIN_VALUE, scale));
var VISUAL_HEIGHT_JUNCTION = 42;
var TARGET_SIZES = {
  "builtin.image-asset": { width: 500, height: 500 },
  // :17
  "builtin.video-asset": { width: 600, height: 338 },
  // :23
  "builtin.audio-asset": { width: 500, height: 180 },
  // :29
  "builtin.file-asset": { width: 360, height: 180 },
  // :35
  "builtin.image-generator": { width: 300, height: 380 },
  // :41
  "builtin.midjourney-generator": { width: 360, height: 420 },
  // :49
  "builtin.video-generator": { width: 360, height: 380 },
  // :56
  "builtin.audio-generator": { width: 360, height: 380 },
  // :64
  "builtin.llm": { width: 360, height: 310 },
  // :71
  "builtin.table": { width: 520, height: 320 },
  // :80
  "builtin.image-compare": { width: 520, height: 340 },
  // :96
  "builtin.mosaic": { width: 380, height: 300 },
  // :102
  "builtin.color-restore": { width: 400, height: 440 },
  // :109
  "builtin.group": { width: 560, height: 380 },
  // :116
  "builtin.prompt": { width: 300, height: 180 },
  // :121
  "builtin.sticky": { width: 240, height: 220 },
  "builtin.junction": { width: 68, height: 42 }
};

// src/canvas/geometry.ts
function visualHeight(card2) {
  if (card2.kind === "junction") return VISUAL_HEIGHT_JUNCTION;
  if (card2.kind === "image-compare") return Math.max(360, card2.h);
  if (card2.visualHeightOverride != null) return card2.visualHeightOverride;
  if (card2.kind === "generator") return 470;
  return card2.h;
}
function bezierPath(x1, y1, x2, y2) {
  const t = Math.max(BEZIER_MIN_T, Math.abs(x2 - x1) / 2);
  return `M ${x1} ${y1} C ${x1 + t} ${y1}, ${x2 - t} ${y2}, ${x2} ${y2}`;
}
function worldToScreen(wx, wy, vp) {
  return { x: wx * vp.scale + vp.x, y: wy * vp.scale + vp.y };
}
function screenToWorld(sx, sy, vp) {
  const s = vp.scale;
  return { x: (sx - vp.x) / s, y: (sy - vp.y) / s };
}

// src/canvas/viewport.ts
function wheelZoomFactor(deltaY, deltaMode, viewportHeight) {
  const px = deltaMode === 1 ? deltaY * WHEEL_DELTA_LINE_PX : deltaMode === 2 ? deltaY * Math.max(1, viewportHeight) : deltaY;
  const fine = deltaMode === 0 && Math.abs(px) < WHEEL_FINE_THRESHOLD;
  const clamped = Math.max(-WHEEL_CLAMP, Math.min(WHEEL_CLAMP, px));
  return Math.exp(-clamped * (fine ? WHEEL_EXP_FINE : WHEEL_EXP));
}
function zoomAt(vp, screenX, screenY, factor) {
  const next = Math.max(MIN_SCALE, vp.scale * factor);
  if (!(next > 0) || next === vp.scale) return vp;
  return {
    x: screenX - (screenX - vp.x) / vp.scale * next,
    y: screenY - (screenY - vp.y) / vp.scale * next,
    scale: next
  };
}

// src/canvas/snapping.ts
function buildSnapAnchors(cards, movingIds) {
  const xs = [];
  const ys = [];
  for (const c of cards) {
    if (movingIds.has(c.id)) continue;
    const h = visualHeight(c);
    xs.push(c.x, c.x + c.w / 2, c.x + c.w);
    ys.push(c.y, c.y + h / 2, c.y + h);
  }
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  return { xs: dedupe(xs), ys: dedupe(ys) };
}
function dedupe(sorted) {
  const out = [];
  for (const v of sorted) if (!out.length || out[out.length - 1] !== v) out.push(v);
  return out;
}
function nearestAnchor(sorted, target) {
  if (!sorted.length) return null;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (sorted[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const candidates = [];
  if (lo < sorted.length) candidates.push(sorted[lo]);
  if (lo > 0) candidates.push(sorted[lo - 1]);
  let best = candidates[0];
  for (const c of candidates) if (Math.abs(c - target) < Math.abs(best - target)) best = c;
  return best;
}
function computeSnap(anchors, box, threshold) {
  const result = { dx: 0, dy: 0, guideX: null, guideY: null };
  const cx = (box.left + box.right) / 2;
  let bestX = null;
  for (const candidate of [box.left, cx, box.right]) {
    const anchor = nearestAnchor(anchors.xs, candidate);
    if (anchor == null) continue;
    const delta = anchor - candidate;
    const distance = Math.abs(delta);
    if (distance <= threshold && (!bestX || distance < bestX.distance))
      bestX = { delta, guide: anchor, distance };
  }
  if (bestX) {
    result.dx = bestX.delta;
    result.guideX = bestX.guide;
  }
  const cy = (box.top + box.bottom) / 2;
  let bestY = null;
  for (const candidate of [box.top, cy, box.bottom]) {
    const anchor = nearestAnchor(anchors.ys, candidate);
    if (anchor == null) continue;
    const delta = anchor - candidate;
    const distance = Math.abs(delta);
    if (distance <= threshold && (!bestY || distance < bestY.distance))
      bestY = { delta, guide: anchor, distance };
  }
  if (bestY) {
    result.dy = bestY.delta;
    result.guideY = bestY.guide;
  }
  return result;
}
function snapThresholdWorld(scale) {
  return SNAP_TOLERANCE_PX / Math.max(Number.MIN_VALUE, scale);
}

// src/canvas/lod.ts
function nextOverviewMode(currentlyOverview, cardCount, scale) {
  const threshold = currentlyOverview ? LOD_EXIT : LOD_ENTER;
  return cardCount >= LOD_MIN_CARDS && scale <= threshold;
}
function fixedUiVars(scale) {
  const n = portUiFactor(scale);
  const i = menuUiFactor(scale);
  return {
    "--canvas-fixed-ui-scale": String(n),
    "--canvas-fixed-ui-offset": `${FIXED_UI_PORT_BASE * n}px`,
    "--canvas-menu-ui-scale": String(i),
    "--canvas-menu-ui-offset": `${FIXED_UI_MENU_BASE * i}px`
  };
}

// src/canvas/magnet.ts
var MAGNET_IDLE = { scale: MAGNET_BASE_SCALE, dx: 0 };
function magnetFor(pointerX, distance, isNearest, candidate) {
  const active = isNearest && distance <= MAGNET_RADIUS;
  if (!active) return MAGNET_IDLE;
  const ue = Math.max(0, 1 - distance / MAGNET_RADIUS);
  const scale = MAGNET_BASE_SCALE + MAGNET_SCALE_ADD * Math.pow(ue, MAGNET_SCALE_EXP);
  const q = Math.pow(ue, MAGNET_MOVE_EXP) * MAGNET_MOVE_K;
  let dx = Math.max(-MAGNET_CLAMP, Math.min(MAGNET_CLAMP, (pointerX - candidate.baseX) * q));
  if (candidate.side === "in") {
    dx = Math.min(dx, candidate.nodeLeft - candidate.baseX);
  } else {
    dx = Math.max(dx, candidate.nodeRight - candidate.baseX);
  }
  return { scale, dx };
}

// src/canvas/ports.ts
var isArrayType = (t) => t.endsWith("[]");
var arrayBase = (t) => t.endsWith("[]") ? t.slice(0, -2) : t;
function canvasPortCompatibility(source, target) {
  if (source.type === target.type) return { ok: true, coercion: "none" };
  if (target.type === "artifact")
    return {
      ok: source.type !== "event",
      coercion: source.type === "event" ? null : "artifact",
      reason: source.type === "event" ? "\u4E8B\u4EF6\u7AEF\u53E3\u4E0D\u80FD\u4F5C\u4E3A\u6570\u636E\u5236\u54C1\u8FDE\u63A5" : void 0
    };
  if (target.type === "file" && (source.type.startsWith("media.") || source.type === "file"))
    return { ok: !isArrayType(source.type), coercion: "file" };
  if (target.type === "file[]" && (source.type.startsWith("media.") || source.type === "file" || source.type === "file[]"))
    return { ok: true, coercion: isArrayType(source.type) ? "file" : "wrap" };
  if (target.type === "json" && source.type === "table") return { ok: true, coercion: "none" };
  const sourceBase = arrayBase(source.type);
  const targetBase = arrayBase(target.type);
  if (sourceBase === targetBase) {
    if (!isArrayType(source.type) && isArrayType(target.type)) return { ok: true, coercion: "wrap" };
    if (isArrayType(source.type) && !isArrayType(target.type))
      return target.multiple ? { ok: true, coercion: "flatten" } : { ok: false, coercion: null, reason: "\u591A\u503C\u8F93\u51FA\u4E0D\u80FD\u8FDE\u63A5\u5230\u5355\u503C\u8F93\u5165" };
  }
  return { ok: false, coercion: null, reason: `${source.type} \u4E0D\u80FD\u8FDE\u63A5\u5230 ${target.type}` };
}

// src/canvas/registry.ts
var NODE_TYPE_RE = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/;
var PORT_ID_RE = /^[a-z][a-z0-9-]{0,63}$/;
function assertNodeType(type, owner) {
  if (!NODE_TYPE_RE.test(type)) throw new Error(`\u753B\u5E03\u8282\u70B9\u7C7B\u578B\u4E0D\u5408\u6CD5\uFF1A${type}`);
  if (owner.kind === "builtin" && !type.startsWith("builtin."))
    throw new Error(`\u5185\u7F6E\u8282\u70B9\u5FC5\u987B\u4F7F\u7528 builtin.* \u547D\u540D\u7A7A\u95F4\uFF1A${type}`);
  if (owner.kind === "plugin" && !type.startsWith(`${owner.pluginId}.`))
    throw new Error(`\u63D2\u4EF6\u8282\u70B9\u5FC5\u987B\u4F7F\u7528 ${owner.pluginId}.* \u547D\u540D\u7A7A\u95F4\uFF1A${type}`);
}
function assertDefinition(definition) {
  const t = definition.type;
  if (!Number.isSafeInteger(definition.version) || definition.version < 1)
    throw new Error(`${t} \u7684 version \u5FC5\u987B\u662F\u6B63\u6574\u6570`);
  if (!Number.isSafeInteger(definition.stateVersion) || definition.stateVersion < 1)
    throw new Error(`${t} \u7684 stateVersion \u5FC5\u987B\u662F\u6B63\u6574\u6570`);
  if (!definition.title.trim()) throw new Error(`${t} \u7F3A\u5C11\u6807\u9898`);
  if (!Number.isFinite(definition.defaultSize.width) || !Number.isFinite(definition.defaultSize.height))
    throw new Error(`${t} \u7684\u9ED8\u8BA4\u5C3A\u5BF8\u65E0\u6548`);
  for (const ports of [definition.inputs, definition.outputs]) {
    const ids = /* @__PURE__ */ new Set();
    for (const port of ports) {
      if (!PORT_ID_RE.test(port.id) || ids.has(port.id))
        throw new Error(`${t} \u5B58\u5728\u65E0\u6548\u6216\u91CD\u590D\u7AEF\u53E3\uFF1A${port.id}`);
      ids.add(port.id);
    }
  }
}
var CanvasNodeRegistry = class {
  constructor() {
    this.nodes = /* @__PURE__ */ new Map();
  }
  /** 登记一条定义；已被占用则 throw。 */
  register(definition, owner) {
    assertNodeType(definition.type, owner);
    assertDefinition(definition);
    if (this.nodes.has(definition.type))
      throw new Error(`\u753B\u5E03\u8282\u70B9\u7C7B\u578B\u5DF2\u88AB\u5360\u7528\uFF1A${definition.type}`);
    this.nodes.set(definition.type, { definition, owner });
    return definition;
  }
  /** 按类型取定义 */
  get(type) {
    return this.nodes.get(type)?.definition;
  }
  /** 按类型取归属者 */
  ownerOf(type) {
    return this.nodes.get(type)?.owner;
  }
  has(type) {
    return this.nodes.has(type);
  }
  /** 列表：先按分类、再按标题排序（标的 list() 同顺序） */
  list() {
    return [...this.nodes.values()].map((n) => n.definition).sort(
      (a, b) => (a.category || "").localeCompare(b.category || "") || a.title.localeCompare(b.title)
    );
  }
  get size() {
    return this.nodes.size;
  }
};
function createRegistry(definitions) {
  const registry = new CanvasNodeRegistry();
  for (const d of definitions) registry.register(d, { kind: "builtin" });
  return registry;
}

// src/canvas/definitions.ts
var textInput = { id: "prompt", title: "\u6587\u672C", type: "text", required: false, multiple: true };
var mediaInputs = [
  { id: "images", title: "\u56FE\u7247", type: "media.image[]", multiple: true },
  { id: "videos", title: "\u89C6\u9891", type: "media.video[]", multiple: true },
  { id: "audios", title: "\u97F3\u9891", type: "media.audio[]", multiple: true }
];
var generationInputs = [
  textInput,
  ...mediaInputs,
  { id: "table", title: "\u8868\u683C", type: "table" },
  { id: "artifacts", title: "\u901A\u7528\u8F93\u5165", type: "artifact", multiple: true }
];
var size = (type) => TARGET_SIZES[type] ?? { width: 340, height: 240 };
var NODE_DEFINITIONS = [
  {
    type: "builtin.image-asset",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247",
    category: "asset",
    defaultSize: size("builtin.image-asset"),
    inputs: [],
    outputs: [{ id: "image", title: "\u56FE\u7247", type: "media.image" }]
  },
  {
    type: "builtin.video-asset",
    version: 1,
    stateVersion: 1,
    title: "\u89C6\u9891",
    category: "asset",
    defaultSize: size("builtin.video-asset"),
    inputs: [],
    outputs: [{ id: "video", title: "\u89C6\u9891", type: "media.video" }]
  },
  {
    type: "builtin.audio-asset",
    version: 1,
    stateVersion: 1,
    title: "\u97F3\u9891",
    category: "asset",
    defaultSize: size("builtin.audio-asset"),
    inputs: [],
    outputs: [{ id: "audio", title: "\u97F3\u9891", type: "media.audio" }]
  },
  {
    type: "builtin.file-asset",
    version: 1,
    stateVersion: 1,
    title: "\u6587\u4EF6",
    category: "asset",
    defaultSize: size("builtin.file-asset"),
    inputs: [],
    outputs: [{ id: "file", title: "\u6587\u4EF6", type: "file" }]
  },
  {
    type: "builtin.image-generator",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247\u751F\u6210",
    category: "generation",
    defaultSize: size("builtin.image-generator"),
    inputs: generationInputs,
    outputs: [{ id: "images", title: "\u56FE\u7247\u7ED3\u679C", type: "media.image[]", multiple: true }]
  },
  {
    type: "builtin.midjourney-generator",
    version: 1,
    stateVersion: 1,
    title: "Midjourney",
    category: "generation",
    defaultSize: size("builtin.midjourney-generator"),
    inputs: [textInput, { id: "images", title: "\u53C2\u8003\u56FE\u7247 / \u906E\u7F69", type: "media.image[]", multiple: true }],
    outputs: [{ id: "images", title: "Midjourney \u56FE\u7247", type: "media.image[]", multiple: true }]
  },
  {
    type: "builtin.video-generator",
    version: 1,
    stateVersion: 1,
    title: "\u89C6\u9891\u751F\u6210",
    category: "generation",
    defaultSize: size("builtin.video-generator"),
    inputs: generationInputs,
    outputs: [{ id: "videos", title: "\u89C6\u9891\u7ED3\u679C", type: "media.video[]", multiple: true }]
  },
  {
    type: "builtin.audio-generator",
    version: 1,
    stateVersion: 1,
    title: "\u97F3\u9891\u751F\u6210",
    category: "generation",
    defaultSize: size("builtin.audio-generator"),
    inputs: generationInputs,
    outputs: [{ id: "audios", title: "\u97F3\u9891\u7ED3\u679C", type: "media.audio[]", multiple: true }]
  },
  {
    type: "builtin.llm",
    version: 1,
    stateVersion: 1,
    title: "Agent",
    category: "ai",
    defaultSize: size("builtin.llm"),
    inputs: generationInputs,
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }, { id: "table", title: "\u8868\u683C", type: "table" }]
  },
  {
    type: "builtin.table",
    version: 1,
    stateVersion: 1,
    title: "\u591A\u7EF4\u8868\u683C",
    category: "data",
    defaultSize: size("builtin.table"),
    // [:81-82] 输入组与输出组**各自命名**，rows 两侧同名不冲突（校验按组分别建 Set）
    inputs: [{ id: "rows", title: "\u8F93\u5165", type: "artifact", multiple: true }],
    outputs: [{ id: "table", title: "\u8868\u683C", type: "table" }, { id: "rows", title: "\u884C", type: "json", multiple: true }]
  },
  {
    type: "builtin.image-compare",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u50CF\u5BF9\u6BD4",
    category: "image",
    defaultSize: size("builtin.image-compare"),
    inputs: [{ id: "images", title: "\u56FE\u7247\u8F93\u5165", type: "media.image[]", multiple: true }],
    outputs: []
  },
  {
    type: "builtin.mosaic",
    version: 1,
    stateVersion: 1,
    title: "\u56FE\u7247\u62FC\u63A5",
    category: "image",
    defaultSize: size("builtin.mosaic"),
    inputs: [{ id: "images", title: "\u56FE\u7247", type: "media.image[]", multiple: true }, { id: "texts", title: "\u9010\u56FE\u6587\u5B57", type: "text", multiple: true }],
    outputs: [{ id: "image", title: "\u62FC\u63A5\u56FE\u7247", type: "media.image" }]
  },
  {
    type: "builtin.color-restore",
    version: 1,
    stateVersion: 1,
    title: "\u4FEE\u590D\u8272\u8C03",
    category: "image",
    defaultSize: size("builtin.color-restore"),
    inputs: [{ id: "images", title: "\u56FE\u7247 A / B", type: "media.image[]", multiple: true }],
    outputs: [{ id: "image", title: "\u4FEE\u590D\u7ED3\u679C", type: "media.image" }]
  },
  {
    type: "builtin.group",
    version: 1,
    stateVersion: 1,
    title: "\u5206\u7EC4",
    category: "layout",
    defaultSize: size("builtin.group"),
    inputs: [],
    outputs: []
  },
  {
    type: "builtin.prompt",
    version: 1,
    stateVersion: 1,
    title: "\u63D0\u793A\u8BCD",
    category: "text",
    defaultSize: size("builtin.prompt"),
    inputs: [{ id: "text", title: "\u6587\u672C\u8F93\u5165", type: "text" }],
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }]
  },
  {
    type: "builtin.sticky",
    version: 1,
    stateVersion: 1,
    title: "\u4FBF\u7B7E",
    category: "text",
    defaultSize: size("builtin.sticky"),
    inputs: [],
    outputs: [{ id: "text", title: "\u6587\u672C", type: "text" }]
  },
  {
    type: "builtin.junction",
    version: 1,
    stateVersion: 1,
    title: "\u8F6C\u63A5\u70B9",
    category: "flow",
    defaultSize: size("builtin.junction"),
    inputs: [{ id: "in", title: "\u8F93\u5165", type: "artifact", multiple: true }],
    outputs: [{ id: "out", title: "\u8F93\u51FA", type: "artifact", multiple: true }]
  }
];
var NODE_BY_TYPE = new Map(NODE_DEFINITIONS.map((d) => [d.type, d]));

// src/canvas/model.ts
function kindOf(type) {
  switch (type) {
    case "builtin.sticky":
      return "sticky";
    case "builtin.prompt":
      return "prompt";
    case "builtin.image-asset":
      return "image";
    case "builtin.video-asset":
    case "builtin.audio-asset":
    case "builtin.file-asset":
      return "asset";
    case "builtin.image-generator":
    case "builtin.midjourney-generator":
    case "builtin.video-generator":
    case "builtin.audio-generator":
      return "generator";
    case "builtin.llm":
      return "llm";
    case "builtin.table":
      return "table";
    case "builtin.image-compare":
      return "image-compare";
    case "builtin.mosaic":
      return "mosaic";
    case "builtin.junction":
      return "junction";
    case "builtin.group":
      return "group";
    default:
      return "asset";
  }
}
function createDemoCanvas() {
  const card2 = (id, type, title, x, y, w, h, text) => ({ id, type, kind: kindOf(type), title, x, y, w, h, text });
  const cards = [
    card2("c1", "builtin.sticky", "\u4FBF\u7B7E", 80, 80, 240, 220, "\u5148\u628A\u4EA4\u4E92\u5168\u90E8\u8DD1\u901A\uFF1A\n\u5E73\u79FB / \u7F29\u653E / \u62D6\u5361 / \u62C9\u7EBF"),
    card2("c2", "builtin.prompt", "\u63D0\u793A\u8BCD", 380, 80, 300, 180, "\u4E00\u53EA\u5728\u96E8\u4E2D\u5954\u8DD1\u7684\u67F4\u72AC\uFF0C\u7535\u5F71\u611F\u6253\u5149"),
    card2("c3", "builtin.image-asset", "\u53C2\u8003\u56FE", 80, 360, 300, 300),
    card2("c4", "builtin.image-generator", "\u56FE\u7247\u751F\u6210", 760, 80, 300, 380),
    card2("c5", "builtin.llm", "Agent", 760, 560, 360, 310),
    card2("c6", "builtin.table", "\u591A\u7EF4\u8868\u683C", 1180, 80, 520, 320),
    card2("c7", "builtin.image-compare", "\u56FE\u50CF\u5BF9\u6BD4", 1180, 480, 520, 340),
    card2("c8", "builtin.group", "\u5206\u7EC4", 1800, 80, 560, 380),
    card2("c9", "builtin.junction", "\u8F6C\u63A5\u70B9", 1780, 620, 68, 42),
    card2("c10", "builtin.mosaic", "\u56FE\u7247\u62FC\u63A5", 2e3, 560, 380, 300)
  ];
  const connections = [
    { id: "e1", from: "c2", to: "c4", kind: "ref", fromPort: "text", toPort: "prompt" },
    { id: "e2", from: "c3", to: "c4", kind: "ref", fromPort: "image", toPort: "images" },
    { id: "e3", from: "c4", to: "c5", kind: "flow", fromPort: "images", toPort: "images" },
    { id: "e4", from: "c4", to: "c7", kind: "flow", fromPort: "images", toPort: "images" },
    { id: "e5", from: "c3", to: "c7", kind: "ref", fromPort: "image", toPort: "images" },
    { id: "e6", from: "c1", to: "c9", kind: "ref", fromPort: "text", toPort: "in" },
    { id: "e7", from: "c9", to: "c10", kind: "ref", fromPort: "out", toPort: "images" },
    { id: "e8", from: "c5", to: "c10", kind: "flow", fromPort: "text", toPort: "texts" }
  ];
  return { cards, connections };
}

// scripts/assert-math.ts
var pass = 0;
var failures = [];
function eq(name, actual, expected, evidence) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) {
    pass += 1;
  } else {
    failures.push(`${name}
    \u5B9E\u9645=${a}
    \u671F\u671B=${b}
    \u4F9D\u636E=${evidence}`);
  }
}
function near(name, actual, expected, eps, evidence) {
  if (Math.abs(actual - expected) <= eps) pass += 1;
  else failures.push(`${name}
    \u5B9E\u9645=${actual}
    \u671F\u671B=${expected}\xB1${eps}
    \u4F9D\u636E=${evidence}`);
}
var card = (p) => ({
  id: "x",
  type: "builtin.sticky",
  kind: "sticky",
  title: "t",
  x: 0,
  y: 0,
  w: 200,
  h: 200,
  ...p
});
eq("\u8D1D\u585E\u5C14 T=\u0394x/2", bezierPath(0, 0, 100, 0), "M 0 0 C 50 0, 50 0, 100 0", "JS:16334");
eq("\u8D1D\u585E\u5C14 \u6700\u5C0F T=40", bezierPath(0, 0, 10, 0), "M 0 0 C 40 0, -30 0, 10 0", "JS:16334 max(40,\u2026)");
eq("\u8D1D\u585E\u5C14 \u53CD\u5411\u4ECD\u4E3A\u6B63 T", bezierPath(100, 0, 0, 50), "M 100 0 C 150 0, -50 50, 0 50", "JS:16334");
eq("\u8F6C\u63A5\u70B9 42", visualHeight(card({ kind: "junction", h: 999 })), 42, "JS:7787");
eq("\u56FE\u50CF\u5BF9\u6BD4 \u6700\u5C0F 360", visualHeight(card({ kind: "image-compare", h: 200 })), 360, "JS:7788");
eq("\u56FE\u50CF\u5BF9\u6BD4 \u66F4\u5927\u7528 h", visualHeight(card({ kind: "image-compare", h: 500 })), 500, "JS:7788");
eq("\u751F\u6210\u5668 470", visualHeight(card({ kind: "generator", h: 123 })), 470, "JS:7792");
eq("\u4FBF\u7B7E\u7528 h", visualHeight(card({ kind: "sticky", h: 220 })), 220, "JS:7793");
eq("\u624B\u52A8\u5C3A\u5BF8\u4F18\u5148", visualHeight(card({ kind: "generator", h: 111, visualHeightOverride: 300 })), 300, "JS:7792 \u624B\u52A8\u6001");
near("\u6EDA\u8F6E \u653E\u5927\u500D\u7387", wheelZoomFactor(-100, 0, 800), Math.exp(0.165), 1e-12, "JS:15733 exp(-(-100)*165e-5)");
near("\u6EDA\u8F6E \u7F29\u5C0F\u500D\u7387", wheelZoomFactor(100, 0, 800), Math.exp(-0.165), 1e-12, "JS:15733");
near("\u6EDA\u8F6E \u89E6\u63A7\u677F\u7EC6\u6863", wheelZoomFactor(-20, 0, 800), Math.exp(0.04), 1e-12, "JS:15733 |\u0394|<40 \u2192 2e-3");
near("\u6EDA\u8F6E \u94B3\u5230 180", wheelZoomFactor(-5e3, 0, 800), Math.exp(180 * 165e-5), 1e-12, "JS:15733 max(-180,min(180,\xB7))");
near("\u6EDA\u8F6E \u884C\u6A21\u5F0F \xD716", wheelZoomFactor(-3, 1, 800), Math.exp(48 * 165e-5), 1e-12, "JS:15733 DOM_DELTA_LINE");
{
  const vp = { x: 120, y: 80, scale: 1.3 };
  const sx = 640;
  const sy = 360;
  const before = screenToWorld(sx, sy, vp);
  const next = zoomAt(vp, sx, sy, 1.7);
  const afterScreen = worldToScreen(before.x, before.y, next);
  near("\u7F29\u653E\u540E\u5149\u6807\u4E0B\u4E16\u754C\u70B9\u4E0D\u52A8 X", afterScreen.x, sx, 1e-9, "JS:15734 \u951A\u70B9\u516C\u5F0F");
  near("\u7F29\u653E\u540E\u5149\u6807\u4E0B\u4E16\u754C\u70B9\u4E0D\u52A8 Y", afterScreen.y, sy, 1e-9, "JS:15734");
  near("\u7F29\u653E\u500D\u7387\u6B63\u786E", next.scale, 1.3 * 1.7, 1e-12, "JS:15733");
}
{
  const vp = { x: 0, y: 0, scale: 2e-3 };
  const next = zoomAt(vp, 10, 10, 0.1);
  near("\u6700\u5C0F\u7F29\u653E\u94B3\u5230 1e-3", next.scale, 1e-3, 1e-15, "JS:14231");
}
near("\u5438\u9644\u9608\u503C scale=1", snapThresholdWorld(1), 7, 1e-12, "JS:15613");
near("\u5438\u9644\u9608\u503C scale=0.5", snapThresholdWorld(0.5), 14, 1e-12, "JS:15613");
{
  const sorted = [-100, -3, 0, 12, 12.5, 40, 41, 900];
  let ok = true;
  for (let t = -150; t <= 950; t += 0.7) {
    const brute = sorted.reduce((best, v) => Math.abs(v - t) < Math.abs(best - t) ? v : best, sorted[0]);
    if (nearestAnchor(sorted, t) !== brute) ok = false;
  }
  eq("\u4E8C\u5206\u67E5\u627E\u4E0E\u66B4\u529B\u4E00\u81F4", ok, true, "JS:5405 lower-bound");
  eq("\u7A7A\u8868\u8FD4\u56DE null", nearestAnchor([], 5), null, "JS:5405");
}
{
  const others = [card({ id: "a", x: 0, y: 0, w: 100, h: 100 })];
  const anchors = buildSnapAnchors(others, /* @__PURE__ */ new Set(["me"]));
  eq("\u951A\u70B9 X \u4E09\u6761", anchors.xs, [0, 50, 100], "JS:5462 \u5DE6/\u4E2D/\u53F3");
  eq("\u951A\u70B9 Y \u4E09\u6761", anchors.ys, [0, 50, 100], "JS:5462 \u4E0A/\u4E2D/\u4E0B");
  const r1 = computeSnap(anchors, { left: 4, top: 300, right: 104, bottom: 400 }, 7);
  eq("X \u5438\u9644 dx", r1.dx, -4, "JS:5466");
  eq("X \u53C2\u8003\u7EBF", r1.guideX, 0, "JS:5466 guide");
  eq("Y \u592A\u8FDC\u4E0D\u5438", r1.dy, 0, "JS:5466 \u8D85\u9608\u503C\u4E0D\u5438");
  const r2 = computeSnap(anchors, { left: 20, top: 300, right: 120, bottom: 400 }, 7);
  eq("\u8D85\u9608\u503C\u4E0D\u5438", [r2.dx, r2.dy, r2.guideX, r2.guideY], [0, 0, null, null], "JS:5466 B<=threshold");
}
eq("79 \u5F20\u4E0D\u8FDB\u9E1F\u77B0", nextOverviewMode(false, 79, 0.1), false, "JS:7416 \u9700 >=80");
eq("80 \u5F20 0.23 \u8FDB\u9E1F\u77B0", nextOverviewMode(false, 80, 0.23), true, "JS:7415 N0=0.24");
eq("80 \u5F20 0.25 \u4E0D\u8FDB", nextOverviewMode(false, 80, 0.25), false, "JS:7415");
eq("\u5DF2\u5728\u9E1F\u77B0 0.30 \u4FDD\u6301", nextOverviewMode(true, 80, 0.3), true, "JS:7415 Dce=0.32");
eq("\u5DF2\u5728\u9E1F\u77B0 0.33 \u9000\u51FA", nextOverviewMode(true, 80, 0.33), false, "JS:7415 Dce=0.32");
{
  const v = fixedUiVars(0.5);
  near("\u7AEF\u53E3\u8865\u507F min(1.8, 2)=1.8", Number(v["--canvas-fixed-ui-scale"]), 1.8, 1e-12, "JS:7684");
  near("\u7AEF\u53E3\u504F\u79FB 24*1.8", parseFloat(v["--canvas-fixed-ui-offset"]), 43.2, 1e-12, "JS:7685");
  near("\u83DC\u5355\u8865\u507F min(3,max(1,2))=2", Number(v["--canvas-menu-ui-scale"]), 2, 1e-12, "JS:7684");
  near("\u83DC\u5355\u504F\u79FB 8*2", parseFloat(v["--canvas-menu-ui-offset"]), 16, 1e-12, "JS:7685");
  const v2 = fixedUiVars(4);
  near("\u653E\u5927\u65F6\u7AEF\u53E3\u8865\u507F 1/4", Number(v2["--canvas-fixed-ui-scale"]), 0.25, 1e-12, "JS:7684 \u65E0\u4E0B\u9650");
  near("\u653E\u5927\u65F6\u83DC\u5355\u8865\u507F\u6709\u4E0B\u9650 1", Number(v2["--canvas-menu-ui-scale"]), 1, 1e-12, "JS:7684 max(1,\xB7)");
}
eq("96px \u5916\u4E0D\u5438", magnetFor(0, 97, true, { baseX: 0, nodeLeft: -50, nodeRight: 50, side: "out" }), MAGNET_IDLE, "JS:14256");
eq("\u4E0D\u662F\u6700\u8FD1\u7684\u4E0D\u5438", magnetFor(0, 10, false, { baseX: 0, nodeLeft: -50, nodeRight: 50, side: "out" }), MAGNET_IDLE, "JS:14256 v===r");
{
  const onPort = magnetFor(124, 0, true, { baseX: 124, nodeLeft: 0, nodeRight: 100, side: "out" });
  near("\u6307\u9488\u538B\u5728\u7AEF\u53E3\u4E0A \u7F29\u653E 1.10", onPort.scale, 1.1, 1e-12, "JS:14256 D0+0.52*1^0.65");
  near("\u6307\u9488\u538B\u5728\u7AEF\u53E3\u4E0A \u4F4D\u79FB 0", onPort.dx, 0, 1e-12, "JS:14256 V*Q\uFF0CV=0");
  let maxAbs = 0;
  for (let d = 0; d <= 96; d += 0.5) {
    const mm = magnetFor(124 + d, d, true, { baseX: 124, nodeLeft: 0, nodeRight: 100, side: "out" });
    maxAbs = Math.max(maxAbs, Math.abs(mm.dx));
  }
  eq("\u4F4D\u79FB\u6052\u4E0D\u8D85\u8FC7 \xB118", maxAbs <= 18 + 1e-9, true, "JS:14257 max(-18,min(18,\xB7))");
  eq("\u4F4D\u79FB\u786E\u5B9E\u4F1A\u52A8\u8D77\u6765", maxAbs > 10, true, "JS:14256 \u66F2\u7EBF\u5E94\u6709\u53EF\u89C2\u4F4D\u79FB");
  const insideIn = magnetFor(50, 0, true, { baseX: 50, nodeLeft: 0, nodeRight: 100, side: "in" });
  near("\u8F93\u5165\u7AEF\u53E3\u4E0D\u8BB8\u9876\u8FDB\u5361\u7247", insideIn.dx, -50, 1e-12, "JS:14262 min(D, nodeLeft-baseX)");
  const insideOut = magnetFor(50, 0, true, { baseX: 50, nodeLeft: 0, nodeRight: 100, side: "out" });
  near("\u8F93\u51FA\u7AEF\u53E3\u4E0D\u8BB8\u9876\u8FDB\u5361\u7247", insideOut.dx, 50, 1e-12, "JS:14265 max(D, nodeRight-baseX)");
}
{
  const P = (type, multiple = false) => ({ id: "p", title: "p", type, multiple });
  eq("\u540C\u7C7B\u578B ok", canvasPortCompatibility(P("text"), P("text")).coercion, "none", "\u5206\u652F1");
  eq("event\u2192artifact \u62D2", canvasPortCompatibility(P("event"), P("artifact")).ok, false, "\u5206\u652F2");
  eq("image\u2192artifact ok", canvasPortCompatibility(P("media.image"), P("artifact")).ok, true, "\u5206\u652F2");
  eq("image[]\u2192file \u62D2", canvasPortCompatibility(P("media.image[]"), P("file")).ok, false, "\u5206\u652F3 \u6570\u7EC4\u578B\u4E0D\u884C");
  eq("image\u2192file[] wrap", canvasPortCompatibility(P("media.image"), P("file[]")).coercion, "wrap", "\u5206\u652F4");
  eq("table\u2192json ok", canvasPortCompatibility(P("table"), P("json")).ok, true, "\u5206\u652F5");
  eq("image\u2192image[] wrap", canvasPortCompatibility(P("media.image"), P("media.image[]")).coercion, "wrap", "\u5206\u652F6");
  eq("image[]\u2192image \u5355\u503C \u62D2", canvasPortCompatibility(P("media.image[]"), P("media.image", false)).ok, false, "\u5206\u652F7");
  eq("image[]\u2192image multiple flatten", canvasPortCompatibility(P("media.image[]"), P("media.image", true)).coercion, "flatten", "\u5206\u652F7");
  eq("text\u2192video \u62D2", canvasPortCompatibility(P("text"), P("media.video")).ok, false, "\u515C\u5E95");
}
{
  const reg = createRegistry(NODE_DEFINITIONS);
  eq("17 \u6761\u58F0\u660E\u5168\u6CE8\u518C", reg.size, 17, "builtinCanvasNodes.ts");
  eq("\u6CE8\u518C\u8868\u80FD\u53D6\u5230 llm", reg.get("builtin.llm")?.title, "Agent", "builtinCanvasNodes.ts:71");
  let threw = false;
  try {
    reg.register(NODE_DEFINITIONS[0], { kind: "builtin" });
  } catch {
    threw = true;
  }
  eq("\u91CD\u590D\u6CE8\u518C\u4F1A throw", threw, true, "canvasNodeRegistry.ts:31-33");
  let badThrew = false;
  try {
    reg.register({ ...NODE_DEFINITIONS[0], type: "NoDot" }, { kind: "builtin" });
  } catch {
    badThrew = true;
  }
  eq("\u975E\u6CD5\u7C7B\u578B\u4F1A throw", badThrew, true, "canvasNodeRegistry.ts:5 NODE_TYPE_RE");
}
{
  const { cards, connections } = createDemoCanvas();
  eq("\u6F14\u793A\u5361 10 \u5F20", cards.length, 10, "model.ts");
  const reg = createRegistry(NODE_DEFINITIONS);
  eq(
    "\u6240\u6709\u5361\u7C7B\u578B\u5DF2\u6CE8\u518C",
    cards.every((c) => reg.has(c.type)),
    true,
    "definitions.ts"
  );
  const ids = new Set(cards.map((c) => c.id));
  eq(
    "\u6240\u6709\u8FDE\u7EBF\u4E24\u7AEF\u6709\u6548",
    connections.every((c) => ids.has(c.from) && ids.has(c.to)),
    true,
    "CanvasApp.js:4372 \u56DB\u5143\u7EC4"
  );
  eq("kindOf(\u751F\u6210\u5668)", kindOf("builtin.image-generator"), "generator", "model.ts");
}
console.log(`
\u65AD\u8A00\u901A\u8FC7 ${pass} \u6761`);
if (failures.length) {
  console.log(`\u5931\u8D25 ${failures.length} \u6761\uFF1A
`);
  for (const f of failures) console.log("  \u2717 " + f);
  process.exit(1);
} else {
  console.log("\u5168\u90E8\u901A\u8FC7 \u2705");
}
