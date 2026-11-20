// scripts/assert-organize.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/dxf/name-category.js
var CATEGORY_RULES = [
  [/木方|方木|木条|木料|落叶松/, "\u6728\u65B9"],
  [/夹板|板材|密度板|多层板|纤维板|封板|厘|\d+(?:\.\d+)?\s*(?:mm|毫米|cm|厘米)/i, "\u73AF\u4FDD\u677F\u6750"],
  [/海绵|海棉|泡棉|乳胶|记忆棉|棉毡|丝绵/, "\u6D77\u7EF5"],
  [/仿|人造革|超纤|西皮|生态皮|pu|pvc/i, "\u4EBA\u9020\u9769"],
  [/真皮|头层|牛皮/, "\u5934\u5C42\u725B\u76AE"],
  [/无纺布|毛里布|网布|酷布|拉布|辅布|里布|衬布|羽绒布|喷胶棉|魔术布|粘扣|白布|内袋/, "\u8F85\u5E03"],
  [/面布|绒布|棉麻|布/, "\u5E03\u7C7B"]
];
var fileNameOf = (pathOrName) => String(pathOrName || "").split(/[\\/]/).pop() || "";
var baseNameOf = (fileName) => String(fileName || "").replace(/\.(dxf|svg|plt|hpgl|nc|tap|gcode|ncg|jpg|jpeg|png|webp|bmp|gif|heic|heif|tif|tiff)$/i, "").trim();
function categoryFromText(text) {
  const s = String(text || "");
  if (!s) return "";
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(s)) return category;
  }
  return "";
}
function categoryFromFileName(fileName) {
  return categoryFromText(baseNameOf(fileNameOf(fileName)));
}
function nameFromFileName(fileName) {
  const base = baseNameOf(fileNameOf(fileName));
  if (!base) return "";
  const m = base.match(/(\d+(?:\.\d+)?)\s*厘/);
  if (m) return `${m[1]}MM`;
  return base.replace(/[-_\s（(]*\d+[)）]?$/, "").replace(/[（(]\s*(副本|复件|copy)\s*[)）]/gi, "").trim() || base;
}
function detectFromFileName(fileName) {
  return {
    category: categoryFromFileName(fileName),
    name: nameFromFileName(fileName)
  };
}

// src/app/editor/organizeStrategies.ts
var STRATEGY_CYCLE = ["directed", "horizontal", "vertical", "grid", "byCategory"];
var STRATEGY_LABEL = {
  directed: "\u6309\u8FDE\u7EBF\u5206\u5C42",
  horizontal: "\u6C34\u5E73\u4E00\u6392",
  vertical: "\u7EB5\u5411\u4E00\u5217",
  grid: "\u7F51\u683C\u6392\u5217",
  byCategory: "\u6309\u7C7B\u522B\u805A\u62E2"
};
var UNCATEGORIZED = "\u672A\u5206\u7C7B";
var REVIEW_SLOT_W = 1e3;
var REVIEW_SLOT_H = 560;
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
  if (strategy === "byCategory") {
    const groups = /* @__PURE__ */ new Map();
    for (const c of cards) {
      const cat = detectFromFileName(c.fileName ?? "").category || UNCATEGORIZED;
      const bucket = groups.get(cat);
      if (bucket) bucket.push(c);
      else groups.set(cat, [c]);
    }
    const orderedCats = [...groups.keys()].sort((a, b) => {
      if (a === UNCATEGORIZED) return 1;
      if (b === UNCATEGORIZED) return -1;
      const ax = Math.min(...groups.get(a).map((c) => c.x));
      const bx = Math.min(...groups.get(b).map((c) => c.x));
      return ax - bx || a.localeCompare(b);
    });
    let x = minX;
    for (const cat of orderedCats) {
      const members = groups.get(cat);
      const colW = Math.max(...members.map((c) => c.w));
      let yy = minY;
      for (const c of [...members].sort(byYOrder)) {
        result.set(c.id, { x, y: yy });
        yy += c.h + REVIEW_SLOT_H;
      }
      x += colW + REVIEW_SLOT_W;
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

// scripts/assert-organize.ts
var pass = 0;
var fail = 0;
var ok = (n, c, extra) => {
  if (c) pass += 1;
  else {
    fail += 1;
    console.log(`  \u2717 ${n}${extra !== void 0 ? "  " + JSON.stringify(extra) : ""}`);
  }
};
var read = (p) => readFileSync(p, "utf8");
{
  ok("A1 byCategory \u5728\u5FAA\u73AF\u91CC\uFF08\u70B9\u6309\u94AE\u80FD\u5207\u5230\uFF09", STRATEGY_CYCLE.includes("byCategory"));
  ok("A2 directed \u4ECD\u662F\u7B2C\u4E00\u4E2A\uFF08\u7B2C\u4E00\u4E0B=\u4E0E\u4EE5\u524D\u5B8C\u5168\u4E00\u6837\uFF09", STRATEGY_CYCLE[0] === "directed");
  ok("A3 \u6709\u4E2D\u6587\u540D\u300E\u6309\u7C7B\u522B\u805A\u62E2\u300F", STRATEGY_LABEL.byCategory === "\u6309\u7C7B\u522B\u805A\u62E2");
}
{
  const cards = [
    { id: "C", x: 0, y: 0, w: 100, h: 100, fileName: "\u6728\u65B9C.png" },
    { id: "A", x: 400, y: 0, w: 100, h: 100, fileName: "\u6D77\u7EF5A.png" },
    { id: "B", x: 100, y: 500, w: 100, h: 100, fileName: "\u6D77\u7EF5B.png" },
    { id: "D", x: 200, y: 0, w: 100, h: 100, fileName: "\u771F\u76AED.png" },
    { id: "E", x: 50, y: 0, w: 100, h: 100, fileName: "\u6742\u9879E.png" }
  ];
  const r = arrangeByStrategy(cards, "byCategory", {});
  ok("B0 \u8FD4\u56DE\u4E86\u7ED3\u679C\uFF08\u4E0D\u662F null\uFF09", !!r);
  if (!r) process.exit(1);
  const g = (id) => r.get(id);
  ok("B1 \u6728\u65B9\u5217\u6700\u5DE6 x=0", g("C").x === 0, g("C"));
  ok("B2 \u6D77\u7EF5\u5217 x=1100\uFF08\u5217\u95F4\u7A7A\u4E00\u5F20\u6838\u5BF9\u8868\u5BBD1000\uFF09", g("A").x === 1100 && g("B").x === 1100, { A: g("A"), B: g("B") });
  ok("B3 \u771F\u76AE\u5217 x=2200", g("D").x === 2200, g("D"));
  ok("B4 \u672A\u5206\u7C7B\u5217\u6700\u53F3 x=3300\uFF08\u57AB\u5E95\uFF09", g("E").x === 3300, g("E"));
  ok("B5 \u6D77\u7EF5\u5217\u5185 A \u5728\u4E0A y=0", g("A").y === 0, g("A"));
  ok("B6 \u6D77\u7EF5\u5217\u5185 B \u5728\u4E0B y=660\uFF08\u5217\u95F4\u7A7A\u4E00\u5F20\u6838\u5BF9\u8868\u9AD8560\uFF09", g("B").y === 660, g("B"));
  ok("B7 \u540C\u7C7B\u540C\u5217\uFF08A/B \u540C x\uFF09= \u805A\u62E2", g("A").x === g("B").x);
  ok("B8 \u4E94\u5F20\u5168\u6709\u5750\u6807\uFF08\u4E0D\u4E22\u4EFB\u4F55\u5361\uFF09", r.size === 5, r.size);
  const xs = [...r.values()].map((p) => p.x);
  ok("B9 \u672A\u5206\u7C7B\u662F\u6700\u53F3\u5217", g("E").x === Math.max(...xs), { max: Math.max(...xs), E: g("E").x });
  ok("B10 \u5217\u95F4\u8DDD = \u56FE\u5BBD + 1000\uFF08\u6838\u5BF9\u8868\u5BBD\uFF09", g("A").x - g("C").x === 100 + 1e3, g("A").x - g("C").x);
  ok("B11 \u5217\u5185\u95F4\u8DDD = \u56FE\u9AD8 + 560\uFF08\u6838\u5BF9\u8868\u9AD8\uFF09", g("B").y - g("A").y === 100 + 560, g("B").y - g("A").y);
}
{
  const one = arrangeByStrategy([{ id: "S", x: 10, y: 10, w: 50, h: 50, fileName: "\u6D77\u7EF5.png" }], "byCategory", {});
  ok("C1 \u5355\u5361\u8FD4\u56DE\u7A7A map\uFF08\u65E0\u9700\u79FB\u52A8\uFF0C\u4E0D\u5D29\uFF09", !!one && one.size === 0, one?.size);
  const noName = arrangeByStrategy(
    [
      { id: "X", x: 0, y: 0, w: 100, h: 100 },
      { id: "Y", x: 300, y: 0, w: 100, h: 100 }
    ],
    "byCategory",
    {}
  );
  ok("C2 \u65E0\u6587\u4EF6\u540D\u65F6\u4E0D\u4E22\u5361", !!noName && noName.size === 2);
  ok("C3 \u65E0\u6587\u4EF6\u540D\u65F6\u540C\u5F52\u672A\u5206\u7C7B\u6210\u4E00\u5217", noName.get("X").x === noName.get("Y").x, {
    X: noName.get("X"),
    Y: noName.get("Y")
  });
  ok("C4 directed \u4ECD\u4EA4\u56DE\u539F\u7B97\u6CD5\uFF08\u8FD4\u56DE null\uFF09", arrangeByStrategy([{ id: "Z", x: 0, y: 0, w: 1, h: 1 }], "directed", {}) === null);
}
{
  const proj = read("src/app/editor/cardProjections.ts");
  ok("D1 \u6295\u5F71\u642C\u8FD0 fileName\uFF08\u7C7B\u522B\u6570\u636E\u5165\u53E3\uFF09", /fileName: biz\?\.attachment\?\.fileName/.test(proj));
  const strat = read("src/app/editor/organizeStrategies.ts");
  ok("D2 \u7C7B\u522B\u5224\u65AD\u590D\u7528 detectFromFileName\uFF08\u4E0D\u91CD\u5199\u89C4\u5219\uFF09", /detectFromFileName/.test(strat));
  ok("D3 \u672A\u5206\u7C7B\u6709\u515C\u5E95\u5E38\u91CF\uFF08\u4E0D\u4E22\u5361\uFF09", /UNCATEGORIZED/.test(strat));
}
console.log(`[\u4E00\u952E\u6574\u7406\xB7\u6309\u7C7B\u522B] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
