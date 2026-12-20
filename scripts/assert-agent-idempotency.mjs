// src/app/editor/agent/runtime/idempotency.ts
function createIdempotencyStore() {
  const map = /* @__PURE__ */ new Map();
  return {
    get: (requestId) => {
      const id = String(requestId || "").trim();
      if (!id) return void 0;
      return map.get(id);
    },
    setSuccess: (requestId, result) => {
      const id = String(requestId || "").trim();
      if (!id || !result?.ok) return;
      if (result.requiresConfirmation) return;
      map.set(id, result);
    },
    clear: () => map.clear()
  };
}
function asReplay(result) {
  const details = typeof result.details === "object" && result.details ? { ...result.details } : {};
  return {
    ...result,
    message: result.message || "\u5DF2\u6309\u76F8\u540C requestId \u8FD4\u56DE\u4E0A\u6B21\u7ED3\u679C\uFF08\u672A\u91CD\u590D\u6267\u884C\uFF09\u3002",
    details: { ...details, replayed: true }
  };
}

// scripts/assert-agent-idempotency.ts
var failed = 0;
function ok(name, cond) {
  if (!cond) {
    console.error("FAIL", name);
    failed += 1;
  } else console.log("ok", name);
}
var store = createIdempotencyStore();
store.setSuccess("r1", { ok: true, message: "created", nodeIds: ["n1"] });
ok("stores success", store.get("r1")?.message === "created");
store.setSuccess("r2", { ok: false, message: "nope" });
ok("ignores failed", store.get("r2") === void 0);
store.setSuccess("r3", { ok: true, message: "need", requiresConfirmation: true });
ok("ignores confirmation", store.get("r3") === void 0);
var replayed = asReplay({ ok: true, message: "created", nodeIds: ["n1"] });
ok("replay flag", !!replayed.details?.replayed);
if (failed) process.exit(1);
console.log("assert-agent-idempotency: all passed");
