import { createIdempotencyStore, asReplay } from "../src/app/editor/agent/runtime/idempotency";
let failed = 0;
function ok(name: string, cond: boolean) {
  if (!cond) { console.error('FAIL', name); failed += 1; } else console.log('ok', name);
}
const store = createIdempotencyStore();
store.setSuccess("r1", { ok: true, message: "created", nodeIds: ["n1"] });
ok("stores success", store.get("r1")?.message === "created");
store.setSuccess("r2", { ok: false, message: "nope" });
ok("ignores failed", store.get("r2") === undefined);
store.setSuccess("r3", { ok: true, message: "need", requiresConfirmation: true });
ok("ignores confirmation", store.get("r3") === undefined);
const replayed = asReplay({ ok: true, message: "created", nodeIds: ["n1"] });
ok("replay flag", !!(replayed.details as { replayed?: boolean })?.replayed);
if (failed) process.exit(1);
console.log("assert-agent-idempotency: all passed");
