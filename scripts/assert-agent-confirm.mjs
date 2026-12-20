// src/app/editor/agent/types.ts
var CanvasNodeAmbiguityError = class extends Error {
  constructor(candidates, selectionArgument = "nodeId") {
    super(`\u8282\u70B9\u5B9A\u4F4D\u4E0D\u552F\u4E00\uFF0C\u5171\u627E\u5230 ${candidates.length} \u4E2A\u5019\u9009\u3002`);
    this.candidates = candidates;
    this.selectionArgument = selectionArgument;
    this.code = "CANVAS_NODE_AMBIGUOUS";
    this.name = "CanvasNodeAmbiguityError";
  }
};

// src/app/editor/agent/runtime/confirmation.ts
var RISK_CONFIRM_ARG = "__userConfirmed";
var RISK_CONFIRM_TOKEN = "__confirm__";
var CanvasRiskConfirmError = class extends Error {
  constructor(summary) {
    super(summary || "\u6B64\u64CD\u4F5C\u9700\u8981\u4F60\u786E\u8BA4\u540E\u624D\u80FD\u6267\u884C\u3002");
    this.summary = summary;
    this.code = "CANVAS_RISK_CONFIRM";
    this.name = "CanvasRiskConfirmError";
  }
};
function requireRiskConfirm(args2, summary) {
  if (args2[RISK_CONFIRM_ARG] === RISK_CONFIRM_TOKEN) return;
  throw new CanvasRiskConfirmError(summary);
}
function stripModelConfirmFlags(args2) {
  delete args2[RISK_CONFIRM_ARG];
  delete args2.__confirm__;
  delete args2.confirmed;
}
function confirmationFromAmbiguity(id, toolName, args2, err) {
  return {
    id,
    kind: "pick-node",
    toolName,
    args: args2,
    candidates: err.candidates,
    selectionArgument: err.selectionArgument || "nodeId"
  };
}
function confirmationFromRisk(id, toolName, args2, err) {
  const tokenCandidate = {
    nodeId: RISK_CONFIRM_TOKEN,
    title: "\u786E\u8BA4\u6267\u884C",
    kind: "confirm",
    summary: err.message
  };
  return {
    id,
    kind: "confirm-risk",
    toolName,
    args: args2,
    candidates: [tokenCandidate],
    selectionArgument: RISK_CONFIRM_ARG,
    riskSummary: err.message
  };
}

// scripts/assert-agent-confirm.ts
var failed = 0;
function ok(name, cond) {
  if (!cond) {
    console.error("FAIL", name);
    failed += 1;
  } else console.log("ok", name);
}
try {
  requireRiskConfirm({}, "danger");
  ok("should throw", false);
} catch (e) {
  ok("throws risk", e instanceof CanvasRiskConfirmError);
}
requireRiskConfirm({ [RISK_CONFIRM_ARG]: RISK_CONFIRM_TOKEN }, "danger");
ok("passes when confirmed", true);
var amb = confirmationFromAmbiguity("1", "canvas_rename_node", {}, new CanvasNodeAmbiguityError([{ nodeId: "a", title: "A", kind: "bom" }]));
ok("ambiguity kind", amb.kind === "pick-node");
var risk = confirmationFromRisk("2", "canvas_delete_nodes", {}, new CanvasRiskConfirmError("\u786E\u8BA4\u5220\u9664"));
ok("risk kind", risk.kind === "confirm-risk");
ok("risk arg", risk.selectionArgument === RISK_CONFIRM_ARG);
var args = { [RISK_CONFIRM_ARG]: RISK_CONFIRM_TOKEN, confirmed: true };
stripModelConfirmFlags(args);
ok("strips flags", args[RISK_CONFIRM_ARG] === void 0 && args.confirmed === void 0);
if (failed) process.exit(1);
console.log("assert-agent-confirm: all passed");
