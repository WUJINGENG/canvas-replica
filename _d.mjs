// src/app/editor/business/flow/source.ts
function nodeTypeOf(node) {
  return String(node.nodeType || "").split(".").pop() ?? "";
}

// src/app/editor/business/flow/derive.ts
var DERIVERS = /* @__PURE__ */ new Map();
function registerDeriver(nodeType, derive) {
  DERIVERS.set(nodeType, derive);
}
function hasDeriver(node) {
  return DERIVERS.has(nodeTypeOf(node));
}
function deriveNode(node, sources, ctx) {
  const derive = DERIVERS.get(nodeTypeOf(node));
  if (!derive) return null;
  return derive(node, sources, ctx);
}
function flowTaskKeyOf(task) {
  return `${task.kind}|${task.fromNodeId}|${task.targetNodeId}|${"imagePath" in task ? task.imagePath : ""}`;
}
export {
  deriveNode,
  flowTaskKeyOf,
  hasDeriver,
  registerDeriver
};
