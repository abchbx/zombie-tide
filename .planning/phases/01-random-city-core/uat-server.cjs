const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const phaseDir = __dirname;
const gameDir = path.resolve(phaseDir, '../../../feicheng-shichao');
const routes = new Map([
  ['/', path.join(phaseDir, '01-visual-review.html')],
  ['/phase1-city-core.html', path.join(gameDir, 'export/phase1-city-core.html')]
]);
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = routes.get(pathname);
  if (!file || !fs.existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
server.listen(4173, '0.0.0.0', () => console.log('UAT server listening on port 4173'));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
