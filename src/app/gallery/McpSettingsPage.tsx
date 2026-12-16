/**
 * 画廊「设置 → MCP」—— 本机 MCP 开关与配置复制（对标 Toonflow）
 * token 只在用户点击「复制」时写入剪贴板，不打日志、不落截图文案。
 */
import { useCallback, useEffect, useState } from "react";
import { V } from "@/shared/scopes";
import { requestBase } from "../platform/backend";

type McpStatus = {
  success?: boolean;
  enabled?: boolean;
  url?: string | null;
  hasToken?: boolean;
  runtimeFile?: string | null;
  bridges?: { canvasId: string; updatedAt: number }[];
};

export function McpSettingsPage() {
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [token, setToken] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    const s = await requestBase<McpStatus>("/api", "/mcp/status", { method: "GET" });
    setStatus(s);
  }, []);

  useEffect(() => {
    void refresh().catch((e) => setNote(e instanceof Error ? e.message : String(e)));
  }, [refresh]);

  const enable = async () => {
    setBusy(true);
    setNote("");
    try {
      const res = await requestBase<{ success?: boolean; token?: string; url?: string }>("/api", "/mcp/enable", {
        method: "POST",
        body: "{}",
      });
      if (res.token) setToken(res.token);
      await refresh();
      setNote("已启用本机 MCP");
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setNote("");
    try {
      await requestBase("/api", "/mcp/disable", { method: "POST", body: "{}" });
      setToken("");
      await refresh();
      setNote("已关闭 MCP");
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const rotate = async () => {
    setBusy(true);
    setNote("");
    try {
      const res = await requestBase<{ token?: string }>("/api", "/mcp/rotate-token", { method: "POST", body: "{}" });
      if (res.token) setToken(res.token);
      await refresh();
      setNote("已轮换 token（请重新复制配置）");
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copyConfig = async () => {
    const url = status?.url || "http://127.0.0.1:3001/api/mcp/http";
    let t = token;
    if (!t) {
      // enable returns token; if already enabled without local copy, rotate to reveal a fresh one
      const res = await requestBase<{ token?: string }>("/api", "/mcp/rotate-token", { method: "POST", body: "{}" });
      t = res.token || "";
      setToken(t);
      await refresh();
    }
    const snippet = JSON.stringify(
      {
        mcpServers: {
          "canvas-replica": {
            url: url,
            headers: { Authorization: "Bearer " + t },
          },
        },
        stdio: {
          command: "node",
          args: ["scripts/mcp-stdio-bridge.mjs"],
          env: { MCP_URL: url, MCP_TOKEN: t },
        },
      },
      null,
      2,
    );
    await navigator.clipboard.writeText(snippet);
    setNote("已复制 MCP 配置到剪贴板（请妥善保管 token）");
  };

  const enabled = !!status?.enabled;
  const bridges = status?.bridges || [];

  return (
    <div className="gallery-main" {...V}>
      <header className="gallery-main-head" {...V}>
        <p className="eyebrow" {...V}>SETTINGS</p>
        <h1 {...V}>MCP</h1>
        <p className="subtitle" {...V}>
          本机网关（仅 127.0.0.1）。外部 Agent 只能操作浏览器当前已打开并注册的画布；高风险写入需二次 confirmToken。
        </p>
      </header>
      <div className="gallery-main-body" style={{ padding: 24, maxWidth: 720 }} {...V}>
        <p {...V}>状态：{enabled ? "已启用" : "未启用"}{status?.url ? ` · ${status.url}` : ""}</p>
        <p {...V}>已注册画布：{bridges.length ? bridges.map((b) => b.canvasId).join("、") : "无（请先打开一张画布）"}</p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 16 }} {...V}>
          <button type="button" disabled={busy || enabled} onClick={() => void enable()} {...V}>
            启用
          </button>
          <button type="button" disabled={busy || !enabled} onClick={() => void disable()} {...V}>
            关闭
          </button>
          <button type="button" disabled={busy || !enabled} onClick={() => void rotate()} {...V}>
            轮换 token
          </button>
          <button type="button" disabled={busy || !enabled} onClick={() => void copyConfig()} {...V}>
            复制配置
          </button>
        </div>
        {note ? <p style={{ marginTop: 16 }} {...V}>{note}</p> : null}
      </div>
    </div>
  );
}
