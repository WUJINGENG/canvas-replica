#!/usr/bin/env node
import fs from 'fs';
import readline from 'readline';

function loadConfig() {
  const runtime = process.env.MCP_RUNTIME_FILE;
  if (runtime && fs.existsSync(runtime)) {
    const j = JSON.parse(fs.readFileSync(runtime, 'utf8'));
    return { url: j.url, token: j.token };
  }
  return { url: process.env.MCP_URL, token: process.env.MCP_TOKEN };
}

const cfg = loadConfig();
if (!cfg.url || !cfg.token) {
  console.error('MCP_URL/MCP_TOKEN or MCP_RUNTIME_FILE required');
  process.exit(1);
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

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const id = msg.id;
  try {
    if (msg.method === 'tools/list') {
      const body = await http('/tools/list', { method: 'GET' });
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result: { tools: body.tools || [] } }) + '\n');
      return;
    }
    if (msg.method === 'tools/call') {
      const name = msg.params && msg.params.name;
      const args = (msg.params && msg.params.arguments) || {};
      const target = msg.params && msg.params.target;
      const confirmToken = msg.params && msg.params.confirmToken;
      const body = await http('/tools/call', {
        method: 'POST',
        body: JSON.stringify({ name, arguments: args, target, confirmToken, requestId: msg.params && msg.params.requestId }),
      });
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result: body }) + '\n');
      return;
    }
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } }) + '\n');
  } catch (e) {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: e.message || String(e) } }) + '\n');
  }
});
