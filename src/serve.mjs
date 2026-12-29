// 만든 화면을 내 컴퓨터에서 봅니다. PORT의 기본값은 4173입니다.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = { '.ttf': 'font/ttf', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ics': 'text/calendar; charset=utf-8' };
export function serve(dir, port = 0) {
  const server = createServer(async (req, res) => {
    let path, url;
    try { url = new URL(req.url, 'http://x'); path = posix.normalize(decodeURIComponent(url.pathname).replaceAll('\\', '/')); } catch { path = '/404.html'; }
    const send = (status, file, body) => { res.writeHead(status, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(body); };
    for (const file of [path.endsWith('/') ? path + 'index.html' : path]) try { return send(200, file, await readFile(join(dir, file))); } catch {}
    if (!path.endsWith('/') && await stat(join(dir,path,'index.html')).then(s=>s.isFile(),()=>false)) {
      const location = path.split('/').map(encodeURIComponent).join('/') + '/' + url.search;
      res.writeHead(308, { location }); return res.end();
    }
    send(404, '/404.html', await readFile(join(dir, '404.html')).catch(() => '없는 화면입니다'));
  });
  return new Promise(ok => server.listen(port, '127.0.0.1', () => ok(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(join(dirname(fileURLToPath(import.meta.url)), '../dist'), Number(process.env.PORT) || 4173);
  console.log(`http://localhost:${server.address().port}`);
}
