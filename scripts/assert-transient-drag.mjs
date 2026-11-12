// scripts/assert-transient-drag.ts
import { readFileSync } from "node:fs";

// src/app/editor/transientDrag.ts
var TransientDrag = class {
  constructor() {
    /** 起点坐标快照（标的 `rt.origin` L64744 那一步建的表）*/
    this.origin = /* @__PURE__ */ new Map();
    /** 要动的 DOM 元素（标的 `ig`）*/
    this.elements = [];
    /** 最近一次位移（标的 `rt.lastDx/lastDy`）*/
    this.lastDx = 0;
    this.lastDy = 0;
    /** 是否已经 apply 过（决定 clear 时要不要复位）*/
    this.applied = false;
  }
  /** 会话是否活跃 */
  get active() {
    return this.origin.size > 0;
  }
  /** 当前位移（连线重绘要用它算移动组的端点）*/
  get delta() {
    return { dx: this.lastDx, dy: this.lastDy };
  }
  /**
   * 开始会话：记下起点 + 收集要动的 DOM。
   *
   * @param cards   本次要移动的卡片（含 id 与起点坐标）
   * @param elementOf 由 id 取 DOM 的函数（舞台内按 [data-card-id] 查）
   */
  begin(cards, elementOf) {
    this.origin.clear();
    this.elements = [];
    this.lastDx = 0;
    this.lastDy = 0;
    this.applied = false;
    let missing = 0;
    for (const c of cards) {
      this.origin.set(c.id, { x: c.x, y: c.y });
      const el = elementOf(c.id);
      if (!el) missing += 1;
      if (el) {
        el.style.setProperty("will-change", "transform");
        this.elements.push(el);
      }
    }
    if (missing) {
      console.warn(
        "[\u62D6\u52A8\u8BCA\u65AD] " + missing + "/" + cards.length + " \u5F20\u5361\u6CA1\u627E\u5230 [data-card-id] \u5143\u7D20\uFF0C\u5361\u7247\u4E0D\u4F1A\u79FB\u52A8"
      );
    }
  }
  /**
   * 写位移（标的 `jP` L41054-41077）。
   *
   * **只改 DOM**：卡片 transform + 多选外框（若有）。绝不碰数据。
   * 传入的 dx/dy 是**相对起点**的累计位移（不是增量）—— 与标的 `lastDx/lastDy` 同口径。
   */
  apply(dx, dy) {
    if (!this.origin.size) return;
    this.lastDx = dx;
    this.lastDy = dy;
    this.applied = true;
    const s = `translate3d(${dx}px, ${dy}px, 0)`;
    for (const el of this.elements) el.style.transform = s;
  }
  /**
   * 松手：算出最终坐标表（标的 `EQ` L35203-35220：`origin + lastDx/lastDy`）。
   *
   * 调用方拿到它之后**一次性**写进 nodes，再调 clear()。
   */
  commits() {
    const out = [];
    for (const [id, base] of this.origin) {
      out.push({ id, x: base.x + this.lastDx, y: base.y + this.lastDy });
    }
    return out;
  }
  /**
   * 清 transient（标的 `qh` L41044-41053）：移除 transform / will-change。
   *
   * ⚠ 必须在**节点坐标已经更新之后**再调 —— 否则会出现"DOM 复位、数据还没到"的一帧闪烁。
   */
  clear() {
    for (const el of this.elements) {
      el.style.removeProperty("transform");
      el.style.removeProperty("will-change");
    }
    this.origin.clear();
    this.elements = [];
    this.lastDx = 0;
    this.lastDy = 0;
    this.applied = false;
  }
  /** 有没有真正位移过（决定要不要提交，避免"点一下没动"也发一次 setNodes）*/
  get moved() {
    return this.applied && (this.lastDx !== 0 || this.lastDy !== 0);
  }
  /** 本次参与移动的卡片 id（连线分组用：两端都在这集合里的线 = 移动组）*/
  ids() {
    return [...this.origin.keys()];
  }
};
function splitConnections(connections, movingIds) {
  const staticOnes = [];
  const movingOnes = [];
  for (const c of connections) {
    if (movingIds.has(c.from) || movingIds.has(c.to)) movingOnes.push(c);
    else staticOnes.push(c);
  }
  return { staticOnes, movingOnes };
}

// scripts/assert-transient-drag.ts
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
var eq = (n, a, b) => ok(`${n}\uFF08\u671F\u671B ${JSON.stringify(b)}\uFF0C\u5B9E\u9645 ${JSON.stringify(a)}\uFF09`, JSON.stringify(a) === JSON.stringify(b));
var fakeEl = () => {
  const style = {
    setProperty(k, v) {
      this[k] = v;
    },
    removeProperty(k) {
      delete this[k];
    }
  };
  return { style };
};
var styleOf = (el) => el.style;
{
  const drag = new TransientDrag();
  const el = fakeEl();
  drag.begin([{ id: "c1", x: 100, y: 200 }], () => el);
  eq("A1 \u5F00\u59CB\u540E\u4F1A\u8BDD\u6D3B\u8DC3", drag.active, true);
  eq("A2 \u8FD8\u6CA1\u79FB\u52A8 \u2192 moved \u4E3A\u5047", drag.moved, false);
  drag.apply(30, 40);
  eq("A3 \u4F4D\u79FB\u5199\u8FDB DOM transform", styleOf(el).transform, "translate3d(30px, 40px, 0)");
  eq("A4 \u79FB\u52A8\u540E moved \u4E3A\u771F", drag.moved, true);
  eq("A5 commits \u91CC\u662F\u6700\u7EC8\u5750\u6807\uFF08\u4E0D\u662F DOM\uFF09", drag.commits(), [{ id: "c1", x: 130, y: 240 }]);
}
{
  const drag = new TransientDrag();
  const el = fakeEl();
  drag.begin([{ id: "c1", x: 0, y: 0 }], () => el);
  drag.apply(10, 10);
  drag.apply(50, 70);
  eq("B1 \u8FDE\u7EED apply \u7528\u7D2F\u8BA1\u503C \u2192 \u6700\u7EC8 50/70", drag.commits(), [{ id: "c1", x: 50, y: 70 }]);
  eq("B2 DOM \u4E5F\u662F\u7D2F\u8BA1\u503C", styleOf(el).transform, "translate3d(50px, 70px, 0)");
  eq("B3 delta \u66B4\u9732\u7D2F\u8BA1\u4F4D\u79FB", drag.delta, { dx: 50, dy: 70 });
}
{
  const drag = new TransientDrag();
  const e1 = fakeEl();
  const e2 = fakeEl();
  drag.begin(
    [
      { id: "a", x: 100, y: 100 },
      { id: "b", x: 300, y: 50 }
    ],
    (id) => id === "a" ? e1 : e2
  );
  drag.apply(-20, 15);
  const items = drag.commits();
  eq("C1 \u4E24\u5F20\u5361\u90FD\u63D0\u4EA4", items.length, 2);
  eq("C2 \u5404\u81EA origin + \u4F4D\u79FB", items, [
    { id: "a", x: 80, y: 115 },
    { id: "b", x: 280, y: 65 }
  ]);
  eq("C3 ids \u5217\u51FA\u53C2\u4E0E\u79FB\u52A8\u7684\u5361", drag.ids().sort(), ["a", "b"]);
}
{
  const drag = new TransientDrag();
  const el = fakeEl();
  drag.begin([{ id: "c1", x: 0, y: 0 }], () => el);
  drag.apply(10, 20);
  drag.clear();
  eq("D1 \u4F1A\u8BDD\u7ED3\u675F", drag.active, false);
  eq("D2 transform \u5DF2\u79FB\u9664\uFF08removeProperty\uFF09", styleOf(el).transform, void 0);
  eq("D3 will-change \u5DF2\u79FB\u9664", styleOf(el)["will-change"], void 0);
  eq("D4 \u6E05\u7A7A\u540E commits \u4E3A\u7A7A", drag.commits(), []);
}
{
  const drag = new TransientDrag();
  drag.begin([{ id: "c1", x: 5, y: 5 }], () => fakeEl());
  eq("E1 \u6CA1 apply \u2192 moved \u5047", drag.moved, false);
  drag.apply(0, 0);
  eq("E2 apply(0,0) \u2192 moved \u4ECD\u5047", drag.moved, false);
}
{
  const conns = [
    { id: "x", from: "a", to: "b" },
    // a 在动 → 移动组
    { id: "y", from: "c", to: "b" },
    // b 在动 → 移动组
    { id: "z", from: "c", to: "d" }
    // 两端都不动 → 静态组
  ];
  const { staticOnes, movingOnes } = splitConnections(conns, /* @__PURE__ */ new Set(["a", "b"]));
  eq("F1 \u9759\u6001\u7EC4\u53EA\u6709 z", staticOnes.map((c) => c.id), ["z"]);
  eq("F2 \u79FB\u52A8\u7EC4\u662F x/y", movingOnes.map((c) => c.id), ["x", "y"]);
  ok("F3 \u4E24\u7EC4\u4E0D\u91CD\u53E0", staticOnes.every((s) => !movingOnes.some((m) => m.id === s.id)));
  const all = splitConnections(conns, /* @__PURE__ */ new Set());
  eq("F4 \u6CA1\u6709\u5361\u7247\u5728\u52A8 \u2192 \u5168\u9759\u6001", all.staticOnes.length, 3);
  eq("F5 \u79FB\u52A8\u7EC4\u4E3A\u7A7A", all.movingOnes.length, 0);
}
{
  const read = (p) => readFileSync(`src/app/editor/${p}`, "utf8");
  const PAINTER = read("useConnectionPainter.ts");
  const STAGE = read("EditorStage.tsx");
  const RUN = read("business/connectionRun.ts");
  const MODEL = read("nodes/nodeModel.ts");
  ok("G1 \u89C6\u53E3\u9A71\u52A8\u7684\u91CD\u7ED8\u7528 useLayoutEffect\uFF08\u4E0D\u662F useEffect\uFF09", /useLayoutEffect\(\(\) => \{\s*\n\s*paintAndDrive\(\);/.test(PAINTER));
  ok("G2 \u90A3\u4E2A\u91CD\u7ED8\u4F9D\u8D56\u91CC\u4ECD\u542B viewport\uFF08\u7F29\u653E/\u5E73\u79FB\u90FD\u4F1A\u89E6\u53D1\uFF09", /\}, \[args\.connections, args\.nodesKey, args\.box, args\.viewport/.test(PAINTER));
  ok("G3 \u4E0D\u50CF\u4E0A\u4E00\u7248\u90A3\u6837\u7528 useEffect \u9A71\u52A8\u89C6\u53E3\u91CD\u7ED8", !/\n    useEffect\(\(\) => \{\s*\n\s*paintAndDrive\(\);/.test(PAINTER));
  ok("G4 \u865A\u7EBF\u5224\u636E\u4E0D\u53EA\u770B kind\uFF0C\u8FD8\u770B\u4E0B\u6E38\u6709\u6CA1\u6709\u4EA7\u51FA", /produced\(conn\.to\)|produced\?\(conn\.to\)/.test(PAINTER));
  ok("G5 \u5224\u636E\u4ECE\u6CE8\u5165\u7684\u63A2\u9488\u53D6\uFF0C\u7ED8\u5236\u5C42\u4E0D\u81EA\u5DF1\u8BFB\u8282\u70B9\u5B57\u6BB5", !/node\.(result|textResult|data)/.test(PAINTER.replace(/\/\*[\s\S]*?\*\//g, "")));
  ok("G6 EditorStage \u628A\u63A2\u9488\u4F20\u7ED9\u7ED8\u5236\u5C42", /producedOf:/.test(STAGE) && /nodeHasProduced/.test(STAGE));
  const owners = [/export function nodeHasProduced/.test(RUN) ? "connectionRun" : "", /function nodeHasProduced/.test(STAGE) ? "EditorStage" : "", /function nodeHasProduced/.test(PAINTER) ? "painter" : ""].filter(Boolean);
  ok("G7 \u300C\u6709\u6CA1\u6709\u4EA7\u51FA\u300D\u7684\u5224\u5B9A\u53EA\u6709\u4E00\u5904\u5B9E\u73B0", owners.length === 1 && owners[0] === "connectionRun", owners);
  ok("G8 \u5224\u636E\u8BFB\u7684 result / textResult \u5728 NodeModel \u9876\u5C42", /^\s{4}result\?:/m.test(MODEL) && /^\s{4}textResult\?:/m.test(MODEL));
  ok(
    "G9 generationOutputs / chatMessages \u5728 NodeData\uFF08\u901A\u8FC7 data \u53D6\uFF09",
    /generationOutputs\?:/.test(MODEL) && /chatMessages\?:/.test(MODEL) && /node\.data/.test(RUN)
  );
  ok("G10 \u9759\u6001\u8DEF\u5F84\u7F13\u5B58\u952E\u542B\u51E0\u4F55\u7248\u672C\uFF08\u4EA7\u51FA\u6362\u65B0\u6570\u7EC4 \u2192 \u5FC5\u91CD\u5EFA\uFF09", /geomVersionRef\.current/.test(PAINTER) && /const cacheKey = \[/.test(PAINTER));
  ok("G11 nodesKey \u4F20\u7684\u662F nodes \u672C\u8EAB\uFF08\u6362\u6570\u7EC4\u5373\u5931\u6548\uFF09", /nodesKey: nodes,/.test(STAGE));
}
console.log(`
[transient \u62D6\u52A8] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
