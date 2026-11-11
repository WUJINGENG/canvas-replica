// src/app/editor/business/flow/source.ts
function inboundConnections(connections, nodeId) {
  return connections.filter((c) => c.to === nodeId);
}
function collectInboundSources(nodes, connections, nodeId, producers) {
  const ctx = { nodes, connections, producers };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (const conn2 of inboundConnections(connections, nodeId)) {
    const upstream = byId.get(conn2.from);
    if (!upstream) continue;
    const produce = producers.get(nodeTypeOf(upstream));
    if (!produce) continue;
    for (const source of produce(upstream, ctx)) {
      out.push({
        ...source,
        // 端口记录**这条线**的端口（同一节点被不同端口连时语义不同）
        fromPort: String(conn2.fromPort || source.fromPort || ""),
        // 落在接收方的哪个入口（端口契约据此过滤）
        toPort: String(conn2.toPort ?? "")
      });
    }
  }
  return out;
}
function sourcesOfPort(sources, portId) {
  return sources.filter((s) => String(s.toPort ?? "") === portId);
}
function sourcesAtPort(nodes, connections, nodeId, producers, portId) {
  return sourcesOfPort(collectInboundSources(nodes, connections, nodeId, producers), portId);
}
function nodeTypeOf(node2) {
  return String(node2.nodeType || "").split(".").pop() ?? "";
}

// scripts/assert-sources-at-port.ts
var pass = 0;
var fail = 0;
var ok = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    return;
  }
  fail += 1;
  console.log(`  \u2717 ${name}${extra === void 0 ? "" : "  " + JSON.stringify(extra)}`);
};
var eq = (name, actual, expect) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expect);
  ok(`${name}\uFF08\u671F\u671B ${b}\uFF0C\u5B9E\u9645 ${a}\uFF09`, a === b);
};
var node = (id, nodeType) => ({ id, nodeType });
var conn = (from, to, fromPort, toPort) => ({ id: `${from}->${to}:${toPort}`, from, to, fromPort, toPort, kind: "flow" });
var mkProducer = (spec) => {
  const produce = (n) => {
    const list = spec[String(n.id)] ?? [];
    return list.map((x) => ({
      fromNodeId: String(n.id),
      fromPort: "",
      sourceKind: x.kind,
      identity: x.identity,
      payload: { mark: `${n.id}:${x.identity}` }
    }));
  };
  return produce;
};
var NODES = [node("A", "infinite-canvas.review"), node("B", "infinite-canvas.dxf"), node("T", "infinite-canvas.nesting")];
var PRODUCERS = /* @__PURE__ */ new Map([
  ["review", mkProducer({ A: [{ kind: "rows", identity: "a1" }, { kind: "rows", identity: "a2" }] })],
  ["dxf", mkProducer({ B: [{ kind: "dxf", identity: "b1" }] })]
]);
var marks = (list) => list.map((s) => s.payload.mark);
{
  const conns = [conn("A", "T", "rows", "rows"), conn("B", "T", "parts", "parts")];
  const atRows = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows");
  const atParts = sourcesAtPort(NODES, conns, "T", PRODUCERS, "parts");
  eq("A1 rows \u53E3\u53EA\u62FF\u5230 A \u7684\u4E24\u4EFD", marks(atRows), ["A:a1", "A:a2"]);
  eq("A2 parts \u53E3\u53EA\u62FF\u5230 B \u7684\u4E00\u4EFD", marks(atParts), ["B:b1"]);
  eq("A3 \u4E0D\u4E32\u5473\uFF08rows \u53E3\u91CC\u6CA1\u6709 B\uFF09", atRows.some((s) => s.fromNodeId === "B"), false);
  eq("A4 \u4E0D\u4E32\u5473\uFF08parts \u53E3\u91CC\u6CA1\u6709 A\uFF09", atParts.some((s) => s.fromNodeId === "A"), false);
  eq("A5 \u7A7A\u53E3\u7684\u7EBF \u2192 \u7A7A\u6570\u7EC4", sourcesAtPort(NODES, conns, "T", PRODUCERS, "util"), []);
  eq("A6 \u65E0\u5165\u7EBF\u8282\u70B9 \u2192 \u7A7A\u6570\u7EC4", sourcesAtPort(NODES, [], "T", PRODUCERS, "rows"), []);
}
{
  const twoUpstreams = [conn("A", "T", "rows", "rows"), conn("B", "T", "rows", "rows")];
  const got = sourcesAtPort(NODES, twoUpstreams, "T", PRODUCERS, "rows");
  eq("B1 \u540C\u53E3\u4E24\u4E2A\u4E0A\u6E38 \u2192 \u5168\u7ED9\uFF082+1 \u4EFD\uFF09", marks(got).sort(), ["A:a1", "A:a2", "B:b1"].sort());
  const dupLines = [conn("A", "T", "rows", "rows"), conn("A", "T", "rows", "rows")];
  const dup = sourcesAtPort(NODES, dupLines, "T", PRODUCERS, "rows");
  eq("B2 \u540C\u4E00\u6761\u7EBF\u63A5\u4E24\u6B21 \u2192 \u4E0D\u53BB\u91CD\uFF084 \u4EFD\uFF09", dup.length, 4);
  ok("B3 \u8EAB\u4EFD\u76F8\u540C\u7684\u6E90\u539F\u6837\u4FDD\u7559\uFF08\u53BB\u91CD\u4E0D\u662F\u8BFB\u53D6\u7AEF\u7684\u4E8B\uFF09", dup.filter((s) => s.identity === "a1").length === 2);
  const ordered = sourcesAtPort(
    NODES,
    [conn("B", "T", "parts", "rows"), conn("A", "T", "rows", "rows")],
    "T",
    PRODUCERS,
    "rows"
  );
  eq("B4 \u987A\u5E8F = \u8FDE\u7EBF\u987A\u5E8F\uFF08\u4E0D\u91CD\u6392\uFF09", marks(ordered), ["B:b1", "A:a1", "A:a2"]);
}
{
  const conns = [conn("A", "T", "rows", "rows"), conn("B", "T", "parts", "parts")];
  const all = collectInboundSources(NODES, conns, "T", PRODUCERS);
  eq("C1 \u4E0D\u4F20\u7AEF\u53E3 \u2192 \u5168\u90E8\u5165\u7EBF\uFF083 \u4EFD\uFF09", all.length, 3);
  const viaPort = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows");
  ok("C2 \u4F20\u7AEF\u53E3 \u2192 \u662F\u65E7\u884C\u4E3A\u7684\u5B50\u96C6", viaPort.length < all.length);
  const fromPorts = sourcesAtPort(NODES, conns, "T", PRODUCERS, "rows").map((s) => s.fromPort);
  eq("C3 fromPort \u53D6\u81EA\u8FDE\u7EBF\uFF08\u4E0D\u662F\u731C\u7684\uFF09", [...new Set(fromPorts)], ["rows"]);
}
console.log(`
[\u7AEF\u53E3\u8BFB\u53D6] \u901A\u8FC7 ${pass} \u6761` + (fail ? `\uFF0C\u5931\u8D25 ${fail} \u6761` : "\uFF0C\u5168\u90E8\u901A\u8FC7 \u2705"));
if (fail) process.exit(1);
