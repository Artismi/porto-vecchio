// [suolo] LE GIUNZIONI DEL SUOLO NEL GAME BOY (squadra/suolo/ANALISI.md): il gioco nel guscio dell'APK (Chromium col profilo del telefono), il
// personaggio portato in ogni vista (x, y, verso h in gradi: 0 = +x, 90 = +z), la camera del gioco alle sue spalle, l'attesa della città vicina,
// la foto e i disegni per fotogramma (misure.txt). Il prima: V7DIR=<la build di prima, coi suoi tasselli>.
//   node strumenti/suolo_tavola.js <cartella>   con VISTE='nome,x,y,h[,zoom];...'   (senza VISTE: resta aperto ed esegue i file .js che
//   compaiono nella cartella, corpo di una funzione async nel frame del gioco; se torna { foto }, scatta)
// Poi: python3 strumenti/suolo_tavola.py <cartella prima> <cartella dopo> <uscita.jpg> "vista:titolo" ...
const path = require('path'), http = require('http'), fs = require('fs');
const { chromium, devices } = require(process.env.PW || '/opt/node-tools/node_modules/playwright-core');
const V7 = process.env.V7DIR || path.resolve(__dirname, '..'), ING = path.resolve(__dirname, '../../android/app/src/main/ingresso');
const CMD = process.argv[2] || process.env.CMD; fs.mkdirSync(CMD, { recursive: true });
const Q_GIOCO = process.env.Q_GIOCO || '';
const TYPES = { '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
const srv = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u === '/') u = '/index.html';
  if (u.includes('/api/')) { res.writeHead(503); res.end(); return; }
  const f = u.startsWith('/gioco/') ? path.join(V7, u.slice(7)) : path.join(ING, u);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; }
    if (Q_GIOCO && u === '/gioco/index.html') d = Buffer.from(String(d).replace('<head>', `<head><script>history.replaceState(null, '', location.pathname + (location.search ? location.search + '&' : '?') + ${JSON.stringify(Q_GIOCO)});</script>`));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
}).listen(0, async () => {
  const T0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s]`, ...a);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: devices['Pixel 7'].userAgent });
  const pg = await ctx.newPage(); pg.on('pageerror', e => log('[errore]', e.message.slice(0, 200)));
  await pg.addInitScript(() => { let a = 4242; Math.random = function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await pg.goto(`http://localhost:${srv.address().port}/`, { timeout: 240000, waitUntil: 'commit' });
  let G; for (;;) { G = pg.frames().find(q => /\/gioco\/index\.html/.test(q.url())); if (G) break; await pg.waitForTimeout(2000); }
  await G.waitForFunction(() => window.__pv && window.__pv.st && window.__pv.R, null, { timeout: 1500000, polling: 2000 });
  log('pronto'); await pg.waitForTimeout(5000);
  const tasto = (k, giu) => pg.evaluate(([k, giu]) => { const f = [...document.querySelectorAll('iframe')].find(q => q.contentWindow && /gioco/.test(q.contentWindow.location.href)); if (f) f.contentWindow.postMessage({ pvc: 'tasto', k, giu }, '*'); }, [k, giu]);
  for (let i = 0; i < 3; i++) { await tasto('a', true); await pg.waitForTimeout(300); await tasto('a', false); await pg.waitForTimeout(3000); if (await G.evaluate(() => !window.__pv.ui.intro)) break; }
  await G.waitForFunction(() => !window.__pv.ui.intro, null, { timeout: 240000, polling: 1000 }).catch(() => log('ancora nella schermata iniziale'));
  await G.evaluate(() => { const pv = window.__pv, st = pv.st; st.deadline = 1e12; window.__meteo = 'sereno'; if (window.PV_ATTESA) window.PV_ATTESA.on = () => true;
    setInterval(() => { const u = pv.ui; u.flash = 0; u.fade = 0; u.desat = false; u.letterbox = false; u.dialog = null; st.over = null; st.chase = false; st.player.hp = 100; }, 50); });
  log('in gioco'); fs.writeFileSync(path.join(CMD, 'PRONTO'), String(Date.now()));
  async function vai(s) {   // come pieno_tavola: le attese dalla parte di Node
    s.h = s.h * Math.PI / 180; s.ora = s.ora || 10.5;
    await G.evaluate(s => { const pv = window.__pv, R = pv.R, st = pv.st, p = st.player; p.vehicle = null; p.indoor = null; p.lv = null; p.path = []; p.x = s.x; p.y = s.y; p.vx = p.vy = 0;
      st.t = Math.floor(st.t / 1440) * 1440 + s.ora * 60; const h = s.h; if (R.camReset) R.camReset(); R.snap(st); R.cam.ppx = undefined;
      R.cam.uy = Math.atan2(-Math.cos(h), -Math.sin(h)) - R.YAW; p.face = h; pv.ui.zoom = s.zoom; pv.ui.tilt = 0; pv.ui.focus = null; window.__pienoH = h; }, s);
    await G.evaluate(s => { const pv = window.__pv, R = pv.R, c = R.cam; for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) { c.x = s.x + a * 48; c.y = s.y + b * 48; try { R.preparaArrivo(); } catch (e) { } } R.snap(pv.st); }, s).catch(() => {});
    for (let quiet = 0, tb = Date.now(); Date.now() - tb < 150000 && quiet < 3;) { await pg.waitForTimeout(2500);
      quiet = (await G.evaluate(s => { const I = window.__pv.R.ISO, Wc = I.CH * 2; if (I.job) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!I.chunks.has(Math.floor((s.x + a * 30) / Wc) + ',' + Math.floor((s.y + b * 20) / Wc))) return false; return true; }, s).catch(() => false)) ? quiet + 1 : 0; }
    await pg.waitForTimeout(8000);
    await G.evaluate(s => { const pv = window.__pv, R = pv.R, st = pv.st; if (window.Pieno && Pieno.tutto) Pieno.tutto(st, s.x - 45, s.y - 45, s.x + 45, s.y + 45);
      const ui = { focus: null, zoom: pv.ui.zoom, time: 0, stick: null, lead: null, tilt: 0, rot: 0, drag: 0, edge: 0, puntatore: false, reale: 1e-3, mira: null };
      for (let i = 0; i < 30; i++) { st.player.face = window.__pienoH; R.frame(st, .05, ui); } for (let i = 0; i < 2; i++) R.frame(st, 1e-4, ui); }, s).catch(e => log('assetto', String(e)));
    await pg.waitForTimeout(1500);
    return { foto: s.nome, p: [s.x, s.y] };
  }
  if (process.env.VISTE) { for (const v of process.env.VISTE.split(';')) { const [nome, x, y, h, z] = v.split(','); const r = await vai({ nome, x: +x, y: +y, h: +h, zoom: +(z || .5) });
      const calls = await G.evaluate(() => { const pv = window.__pv, R = pv.R, rd = R.__models.renderer, ui = { focus: null, zoom: pv.ui.zoom, time: 0, stick: null, lead: null, tilt: 0, rot: 0, drag: 0, edge: 0, puntatore: false, reale: 1e-3, mira: null };
        const r0 = rd.render; let c = 0; rd.render = function () { const o = r0.apply(this, arguments); c += rd.info.render.calls; return o; }; try { R.frame(pv.st, 1e-4, ui); } finally { rd.render = r0; } return { calls: c, tass: !!(window.__tasselli && window.__tasselli.on) }; }).catch(e => ({ errore: String(e) }));
      try { await pg.screenshot({ path: path.join(CMD, nome + '.png'), timeout: 240000 }); } catch (e) { log('foto mancata', nome); }
      log('vista', nome, JSON.stringify(calls)); fs.appendFileSync(path.join(CMD, 'misure.txt'), nome + ' ' + JSON.stringify(calls) + '\n'); }
    await b.close(); srv.close(); log('fine'); process.exit(0); }
  const fatti = new Set(fs.readdirSync(CMD));
  for (;;) { await pg.waitForTimeout(1000);
    for (const f of fs.readdirSync(CMD).sort()) { if (fatti.has(f) || !f.endsWith('.js')) continue; fatti.add(f); const body = fs.readFileSync(path.join(CMD, f), 'utf8'); log('comando', f);
      let r; try { if (f.includes('_vai_')) r = await vai((new Function("return " + body))()); else r = await G.evaluate('(async () => {' + body + '\n})()'); } catch (e) { r = { errore: String(e).slice(0, 2000) }; }
      if (r && r.foto) { try { await pg.screenshot({ path: path.join(CMD, r.foto + '.png'), timeout: 240000 }); } catch (e) { r.fotoErr = String(e); } }
      fs.writeFileSync(path.join(CMD, f.replace(/\.js$/, '.out')), JSON.stringify(r, null, 1)); log('fatto', f); } }
});
