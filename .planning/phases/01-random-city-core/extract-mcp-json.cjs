const fs = require('node:fs');
const raw = fs.readFileSync(process.argv[2], 'utf8').trim();
const start = raw.indexOf('{');
const end = raw.lastIndexOf('}');
const parsed = JSON.parse(raw.slice(start, end + 1));
fs.writeFileSync(process.argv[3], JSON.stringify(parsed, null, 2) + '\n');
console.log('written', parsed.structuredContent.finalPhase, parsed.structuredContent.errors.length, parsed.structuredContent.runDir);