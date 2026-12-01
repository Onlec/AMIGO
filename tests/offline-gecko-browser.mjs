// Production shell: compressed HTML, hosting redirects and ordinary reloads in Gecko.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = '';
const zen = process.argv.includes('--zen');
const executable = process.env.GECKO_PATH || (zen ? 'C:\\Program Files\\Zen Browser\\zen.exe' : 'C:\\Program Files\\Mozilla Firefox\\firefox.exe');
const output = await build({ logLevel: 'silent', build: { write: false } });
const files = new Map(output.output.map(item => ['/' + item.fileName, item.type === 'chunk' ? item.code : item.source]));
const profile = await mkdtemp(join(tmpdir(), 'amigo-gecko-refresh-'));
const reports = [];
let finish, fail, browser, timer;
const completed = new Promise((resolve, reject) => { finish = resolve; fail = reject; });
const probe = `<script>
(async () => {
  const stage = Number(sessionStorage.getItem('refresh-step') || 0), errors = [];
  addEventListener('error', event => errors.push(event.message));
  addEventListener('unhandledrejection', event => errors.push(String(event.reason)));
  const selector = stage === 2 || stage === 3 ? '.planner-page input' : '#sv > g';
  for (let tries = 0; tries < 100 && !document.querySelector(selector); tries++) await new Promise(resolve => setTimeout(resolve, 100));
  const rendered = Boolean(document.querySelector(selector));
  if (rendered && stage === 0) {
    await navigator.serviceWorker.ready;
    for (let tries = 0; tries < 100 && !navigator.serviceWorker.controller; tries++) await new Promise(resolve => setTimeout(resolve, 100));
    // A normal online reload must recover even if the cached document is stale/incomplete.
    const key = (await caches.keys()).find(key => key.startsWith('amigo-shell:'));
    const cache = await caches.open(key), url = new URL('index.html', location.href).href;
    const response = await cache.match(url), html = await response.text();
    await cache.put(url, new Response(html.replace('type="module"', 'type="amigo-broken-cache"'), {headers:{'Content-Type':'text/html'}}));
  }
  await fetch('/refresh-report', {method:'POST', body:JSON.stringify({stage, rendered, controlled:Boolean(navigator.serviceWorker.controller), errors, html:document.body.innerText.slice(0,200)})});
  if (!rendered || stage === 4) return;
  sessionStorage.setItem('refresh-step', stage + 1);
  if (stage === 1) location.href = '/?page=planner';
  else if (stage === 3) location.href = '/';
  else location.reload();
})().catch(error => fetch('/refresh-report', {method:'POST', body:JSON.stringify({error:String(error)})}));
</script>`;
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/refresh-report') {
    let body = ''; for await (const chunk of request) body += chunk;
    const report = JSON.parse(body); reports.push(report); response.end('ok');
    if (!report.rendered || report.error) fail(Error(JSON.stringify(report)));
    else if (reports.length === 5) finish();
    return;
  }
  if (path === '/index.html') { response.writeHead(308, {Location:'/'}); response.end(); return; }
  const key = path === '/' ? '/index.html' : path;
  if (!files.has(key)) { response.writeHead(404); response.end(); return; }
  const mime = {js:'text/javascript', css:'text/css', html:'text/html', woff2:'font/woff2', svg:'image/svg+xml'};
  const headers = {'Content-Type':mime[key.split('.').at(-1)] || 'application/octet-stream', 'Cache-Control':'no-store'};
  const html = key === '/index.html';
  if (html) headers['Content-Encoding'] = 'gzip';
  response.writeHead(200, headers);
  response.end(html ? gzipSync(String(files.get(key)).replace('</body>', probe + '</body>')) : files.get(key));
});
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  browser = spawn(executable, ['--headless', '--no-remote', '--profile', profile, 'http://127.0.0.1:' + server.address().port], {windowsHide:true, stdio:'ignore'});
  browser.on('error', fail);
  timer = setTimeout(() => fail(Error('Gecko refresh timed out: ' + JSON.stringify(reports))), 45000);
  await completed;
  assert.deepEqual(reports.map(report => report.stage), [0,1,2,3,4]);
  for (const report of reports) {
    assert.equal(report.controlled, true, JSON.stringify(report));
    assert.deepEqual(report.errors, [], JSON.stringify(report));
  }
  console.log('PASS: ' + (zen ? 'Zen' : 'Firefox') + ' production homepage/planner ordinary reloads with service worker, gzip and index.html redirect.');
} finally {
  clearTimeout(timer); browser?.kill(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => setTimeout(resolve, 1000));
  await rm(profile, {recursive:true, force:true, maxRetries:8, retryDelay:300});
}
