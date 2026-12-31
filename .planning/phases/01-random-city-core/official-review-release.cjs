'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PHASE = 'D:/Personal/game/.planning/phases/01-random-city-core';
const PROJECT = 'D:/Personal/game/feicheng-shichao';
const SERVER = 'C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/plugins/game-studio/scripts/mcp-server.mjs';
const red = process.argv.includes('--red');
const write = (name, value) => fs.writeFileSync(path.join(PHASE, name), JSON.stringify(value, null, 2) + '\n', 'utf8');

(async () => {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '';
  let stderr = '';
  const pending = new Map();
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.stdout.on('data', chunk => {
    buffer += chunk;
    for (;;) {
      const index = buffer.indexOf('\n');
      if (index < 0) break;
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try {
        const message = JSON.parse(line);
        const resolve = pending.get(message.id);
        if (resolve) { pending.delete(message.id); resolve(message); }
      } catch {}
    }
  });
  const call = (method, params, id, timeoutMs = 110000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`MCP timeout ${method} ${stderr}`)), timeoutMs);
    pending.set(id, message => { clearTimeout(timer); resolve(message); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const tool = async (id, name, args) => {
    const response = await call('tools/call', { name, arguments: args }, id);
    if (response.error || (response.result && response.result.isError)) throw new Error(`${name} failed ${JSON.stringify(response)} ${stderr}`);
    return response;
  };
  await call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'phase1-review-release', version: '1' } }, 1);
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');
  const build = await tool(2, 'game_studio_build', { path: PROJECT, note: red ? 'WR-01/WR-02 RED test-only baseline' : 'WR-01/WR-02 fixed release', workspaceDir: 'D:/Personal/game' });
  write(red ? '01-review-red-build.json' : '01-final-build.json', { response: build });
  if (red) {
    process.stdout.write(JSON.stringify({ build: build.result.structuredContent }, null, 2) + '\n');
    child.kill();
    return;
  }
  const playtests = {};
  let id = 3;
  for (const platform of ['web', 'wechat', 'taptap']) {
    const response = await tool(id++, 'game_studio_playtest', { path: PROJECT, seconds: 15, portrait: false, platform, workspaceDir: 'D:/Personal/game' });
    playtests[platform] = response;
    write(platform === 'web' ? '01-official-playtest.json' : `01-official-playtest-${platform}.json`, { response });
  }
  write('01-official-playtests.json', { responses: playtests });
  const primary = await tool(id++, 'game_studio_export', { path: PROJECT, name: 'phase1-city-core', workspaceDir: 'D:/Personal/game' });
  write('01-export-result.json', { response: primary });
  write('01-final-export.json', { response: primary });
  const skeleton = await tool(id++, 'game_studio_export', { path: PROJECT, name: 'phase1-skeleton', workspaceDir: 'D:/Personal/game' });
  write('01-export-skeleton-result.json', { response: skeleton });
  write('01-final-export-skeleton.json', { response: skeleton });
  process.stdout.write(JSON.stringify({ build: build.result.structuredContent, playtests: Object.fromEntries(Object.entries(playtests).map(([key, value]) => [key, value.result.structuredContent])), exports: { primary: primary.result.structuredContent, skeleton: skeleton.result.structuredContent } }, null, 2) + '\n');
  child.kill();
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
