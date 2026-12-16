import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendApi = path.resolve(root, '../CostPro-Backend-V2/src/routes/api.js');
const backendCtl = path.resolve(root, '../CostPro-Backend-V2/src/controllers/mcpController.js');
const bridge = path.resolve(root, 'src/app/editor/agent/mcp/bridge.ts');
const stdio = path.resolve(root, 'scripts/mcp-stdio-bridge.mjs');
function ok(name, cond) { if (!cond) { console.error('FAIL', name); process.exitCode = 1; } else console.log('ok', name); }
ok('bridge.ts', fs.existsSync(bridge));
ok('stdio bridge', fs.existsSync(stdio));
if (fs.existsSync(backendApi)) {
  const api = fs.readFileSync(backendApi, 'utf8');
  ok('api mcp enable', api.includes('/mcp/enable'));
  ok('api mcp http call', api.includes('/mcp/http/tools/call'));
  ok('api bridge poll', api.includes('/mcp/bridge/poll'));
} else console.warn('skip backend api');
if (fs.existsSync(backendCtl)) {
  const ctl = fs.readFileSync(backendCtl, 'utf8');
  ok('controller auth', /bearer/i.test(ctl));
  ok('controller register', ctl.includes('bridgeRegister'));
} else console.warn('skip backend controller');

const importTs = path.resolve(root, 'src/app/editor/agent/tools/import.ts');
const orch = path.resolve(root, 'src/app/editor/agent/orchestrator.ts');
const stdioSrc = fs.readFileSync(stdio, 'utf8');
ok('import tool exported', fs.existsSync(importTs) && fs.readFileSync(importTs, 'utf8').includes('canvas_import_files'));
ok('orchestrator wires IMPORT_TOOLS', fs.readFileSync(orch, 'utf8').includes('IMPORT_TOOLS'));
ok('stdio expands filePath', stdioSrc.includes('expandImportFilePaths'));
if (fs.existsSync(backendCtl)) {
  const ctl2 = fs.readFileSync(backendCtl, 'utf8');
  ok('backend catalog lists canvas_import_files', ctl2.includes('canvas_import_files'));
}

console.log('assert-mcp-surface done');
