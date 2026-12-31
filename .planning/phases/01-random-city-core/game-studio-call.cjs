/* Stdio MCP JSON-RPC caller for the game-studio MCP server.
   Usage: node game-studio-call.cjs <toolName> <jsonArguments>
   Relies on ELECTRON_RUN_AS_NODE=1 so process.execPath runs as plain Node. */
'use strict';
const { spawn } = require('node:child_process');

const SERVER = 'C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/plugins/game-studio/scripts/mcp-server.mjs';
const [toolName, argsJson] = process.argv.slice(2);
if (!toolName) {
  console.error('usage: game-studio-call.cjs <toolName> <jsonArguments>');
  process.exit(2);
}
let toolArguments = {};
if (argsJson) {
  if (argsJson.trim().startsWith('{')) {
    try { toolArguments = JSON.parse(argsJson); }
    catch (error) { console.error('bad json arguments: ' + error.message); process.exit(2); }
  } else {
    try { toolArguments = JSON.parse(require('node:fs').readFileSync(argsJson, 'utf8')); }
    catch (error) { console.error('cannot read json arguments file: ' + error.message); process.exit(2); }
  }
}

const child = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'inherit'], env: process.env });
let buffer = '';
const pending = new Map();
let finished = false;

function send(message) {
  child.stdin.write(JSON.stringify(message) + '\n');
}

child.stdout.on('data', chunk => {
  buffer += chunk.toString('utf8');
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    let message;
    try { message = JSON.parse(line); } catch { continue; }
    if (message.id !== undefined && pending.has(message.id)) {
      const resolve = pending.get(message.id);
      pending.delete(message.id);
      resolve(message);
    }
  }
});

function request(id, method, params) {
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    send({ jsonrpc: '2.0', id, method, params });
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error('timeout waiting for ' + method)); }
    }, 300000);
  });
}

(async () => {
  const init = await request(1, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'phase1-driver', version: '1.0.0' }
  });
  if (init.error) throw new Error('initialize failed: ' + JSON.stringify(init.error));
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const call = await request(2, 'tools/call', { name: toolName, arguments: toolArguments });
  finished = true;
  child.kill();
  if (call.error) {
    console.error(JSON.stringify(call.error, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(call.result, null, 2));
  process.exit(0);
})().catch(error => {
  if (!finished) child.kill();
  console.error(String(error && error.stack || error));
  process.exit(1);
});
