import { CanvasNodeAmbiguityError } from "../src/app/editor/agent/types";
import {
  CanvasRiskConfirmError,
  confirmationFromAmbiguity,
  confirmationFromRisk,
  requireRiskConfirm,
  RISK_CONFIRM_ARG,
  RISK_CONFIRM_TOKEN,
  stripModelConfirmFlags,
} from "../src/app/editor/agent/runtime/confirmation";
let failed = 0;
function ok(name: string, cond: boolean) {
  if (!cond) { console.error('FAIL', name); failed += 1; } else console.log('ok', name);
}
try {
  requireRiskConfirm({}, "danger");
  ok("should throw", false);
} catch (e) {
  ok('throws risk', e instanceof CanvasRiskConfirmError);
}
requireRiskConfirm({ [RISK_CONFIRM_ARG]: RISK_CONFIRM_TOKEN }, 'danger');
ok('passes when confirmed', true);
const amb = confirmationFromAmbiguity("1", "canvas_rename_node", {}, new CanvasNodeAmbiguityError([{ nodeId: "a", title: "A", kind: "bom" }]));
ok("ambiguity kind", amb.kind === "pick-node");
const risk = confirmationFromRisk("2", "canvas_delete_nodes", {}, new CanvasRiskConfirmError("确认删除"));
ok("risk kind", risk.kind === "confirm-risk");
ok('risk arg', risk.selectionArgument === RISK_CONFIRM_ARG);
const args: Record<string, unknown> = { [RISK_CONFIRM_ARG]: RISK_CONFIRM_TOKEN, confirmed: true };
stripModelConfirmFlags(args);
ok('strips flags', args[RISK_CONFIRM_ARG] === undefined && args.confirmed === undefined);
if (failed) process.exit(1);
console.log("assert-agent-confirm: all passed");
