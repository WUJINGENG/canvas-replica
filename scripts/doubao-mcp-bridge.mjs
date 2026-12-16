import { pathToFileURL } from 'node:url';

// Doubao / 外部 Agent STDIO 入口：读后端 enable 写出的 runtime 文件，再交给本仓库 mcp-stdio-bridge。
const runtime =
  process.env.MCP_RUNTIME_FILE ||
  'D:\\应用盘\\CostPro-Backend-V2\\data\\mcpRuntime10589.json';
process.env.MCP_RUNTIME_FILE = runtime;

const stdio = new URL('./mcp-stdio-bridge.mjs', import.meta.url);
await import(stdio.href);
