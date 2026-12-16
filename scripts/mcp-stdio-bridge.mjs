#!/usr/bin/env node
// CanvasReplica STDIO bridge for Doubao custom connector.
// Speaks MCP JSON-RPC on stdio, same role as Toonflow packages/mcp/src/stdio.ts:
// read the runtime file, connect to the local gateway with its bearer token,
// and proxy initialize / tools/list / tools/call.
// CanvasReplica gateway is REST (/tools/list, /tools/call), not Streamable HTTP,
// so this process translates instead of using the MCP HTTP client.
import fs from 'node:fs';
import path from 'node:path';

function argValue(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return '';
}

function loadConfig() {
  const runtime = argValue('--runtime') || process.env.MCP_RUNTIME_FILE || '';
  if (runtime) {
    if (!fs.existsSync(runtime)) throw new Error('MCP 未启用：找不到运行信息文件');
    const j = JSON.parse(fs.readFileSync(runtime, 'utf8'));
    if (j.pid) {
      try { process.kill(j.pid, 0); } catch { throw new Error('运行信息对应的服务已退出'); }
    }
    return { url: j.url, token: j.token };
  }
  return { url: process.env.MCP_URL, token: process.env.MCP_TOKEN };
}

let cfg;
try {
  cfg = loadConfig();
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
if (!cfg.url || !cfg.token) {
  console.error('请指定 --runtime，或设置 MCP_RUNTIME_FILE / MCP_URL 与 MCP_TOKEN');
  process.exit(1);
}
{
  const url = new URL(cfg.url);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (!local) {
    console.error('运行信息文件只允许指向本机');
    process.exit(1);
  }
}

function redact(message) {
  let s = String(message ?? '');
  if (cfg.token) s = s.split(cfg.token).join('<redacted>');
  return s;
}

async function http(pathname, init) {
  const base = String(cfg.url).replace(/\/$/, '');
  const res = await fetch(base + pathname, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + cfg.token,
      ...(init && init.headers ? init.headers : {}),
    },
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok) throw new Error(body.message || ('HTTP ' + res.status));
  return body;
}


function expandImportFilePaths(args) {
  if (!args || typeof args !== 'object') return args;
  const next = { ...args };
  const fill = (item) => {
    if (!item || typeof item !== 'object') return item;
    const out = { ...item };
    const fp = typeof out.filePath === 'string' ? out.filePath.trim() : '';
    if (fp && (out.contentBase64 == null || out.contentBase64 === '')) {
      if (!path.isAbsolute(fp)) throw new Error('filePath 必须是绝对路径');
      if (!fs.existsSync(fp)) throw new Error('找不到文件：' + fp);
      const buf = fs.readFileSync(fp);
      if (buf.length > 25 * 1024 * 1024) throw new Error('文件超过 25 MB：' + fp);
      out.contentBase64 = buf.toString('base64');
      if (!out.fileName) out.fileName = path.basename(fp);
    }
    delete out.filePath;
    return out;
  };
  if (Array.isArray(next.files)) next.files = next.files.map(fill);
  else Object.assign(next, fill(next));
  delete next.filePath;
  return next;
}

function toMcpTools(tools) {
  return (tools || []).map((t) => {
    const fn = t && t.function ? t.function : t;
    const schema = fn.parameters || fn.inputSchema || { type: 'object' };
    return {
      name: fn.name,
      description: fn.description || fn.name,
      inputSchema: schema && typeof schema === 'object' ? { ...schema, type: schema.type || 'object' } : { type: 'object' },
    };
  }).filter((t) => t.name);
}

function toMcpResult(body) {
  if (body && Array.isArray(body.content)) return body;
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? null);
  const isError = body && (body.success === false || body.ok === false);
  return {
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  };
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handle(msg) {
  if (!msg || typeof msg !== 'object') return;
  const id = msg.id;
  const method = msg.method;
  const notify = id === undefined || id === null;
  try {
    if (method === 'initialize') {
      const requested = msg.params && msg.params.protocolVersion;
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: typeof requested === 'string' ? requested : '2024-11-05',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'canvasreplica', version: '0.0.0' },
        },
      });
      return;
    }
    if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;
    if (method === 'ping') {
      if (!notify) send({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (method === 'tools/list') {
      const body = await http('/tools/list', { method: 'GET' });
      send({ jsonrpc: '2.0', id, result: { tools: toMcpTools(body.tools) } });
      return;
    }
    if (method === 'tools/call') {
      const params = msg.params || {};
      let args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      if (params.name === 'canvas_import_files') args = expandImportFilePaths(args);
      const body = await http('/tools/call', {
        method: 'POST',
        body: JSON.stringify({
          name: params.name,
          arguments: args,
          target: params.target || args.target,
          confirmToken: params.confirmToken,
          requestId: params.requestId,
        }),
      });
      send({ jsonrpc: '2.0', id, result: toMcpResult(body) });
      return;
    }
    if (!notify) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  } catch (e) {
    if (!notify) send({ jsonrpc: '2.0', id, error: { code: -32000, message: redact(e instanceof Error ? e.message : e) } });
  }
}

let buf = Buffer.alloc(0);
function consume() {
  while (buf.length) {
    const headerEnd = buf.indexOf('\r\n\r\n');
    const asText = buf.toString('utf8');
    if (/^content-length:/i.test(asText) && headerEnd >= 0) {
      const header = buf.slice(0, headerEnd).toString('utf8');
      const m = /content-length:\s*(\d+)/i.exec(header);
      const len = m ? Number(m[1]) : 0;
      const start = headerEnd + 4;
      if (buf.length < start + len) return;
      const payload = buf.slice(start, start + len).toString('utf8');
      buf = buf.slice(start + len);
      try { void handle(JSON.parse(payload)); } catch { /* ignore bad frame */ }
      continue;
    }
    const nl = buf.indexOf('\n');
    if (nl < 0) return;
    const line = buf.slice(0, nl).toString('utf8').replace(/\r$/, '').trim();
    buf = buf.slice(nl + 1);
    if (!line || /^content-length:/i.test(line)) continue;
    try { void handle(JSON.parse(line)); } catch { /* ignore bad line */ }
  }
}

process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  consume();
});
let pending = 0;
let stdinEnded = false;
function maybeExit() {
  if (stdinEnded && pending === 0) process.exit(0);
}
const handleNow = handle;
handle = async function(msg) {
  pending += 1;
  try { await handleNow(msg); }
  finally { pending -= 1; maybeExit(); }
};
process.stdin.on('end', () => { stdinEnded = true; maybeExit(); });
