// Optional local check. Only connect to the fresh Chrome process started here.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const home = 'http://127.0.0.1:4173/';

export async function until(check, description) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await check();
    if (result) return result;
    await delay(100);
  }
  throw new Error('Timed out waiting for ' + description);
}

export async function inChrome(check) {
  const html = await fetch(home, { redirect: 'error' }).then(r => r.text());
  assert.equal(html, await readFile(path.join(root, 'index.html'), 'utf8'));
  const profile = await mkdtemp(path.join(root, '.homekeep-check-'));
  const exe = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = spawn(exe, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--disable-extensions', '--disable-default-apps', '--disable-background-networking',
    '--disable-component-update', '--disable-domain-reliability', '--no-pings',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'
  ], { windowsHide: true, stdio: 'ignore', env: { ...process.env, TEMP: profile, TMP: profile } });
  let failure, socket, send;
  browser.on('error', error => { failure = error; });
  const exited = new Promise(resolve => browser.once('close', resolve));
  try {
    const port = await until(async () => {
      if (failure) throw failure;
      if (browser.exitCode !== null) throw new Error('Chrome exited with ' + browser.exitCode);
      const info = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      return Number(info.split('\n')[0]);
    }, 'new Chrome instance');
    const host = '127.0.0.1:' + port;
    const tab = await until(async () => {
      const pages = await fetch('http://' + host + '/json/list', { redirect: 'error' }).then(r => r.json());
      return pages.find(p => p.type === 'page' && p.url === 'about:blank');
    }, 'fresh tab');
    assert.ok(tab.webSocketDebuggerUrl.startsWith('ws://' + host + '/devtools/page/'));
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await once(socket, 'open', { signal: AbortSignal.timeout(8000) });
    let id = 0;
    const pending = new Map();
    const events = [];
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) pending.get(message.id)?.(message);
      if (['Page.fileChooserOpened', 'Page.javascriptDialogOpening', 'Runtime.exceptionThrown'].includes(message.method)) {
        events.push(message);
      }
    };
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const n = ++id;
      const timer = setTimeout(() => reject(new Error('Timeout: ' + method)), 8000);
      pending.set(n, ({ result, error }) => {
        clearTimeout(timer);
        pending.delete(n);
        if (error) reject(new Error(method + ': ' + error.message));
        else resolve(result);
      });
      socket.send(JSON.stringify({ id: n, method, params }));
    });
    console.log((await send('Browser.getVersion')).product);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.bringToFront');
    await check(send, events, profile);
    assert.deepEqual(events.filter(e => e.method === 'Runtime.exceptionThrown'), []);
  } finally {
    if (socket?.readyState === WebSocket.OPEN) {
      await send('Browser.close').catch(() => {});
      socket.close();
    }
    if (await Promise.race([exited, delay(4000, 'timeout', { ref: false })]) === 'timeout') {
      browser.kill();
      await exited;
    }
    assert.equal(path.dirname(profile), path.resolve(root));
    assert.ok(path.basename(profile).startsWith('.homekeep-check-'));
    await rm(profile, { recursive: true, maxRetries: 5, retryDelay: 300 });
  }
}
