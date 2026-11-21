// scripts/assert-lens-side.ts
import { readFileSync } from "node:fs";

// src/app/editor/business/nodes/lensGeometry.ts
var LENS_SIDE_ORDER = ["right", "left", "top", "bottom"];
var LENS_GAP = 14;
var VIEWPORT_PAD = 8;
function lensPosAtSide(args) {
  const { card, size, side, viewportW, viewportH } = args;
  const offset = Number.isFinite(args.offset) ? Number(args.offset) : 0;
  let x;
  let y;
  if (side === "right" || side === "left") {
    x = side === "right" ? card.x + card.w + LENS_GAP : card.x - size - LENS_GAP;
    y = card.y + offset;
  } else {
    y = side === "bottom" ? card.y + card.h + LENS_GAP : card.y - size - LENS_GAP;
    x = card.x + offset;
  }
  return {
    x: Math.max(VIEWPORT_PAD, Math.min(viewportW - size - VIEWPORT_PAD, x)),
    y: Math.max(VIEWPORT_PAD, Math.min(viewportH - size - VIEWPORT_PAD, y))
  };
}
function overlaps(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
}
function pickLensSide(args) {
  const { card, size, others, viewportW, viewportH } = args;
  for (const side of LENS_SIDE_ORDER) {
    const pos = lensPosAtSide({ card, size, side, viewportW, viewportH });
    const box = { x: pos.x, y: pos.y, w: size, h: size };
    if (!others.some((o) => overlaps(box, o))) return side;
  }
  return "right";
}
function offsetFromDrag(args) {
  const { card, pos } = args;
  return {
    offsetX: Math.round(pos.x - card.x),
    offsetY: Math.round(pos.y - card.y)
  };
}
function lensPosFromOffset(args) {
  const { card, size, viewportW, viewportH } = args;
  const offsetX = Number.isFinite(args.offsetX) ? args.offsetX : 0;
  const offsetY = Number.isFinite(args.offsetY) ? args.offsetY : 0;
  const x = card.x + offsetX;
  const y = card.y + offsetY;
  return {
    x: Math.max(VIEWPORT_PAD, Math.min(viewportW - size - VIEWPORT_PAD, x)),
    y: Math.max(VIEWPORT_PAD, Math.min(viewportH - size - VIEWPORT_PAD, y))
  };
}

// scripts/assert-lens-side.ts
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
var strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*\*.*$/gm, "");
var VW = 1400;
var VH = 900;
var SIZE = 260;
{
  const card = { x: 400, y: 400, w: 340, h: 240 };
  const right = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
  ok("A1 right\uFF1A\u5728\u5361\u7247\u53F3\u4FA7\uFF08+14 \u95F4\u9699\uFF09", right.x === 400 + 340 + 14, right);
  const left = lensPosAtSide({ card, size: SIZE, side: "left", viewportW: VW, viewportH: VH });
  ok("A2 left\uFF1A\u5728\u5361\u7247\u5DE6\u4FA7", left.x === 400 - SIZE - 14, left);
  const top = lensPosAtSide({ card, size: SIZE, side: "top", viewportW: VW, viewportH: VH });
  ok("A3 top\uFF1A\u5728\u5361\u7247\u4E0A\u65B9", top.y === 400 - SIZE - 14, top);
  const bottom = lensPosAtSide({ card, size: SIZE, side: "bottom", viewportW: VW, viewportH: VH });
  ok("A4 bottom\uFF1A\u5728\u5361\u7247\u4E0B\u65B9\uFF08\u672A\u89E6\u5E95\u65F6=\u5361\u5E95+14\uFF09", bottom.y === Math.min(400 + 240 + 14, VH - SIZE - 8), bottom);
  const a = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
  const b = lensPosAtSide({ card, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
  ok("A5 \u2605\u540C\u5361\u7247\u540C\u65B9\u4F4D \u2192 \u4F4D\u7F6E\u6052\u5B9A\uFF08\u6846\u600E\u4E48\u52A8\u90FD\u4E0D\u5F71\u54CD\uFF09", a.x === b.x && a.y === b.y, { a, b });
}
{
  const card = { x: 0, y: 0, w: 340, h: 240 };
  const left = lensPosAtSide({ card, size: SIZE, side: "left", viewportW: VW, viewportH: VH });
  ok("B1 \u8D34\u5DE6\u8FB9\u65F6 left \u65B9\u4F4D\u5939\u5230\u89C6\u53E3\u5185", left.x === 8, left);
  const top = lensPosAtSide({ card, size: SIZE, side: "top", viewportW: VW, viewportH: VH });
  ok("B2 \u8D34\u9876\u65F6 top \u65B9\u4F4D\u5939\u5230\u89C6\u53E3\u5185", top.y === 8, top);
  const rightCard = { x: VW - 100, y: 100, w: 90, h: 100 };
  const r = lensPosAtSide({ card: rightCard, size: SIZE, side: "right", viewportW: VW, viewportH: VH });
  ok("B3 \u8D34\u53F3\u8FB9\u65F6\u5939\u5728\u5C4F\u5E55\u5185", r.x === VW - SIZE - 8, r);
}
{
  const card = { x: 100, y: 100, w: 340, h: 240 };
  const blocker = { x: 460, y: 80, w: 500, h: 600 };
  const side = pickLensSide({ card, size: SIZE, others: [blocker], viewportW: VW, viewportH: VH });
  ok("C1 \u2605\u53F3\u4FA7\u88AB\u6838\u5BF9\u8868\u6321\u4F4F \u2192 \u81EA\u52A8\u7FFB\u5230\u5DE6\u4FA7", side === "left", side);
  const blockRight = { x: 460, y: 80, w: 500, h: 600 };
  const blockLeft = { x: 0, y: 80, w: 90, h: 600 };
  const side2 = pickLensSide({ card, size: SIZE, others: [blockRight, blockLeft], viewportW: VW, viewportH: VH });
  ok("C2 \u5DE6\u53F3\u90FD\u88AB\u6321 \u2192 \u8BD5\u4E0A\u65B9", side2 === "top" || side2 === "bottom", side2);
  const side3 = pickLensSide({ card, size: SIZE, others: [], viewportW: VW, viewportH: VH });
  ok("C3 \u65E0\u963B\u6321 \u2192 \u9ED8\u8BA4\u53F3\u4FA7\uFF08\u6DD8\u5B9D\u540C\uFF09", side3 === "right", side3);
  const all = [
    { x: 460, y: 80, w: 500, h: 600 },
    { x: 0, y: 80, w: 90, h: 600 },
    { x: 100, y: 0, w: 340, h: 90 },
    { x: 100, y: 350, w: 340, h: 500 }
  ];
  const side4 = pickLensSide({ card, size: SIZE, others: all, viewportW: VW, viewportH: VH });
  ok("C4 \u56DB\u9762\u5168\u6321 \u2192 \u8FD4\u56DE\u786E\u5B9A\u65B9\u4F4D\uFF08\u53EF\u9884\u671F\uFF09", LENS_SIDE_ORDER.includes(side4), side4);
}
{
  const card = { x: 100, y: 100, w: 340, h: 240 };
  const r = offsetFromDrag({ card, pos: { x: 500, y: 180 } });
  ok("D1 \u62D6\u5230\u53F3\u4FA7 \u2192 \u504F\u79FB = \u843D\u70B9-\u5361\u7247\u5DE6\u4E0A", r.offsetX === 400 && r.offsetY === 80, r);
  const l2 = offsetFromDrag({ card, pos: { x: -250, y: 150 } });
  ok("D2 \u2605\u5DE6\u4FA7\uFF08\u8D1F\u504F\u79FB\uFF09\u5982\u5B9E\u4FDD\u7559", l2.offsetX === -350 && l2.offsetY === 50, l2);
  const t = offsetFromDrag({ card, pos: { x: 150, y: -200 } });
  ok("D3 \u2605\u4E0A\u65B9\uFF08\u8D1F\u504F\u79FB\uFF09\u5982\u5B9E\u4FDD\u7559", t.offsetY === -300, t);
  const far = offsetFromDrag({ card, pos: { x: 1e3, y: 600 } });
  const farPos = lensPosFromOffset({ card, size: SIZE, offsetX: far.offsetX, offsetY: far.offsetY, viewportW: VW, viewportH: VH });
  ok("D4 \u2605\u8FDC\u5904\u4F4D\u7F6E\u4E5F\u5982\u5B9E\u843D\uFF08\u81EA\u7531\u62D6\u52A8\uFF0C\u4E0D\u53D7\u56DB\u8FB9\u9650\u5236\uFF09", farPos.x === 1e3 && farPos.y === 600, farPos);
  const target = { x: 620, y: 460 };
  const saved = offsetFromDrag({ card, pos: target });
  const back = lensPosFromOffset({ card, size: SIZE, offsetX: saved.offsetX, offsetY: saved.offsetY, viewportW: VW, viewportH: VH });
  ok("D5 \u2605\u5F80\u8FD4\u4E00\u81F4\uFF08\u62D6\u5230\u54EA\u5C31\u662F\u54EA\uFF0C\u4E0D\u6F02\u79FB\uFF09", back.x === target.x && back.y === target.y, { target, back });
  const card2 = { x: 300, y: 250, w: 340, h: 240 };
  const follow = lensPosFromOffset({ card: card2, size: SIZE, offsetX: saved.offsetX, offsetY: saved.offsetY, viewportW: VW, viewportH: VH });
  ok(
    "D6 \u2605\u5361\u7247\u79FB\u52A8\u65F6\u7A97\u6309\u540C\u6837\u504F\u79FB\u8DDF\u968F",
    follow.x === card2.x + saved.offsetX && follow.y === card2.y + saved.offsetY,
    { card2, follow }
  );
  const outside = lensPosFromOffset({ card, size: SIZE, offsetX: 99999, offsetY: 99999, viewportW: VW, viewportH: VH });
  ok("D7 \u62D6\u51FA\u89C6\u53E3 \u2192 \u5939\u56DE\u53EF\u89C1\u8303\u56F4", outside.x === VW - SIZE - 8 && outside.y === VH - SIZE - 8, outside);
}
{
  const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
  ok("E1 \u7A97\u4F4D\u7F6E\u8BA1\u7B97\u4E0D\u518D\u7528\u6846\u7684\u5750\u6807\uFF08marqueeRect.x/y\uFF09", !/r\.left \+ marqueeRect\.x/.test(img));
  ok("E2 \u7528\u5361\u7247\u77E9\u5F62\uFF08closest [data-card-id]\uFF09", /closest\("\[data-card-id\]"\)/.test(img));
  ok("E3 \u7528 pickLensSide \u81EA\u52A8\u907F\u8BA9", /pickLensSide/.test(img));
  ok("E4 \u7528 lensPosAtSide \u6309\u65B9\u4F4D\u5B9A\u4F4D", /lensPosAtSide/.test(img));
  ok("E5 \u6709 lensPref\uFF08\u4F4D\u7F6E\u504F\u597D\uFF09", /const lensPref/.test(img));
  ok("E6 \u62D6\u52A8\u80FD\u843D\u5E93\uFF08updateNode \u5199 lensX / lensY\uFF09", /lensX/.test(img) && /lensY/.test(img));
  ok("E7 \u4F9D\u8D56\u4E0D\u518D\u542B marqueeRect\uFF08\u6846\u52A8\u4E0D\u91CD\u7B97\uFF09", !/\}, \[activeBox, marqueeRect/.test(img));
  const lens = strip(read("src/app/editor/business/nodes/LensWindow.tsx"));
  ok("E8 \u7A97\u652F\u6301\u62D6\u52A8\uFF08onMove\uFF09", /onMove\?:/.test(lens) && /onPointerDown/.test(lens));
  ok("E9 \u62D6\u52A8\u6709\u6B7B\u533A\uFF08\u9632\u8BEF\u62D6\uFF09", /Math\.abs\(dx\) \+ Math\.abs\(dy\) < 3/.test(lens));
  ok("E10 \u70B9\u5173\u95ED\u6309\u94AE\u4E0D\u4F1A\u89E6\u53D1\u62D6\u52A8", /closest\("button"\)/.test(lens));
  ok("F1 \u2605\u7528 data-card-id \u627E\u5361\u7247\uFF08NodeCard L237 \u771F\u5B9E\u5C5E\u6027\uFF09", /data-card-id/.test(img), "\u5199\u6210 data-node-id = \u5C5E\u6027\u4E0D\u5B58\u5728 \u2192 querySelector \u629B\u9519 \u2192 \u6574\u5361\u5D29");
  ok("F2 \u2605\u4E0D\u7528\u4E0D\u5B58\u5728\u7684 data-node-id", !/data-node-id/.test(img));
  ok("F3 \u2605\u4E0D\u7528 .node \u7C7B\u540D\uFF08\u5361\u7247\u6839\u7C7B\u7531 node.classes \u51B3\u5B9A\uFF0C\u4E0D\u662F\u56FA\u5B9A node\uFF09", !/closest\("\.node"\)/.test(img));
  ok("F4 \u2605\u5E03\u5C40\u907F\u8BA9\u6709\u5F02\u5E38\u515C\u5E95\uFF08\u5931\u8D25\u4E0D\u8BA9\u5361\u7247\u5D29\uFF09", /catch \{[\s\S]{0,120}side = "right"/.test(img));
  ok("F5 otherCards \u5185\u90E8\u6709 try/catch \u515C\u5E95", (() => {
    const m = img.match(/const otherCards = useCallback[\s\S]*?\}, \[doc, node\.id\]\);/);
    return !!m && /try \{/.test(m[0]) && /catch/.test(m[0]);
  })());
  ok("F6 \u7528 instanceof \u5224\u5143\u7D20\uFF08\u4E0D\u662F\u76F4\u63A5\u5F53 HTMLElement \u7528\uFF09", /instanceof HTMLElement/.test(img));
}
{
  const img = strip(read("src/app/editor/business/nodes/ImageBizNode.tsx"));
  ok("G1 \u6709 pinnedAt \u72B6\u6001\uFF08\u9489\u4F4F\u4F4D\u7F6E\uFF09", /const \[pinnedAt, setPinnedAt\]/.test(img));
  ok("G2 \u2605\u9489\u4F4F\u662F\u6846\u7684\u6700\u9AD8\u4F18\u5148\u7EA7\uFF08\u5728 hoverAt \u4E4B\u524D\u5224\uFF09", (() => {
    const m = img.match(/const marqueeRect = useMemo[\s\S]*?\}, \[[^\]]*\]\);/);
    if (!m) return false;
    const iPin = m[0].indexOf("pinnedAt &&");
    const iHover = m[0].indexOf("hoverAt &&");
    return iPin >= 0 && iHover > iPin;
  })(), "\u9489\u4F4F\u5FC5\u987B\u5728\u60AC\u505C\u4E4B\u524D\uFF0C\u5426\u5219\u9F20\u6807\u4E00\u52A8\u5C31\u88AB\u8986\u76D6");
  ok("G3 \u2605\u9489\u4F4F\u65F6\u4E0D\u518D\u5199 hoverAt\uFF08\u7532\uFF1A\u6846\u5B8C\u5168\u4E0D\u52A8\uFF09", /if \(pinnedAt\) return;/.test(img));
  ok("G4 \u2605\u70B9\u51FB\u5207\u6362\u9489\u4F4F/\u89E3\u9664\uFF08A\uFF1A\u518D\u70B9\u4E00\u4E0B\uFF09", /if \(pinnedAt\) \{[\s\S]{0,200}setPinnedAt\(null\)/.test(img));
  ok("G5 \u89E3\u9664\u65F6\u65E0\u7F1D\u8DDF\u4E0A\u9F20\u6807\uFF08\u7528 lastHoverRef\uFF09", /lastHoverRef\.current/.test(img));
  ok("G6 \u2605\u6362\u56FE/\u6362\u884C\u6E05\u9489\u4F4F\uFF08\u2462\uFF1A\u4E0D\u8981\u5B9A\u4F4F\uFF09", /setPinnedAt\(null\);\s*\n\s*lastHoverRef\.current = null;/.test(img));
  ok("G7 \u70B9\u5728\u6846/\u6309\u94AE\u4E0A\u4E0D\u7B97\u70B9\u56FE\u7247", /closest\("\.image-highlight-box, button"\)/.test(img));
  ok("G8 \u2605\u56FE\u7247\u533A\u6709 data-no-card-drag\uFF08\u5426\u5219 onClick \u6C38\u8FDC\u4E0D\u89E6\u53D1\uFF09", /data-no-card-drag="1"[\s\S]{0,400}onClick=\{onWrapClick\}/.test(img));
  ok("G9 \u9489\u4F4F\u4F4D\u7F6E\u5939\u5728\u56FE\u7247\u663E\u793A\u533A\u5185\uFF08\u4E0D\u4F1A\u8DD1\u51FA\u56FE\uFF09", /clampCenter/.test(img));
}
console.log(`[\u653E\u5927\u7A97\u65B9\u4F4D] \u901A\u8FC7 ${pass} \u6761${fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : ""}`);
if (fail) process.exit(1);
