
(function () {
  'use strict';
  const G = Game, R = Render, A = Audio8, $ = id => document.getElementById(id);
  const app = $('app'), cv = $('cv');
  let st = G.create((Math.random() * 1e9) | 0);
  const ui = { intro: true, dialog: null, book: false, bookTab: 'people', letterbox: true, flash: 0, fade: 0, desat: false, time: 0, over: false, lastMoment: null, momentUntil: 0, aimPoint: null, zoom: .72 };
  const keys = {};
  // [orienta] orientarsi (src/orienta.js): obiettivo sempre in vista, pausa vera, E azione, T parla, H aiuto, M mappa, schede d'avvio. ?nofixorienta: com'era
  const OR = typeof Orienta !== 'undefined' && Orienta.ON;
  const GUIDA2 = !!G.GUIDA2;   // [guida2] la guida che si capisce (game.js; ?nofixguida2: com'era)
  const fmt = n => Math.round(n).toLocaleString('it-IT') + '.000';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const HUDSEL = '.hud:not(#dialog):not(#book):not(#screen)';
  const showHud = on => document.querySelectorAll(HUDSEL).forEach(e => e.style.visibility = on ? '' : 'hidden');

  // ---------- Ritratti in pixel art ----------
  function portrait(look, size) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const x = c.getContext('2d');
    x.fillStyle = '#2a2140'; x.fillRect(0, 0, 16, 16);
    x.fillStyle = look.top; x.fillRect(2, 12, 12, 4);
    x.fillStyle = look.skin; x.fillRect(4, 3, 8, 9); x.fillRect(7, 11, 2, 2);
    x.fillStyle = look.hair || '#222'; x.fillRect(4, 2, 8, 2); x.fillRect(3, 3, 1, 5); x.fillRect(12, 3, 1, 5);
    const hc = look.hatCol || '#333';
    if (look.hat === 'long') { x.fillRect(3, 3, 1, 9); x.fillRect(12, 3, 1, 9); }
    if (look.hat === 'bun') { x.fillRect(6, 0, 4, 2); }
    if (['cap', 'capback', 'beanie', 'flat', 'police', 'scarf', 'fedora'].includes(look.hat)) { x.fillStyle = look.hat === 'police' ? '#1b2544' : hc; x.fillRect(3, 1, 10, 3); if (look.hat === 'cap' || look.hat === 'police') x.fillRect(4, 4, 8, 1); if (look.hat === 'fedora') { x.fillRect(1, 3, 14, 1); } if (look.hat === 'police') { x.fillStyle = '#e8e8e8'; x.fillRect(3, 3, 10, 1); } if (look.hat === 'scarf') { x.fillRect(3, 3, 1, 7); x.fillRect(12, 3, 1, 7); } }
    x.fillStyle = '#141018'; x.fillRect(5, 6, 2, 2); x.fillRect(9, 6, 2, 2);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(6, 10, 4, 1);
    const ex = look.extra || '';
    if (ex.includes('moustache')) { x.fillStyle = '#2a1a12'; x.fillRect(5, 9, 6, 1); }
    if (ex.includes('glasses')) { x.fillStyle = '#1a1a1a'; x.fillRect(4, 6, 8, 1); }
    if (ex.includes('shades')) { x.fillStyle = '#050508'; x.fillRect(4, 5, 8, 3); }
    if (ex.includes('collar')) { x.fillStyle = '#fff'; x.fillRect(7, 12, 2, 1); }
    if (ex.includes('gold')) { x.fillStyle = '#e8c040'; x.fillRect(6, 13, 4, 1); }
    if (look.player) { x.fillStyle = '#ece6da'; x.fillRect(6, 12, 4, 4); x.fillStyle = look.hair; x.fillRect(5, 1, 6, 2); }
    if (look.dead) { x.fillStyle = 'rgba(20,10,20,.6)'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#c43c52'; x.fillRect(4, 6, 3, 1); x.fillRect(9, 6, 3, 1); }
    if (size) { c.style.width = size + 'px'; c.style.height = size + 'px'; }
    return c;
  }
  function weaponIcon(c, w) {
    if (typeof TascheUI !== 'undefined' && !['pugni', 'pistola', 'lupara', 'mitra', 'molotov'].includes(w)) { TascheUI.icon(c, w); return; }   // [azioni] attrezzi e coltello
    const x = c.getContext('2d'); x.clearRect(0, 0, 32, 16); const D = '#d8d0c0', S = '#8a8290', Wd = '#9a6a3a';
    const r = (col, a, b, cw, ch) => { x.fillStyle = col; x.fillRect(a, b, cw, ch); };
    if (w === 'pugni') { r(D, 10, 5, 12, 7); r(S, 10, 5, 12, 1); r(S, 13, 5, 1, 7); r(S, 16, 5, 1, 7); r(S, 19, 5, 1, 7); r(D, 8, 8, 3, 4); }
    if (w === 'pistola') { r(D, 6, 4, 18, 4); r(S, 6, 7, 18, 1); r(D, 8, 8, 5, 6); r(S, 13, 8, 2, 2); }
    if (w === 'lupara') { r(S, 2, 5, 18, 2); r(D, 2, 7, 18, 1); r(Wd, 18, 5, 12, 4); r(Wd, 24, 9, 6, 3); }
    if (w === 'mitra') { r(D, 5, 5, 18, 4); r(S, 3, 6, 3, 2); r(D, 12, 9, 3, 6); r(D, 20, 9, 3, 4); r(S, 23, 4, 7, 2); }
    if (w === 'molotov') { r('#4a8a4a', 13, 5, 7, 10); r('#6aaa6a', 14, 6, 2, 7); r('#e8d8b0', 15, 1, 3, 4); r('#ff8a30', 15, 0, 3, 2); }
  }

  // ---------- Input ----------
  const mouse = { nx: .5, ny: .5, active: false, down: false, pressed: false, cx: 0, cy: 0 };
  cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = cv.getBoundingClientRect(); mouse.nx = (e.clientX - r.left) / r.width; mouse.ny = (e.clientY - r.top) / r.height; mouse.cx = e.clientX - app.getBoundingClientRect().left; mouse.cy = e.clientY - app.getBoundingClientRect().top; mouse.active = true; });
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { mouse.down = false; const r = cv.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width; if (CON.on) mouse.active = false; else if (nx < .08) mouse.nx = 0; else if (nx > .92) mouse.nx = 1; else mouse.active = false; } });   // [console] nel Game Boy ai lati ci sono i tasti: uscendo dallo schermo la visuale non gira
  // [monte] tenendo premuta la rotella del mouse e trascinando, la visuale gira attorno al giocatore
  // [visuale5] e la sposta: di lato gira, in su e in giù sposta la visuale (il mondo segue il mouse); con Maiusc sposta anche di lato.
  // ui.pan si somma fino al fotogramma (frazioni dello schermo); render.js (Visuale.mano) decide quando la camera torna da sola
  // [camera6] I COMANDI COME LA TERZA PERSONA DI GTA V (src/visuale.js COMANDI6; ANALISI_CAMERA.md §11). La levetta della visuale gira e
  // inclina, lo zoom sta a parte (pizzico, rotella, croce ▲▼) e le tre viste (alta, media, vicina) si cambiano con V, R3 o «vista» del Game
  // Boy; si cammina rispetto alla camera e il personaggio guarda dove va; mirando guarda dove guarda la camera. ?nofixcamera6: com'era
  const CAM6 = !/[?&]nofixcamera6\b/.test(location.search) && typeof Visuale !== 'undefined' && !!Visuale.levetta6;
  // [graffiti2] la bomboletta in mano: un tocco sulla cornice gialla apre la tavoletta (al pointerdown), un tocco altrove cammina; la rotella
  // cambia la misura della cornice (non più il colore: il colore si sceglie solo nel pannello). (?nofixgraffiti2, com'era, tolto: squadra/codice)
  const tav2 = () => window.Writing && Writing.tavDown && Writing.mode(st) === 'tavoletta' && (st.player.hand === 'bomboletta' || st.player.hand === 'pennarello');
  if (CAM6) ui.zoom = Visuale.COMANDI6.viste[1];   // [camera6] si parte dalla vista media: la strada si legge senza tagliare le case
  // [camera7] LA VISTA UNICA E I COMANDI DELLA TERZA PERSONA (src/camera7.js, render.js camera7Frame). A piedi: il tasto destro tenuto mira
  // (con l'arma: sopra la spalla, il puntatore bloccato, il mouse gira la camera) e trascinato gira la camera; il sinistro con l'arma spara,
  // senza arma va dove clicchi; le frecce camminano come WASD; Maiusc corre (di difetto si cammina); niente zoom (rotella, pizzico, V, R3,
  // croce), niente vista dall'alto (O), niente bordo dello schermo che gira. La levetta destra gira fino a 3,5 rad/s (curva 1,4); mirando un
  // mirino a terra a 10 m e l'aggancio morbido (un cono di 10°). Sui mezzi i comandi di prima. ?nofixcamera7: com'era
  const LEVA = { on: !/[?&]nolevetta\b/.test(location.search), m: 0, t: 0 };   // [controlli] la levetta acceleratore (levMag, sotto)
  const CAM7 = !/[?&]nofixcamera7\b/.test(location.search) && typeof Camera7 !== 'undefined';
  const aPiedi7 = () => CAM7 && !st.player.vehicle;
  const armato7 = () => { const p = st.player; return !p.hand && p.cur !== 'pugni' && !!G.WEAPONS[p.cur]; };
  // [controlli8] I COMANDI RISPETTO ALLA VISTA (src/camera7.js comandi8). A piedi i tasti, le frecce, la levetta del controller, quella a
  // schermo e quella del Game Boy usano la camera DI ADESSO (col giro chiesto in questo fotogramma, ui.drag: prima un fotogramma dopo) e
  // la direzione tenuta resta ferma contro il ricentro solo finché tieni la stessa (prima finché ti muovevi: dopo qualche secondo W andava
  // di lato sullo schermo); la mira (camDavanti) è il davanti della camera vera, non della base tenuta; mirando il mirino si vede anche col
  // controller e col Game Boy (dove va il colpo); la levetta della visuale risponde in 0,05 s (era 0,12). ?nofixcontrolli8: com'era
  const C8 = CAM7 && !/[?&]nofixcontrolli8\b/.test(location.search) && !!Camera7.comandi8;
  const B8 = C8 ? Camera7.comandi8.crea() : null; let B8dt = 1 / 60, B8r = null;
  const CIN = typeof Cinema !== 'undefined' && Cinema.tutto;   // [cinema] la regia (src/cinema.js; ?nocinema la spegne)
  const yaw8 = () => (R.cam.yaw || 0) + (ui.drag || 0);   // la camera di adesso: render.js somma ui.drag allo yaw in questo fotogramma
  const vista7 = () => !!(R.__cam7 && R.__cam7.attivo);   // la camera7 c'è (fuori, a piedi); al chiuso e sotto terra la camera di prima e la sua base
  const dir8 = (sx, sy, tasti) => { B8.usato = true; if (!vista7()) { Camera7.comandi8.dir(B8, 0, 0); const B = R.camBasis(); return { x: B.rx * sx + B.fx * sy, y: B.rz * sx + B.fz * sy }; }
    return Camera7.comandi8.dir(B8, sx, sy, yaw8(), tasti, B8dt); };   // (sx destra, sy avanti) → la direzione nel mondo
  let camDrag = null; ui.drag = 0; ui.tilt = 0;   // [bassa] l'inclinazione chiesta a mano: 0 la visuale di sempre, 1 bassa dietro al personaggio (render.js BASSA)
  const tiltBy = d => { ui.tilt = Math.max(-1, Math.min(1, (ui.tilt || 0) + d)); };
  function addPan(dx, dy) { const q = ui.pan || (ui.pan = { dx: 0, dy: 0 }); q.dx += dx; q.dy += dy; }
  // [telefono] due dita sullo schermo: pizzico per lo zoom (il secondo dito non cammina, non spara, non spruzza)
  const pin = new Map(); let pinD = 0, pinA = 0, pinM = null;
  const pinDist = () => { const [a, b] = [...pin.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const pinAng = () => { const [a, b] = [...pin.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
  const pinMid = () => { const [a, b] = [...pin.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };   // [visuale5]
  cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; pin.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pin.size === 2) { pinD = pinDist(); pinA = pinAng(); pinM = pinMid(); tg = null; if (tp.id !== null) { if (tp.mode === 'spray' && ui.spray) sprayEnd(); tpEnd(); } mouse.pressed = false; click.t = null; ui.mark = null; }
    if (pin.size >= 2) e.stopImmediatePropagation(); });
  cv.addEventListener('pointermove', e => { const q = pin.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY;
    if (pin.size === 2) { const d = pinDist(), a = pinAng(); let da = a - pinA; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; if (!aPiedi7()) zoomBy(pinD / d); ui.drag = (ui.drag || 0) + da; ui.rotUser = true; pinD = d; pinA = a;
      const m = pinMid(), r = cv.getBoundingClientRect(); if (pinM && !aPiedi7()) addPan((m.x - pinM.x) / r.width, (m.y - pinM.y) / r.height); pinM = m; e.stopImmediatePropagation(); } });   // due dita: pizzico = zoom, torsione = la visuale gira   // [visuale5] scorrere = la visuale si sposta
  const pinUp = e => { pin.delete(e.pointerId); pinM = null; };
  addEventListener('pointerup', pinUp); addEventListener('pointercancel', pinUp);
  cv.addEventListener('pointerdown', e => { if (e.button === 1) { camDrag = { x: e.clientX, y: e.clientY }; e.preventDefault(); } });
  addEventListener('pointermove', e => { if (camDrag !== null) { const r = cv.getBoundingClientRect(), dx = e.clientX - camDrag.x, dy = e.clientY - camDrag.y;
    if (e.shiftKey && !CAM7) addPan(dx / r.width, dy / r.height); else { ui.drag += dx * .008; if (CAM6 || CAM7) { tiltBy(-dy * .004); CAMS.tTocco = 0; } else zoomBy(1 + dy * .004); } camDrag = { x: e.clientX, y: e.clientY }; } });   // [camera6] in su e in giù inclina (lo zoom è la rotella)   // [levette] come la levetta destra: di lato gira, in su e in giù lo zoom (lo spostamento resta con Maiusc)   // [visuale5]
  addEventListener('pointerup', e => { if (e.button === 1) camDrag = null; });
  addEventListener('pointermove', e => { if (!mouse.aim || e.pointerType !== 'mouse') return; const mx = e.movementX || 0, my = e.movementY || 0; if (!mx && !my) return;   // [camera7] il destro trascinato (o il puntatore bloccato) gira la camera
    ui.drag = (ui.drag || 0) + mx * .0045; tiltBy(-my * .003); CAMS.tTocco = 0; ui.camTocco7 = .15; });
  cv.addEventListener('pointerdown', e => { cv.focus(); A.init(); const r = cv.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
    if (window.Cantiere && Cantiere.active() && e.button !== 1) { Cantiere.down(e.button, nx, ny); return; }   // [cantiere] si costruisce, non si cammina
    if (e.button === 2 && aPiedi7()) { mouse.aim = true; CAMS.tTocco = 0; if (armato7() && cv.requestPointerLock && e.pointerType === 'mouse') try { const q = cv.requestPointerLock(); if (q && q.catch) q.catch(() => { }); } catch (x) { } return; }   // [camera7] il destro mira (e trascinato gira la camera)
    if (e.button === 2) { mouse.down = true; mouse.pressed = true; return; }
    const busy = ui.intro || ui.over || ui.dialog || ui.book || ui.menu;
    if (e.button === 0 && aPiedi7() && !busy && e.pointerType === 'mouse' && !ui.spray && (armato7() || mouse.aim)) { mouse.down = true; mouse.pressed = true; return; }   // [camera7] il sinistro con l'arma (o mirando) spara
    if (e.button === 0 && !busy && window.Skate && Skate.on(st)) { tpGrab(e, 'skate', nx, ny); mouse.nx = nx; mouse.ny = ny; return; }   // [mobile] in tavola: tieni premuto e spingi verso quel punto
    if (e.button === 0 && ui.spray && tav2() && !busy) { mouse.nx = nx; mouse.ny = ny; if (Writing.tavDown(st, nx, ny)) return; }   // [graffiti2] sulla cornice: si apre adesso; se no il tocco va avanti (cammina)
    else if (e.button === 0 && ui.spray) { mouse.nx = nx; mouse.ny = ny; ui.spray.on = true; tpGrab(e, 'spray', nx, ny); return; }   // [graffiti] con la bomboletta si spruzza, non si cammina
    if (e.button === 0 && !busy && e.pointerType !== 'mouse' && tapShoots()) { tpGrab(e, 'fire', nx, ny); touchAimAt(nx, ny); touchFire = true; mouse.pressed = true; return; }   // [mobile] arma in mano: spari dove tocchi
    if (e.button === 0 && e.pointerType === 'touch' && !busy) { tg = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, nx, ny, drag: false }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } return; }   // [telefono] il tocco decide al rilascio: tocco = vai lì, trascinamento = guardati attorno
    if (e.button === 0) { mouse.nx = nx; mouse.ny = ny; onClick(nx, ny, e.detail >= 2); } });
  // [telefono] un dito che si sposta più di 10 px trascina la visuale; se no, al rilascio è un tocco (due tocchi vicini e svelti: doppio)
  let tg = null, lastTap = { t: 0, x: 0, y: 0 };
  cv.addEventListener('pointermove', e => { if (!tg || e.pointerId !== tg.id) return;
    if (!tg.drag && Math.hypot(e.clientX - tg.x, e.clientY - tg.y) > 10) { tg.drag = true; tg.lx = e.clientX; tg.ly = e.clientY; }
    if (tg.drag) { const r = cv.getBoundingClientRect(); ui.drag = (ui.drag || 0) + (e.clientX - tg.lx) / r.width * 3.2; ui.rotUser = true; tg.lx = e.clientX; tg.ly = e.clientY; } });   // [telefono] un dito gira la visuale (non la sposta)
  const tgUp = e => { if (!tg || e.pointerId !== tg.id) return; const g = tg; tg = null; if (g.drag || e.type === 'pointercancel') return;
    const now = performance.now(), dbl = now - lastTap.t < 320 && Math.hypot(g.x - lastTap.x, g.y - lastTap.y) < 30; lastTap = { t: dbl ? 0 : now, x: g.x, y: g.y };
    mouse.nx = g.nx; mouse.ny = g.ny; onClick(g.nx, g.ny, dbl); };
  cv.addEventListener('pointerup', tgUp); cv.addEventListener('pointercancel', tgUp);
  // [mobile] il dito che tiene premuto: spruzza, spara o spinge la tavola seguendo dove si sposta
  const tp = { id: null, mode: null, nx: .5, ny: .5, aim: null };
  function tpGrab(e, mode, nx, ny) { tp.id = e.pointerId; tp.mode = mode; tp.nx = nx; tp.ny = ny; try { cv.setPointerCapture(e.pointerId); } catch (x) { } }
  function tpEnd() { if (tp.mode === 'fire') { touchFire = false; tp.aim = null; } tp.id = null; tp.mode = null; }
  cv.addEventListener('pointermove', e => { if (e.pointerId !== tp.id) return; const r = cv.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height; tp.nx = nx; tp.ny = ny;
    if (e.pointerType !== 'mouse' && (tp.mode === 'spray' || tp.mode === 'skate')) { mouse.nx = nx; mouse.ny = ny; }
    if (tp.mode === 'fire') touchAimAt(nx, ny); });
  // con un'arma da fuoco (o la molotov) in mano, sul telefono il tocco spara   // [console] nel Game Boy no: si spara con B, il tocco resta per andare e parlare
  function tapShoots() { const p = st.player; return touchMode && !CON.on && !p.hand && p.cur !== 'pugni' && !!G.WEAPONS[p.cur] && !(window.Cantiere && Cantiere.active()); }
  function touchAimAt(nx, ny) { const h = pickAt(nx, ny); tp.aim = h && h.kind === 'npc' ? { x: h.n.x, y: h.n.y, id: h.n.id } : h && h.kind === 'car' ? { x: h.v.x, y: h.v.y } : R.screenToGround(nx, ny) || tp.aim; }
  addEventListener('pointerup', e => { if (e.button === 2 && mouse.aim) { mouse.aim = false; try { if (document.pointerLockElement === cv) document.exitPointerLock(); } catch (x) { } } else if (e.button === 2 || (CAM7 && e.button === 0)) mouse.down = false; if (window.Cantiere && Cantiere.up) Cantiere.up(); if (e.button === 0 && ui.spray) sprayEnd(); if (e.pointerId === tp.id) tpEnd(); });
  addEventListener('pointercancel', e => { if (e.pointerId === tp.id) { if (tp.mode === 'spray' && ui.spray) sprayEnd(); tpEnd(); } });
  // [cantiere] tenendo premuto il sinistro e trascinando si posa una fila (muri, recinti, solchi dell'orto…)
  cv.addEventListener('pointermove', e => { if (!(e.buttons & 1) || !window.Cantiere || !Cantiere.active() || !Cantiere.drag) return; const r = cv.getBoundingClientRect(); Cantiere.drag((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  // [graffiti] la bomboletta: il pennello dello Studio con la misura bloccata da bomboletta. Si impugna dalle Tasche;
  // in mano, il tasto sinistro spruzza sulla superficie sotto il puntatore, a portata di braccio (se è più in là ci si
  // avvicina camminando e poi si spruzza), la rotella cambia colore
  const SPRAY_COLS = [['#c42a22', 'rosso'], ['#1e1e24', 'nero'], ['#e8e0d0', 'bianco'], ['#2a6ac8', 'blu'], ['#e8c040', 'giallo'], ['#3a9a5a', 'verde'], ['#c84a9a', 'rosa'], ['#e8a020', 'arancio']];
  const sprayHave = k => { try { return (Oggetti.inv(st) || {})[k || 'bomboletta'] >= 1; } catch (e) { return false; } };
  // [writer] col pennarello (mop) e con la bomboletta in modalità tag/throw-up/pezzo/burner ci pensa writing.js
  function sprayGo(r) {
    if (r && r.go && !(click.t && click.t.spray && Math.hypot(click.t.x - r.go.x, click.t.y - r.go.y) < .4)) {   // troppo lontano: ci si avvicina al muro, poi si spruzza
      click.t = { kind: 'move', spray: 1, x: r.go.x, y: r.go.y, path: goalPath(r.go.x, r.go.y), run: false, best: 1e9, bestT: ui.time, fl: st.player.indoor ? st.player.indoor.b + ':' + st.player.indoor.f : '' }; ui.mark = { x: r.go.x, y: r.go.y, t: ui.time, k: 'move' };
    }
  }
  function sprayTick(dt) {
    const tool = st.player.hand === 'pennarello' ? 'pennarello' : 'bomboletta';
    const inHand = (st.player.hand === 'bomboletta' || st.player.hand === 'pennarello') && sprayHave(tool) && !st.player.vehicle;
    if (ui.spray && ui.spray.tool !== tool) { sprayEnd(); ui.spray = null; }
    if (inHand && !ui.spray && tav2()) { ui.spray = { col: 0, on: false, dabs: 0, t: 0, tool }; toast(CON.on && SELG() ? 'Graffiti: la cornice gialla è il posto scelto. A dipinge, la bomboletta cambia posto (tenuta: ◄ ► il posto, ▲ ▼ la misura).' : touchMode ? 'Graffiti: tocca un muro dove c\'è la cornice gialla, e dipingi.' : 'Graffiti: clic sul muro dove c\'è la cornice gialla, e dipingi. La rotella cambia la misura.'); }   // [graffiti] col Game Boy lo strumento di selezione   // [graffiti2] niente più B né rotella dei colori
    if (inHand && !ui.spray) { ui.spray = { col: 0, on: false, dabs: 0, t: 0, tool }; toast(tool === 'pennarello' ? 'Pennarello in mano: tieni premuto su un muro e fai la tua tag (con le colature).' : 'Bomboletta in mano: tieni premuto il tasto sinistro su un muro vicino; la rotella cambia colore (' + SPRAY_COLS[0][1] + '). B: tag, throw-up, pezzo, burner.'); }
    if (!inHand && ui.spray) { sprayEnd(); ui.spray = null; }
    const S = ui.spray; if (!S || !S.on || !R.spray) return;
    if (window.Writing && Writing.wants(st, tool)) {
      const r = Writing.tick(st, mouse.nx, mouse.ny, dt, SPRAY_COLS[S.col][0], S.col, tool);
      if (r === true || r === 'fatto') { S.dabs++; if (click.t && click.t.spray) { click.t = null; ui.mark = null; } if (r === 'fatto') S.on = false; }
      else if (r && r.msg) { toast(r.msg); S.on = false; }
      else sprayGo(r);
      if (!sprayHave(tool)) { toast(tool === 'pennarello' ? 'Il pennarello è secco.' : 'Le bombolette sono finite.'); sprayEnd(); ui.spray = null; st.player.hand = null; }
      return;
    }
    S.t -= dt; if (S.t > 0) return; S.t = .016;
    const r = R.spray(st, mouse.nx, mouse.ny, SPRAY_COLS[S.col][0]);
    if (r === true) { S.dabs++; if (click.t && click.t.spray) { click.t = null; ui.mark = null; } }
    else sprayGo(r);
    if (S.dabs - (S.used || 0) >= 900) {   // una bomboletta dura circa un minuto di spruzzo
      S.used = S.dabs; const b = Oggetti.inv(st); b.bomboletta = Math.max(0, (b.bomboletta || 0) - 1); if (!b.bomboletta) delete b.bomboletta;
      if (!sprayHave()) { toast('La bomboletta è finita.'); sprayEnd(); ui.spray = null; st.player.hand = null; }
    }
  }
  function sprayEnd() {
    const S = ui.spray, on = !!(S && S.on); if (S) S.on = false;
    // [audit] INP: si chiama dal gestore del rilascio; il lavoro (il pezzo finito, i testimoni: G.emit li fa vedere a tutti i passanti) va
    // al fotogramma dopo (DOPO, letto da input)
    (/[?&]noclicdopo\b/.test(location.search) ? f => f() : f => DOPO.push(f))(() => { if (window.Writing) Writing.release(st); if (!on) return;
      if (S.dabs - (S.told || 0) > 25) { S.told = S.dabs; try { G.emit(st, 'vandalismo'); } catch (e) { } } });   // chi ti vede, ti ha visto
  }
  const DOPO = [];   // [audit] il lavoro chiesto dai gestori degli eventi, fatto all'inizio del fotogramma dopo
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { if (ui.intro || ui.dialog || ui.book) return; e.preventDefault();
    if (ui.spray && tav2()) { const t = performance.now(); if (t - (cv.__misT || 0) > 180) { cv.__misT = t; const m = Writing.tavSize(e.deltaY > 0 ? -1 : 1); toast('Misura: ' + { tag: 'tag', throw: 'throw-up', pezzo: 'pezzo', burner: 'burner' }[m] + '.'); } return; }   // [graffiti2] la rotella: la misura della cornice
    if (ui.spray) { ui.spray.col = (ui.spray.col + (e.deltaY > 0 ? 1 : SPRAY_COLS.length - 1)) % SPRAY_COLS.length; toast('Colore: ' + SPRAY_COLS[ui.spray.col][1] + '.'); return; } if (window.Cantiere && Cantiere.wheel(e.deltaY)) return; if (aPiedi7()) return; zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });   // [camera7] a piedi la rotella non fa niente
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    A.init();
    if (ui.intro) return;   // [diretto] si entra da soli, quando il gioco risponde
    if (ui.over) { if (k === 'enter') { e.preventDefault(); restart(); } return; }
    if (k === 'tab') { e.preventDefault(); toggleBook(); return; }
    if (k === 'm' && !OR) { const on = A.toggle(); $('sound').textContent = 'Audio: ' + (on ? 'sì' : 'no') + ' · M'; return; }   // [orienta] M è la mappa (orienta.js); l'audio sta nella pausa
    if (k === 'escape') { if (ring.n) { closeRing(); return; } if (ui.dialog) closeDialog(); else if (ui.book) toggleBook(false); else if (OR && !ui.menu) setTimeout(() => { if (!e.cancelBubble && !e.defaultPrevented && !ui.dialog && !ui.book && !(typeof MenuUI !== 'undefined' && MenuUI.state && MenuUI.state.open)) Orienta.pausa(true); }, 0); else if (typeof MenuUI !== 'undefined' && MenuUI.open && !ui.menu) setTimeout(() => { if (!e.cancelBubble && !e.defaultPrevented && !ui.dialog && !ui.book && !(MenuUI.state && MenuUI.state.open)) MenuUI.open('zaino'); }, 0); return; }   // [diretto] Esc a vuoto (nessun pannello l'ha preso): il menu, cioè la pausa   // [orienta] la pausa vera: il mondo si ferma
    if (ui.dialog) { const n = parseInt(k, 10); if (n >= 1 && n <= 9) { const b = $('dialog').querySelectorAll('.opt')[n - 1]; if (b) b.click(); } if (k === 'enter' || k === ' ') { const bs = $('dialog').querySelectorAll('.opt'); if (bs.length === 1) { e.preventDefault(); bs[0].click(); } } return; }
    if (ui.book || ui.menu) return;   // [azioni] ui.menu: le Tasche
    if (k === ' ' && jumpMode()) { e.preventDefault(); if (!e.repeat) G.jumpHold(st, true); return; }   // [salto] tieni premuto: carica
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' ', ',', '.', 'pageup', 'pagedown'].includes(k)) { keys[k] = true; e.preventDefault(); }   // [bassa] PagGiù abbassa la visuale, PagSu la rialza
    if (GUIDA2 && ['c', 'q', 'e', 'f'].includes(k)) keys[k] = true;   // [guida2] C, Q, E: i trick della BMX; F tenuto: rubare
    if (GUIDA2 && st.player.vehicle && !e.repeat) {   // [guida2] in sella: i trick non cambiano arma né scippano; H clacson (in BMX il campanello), R la radio
      if (jumpMode() && ['c', 'q', 'e'].includes(k)) return;
      if (k === 'h') { st.sfx.push({ k: jumpMode() ? 'trillo' : 'clacson' }); return; }
      if (k === 'r' && !jumpMode() && A.radio) { const r = A.radio(st, 1); if (r) toast(r); return; }
    }
    // [monte] O: visuale dall'alto; H scava, J in discesa, K in salita, N stanza, V sali/scendi (botole e pozzi)
    if (!e.repeat && k === 'o' && !CAM7) { ui.top = !ui.top; toast(ui.top ? 'Visuale dall\'alto.' : 'Visuale normale.'); return; }
    if (!e.repeat && window.Livelli && (OR ? ['j', 'k', 'n', 'v'] : ['h', 'j', 'k', 'n', 'v']).includes(k)) { const m = Livelli.key(st, k, e.shiftKey); if (m) { toast(m); e.preventDefault(); return; } }   // [orienta] H è l'aiuto: si scava con E (azione), sul posto
    if (!e.repeat && k === 'v' && CAM6 && !CAM7 && !st.player.indoor) { vistaDopo(); e.preventDefault(); return; }   // [camera6] V: la vista dopo (come GTA), se non c'è una scala da salire
    if (e.repeat) return;
    if (k === 'e' && OR) eDown();   // [orienta] E: l'azione del posto (parla, entra, usa); tenuto 0,8 s il crimine (scippo, rapina)
    else if (k === 'e') doAct('scippo'); else if (k === 'f') { if (GUIDA2) fPremi(); else doAct(G.actionKey ? G.actionKey(st) : 'veicolo'); }   // [porte] F davanti a una porta: entra; [guida2] F: il mezzo che guardi, rubare tenendo
    else if (k === 't' && OR) talkNear();   // [orienta] T parla (era dentro il commento qui sopra: non faceva niente)
    else if (k === 'p') doBmx();   // [bmx] la bici tascabile
    else if (k === 'r') G.reload(st);
    else if (k === 'q') G.switchWeapon(st, 1);
    else if (k === 'g') { const was = st.player.cur; st.player.cur = 'pugni'; st.player.cool = 0; G.fire(st, aimAngle(), ui.aimPoint, true); st.player.cur = was; }
    else if (k >= '1' && k <= '5') { const id = Object.keys(G.WEAPONS).find(w => G.WEAPONS[w].slot === +k); if (!G.switchWeapon(st, id)) toast(`Non hai ${G.WEAPONS[id].name.toLowerCase()}.`, 'bad'); }
  });
  // zoom: rotella, tasti + e −, pulsanti a schermo
  function zoomBy(f) { ui.zoom = Math.max(CAM6 ? .2 : .12, Math.min(2, (ui.zoom || 1) * f)); }
  function vistaDopo() { if (!CAM6) return; ui.zoom = Visuale.vista6(ui.zoom); const i = Visuale.COMANDI6.viste.indexOf(ui.zoom); toast('Vista ' + ['vicina', 'media', 'alta'][i] + '.'); CON.sent = ''; }   // [camera6] le tre viste, in giro   // [zoom2] indietro fino a 2 (era 4,2: la scheda video perdeva il contesto; vedi render.js ZOOM_MAX)  // [inverno] al massimo indietro si vedono le due coste; [zoom1] da vicino a misura di personaggio

  addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (k === ' ') G.jumpHold(st, false); if (k === 'e' && OR) eUp(); if (k === 'f') RUBA.hold = 0; });   // [salto] rilasci: salta
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; mouse.aim = false; if (st) st.player.jcharge = null; });   // [salto] fuori dalla finestra la carica si annulla
  const stick = { x: 0, y: 0 }; let stickB = null;
  const vstick = { x: 0, y: 0 };
  const FRECCE_PASSI = CAM7 || /[?&]frecce\b/.test(location.search);   // [camera7] le frecce camminano   // [levette] sul computer WASD è la levetta sinistra, le frecce la destra (gira e zoom)
  const frecceVisuale = () => !FRECCE_PASSI && !(st && st.player.vehicle && (jumpMode() || GUIDA2)) && !ui.intro && !ui.dialog && !ui.book && !ui.menu;   // [levette] la levetta della visuale a schermo (a destra): di lato gira attorno al personaggio, in su e in giù lo zoom   // [camera2] la visuale gira dietro al personaggio: mentre tieni la levetta il suo «su» non cambia (se no si gira in tondo)
  let lastAim = null, touchFire = false, touchRun = false, touchBoost = false; const touchTrick = { wheelie: false, peg: 0 };
  function aimAngle() {
    const p = st.player;
    if (touchMode && tp.aim) {   // [mobile] il dito sullo schermo: si mira lì (alla persona toccata, anche se si muove)
      const a = tp.aim, n = a.id && G.byId(st, a.id); if (n && !n.dead) { a.x = n.x; a.y = n.y; }
      ui.aimPoint = { x: a.x, y: a.y }; return Math.atan2(a.y - p.y, a.x - p.x);
    }
    if (CON.on && (touchMode || !mouse.active)) return conAim();   // [console] col Game Boy in mano si mira dove guarda il personaggio
    if (touchMode) {
      // mira automatica: il nemico più vicino davanti, altrimenti la direzione dello sguardo
      let best = null, bd = 16;
      st.npcs.forEach(n => { if (n.dead || n.inside) return; const d = Math.hypot(n.x - p.x, n.y - p.y); const hos = G.hostile(st, n); const s = d - (hos ? 8 : 0); if (d < 14 && s < bd && (hos || Math.abs(Math.atan2(Math.sin(Math.atan2(n.y - p.y, n.x - p.x) - p.face), Math.cos(Math.atan2(n.y - p.y, n.x - p.x) - p.face))) < .7)) { bd = s; best = n; } });
      ui.aimPoint = best ? { x: best.x, y: best.y } : null;
      return best ? Math.atan2(best.y - p.y, best.x - p.x) : p.face;
    }
    if (!mouse.active) return lastAim === null ? p.face : lastAim;
    const g = R.screenToGround(mouse.nx, mouse.ny); ui.aimPoint = g;
    if (g && Math.hypot(g.x - p.x, g.y - p.y) > .6) lastAim = Math.atan2(g.y - p.y, g.x - p.x);
    return lastAim === null ? p.face : lastAim;
  }
  // [bmx] in BMX si va col punta e clicca; le frecce fanno i trick: giù impenna, destra e sinistra il piede sulla pedalina
  function input() {
    while (DOPO.length) DOPO.shift()();   // [audit] il lavoro rimandato dai gestori (il rilascio della bomboletta)
    if (click.q) clickRun();   // [audit] il clic registrato dal gestore si esegue qui, nel fotogramma dopo
    if (GUIDA2) fTenuto();   // [guida2]
    if (C8) B8.usato = false;
    const r = input0(); if (C8 && (!B8.usato || !r || !(r.x || r.y) || st.player.vehicle)) Camera7.comandi8.dir(B8, 0, 0);   // [controlli8] fermi, sui mezzi, col clic: la prossima direzione parte dalla camera di adesso
    if (!r) return r;
    const p = st.player;
    if (window.Skate && Skate.on(st)) {   // [mobile] in tavola: il dito (o il sinistro) tenuto spinge verso quel punto, la levetta curva e spinge
      const P = Skate.PAD, hold = tp.mode === 'skate'; let aim = r.aim;
      if (hold) { const g = R.screenToGround(touchMode ? tp.nx : mouse.nx, touchMode ? tp.ny : mouse.ny); if (g && Math.hypot(g.x - p.x, g.y - p.y) > .8) aim = Math.atan2(g.y - p.y, g.x - p.x); }
      P.push = hold || -stick.y > .4 ? 1 : 0; P.turn = Math.abs(stick.x) > .2 ? stick.x : 0;
      return Object.assign({}, r, { x: 0, y: 0, aim: aim !== undefined ? aim : aimAngle() });
    }
    if (!p.vehicle || !jumpMode()) return r;
    const CT = CAMS.trick || {};   // [camera6] la levetta della visuale in bici: indietro impenna
    if (GUIDA2) {   // [guida2] le frecce pedalano e sterzano come WASD: i trick vanno su C (impennata, W/S l'equilibrio), Q/E (il piede fuori) o Shift+frecce
      const sh = !!keys.shift, kw = !!keys.c || (sh && !!keys.arrowdown), pl = (keys.q || (sh && keys.arrowleft)) ? 1 : 0, pr = (keys.e || (sh && keys.arrowright)) ? 1 : 0;
      r.trick = { wheelie: kw || touchTrick.wheelie || CON.trick.wheelie || !!CT.wheelie, peg: pl && !pr ? 1 : pr && !pl ? -1 : touchTrick.peg || CON.trick.peg || CT.peg || 0 };
      if (kw) r.trick.lean = (keys.s || (!sh && keys.arrowdown) ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
      return r; }
    r.trick = { wheelie: !!keys.arrowdown || touchTrick.wheelie || CON.trick.wheelie || !!CT.wheelie, peg: keys.arrowleft && !keys.arrowright ? 1 : keys.arrowright && !keys.arrowleft ? -1 : touchTrick.peg || CON.trick.peg || CT.peg || 0 };   // [console] e la croce del Game Boy
    return r;
  }
  // [camera6] si mira? (L2 del controller, B tenuto con l'arma nel Game Boy, il dito che spara, il tasto destro col puntatore, la bomboletta
  // che spruzza). La direzione: col puntatore il punto sotto il puntatore, se no il davanti della camera (si mira girando la visuale)
  const camDavanti = () => { if (C8 && !st.player.vehicle && vista7()) { const y = yaw8(); return Math.atan2(-Math.cos(y), -Math.sin(y)); } const B = R.camBasis(); return Math.atan2(B.fz, B.fx); };   // [controlli8] il davanti della camera vera
  // [camera7] l'aggancio morbido: chi sta nel cono di ~10° davanti alla camera, entro la portata dell'arma, prende la mira (il più dritto,
  // a parità il più vicino); se no il mirino a terra a 10 m davanti. ui.aimPoint lo disegna render.js (dyn.aim)
  const AGG7 = { cono: 10 * Math.PI / 180, mirino: 10 };
  function aggancio7(a0) {
    const p = st.player, W = G.WEAPONS[p.cur] || {}, R0 = Math.min(W.range || 16, 24); let best = null, bv = 1e9;
    st.npcs.forEach(n => { if (n.dead || n.inside) return; const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy); if (d < .5 || d > R0) return;
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - a0), Math.cos(Math.atan2(dy, dx) - a0))); if (da > AGG7.cono) return; const v = da + d * .004; if (v < bv) { bv = v; best = n; } });
    if (best) { ui.aimPoint = { x: best.x, y: best.y }; ui.lock7 = best.id; return Math.atan2(best.y - p.y, best.x - p.x); }
    ui.lock7 = null; ui.aimPoint = { x: p.x + Math.cos(a0) * AGG7.mirino, y: p.y + Math.sin(a0) * AGG7.mirino }; return a0;
  }
  function mira6() {
    if (CAM7 && !st.player.vehicle && !ui.intro && !ui.dialog && !ui.menu) { const p = st.player;   // [camera7] il destro (con l'arma) o L2: sopra la spalla, dove guarda la camera, con l'aggancio
      if (ui.spray && ui.spray.on) { const g = R.screenToGround(mouse.nx, mouse.ny); return g ? { a: Math.atan2(g.y - p.y, g.x - p.x), punto: true } : null; }
      if (tp.mode === 'fire' && tp.aim) return { a: Math.atan2(tp.aim.y - p.y, tp.aim.x - p.x), punto: true };
      if ((mouse.aim && armato7()) || PAD.mira || (CON.on && CON.fire)) return { a: aggancio7(camDavanti()), punto: false, spalla: !(CON.on && CON.fire && !PAD.mira && !mouse.aim) };
      return null; }
    if (!CAM6 || st.player.vehicle || ui.intro || ui.dialog || ui.menu) return null; const p = st.player;
    if (ui.spray && ui.spray.on) { const g = R.screenToGround(mouse.nx, mouse.ny); return g ? { a: Math.atan2(g.y - p.y, g.x - p.x), punto: true } : null; }
    if (tp.mode === 'fire' && tp.aim) return { a: Math.atan2(tp.aim.y - p.y, tp.aim.x - p.x), punto: true };
    if (mouse.down && mouse.active && ui.aimPoint) return { a: Math.atan2(ui.aimPoint.y - p.y, ui.aimPoint.x - p.x), punto: true };
    if (PAD.mira || (CON.on && CON.fire)) return { a: camDavanti(), punto: false };
    return null;
  }
  function input0() {
    const sprint = !!keys.shift || touchRun || touchBoost || CON.run, brakeKey = !!keys[' '] || touchBrake;   // [console] B tenuto: corri
    // [fluido] il controller: la levetta è una direzione dello schermo con la visuale di adesso (gira con la levetta destra),
    // l'inclinazione è la velocità (mag: dal passo alla corsa). Si guarda dove si va: girarsi è immediato anche all'indietro
    if (PAD.on && !st.player.vehicle && PAD.m > 0) {
      ui.faceIdle = undefined; if (click.t) { click.t = null; ui.mark = null; } if (st.lv && st.lv.route) st.lv.route = null;
      const B = R.camBasis(), d8 = C8 ? dir8(PAD.x, -PAD.y, false) : null, x = d8 ? d8.x : B.rx * PAD.x - B.fx * PAD.y, y = d8 ? d8.y : B.rz * PAD.x - B.fz * PAD.y, l = Math.hypot(x, y) || 1;   // [controlli8]
      const M7 = CAM7 && PAD.mira ? mira6() : null;   // [camera7] mirando: la direzione con l'aggancio
      return { x: x / l, y: y / l, sprint, brake: brakeKey, aim: M7 ? M7.a : PAD.mira ? camDavanti() : Math.atan2(y, x), mag: PAD.m };   // [camera6] mirando si va di lato: il personaggio guarda dove guarda la camera
    }
    if (PAD.on && PAD.mira && !st.player.vehicle) { const M7 = CAM7 ? mira6() : null; return { x: 0, y: 0, sprint, aim: M7 ? M7.a : camDavanti() }; }   // [camera7] con l'aggancio   // [camera6] fermi, mirando: si gira con la visuale
    if (PAD.on && st.player.vehicle && (PAD.m > 0 || PAD.gas > .05 || PAD.brk > .05)) return { x: 0, y: 0, aim: st.player.face, drive: { thr: PAD.gas - PAD.brk, steer: PAD.m > 0 ? PAD.x * Math.min(1, Math.abs(PAD.x) * 1.4) : 0, hb: brakeKey, boost: sprint, assist: !(PAD.m > 0 && Math.abs(PAD.x) > .1) } };
    if (st.player.vehicle && (touchMode || CON.on) && Math.hypot(stick.x, stick.y) > .2) {   // [telefono] guida «verso dove spingi»: la levetta è una direzione dello schermo, non gas e sterzo   // [console] anche quella del Game Boy
      const v = st.vehicles.find(q => q.id === st.player.vehicle), B = stickB || R.camBasis(), wx = B.rx * stick.x - B.fx * stick.y, wy = B.rz * stick.x - B.fz * stick.y, m = Math.min(1, Math.hypot(stick.x, stick.y));
      if (v) { const want = Math.atan2(wy, wx), ad = a => Math.atan2(Math.sin(a), Math.cos(a)), d = ad(want - v.ang), spd = Math.abs(v.speed || Math.hypot(v.vx || 0, v.vy || 0));
        const two = G.VK[v.kind] && (G.VK[v.kind].two || G.VK[v.kind].pocket);
        const bici = !!(G.VK[v.kind] && G.VK[v.kind].pocket), thrL = LEVA.on ? levMag(m, bici || two ? .7 : 1.8) : Math.min(1, Math.max(0, (m - .2) / .7));   // [controlli] la spinta è il gas e la velocità voluta, con la rampa
        if (Math.abs(d) < 2.7 || (two && !(spd > 2 && (v.speed || 0) > 0))) return { x: 0, y: 0, aim: st.player.face, drive: { want, verso: true, thr: thrL, steer: Math.max(-1, Math.min(1, d * 1.8)), hb: brakeKey, boost: sprint, acc: LEVA.on ? (bici ? 1.7 : two ? 1.2 : 1.25) : undefined } };   // avanti verso lì, sterzando
        if (spd > 2 && (v.speed || 0) > 0) return { x: 0, y: 0, aim: st.player.face, drive: { thr: -1, steer: 0, hb: brakeKey, boost: false } };   // dalla parte opposta: prima frena
        return { x: 0, y: 0, aim: st.player.face, drive: { thr: -1, steer: -Math.max(-1, Math.min(1, ad(want + Math.PI - v.ang) * 1.8)), hb: brakeKey, boost: false } }; } }   // poi retromarcia verso lì
    if (st.player.vehicle && (stick.x || stick.y || (touchMode && !(click.t && (jumpMode() || GUIDA2))))) return { x: 0, y: 0, aim: st.player.face, drive: { thr: -stick.y > .25 ? 1 : -stick.y < -.35 ? -1 : 0, steer: Math.abs(stick.x) > .15 ? stick.x : 0, hb: brakeKey, boost: sprint } };
    if (Math.hypot(stick.x, stick.y) > PAD_DZ) { ui.faceIdle = undefined; // touch: la levetta segue lo schermo   // [fluido] con la stessa zona morta rotonda del controller (prima ogni millimetro spostava)
      const B = stickB || R.camBasis(), d8 = C8 && !st.player.vehicle ? dir8(stick.x, -stick.y, false) : null; const x = d8 ? d8.x : B.rx * stick.x - B.fx * stick.y, y = d8 ? d8.y : B.rz * stick.x - B.fz * stick.y;   // [controlli8]
      const M6 = mira6(); return { x, y, sprint, brake: brakeKey, aim: st.player.vehicle ? undefined : M6 ? M6.a : touchMode || (CON.on && !mouse.active) || CAM6 ? Math.atan2(y, x) : aimAngle(), mag: touchMode || CON.on ? (LEVA.on && !st.player.vehicle ? levMag(Math.hypot(stick.x, stick.y), .7) : stickResp(Math.hypot(stick.x, stick.y))) : undefined };   // [camera6] mirando guarda dove mira   // [console] la levetta del Game Boy come quella a schermo   // [levetta] mag: quanto è lontano il dito   // [telefono] con la levetta guarda dove va   // [fluido] la stessa curva del controller: si corre dall'85%, non solo a fondo corsa
    }
    let f = 0, s = 0;
    const ar = (FRECCE_PASSI && !(st.player.vehicle && jumpMode())) || (GUIDA2 && !!st.player.vehicle && !(jumpMode() && keys.shift));   // [guida2] in auto, in Vespa e in BMX le frecce guidano   // [bmx] in BMX le frecce sono i trick   // [levette] le frecce ora sono la levetta della visuale (?frecce: tornano a camminare)
    if (keys.w || (ar && keys.arrowup)) f += 1; if (keys.s || (ar && keys.arrowdown)) f -= 1;
    if (keys.d || (ar && keys.arrowright)) s += 1; if (keys.a || (ar && keys.arrowleft)) s -= 1;
    const a = touchMode ? (ui.faceIdle !== undefined ? ui.faceIdle : st.player.face) : aimAngle();   // [camera4] sul telefono, da fermo: guarda dove l'hai girato con la visuale (o resta com'è)
    if (f || s) { if (click.t) { click.t = null; ui.mark = null; } if (st.lv && st.lv.route) st.lv.route = null; }   // [sottosuolo] i tasti fermano anche lo scavo a clic
    else { const ci = clickInput(sprint); if (ci) return ci; if (ring.n && !st.player.vehicle) { const n = G.byId(st, ring.n); if (n) return { x: 0, y: 0, sprint, aim: Math.atan2(n.y - st.player.y, n.x - st.player.x) }; } }
    if (st.player.vehicle) {
      // alla guida: W gas, S freno e retromarcia, A/D sterzo, spazio freno a mano, shift spinta. Il mouse mira (destro spara)
      // W da solo: l'auto va verso il puntatore, con un regolatore morbido (proporzionale + smorzamento sulla rotazione):
      // a bassa velocità gira deciso, a velocità alta più dolce, e non oscilla. In retro e con A/D si guida a mano.
      let steer = s, mouseSteer = false;
      const v = st.vehicles.find(q => q.id === st.player.vehicle);
      if (v && f > 0 && !s && mouse.active && ui.aimPoint && !GUIDA2) {   // [guida2] niente più: la camera gira con l'auto e W da solo faceva girare in tondo fino al muro
        const dx = ui.aimPoint.x - v.x, dy = ui.aimPoint.y - v.y;
        if (Math.hypot(dx, dy) > 3) {
          let d = Math.atan2(dy, dx) - v.ang; d = Math.atan2(Math.sin(d), Math.cos(d));
          const spd = Math.abs(v.speed || 0), k = 2.1 / (1 + spd / 14);
          const lim = Math.max(.45, Math.min(1, 1.25 - spd / 22)); steer = Math.max(-lim, Math.min(lim, d * k - (v.w || 0) * .5)); if (Math.abs(d) < .03) steer = 0; mouseSteer = true;   // più veloce vai, meno sterzo concede il mouse (per derapare: A/D e spazio)
        }
      }
      return { x: 0, y: 0, aim: a, drive: { thr: f, steer, hb: brakeKey, boost: sprint, assist: !mouseSteer && !s } };
    }
    if (CAM7) {   // [camera7] i tasti (e le frecce) camminano rispetto alla camera; di difetto si cammina, Maiusc corre (niente mag: la velocità la decide sprint)
      const M6 = mira6(), hip = !M6 && mouse.down && mouse.active && armato7() && document.pointerLockElement !== cv ? aimAngle() : undefined;   // sparando dal fianco col sinistro: guarda il puntatore
      if (!f && !s) return { x: 0, y: 0, sprint, aim: M6 ? M6.a : hip !== undefined ? hip : touchMode ? a : undefined };
      const B = R.camBasis(), d = C8 ? dir8(s, f, true) : Visuale.relativa6(B, s, -f), l = Math.hypot(d.x, d.y) || 1;   // [controlli8]
      return { x: d.x / l, y: d.y / l, sprint, aim: M6 ? M6.a : hip !== undefined ? hip : Math.atan2(d.y, d.x), tasti: true }; }
    if (CAM6) {   // [camera6] i tasti camminano rispetto alla camera (W in su sullo schermo), il personaggio guarda dove va; mirando, dove mira
      const M6 = mira6(); if (!f && !s) return { x: 0, y: 0, sprint, aim: M6 ? M6.a : touchMode ? a : undefined };
      const B = R.camBasis(), d = Visuale.relativa6(B, s, -f), l = Math.hypot(d.x, d.y) || 1;
      return { x: d.x / l, y: d.y / l, sprint, aim: M6 ? M6.a : Math.atan2(d.y, d.x), mag: 1 }; }   // mag: lo sguardo avanti e la base ferma mentre tieni i tasti (render.js cam.lock)
    if (touchMode) return { x: 0, y: 0, sprint, aim: a };
    if (!f && !s) return { x: 0, y: 0, sprint, aim: armedGun() ? a : undefined };
    let x = Math.cos(a) * f + Math.cos(a + Math.PI / 2) * s, y = Math.sin(a) * f + Math.sin(a + Math.PI / 2) * s;
    const l = Math.hypot(x, y); x /= l; y /= l;
    return { x, y, sprint, aim: a };
  }
  function doAct(t) { const r = G.act(st, t); if (r && r.msg) toast(r.msg, r.ok ? 'info' : 'bad'); }
  // ---------- [orienta] E: l'azione del posto (parla, entra, usa); tenuta 0,8 s, il crimine. T: parla ----------
  // Prima E era lo scippo (o la rapina) a un tasto: un nuovo giocatore lo premeva per «usare» e derubava il primo che passava.
  // Ora il crimine vuole la mano ferma: si tiene premuto (tastiera, X del controller, il suggerimento rosso sul telefono) e un anello
  // si riempie sopra la persona; lasciando prima si fa l'azione del posto. Parla (T, E, Y) apre la chat della Risacca: una cosa sola.
  const EHOLD = 800, EH = { on: false, t0: 0, done: false, tocco: false };
  const crimeHere = () => st.player.vehicle ? null : G.context(st).find(c => c.key === 'E') || null;
  const fakeKey = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  function talkTo(n) { if (!n) return; if (window.RisaccaUI && RisaccaUI.openChat) { closeRing(); RisaccaUI.openChat(n.id); } else openTalk(n); }
  function talkNear() { if (st.player.vehicle) return; const n = G.nearestNpc(st, 2.3) || G.nearestNpc(st, 4); if (n) talkTo(n); else toast('Non c\'è nessuno con cui parlare qui. Avvicinati a una persona.', 'bad'); }
  function ctxE() {
    const p = st.player; if (ui.intro || ui.over || ui.dialog || ui.book || ui.menu || ui.pausa) return null;
    const cx = G.context(st);
    if (p.vehicle) return null;   // alla guida i tasti sono del blocco E (guida2): F scende, come prima
    const door = G.actionKey && G.actionKey(st) === 'porta' ? cx.find(c => c.key === 'F') : null;
    if (door) return { label: door.label, run: () => { click.t = null; ui.mark = null; doAct('porta'); }, dup: 'F' };
    const n = G.nearestNpc(st, 2.2);
    if (n) return { label: 'Parla con ' + n.first, run: () => talkTo(n), dup: 'T' };
    const v = cx.find(c => c.key === 'F' && !c.bad);
    if (v) return { label: v.label, run: () => doAct('veicolo'), dup: 'F' };
    const V = cx.find(c => c.key === 'V');
    if (V) return { label: V.label, run: () => fakeKey('v'), dup: 'V' };
    if (window.Livelli && Livelli.actions) {   // si scava sul posto: nella parete davanti, o avanti sotto terra (era H)
      const cun = (Livelli.actions(st) || []).find(a => a.id === 'cunicolo'); if (cun) return { label: cun.label.replace(/\s*\(H\)/, ''), run: () => { const m = cun.run(); if (m) toast(m); } };
      if (p.lv && p.lv.k === 'ug') return { label: 'Scava avanti', run: () => { const m = Livelli.key(st, 'h'); if (m) toast(m); } };
    }
    const q = typeof MenuUI !== 'undefined' && MenuUI.quiCount ? MenuUI.quiCount(st) : 0;
    if (q) return { label: `Cose da fare qui (${q})`, run: () => MenuUI.open('qui') };
    return null;
  }
  function eDown() {
    if (ui.intro || ui.over || ui.dialog || ui.book || ui.menu || ui.pausa) return;
    if (!crimeHere()) { const a = ctxE(); if (a) a.run(); else toast('Qui non c\'è niente da fare.', 'bad'); return; }
    EH.on = true; EH.t0 = performance.now(); EH.done = false; EH.tocco = false;
  }
  function eUp() { if (!EH.on || EH.tocco) return; EH.on = false; ringE(-1); if (EH.done) return; const a = ctxE(); if (a) a.run(); }
  function ringE(h) {
    const el = $('or-ring'); if (!el) return; if (h < 0) { if (!el.hidden) el.hidden = true; return; }
    const n = G.nearestNpc(st, 1.8), q = n || st.player, pr = R.project(q.x, 1.3, q.y), o = cvOff();
    el.hidden = false; el.style.left = (o.x + pr.x * o.w) + 'px'; el.style.top = (o.y + pr.y * o.h) + 'px'; el.style.setProperty('--h', Math.min(1, h).toFixed(3));
  }
  function eTick() {
    if (!EH.on) return;
    if (ui.dialog || ui.book || ui.menu || ui.pausa || ui.over || !crimeHere()) { EH.on = false; ringE(-1); return; }
    const h = (performance.now() - EH.t0) / EHOLD; ringE(h);
    if (h >= 1 && !EH.done) { EH.done = true; EH.on = false; ringE(-1); doAct('scippo'); }
  }
  // i suggerimenti sono pulsanti veri: si toccano (telefono) o si cliccano; il rosso si tiene premuto
  if (OR) {
    const cxEl = $('ctx');
    cxEl.addEventListener('pointerdown', e => { const b = e.target.closest('[data-c]'); if (!b || !b.dataset.c) return; e.preventDefault(); e.stopPropagation(); A.init(); const c = b.dataset.c;
      if (c === 'e') { const a = ctxE(); if (a) a.run(); }
      else if (c === 'x') { if (!crimeHere()) return; EH.on = true; EH.t0 = performance.now(); EH.done = false; EH.tocco = true; try { b.setPointerCapture(e.pointerId); } catch (x) { } }
      else if (c.startsWith('k:')) fakeKey(c.slice(2).toLowerCase()); });
    const xUp = () => { if (EH.on && EH.tocco) { EH.on = false; EH.tocco = false; ringE(-1); } };
    cxEl.addEventListener('pointerup', xUp); cxEl.addEventListener('pointercancel', xUp); cxEl.addEventListener('lostpointercapture', xUp);
  }
  // [salto] Spazio salta a piedi e in BMX; nelle altre auto resta il freno a mano
  function jumpMode() { const p = st.player; if (!p.vehicle) return true; const v = st.vehicles.find(q => q.id === p.vehicle); return !!(v && G.VK[v.kind].pocket); }
  // [andatura] più clicchi svelto verso un punto, più vai forte: a piedi cammini, corri, scatti; in BMX pedali piano, forte, a tutta.
  // Un clic entro 0,4 s dal precedente alza l'andatura di un gradino; un clic lento mentre ti muovi la tiene (non serve cliccare a raffica);
  // da fermo si riparte dal passo. Si torna al passo quando arrivi.
  function bumpPace() {
    const p = st.player, gap = ui.time - (ui.clickT === undefined ? -9 : ui.clickT); ui.clickT = ui.time;
    const moving = !!click.t || Math.abs(p.speed || 0) > .8;
    ui.pace = gap < .4 ? Math.min(3, (ui.pace || 1) + 1) : moving ? (ui.pace || 1) : 1;
  }
  function doBmx() { click.t = null; ui.mark = null; const r = G.bmx(st); if (r && r.msg) toast(r.msg, r.ok ? 'info' : 'bad'); }   // [bmx]
  function toast(msg, kind) { st.feed.unshift({ text: msg, kind: kind || 'info', until: st.clock + 4 }); if (st.feed.length > 5) st.feed.pop(); }

  // ---------- Punta e clicca ----------
  // Sinistro a terra: vai lì (doppio clic: di corsa). Sinistro su una macchina: ci vai e ci sali.
  // Sinistro su una persona: ti avvicini e le compare attorno il menu. Destro: spari verso il puntatore.
  const click = { t: null }, ring = { n: null, el: $('ring'), built: null }, hoverEl = $('hover');
  const armedGun = () => { const p = st.player; return p.cur !== 'pugni' && p.cur !== 'molotov'; };
  function cvOff() { const r = cv.getBoundingClientRect(), a = app.getBoundingClientRect(); return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height }; }
  const inRoom = n => !!(n.room && st.player.indoor);   // [scopo] chi è nella stanza col giocatore (popolo.js)
  function pickAt(nx, ny) {
    const p = st.player, o = cvOff(); let best = null, bd = Math.max(18, o.h * .04);
    if (!p.vehicle) st.npcs.forEach(n => {
      if (n.dead || (n.inside && !inRoom(n)) || (p.indoor && !inRoom(n)) || n.jailedUntil > st.t) return;   // [scopo] dentro si clicca chi c'è nella stanza
      for (const hh of [.6, 1.2, 1.7]) { const pr = R.project(n.x, hh, n.y); if (pr.behind) continue; const d = Math.hypot((pr.x - nx) * o.w, (pr.y - ny) * o.h); if (d < bd) { bd = d; best = { kind: 'npc', n }; } }
    });
    if (best) return best;
    if (window.Bottino) { const L = Bottino.pick(st, nx, ny, o); if (L) return L; }
    if (window.Sottosuolo) { const C = Sottosuolo.pick(st, nx, ny, o); if (C) return C; }   // [sottosuolo] la gente di sotto, le casse, il treno
    if (window.Cantiere) { const C = Cantiere.pick(st, nx, ny, o); if (C) return C; }   // [cantiere] le postazioni del covo   // [bottino] la roba da frugare è un oggetto in scena
    const g = R.screenToGround(nx, ny); if (!g) return null;
    for (const v of st.vehicles) {
      if (v.hidden || v.wreck) continue; const K = G.VK[v.kind], c = Math.cos(v.ang), s = Math.sin(v.ang), dx = g.x - v.x, dy = g.y - v.y;
      if (Math.abs(dx * c + dy * s) < K.len / 2 + .4 && Math.abs(-dx * s + dy * c) < K.wid / 2 + .4) return { kind: 'car', v };
    }
    // clic su una porta (o sul muro attorno): ci vai e ci entri. Il clic sulla porta in alto cade sul terreno dietro la facciata, quindi si cerca la porta più vicina entro ~3 m
    // [porte] solo il clic SULLA PORTA: il rettangolo della porta sulla facciata (largo 1,4 m, alto 2,4 m) proiettato sullo schermo;
    // prima bastava cliccare per terra a meno di 3 m da una porta e si entrava
    if (!p.indoor && G.DOOR_OF) { const TS = G.TS, tx = Math.floor(g.x / TS), ty = Math.floor(g.y / TS), GWm = G.MAP.world.GW, px = nx * o.w, py = ny * o.h; let bd = 1e9, hit = null;
      for (let oy = -4; oy <= 4; oy++) for (let ox = -4; ox <= 4; ox++) for (const E of (G.DOORS_AT ? G.DOORS_AT.get((ty + oy) * GWm + tx + ox) : null) || []) { const bi = E.bi, b = G.BUILDINGS[bi], dr = b && (E.shop ? b.shopFront.door : b.door); if (!dr) continue;   // [porte] tutti gli edifici di una casella-porta contesa
        const D = doorQuad(b, TS, dr); if (!D) continue;
        const Q = D.c.map(([x, h, y]) => R.project(x, h, y)); if (Q.some(q => q.behind)) continue;
        const pts = Q.map(q => [q.x * o.w, q.y * o.h]); let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside; }
        if (!inside) continue;
        const d = Math.hypot(D.x - g.x, D.y - g.y); if (d < bd) { bd = d; hit = { kind: 'door', bi, x: (dr[0] + .5) * TS, y: (dr[1] + .5) * TS }; } }
      if (hit) return hit; }
    const f = freeSpot(g.x, g.y); return { kind: 'move', x: f.x, y: f.y };
  }
  // [porte] i quattro angoli della porta sulla facciata (la casella della porta sta fuori dall'edificio, la facciata sul suo lato verso dentro)
  function doorQuad(b, TS, dr) {
    dr = dr || b.door; const dx = dr[0], dy = dr[1]; let fx, fy, tx, ty;
    if (dy === b.y + b.h) { fx = (dx + .5) * TS; fy = dy * TS; tx = 1; ty = 0; }
    else if (dy === b.y - 1) { fx = (dx + .5) * TS; fy = (dy + 1) * TS; tx = 1; ty = 0; }
    else if (dx === b.x + b.w) { fx = dx * TS; fy = (dy + .5) * TS; tx = 0; ty = 1; }
    else if (dx === b.x - 1) { fx = (dx + 1) * TS; fy = (dy + .5) * TS; tx = 0; ty = 1; }
    else return null;
    const hw = .7, h0 = -.05, h1 = 2.4;
    return { x: fx, y: fy, c: [[fx - tx * hw, h0, fy - ty * hw], [fx + tx * hw, h0, fy + ty * hw], [fx + tx * hw, h1, fy + ty * hw], [fx - tx * hw, h1, fy - ty * hw]] };
  }
  // se il punto cliccato è dentro un edificio o in acqua, prende la casella libera più vicina (verso il giocatore)
  function freeSpot(x, y) {
    if (st.player.indoor && G.INT.nearFree) { const p0 = st.player, L0 = G.INT.layout(G.BUILDINGS[p0.indoor.b]); return G.INT.nearFree(L0, p0.indoor.f, x, y) || { x: p0.x, y: p0.y }; }   // [interni] dentro si clicca sul pavimento
    if (st.player.lv && (st.player.lv.k === 'tetto' || st.player.lv.k === 'scala')) return { x, y };   // [writer] sui tetti si va dritti
    if (st.player.lv && window.Sottosuolo) return Sottosuolo.freeSpot(st, x, y);   // [sottosuolo] sotto terra si clicca sul cunicolo
    if (G.walkM(x, y)) return { x, y }; const p = st.player; let best = null, bd = 1e9;
    for (let r = 1; r <= 4 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const cx = (Math.floor(x / G.TS) + i) * G.TS + G.TS / 2, cy = (Math.floor(y / G.TS) + j) * G.TS + G.TS / 2; if (!G.walkM(cx, cy)) continue;
      const d = Math.hypot(cx - x, cy - y) + Math.hypot(cx - p.x, cy - p.y) * .25; if (d < bd) { bd = d; best = { x: cx, y: cy }; }
    }
    return best || { x, y };
  }
  function goalPath(x, y) { const p = st.player; if (p.indoor && G.INT.findPath) { const L0 = G.INT.layout(G.BUILDINGS[p.indoor.b]), pp = G.INT.findPath(L0, p.indoor.f, p.x, p.y, x, y); return pp.length ? pp : [{ x, y }]; }   // [interni] percorso dentro casa
    if (p.lv && (p.lv.k === 'tetto' || p.lv.k === 'scala')) return [{ x, y }];   // [writer] sui tetti: in linea retta (il bordo ferma, Spazio salta)
    if (p.lv && window.Sottosuolo) { const pp = Sottosuolo.findPath(st, p.x, p.y, x, y); return pp.length ? pp : [{ x, y }]; }   // [sottosuolo] percorso nei cunicoli
    const pv = GUIDA2 && p.vehicle ? st.vehicles.find(q => q.id === p.vehicle) : null;   // [guida2] l'auto cerca strade dove ci sta (findPath clr)
    let path = G.findPath(p.x, p.y, x, y, p.vehicle ? .6 : 1.4, !!p.vehicle, pv ? G.pathR(pv) : 0);   // [pedonale] in macchina niente scale né zone pedonali
    // [pedonale] la meta dentro un muro (una porta, un pezzo): il percorso fino alla casella libera accanto, poi l'ultimo passo. Senza percorso
    // non si parte: niente ripiego in linea retta (prima si andava dritti attraverso i muraglioni invece di prendere la scala)
    if (!path.length && !G.walkM(x, y)) { const f = freeSpot(x, y); if (G.walkM(f.x, f.y)) { path = G.findPath(p.x, p.y, f.x, f.y, p.vehicle ? .6 : 1.4); if (path.length) path.push({ x, y }); } }
    return path; }
  // [audit] INP: il gestore del tocco/clic sulla tela registra solo l'intenzione (dove, se doppio); la scelta (persone, roba, porte, il
  // punto a terra) e il percorso (G.findPath) si fanno all'inizio del fotogramma dopo (input → clickRun). Prima tutto stava nel gestore:
  // un percorso lungo o una meta irraggiungibile tenevano fermo il filo (e la risposta a schermo) per decine o centinaia di ms
  function onClick(nx, ny, dbl) {
    if (ui.intro || ui.over || ui.dialog || ui.book || ui.menu) return;
    if (CLIC_SUBITO) { clickNow(nx, ny, dbl); return; }   // ?noclicdopo: come prima, tutto nel gestore (per il confronto)
    click.q = { nx, ny, dbl: !!(dbl || (click.q && click.q.dbl)), t: performance.now() };
  }
  const CLIC_SUBITO = /[?&]noclicdopo\b/.test(location.search);
  function clickRun() {
    const q = click.q; click.q = null; if (performance.now() - q.t > 600) return;   // rimasto in coda mentre il gioco era fermo: non vale più
    clickNow(q.nx, q.ny, q.dbl);
  }
  function clickNow(nx, ny, dbl) {
    if (ui.intro || ui.over || ui.dialog || ui.book || ui.menu) return;
    const p = st.player, h = pickAt(nx, ny); if (!h) return;
    closeRing(); if (st.lv && st.lv.route) st.lv.route = null;
    const onBmx = p.vehicle && jumpMode();   // [bmx] in BMX si clicca per andare, come a piedi
    if (p.vehicle && GUIDA2) {   // [guida2] alla guida il clic non ti butta più giù dal mezzo: in auto (come in BMX) si va lì
      if (h.kind === 'car' && h.v.id === p.vehicle) return;
      if (!onBmx) { const o = h.v || h.n || h; if (o.x === undefined) return; const f = driveSpot(o.x, o.y), pa = goalPath(f.x, f.y); if (!pa.length) { toast('Lì in macchina non ci arrivi.', 'bad'); return; }
        click.t = { kind: 'drive', x: f.x, y: f.y, path: pa, best: 1e9, bestT: ui.time, pt: ui.time, fl: '' }; ui.mark = { x: f.x, y: f.y, t: ui.time, k: 'move' }; return; }
    }
    if (p.vehicle) {
      if (h.kind === 'car' && h.v.id === p.vehicle) { click.t = null; ui.mark = null; doAct('veicolo'); return; }
      if (!onBmx) return;
    }
    if (GUIDA2 && !p.vehicle && h.kind === 'car' && RUBA.id === h.v.id && ui.time - RUBA.ask < 4 && G.nearestVehicle(st, 1.8) === h.v) { rubaOk(h.v); return; }   // [guida2] il secondo clic sull'auto: la rubi
    bumpPace();   // [andatura]
    if (onBmx) { const o = h.v || h.n || h; if (o.x === undefined) return; const f = freeSpot(o.x, o.y);
      click.t = { kind: 'move', x: f.x, y: f.y, path: goalPath(f.x, f.y), run: false, best: 1e9, bestT: ui.time, fl: '' }; ui.mark = { x: f.x, y: f.y, t: ui.time, k: 'move' }; return; }
    // [sottosuolo] sotto terra, un clic nella terra: il personaggio ci va scavando
    if (h.kind === 'move' && p.lv && p.lv.k === 'ug' && window.Livelli && Livelli.digTo) { const g = R.screenToGround(nx, ny), r = g && Livelli.digTo(st, g.x, g.y); if (r) { if (r.msg) toast(r.msg, r.ok ? 'info' : 'bad'); if (r.ok) { click.t = { kind: 'scava', x: g.x, y: g.y }; ui.mark = { x: g.x, y: g.y, t: ui.time, k: 'move' }; } return; } }
    if (h.kind === 'npc') { click.t = { kind: 'npc', id: h.n.id, path: [], pt: -9, run: dbl }; ui.mark = null; }
    else if (h.kind === 'car') { click.t = { kind: 'car', id: h.v.id, path: [], pt: -9, run: dbl }; ui.mark = { x: h.v.x, y: h.v.y, t: ui.time, k: 'car' }; }
    else if (h.kind === 'loot') { const B0 = h.via === 'covo' ? Cantiere : h.via === 'sotto' ? Sottosuolo : Bottino, q = B0.goal(st, h.ref) || h; click.t = { kind: 'loot', via: h.via, ref: h.ref, x: q.x, y: q.y, path: goalPath(q.x, q.y), run: dbl, best: 1e9, bestT: ui.time, fl: p.indoor ? p.indoor.b + ':' + p.indoor.f : '' }; ui.mark = { x: h.x, y: h.y, t: ui.time, k: 'move' }; }
    else if (h.kind === 'door') { click.t = { kind: 'door', bi: h.bi, x: h.x, y: h.y, path: goalPath(h.x, h.y), pt: ui.time, run: dbl }; ui.mark = { x: h.x, y: h.y, t: ui.time, k: 'move' }; }
    else { click.t = { kind: 'move', x: h.x, y: h.y, path: goalPath(h.x, h.y), run: dbl, best: 1e9, bestT: ui.time, fl: p.indoor ? p.indoor.b + ':' + p.indoor.f : '' }; ui.mark = { x: h.x, y: h.y, t: ui.time, k: 'move' }; }
  }
  function clickInput(sprint) {
    const p = st.player, c = click.t; if (!c) return null;
    if (p.vehicle && !jumpMode() && !(GUIDA2 && c.kind === 'drive')) { click.t = null; ui.mark = null; return null; }
    if (c.kind === 'drive') return guidaClic(c);   // [guida2]
    const stop = () => { click.t = null; ui.mark = null; ui.pace = 1; return p.vehicle ? { x: 0, y: 0, sprint, brake: true } : { x: 0, y: 0, sprint }; };
    let gx = c.x, gy = c.y;
    if (c.fl !== undefined && c.fl !== (p.indoor ? p.indoor.b + ':' + p.indoor.f : '')) return stop();   // [interni] cambiato piano: il clic di prima non vale più
    if (c.kind === 'scava') {   // [sottosuolo] segue lo scavo: cammina alla casella scavata dopo, o resta fermo e scava
      const T0 = window.Livelli && Livelli.routeTarget(st); if (!T0) return stop();
      if (T0.wait) return { x: 0, y: 0, sprint: false, aim: T0.aim };
      const a0 = Math.atan2(T0.y - p.y, T0.x - p.x); return { x: Math.cos(a0), y: Math.sin(a0), sprint: false, aim: a0 };
    }
    if (c.kind === 'door') {
      if (p.indoor) return stop();
      const b = G.BUILDINGS[c.bi], cx = Math.max(b.x * G.TS, Math.min((b.x + b.w) * G.TS, gx)), cy = Math.max(b.y * G.TS, Math.min((b.y + b.h) * G.TS, gy));   // [porte] si spinge verso la facciata dietro la porta (come G.doorFront), non verso il centro dell'edificio
      if (Math.hypot(gx - p.x, gy - p.y) < .8) { c.pushT = c.pushT || ui.time; if (ui.time - c.pushT > 1.6) return stop(); const a2 = Math.atan2(cy - p.y, cx - p.x); return { x: Math.cos(a2), y: Math.sin(a2), sprint: false, aim: a2 }; }
    }
    if (c.kind === 'loot') {   // [bottino] ci si avvicina; arrivati si raccoglie o si apre il pannello
      const B0 = c.via === 'covo' ? Cantiere : c.via === 'sotto' ? Sottosuolo : Bottino, L = B0.find(st, c.ref); if (!L) return stop();
      const d = Math.hypot(L.x - p.x, L.y - p.y), r = B0.reach(c.ref);
      if (d < r || (ui.time - c.bestT > 1.2 && d < r + 1.2)) { stop(); B0.arrive(st, c.ref); return { x: 0, y: 0, sprint, aim: Math.atan2(L.y - p.y, L.x - p.x) }; }
      if (d < c.best - .2) { c.best = d; c.bestT = ui.time; } else if (ui.time - c.bestT > 1.5) return stop();
    }
    if (c.kind === 'npc') {
      const n = G.byId(st, c.id); if (!n || n.dead || (n.inside && !inRoom(n))) return stop();
      gx = n.x; gy = n.y;
      if (Math.hypot(n.x - p.x, n.y - p.y) < 1.5) { click.t = null; openRing(n); return { x: 0, y: 0, sprint, aim: Math.atan2(n.y - p.y, n.x - p.x) }; }
    } else if (c.kind === 'car') {
      const v = st.vehicles.find(k => k.id === c.id); if (!v || v.hidden || v.wreck || v.rider) return stop();
      gx = v.x; gy = v.y; if (ui.mark) { ui.mark.x = v.x; ui.mark.y = v.y; }
      const K = G.VK[v.kind], ca = Math.cos(v.ang), sa = Math.sin(v.ang), dx = p.x - v.x, dy = p.y - v.y;
      const d = Math.hypot(Math.max(0, Math.abs(dx * ca + dy * sa) - K.len / 2), Math.max(0, Math.abs(-dx * sa + dy * ca) - K.wid / 2));
      if (d < 1.3) { stop(); if (GUIDA2 && G.isTheft(v)) { p.face = Math.atan2(v.y - p.y, v.x - p.x); chiediRuba(v, true); } else doAct('veicolo'); return { x: 0, y: 0, sprint }; }   // [guida2] arrivato a un'auto non tua: chiede prima di rubarla
    }
    if (c.kind !== 'move' && ui.time - c.pt > .5) { c.path = goalPath(gx, gy); c.pt = ui.time; }
    const bike = p.vehicle && jumpMode(), reach = bike ? 1.2 : p.vehicle ? 2.4 : .4;
    while (c.path.length > 1 && Math.hypot(c.path[0].x - p.x, c.path[0].y - p.y) < reach) c.path.shift();
    const left = Math.hypot(gx - p.x, gy - p.y);
    if (c.kind === 'move') {
      if (left < (bike ? (GUIDA2 ? 1.9 : 1.2) : p.vehicle ? 3 : .35)) return stop();   // [guida2] in BMX si arriva col manubrio, non col perno della ruota dietro
      // bloccato da più di un secondo e mezzo senza avvicinarsi: lascia perdere
      const prog = GUIDA2 && bike ? strada2(p, c.path) : left;   // [guida2] in BMX l'avanzare si misura lungo il percorso (un giro largo attorno all'isolato non è «fermo»)
      if (prog < c.best - .2) { c.best = prog; c.bestT = ui.time; } else if (ui.time - c.bestT > (GUIDA2 && bike ? 3 : 1.5)) return stop();   // [guida2] la BMX ha tempo di girarsi sul posto
    }
    if (!c.path.length && !p.indoor && !p.lv) return stop();   // [pedonale] nessun percorso: ci si ferma (non si va dritti contro il muro)
    const w = c.path[0] || { x: gx, y: gy }, a = Math.atan2(w.y - p.y, w.x - p.x);
    const pace = Math.max(c.run ? 2 : 1, ui.pace || 1, GUIDA2 && bike ? 2 : 1);   // [andatura]   // [guida2] in BMX si parte pedalando forte
    // [porte] noDoor: andando a un punto (non a una porta) si può sfiorare la facciata accanto a una porta senza entrarci
    return { x: Math.cos(a), y: Math.sin(a), sprint: sprint || (bike ? pace >= 3 && left > 6 : pace >= 2) || (p.vehicle && !bike && left > 25), aim: a, pace, left: GUIDA2 && bike ? left : undefined, noDoor: c.kind !== 'door', door: c.kind === 'door' ? c.bi : undefined };   // [porte] door: si entra solo nell'edificio cliccato
  }
  // [guida2] IL CLIC IN AUTO: il pilota di game.js (G.pilota) porta l'auto lungo il percorso (fatto per la sua larghezza), rallenta prima delle
  // curve e della meta, se serve fa retromarcia. W/S/A/D o le frecce lo interrompono e riprendi tu
  function driveSpot(x, y) {
    if (G.driveM(x, y)) return { x, y }; let best = null, bd = 1e9; const p = st.player;
    for (let r = 1; r <= 5 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const cx = (Math.floor(x / G.TS) + i) * G.TS + G.TS / 2, cy = (Math.floor(y / G.TS) + j) * G.TS + G.TS / 2; if (!G.driveM(cx, cy)) continue; const d = Math.hypot(cx - x, cy - y) + Math.hypot(cx - p.x, cy - p.y) * .2; if (d < bd) { bd = d; best = { x: cx, y: cy }; } }
    return best || { x, y };
  }
  const strada2 = (p, P) => { if (!P.length) return 0; let L = Math.hypot(P[0].x - p.x, P[0].y - p.y); for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y); return L; };
  function guidaClic(c) {
    const p = st.player, v = st.vehicles.find(q => q.id === p.vehicle);
    const fine = () => { click.t = null; ui.mark = null; return { x: 0, y: 0, aim: p.face, drive: { thr: 0, steer: 0, brake: true } }; };
    if (!v || G.VK[v.kind].pocket) return fine();
    while (c.path.length > 1 && Math.hypot(c.path[0].x - v.x, c.path[0].y - v.y) < 3) c.path.shift();
    const left = Math.hypot(c.x - v.x, c.y - v.y);
    if (left < 3.2 || !c.path.length) return fine();
    const prog = strada2(v, c.path);
    if (prog < c.best - .3) { c.best = prog; c.bestT = ui.time; }
    else if (ui.time - c.bestT > 3 && ui.time - c.pt > 3) { c.pt = ui.time; const pa = goalPath(c.x, c.y); if (pa.length) c.path = pa; }   // fermo da 3 s: rifà il percorso da qui
    if (ui.time - c.bestT > 12) return fine();   // non ci si arriva: lascia perdere
    const d = G.pilota(st, v, c.path[0], left, c.path[1], 1 / 30);
    return { x: 0, y: 0, aim: p.face, drive: { thr: d.thr, steer: d.steer, brake: d.brake, hb: false, boost: false } };
  }
  // [guida2] RUBARE CHIEDE CONFERMA: F tenuto 0,6 s, o premuto di nuovo (sul telefono e sul Game Boy, toccata di nuovo l'auto). La volante
  // chiede ancora una volta: la polizia ti darà la caccia
  const RUBA = { id: null, ask: -9, hold: 0, pol: false };
  function chiediRuba(v, clic) {
    RUBA.id = v.id; RUBA.ask = ui.time; RUBA.hold = clic ? 0 : ui.time; RUBA.pol = false;
    const nm = v.traffic ? 'Tirare giù l\'automobilista' : 'Rubare ' + G.vehicleName(st, v);
    toast(`${nm}? ${clic ? 'Clicca di nuovo sull\'auto' : 'Tieni premuto F'} (o premi F di nuovo).${v.police ? ' È una volante.' : ''}`, 'bad');
  }
  function rubaOk(v) {
    if (v.police && !RUBA.pol) { RUBA.pol = true; RUBA.ask = ui.time; RUBA.hold = 0; toast('Rubi la volante? La polizia ti darà la caccia. Premi F (o tocca l\'auto) un\'altra volta per farlo.', 'bad'); return; }
    RUBA.id = null; RUBA.hold = 0; const p = st.player; p.face = Math.atan2(v.y - p.y, v.x - p.x); click.t = null; ui.mark = null; doAct('veicolo');
  }
  function fPremi() {
    const k = G.actionKey ? G.actionKey(st) : 'veicolo';
    if (k !== 'veicolo' || st.player.vehicle) { doAct(k); return; }
    const v = G.nearestVehicle(st, 1.8); if (!v || !G.isTheft(v)) { doAct('veicolo'); return; }
    if (RUBA.id === v.id && ui.time - RUBA.ask < 4) { rubaOk(v); return; }
    chiediRuba(v, false);
  }
  function fTenuto() {   // ogni fotogramma: F tenuto 0,6 s sull'auto chiesta
    if (!RUBA.hold || !keys.f || !RUBA.id || st.player.vehicle) return; if (ui.time - RUBA.hold < .6) return;
    RUBA.hold = 0; const v = st.vehicles.find(q => q.id === RUBA.id); if (v && G.nearestVehicle(st, 1.8) === v) rubaOk(v);
  }
  // --- menu attorno all'omino ---
  function ringOptions(n) {
    const p = st.player, o = [];
    if (OR) o.push({ label: 'Parla', run: () => { closeRing(); talkTo(n); } });   // [orienta] Parla e Chatta erano due: ora una (la chat; dentro, «Altre domande» apre il dialogo di prima)
    else { o.push({ label: 'Parla', run: () => { closeRing(); openTalk(n); } });
    if (window.RisaccaUI) o.push(...RisaccaUI.ringOptions(n, closeRing)); } // RISACCA: chat libera
    if (inRoom(n)) { o.push({ label: '✕', run: closeRing }); return o; }   // [scopo] dentro casa d'altri: si parla e basta
    const ctx = G.context(st).find(c => c.key === 'E');
    if (ctx) o.push({ label: ctx.label.startsWith('Rapina') ? 'Rapina' : 'Ruba', bad: true, run: () => { closeRing(); doAct('scippo'); } });
    o.push({ label: 'Picchia', bad: true, run: () => { const a = Math.atan2(n.y - p.y, n.x - p.x), was = p.cur; p.face = a; p.cur = 'pugni'; p.cool = 0; G.fire(st, a, { x: n.x, y: n.y }, true); p.cur = was; } });
    const gun = ['pistola', 'mitra', 'lupara'].find(w => p.arms[w] && (p.arms[w].mag > 0 || p.arms[w].reserve > 0));
    if (gun) o.push({ label: 'Spara', bad: true, run: () => { if (p.cur !== gun) G.switchWeapon(st, gun); ui.burst = { id: n.id, until: ui.time + (gun === 'mitra' ? .45 : .05), first: true }; } });
    if (p.arms.molotov && (p.arms.molotov.mag > 0 || p.arms.molotov.reserve > 0)) o.push({ label: 'Molotov', bad: true, run: () => { closeRing(); const was = p.cur; G.switchWeapon(st, 'molotov'); p.cool = 0; G.fire(st, Math.atan2(n.y - p.y, n.x - p.x), { x: n.x, y: n.y }, true); if (was !== 'molotov') G.switchWeapon(st, was); } });
    if (window.Bottino) o.push(...Bottino.ringOptions(n, closeRing));   // [bottino] le tasche di chi è a terra
    o.push({ label: '✕', run: closeRing });
    return o;
  }
  function openRing(n) { ring.n = n.id; ring.built = null; ring.el.hidden = false; buildRing(n); }
  function closeRing() { ring.n = null; ring.el.hidden = true; ring.el.innerHTML = ''; ui.burst = null; }
  function buildRing(n) {
    const o = ringOptions(n), key = o.map(k => k.label).join('|'); if (key === ring.built) return; ring.built = key;
    ring.el.innerHTML = ''; const R0 = 78;
    o.forEach((op, i) => {
      const b = document.createElement('button'); b.textContent = op.label; if (op.bad) b.className = 'bad';
      const a = -Math.PI / 2 + i / o.length * Math.PI * 2; b.style.left = Math.round(Math.cos(a) * R0 * 1.25) + 'px'; b.style.top = Math.round(Math.sin(a) * R0) + 'px';
      b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); A.init(); op.run(); });
      ring.el.appendChild(b);
    });
  }
  function tickClick() {
    const p = st.player;
    if (ring.n) {
      const n = G.byId(st, ring.n);
      if (!n || n.dead || (n.inside && !inRoom(n)) || p.vehicle || ui.dialog || Math.hypot(n.x - p.x, n.y - p.y) > 4) closeRing();
      else { buildRing(n); const pr = R.project(n.x, 1.1, n.y), o = cvOff(); ring.el.style.left = (o.x + pr.x * o.w) + 'px'; ring.el.style.top = (o.y + pr.y * o.h) + 'px'; }
    }
    if (ui.burst) { const n = G.byId(st, ui.burst.id); if (!n || n.dead || ui.time > ui.burst.until) ui.burst = null; else { G.fire(st, Math.atan2(n.y - p.y, n.x - p.x), { x: n.x, y: n.y }, ui.burst.first); ui.burst.first = false; } }
    // cosa c'è sotto il puntatore
    if (mouse.active && !ui.intro && !ui.dialog && !ui.book && !ui.menu && !ui.over && !ring.n && !(window.Cantiere && Cantiere.active())) {
      const h = pickAt(mouse.nx, mouse.ny); let t = '';
      if (h && h.kind === 'npc') { t = h.n.first || h.n.name; const d0 = window.Popolo && Popolo.doing ? Popolo.doing(st, h.n) : ''; if (d0) t += ' · ' + d0; }   // [scopo] cosa sta facendo
      else if (h && h.kind === 'loot') t = h.label;
      else if (h && h.kind === 'car') t = p.vehicle === h.v.id ? 'Scendi' : h.v.traffic ? `Tira giù l'automobilista (${G.VK[h.v.kind].label})` : h.v.lent || h.v.mine ? 'Sali' : `Ruba ${G.vehicleName(st, h.v)}`;
      const nm = !t && window.Interfaccia ? Interfaccia.sotto(h, R, mouse.nx, mouse.ny, st) : ''; if (nm) t = nm; if (hoverEl.classList.contains('if-nome') !== !!nm) hoverEl.classList.toggle('if-nome', !!nm);   // [interfaccia] la casa sotto il puntatore
      cv.style.cursor = h && h.kind !== 'move' ? 'pointer' : 'default';
      setHid(hoverEl, !t); if (t) { setT(hoverEl, t); setS(hoverEl, 'left', mouse.cx + 'px'); setS(hoverEl, 'top', mouse.cy + 'px'); }   // [fluido] solo se cambia
    } else setHid(hoverEl, true);
  }

  // ---------- Dialoghi ----------
  function openTalk(who) {
    if (st.player.vehicle) return;
    const n = who || G.nearestNpc(st, 2.3); if (!n) { toast('Non c\'è nessuno con cui parlare qui.', 'bad'); return; }
    ui.dialog = { npc: n.id, data: G.talk(st, n), resp: null }; mouse.down = false; renderDialog();
  }
  function renderDialog() {
    const d = ui.dialog, n = G.byId(st, d.npc), box = $('dialog'); G.opinions(st, n);
    const att = G.attitude(st, n);
    const lines = (d.resp ? d.resp.lines : d.data.lines);
    const opts = d.resp && d.resp.opts ? d.resp.opts : d.resp && d.resp.end ? [{ id: '__close', label: 'Chiudi' }] : d.data.opts;
    box.innerHTML = `<div id="ptslot"></div><div><h3>${esc(n.name)} <span class="att ${att.tone}" style="font-family:var(--f-label);font-size:10px">${att.label}</span></h3><div class="role">${esc(n.role)}</div>
      <div class="lines">${lines.map((l, i) => `<p class="${i === 0 && d.resp && d.resp.result ? 'res-' + d.resp.result : ''}">${esc(l)}</p>`).join('')}</div>
      <div class="opts">${opts.map((o, i) => `<button class="opt" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(o.label)}</span></button>`).join('')}</div></div>`;
    const pt = portrait(n.look); pt.className = 'pt'; $('ptslot').replaceWith(pt);
    box.hidden = false;
    box.querySelectorAll('.opt').forEach(b => b.onclick = () => choose(opts[+b.dataset.i]));
  }
  function choose(o) {
    const d = ui.dialog; if (!d) return;
    if (o.id === '__close' || o.id === 'ciao') { closeDialog(); return; }
    const n = G.byId(st, d.npc);
    const r = G.talkChoice(st, n, o.id, o.arg);
    if (st.over) { closeDialog(); return; }
    if (r.end || r.opts) d.resp = r;
    else { d.data = G.talk(st, n); d.data.lines = r.lines; d.resp = null; }
    renderDialog();
  }
  function closeDialog() { ui.dialog = null; $('dialog').hidden = true; cv.focus(); }

  // ---------- Taccuino ----------
  function toggleBook(force) { ui.book = force === undefined ? !ui.book : force; $('book').hidden = !ui.book; mouse.down = false; if (ui.book) renderBook(); else cv.focus(); }
  $('bookBtn').onclick = () => toggleBook();
  $('sound').onclick = () => { A.init(); const on = A.toggle(); $('sound').textContent = 'Audio: ' + (on ? 'sì' : 'no') + ' · M'; };
  function memLine(n, m) {
    const who = m.actor === 'player' ? 'tu' : m.actor === 'ignoto' ? 'qualcuno' : G.nameOf(st, m.actor);
    const what = `${who === 'tu' ? 'Tu' : who[0].toUpperCase() + who.slice(1)} ${G.verbPast(st, m, n.id).replace(/^ha /, who === 'tu' ? 'hai ' : 'ha ').replace(/^mi ha /, who === 'tu' ? 'mi hai ' : 'mi ha ')}`;
    let src = m.source === 'visto' ? 'l\'ha visto' : m.source === 'sentito' ? 'ha solo sentito il rumore' : m.source === 'scoperto' ? 'se n\'è accorto dopo' : m.source === 'radio' ? 'via radio da ' + m.via[m.via.length - 1] : 'voce: ' + m.via.slice().reverse().join(' ← ');
    const fl = [];
    if (m.distorted) fl.push('voce gonfiata');
    if (m.framedBy === 'player') fl.push('la voce l\'hai messa in giro tu');
    if (m.silenced) fl.push('comprato: tace');
    if (m.closed) fl.push('caso chiuso');
    const cls = m.type === 'lavoro' ? 'good' : m.source === 'visto' ? 'visto' : 'voce';
    return `<li class="${cls}">${esc(what)} <span style="opacity:.75">· ${esc(src)}${fl.length ? ' · ' + fl.join(', ') : ''}</span></li>`;
  }
  const ACTION = { routine: 'fa la sua giornata', pattuglia: 'è di pattuglia', insegue: 'ti sta dando la caccia', arresta: 'va ad arrestare qualcuno', fugge: 'scappa', denuncia: 'va a denunciare', affronta: 'viene a cercarti', evita: 'si tiene alla larga', dentro: 'è al chiuso', 'a terra': 'è a terra', 'in cella': 'è in cella', rientra: 'torna in commissariato', combatte: 'ti spara addosso', morto: 'è morto' };
  function renderBook() {
    const b = $('book'), tab = ui.bookTab;
    const named = st.npcs.filter(n => !n.passante && !n.reinforcement);
    let body = '';
    if (tab === 'people') {
      body = `<p class="hint">Ognuno sa solo ciò che ha visto o che gli hanno raccontato. Le voci passano di bocca in bocca e a volte si gonfiano. Chi ha visto qualcosa può andare dalla polizia, a meno che tu non lo convinca a tacere. I morti non parlano più.</p><div class="people">` + named.map(n => {
        G.opinions(st, n); const att = G.attitude(st, n);
        const mems = n.mem.filter(m => m.actor === 'player' || m.framedBy === 'player').sort((a, c) => G.weight(st, c) - G.weight(st, a)).slice(0, 4);
        const job = G.JOBS[n.id] && !n.dead ? `<div class="jobl"><b>Lavoro:</b> ${esc(G.JOBS[n.id].title)}${n.id === 'sandro' ? '' : ' · ' + G.JOBS[n.id].pay + '.000 lire'}</div>` : '';
        const act = ACTION[n.action.name] || n.action.name;
        return `<div class="pc"><span data-pt="${n.id}"></span><div><h4>${esc(n.name)}</h4><div class="r">${esc(n.role)}</div><span class="a ${att.tone}">${att.label}</span></div>
          ${n.dead ? '<ul><li style="list-style:none;margin-left:-16px;opacity:.7">Si è portato quello che sapeva nella tomba.</li></ul>' : mems.length ? `<ul>${mems.map(m => memLine(n, m)).join('')}</ul>` : '<ul><li style="list-style:none;margin-left:-16px;opacity:.7">Non sa niente di te.</li></ul>'}
          ${job}<div class="now">Adesso <b>${esc(act)}</b>. ${n.dead ? '' : esc(n.action.why || '')}</div>${window.Popolo && Popolo.lifeShort && n.pop && n.pop.ints && !n.dead ? `<div class="now">${esc(Popolo.lifeShort(st, n))}</div>` : ''}</div>`;   // [vita] interessi, progetti, pensieri
      }).join('') + '</div>';
      const pas = st.npcs.filter(n => n.passante), pk = pas.filter(n => n.mem.some(m => m.actor === 'player')).length;
      body += `<p class="hint" style="margin-top:12px">Altri ${pas.length} abitanti e automobilisti: ${pk} sanno qualcosa di te.</p>`;
    } else if (tab === 'facts') {
      const evs = st.events.filter(e => !e.npcCrime).slice(0, 30);   // [popolo] i fatti degli abitanti tra loro non sono i tuoi
      body = `<p class="hint">Rosso: l'ha visto. Blu: gliel'hanno raccontato. Grigio: ha sentito solo il rumore. Verde: crede sia stato qualcun altro. Nero: la polizia.</p><div class="evl">` + (evs.length ? evs.map(e => {
        const k = G.knowers(st, e.id);
        const title = `${G.LABEL[e.type]}${e.target ? ' · ' + G.nameOf(st, e.target) : e.shop ? ' · ' + e.shop : e.owner ? ' · di ' + G.nameOf(st, e.owner) : ''}`;
        return `<div class="ev"><div class="top"><b>${esc(title)}</b><span>${G.dayName(e.t)} ${G.clockStr(e.t)} · ${esc(e.place)} · lo sanno ${k.filter(x => !x.npc.dead).length}</span></div>
          <div class="dots">${k.filter(x => !x.npc.dead).map(x => `<span class="${x.mem.actor !== 'player' && x.mem.actor !== 'ignoto' ? 'alt' : x.mem.source}" title="${esc(x.npc.name)}">${esc(x.npc.first)}${x.mem.actor !== 'player' && x.mem.actor !== 'ignoto' ? ' → ' + esc(G.nameOf(st, x.mem.actor)) : ''}</span>`).join('')}</div></div>`;
      }).join('') : '<p class="hint">Non hai ancora fatto niente di cui si possa parlare.</p>') + '</div>';
    } else body = `<div class="logl">${st.log.map(l => `<p class="${l.kind}">${esc(l.text)}</p>`).join('')}</div>`;
    b.innerHTML = `<header><h2>Taccuino di Nino</h2><button class="x" id="bookX">${OR && touchMode ? 'Chiudi' : 'Chiudi · Tab'}</button></header>
      <nav role="tablist"><button role="tab" data-t="people" aria-selected="${tab === 'people'}">Chi sa cosa</button><button role="tab" data-t="facts" aria-selected="${tab === 'facts'}">Cosa hai fatto</button><button role="tab" data-t="log" aria-selected="${tab === 'log'}">Registro</button></nav>
      <div class="body">${body}</div>`;
    b.querySelectorAll('[data-pt]').forEach(s => { const n = G.byId(st, s.dataset.pt); s.replaceWith(portrait(Object.assign({}, n.look, { dead: n.dead }))); });
    b.querySelectorAll('nav button').forEach(x => x.onclick = () => { ui.bookTab = x.dataset.t; renderBook(); });
    $('bookX').onclick = () => toggleBook(false);
  }

  // ---------- Schermate ----------
  // [diretto] niente schermata d'avvio né pulsanti: aprendo la pagina si carica e si entra in partita appena il gioco risponde
  // (vivoTick). Finché carica, una riga e una barra in basso; la camera sta già sul personaggio (così gli anelli preparano la zona
  // dove si gioca, non la piazza del vecchio menu). I crediti restano qui, durante il caricamento.
  function introScreen() {
    $('screen').style.pointerEvents = 'none';
    if (OR) { $('screen').innerHTML = Orienta.introHtml(`Modelli: <a href="https://kenney.nl" target="_blank" rel="noopener">Kenney</a> (CC0) · <a href="https://quaternius.com" target="_blank" rel="noopener">Quaternius</a> (CC0) · <a href="https://poly.pizza/bundle/Race-kit-LcWNxpyXuL" target="_blank" rel="noopener">Race kit</a> di Player11132 [<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC-BY</a>] via Poly Pizza`); return; }   // [orienta] il titolo, le tre schede (la prima volta), le fasi
    $('screen').innerHTML = `<div class="in carico0"><div class="lbl" id="caricoTxt">Carico il porto…</div><div class="bar"><i id="caricoBar" style="width:5%"></i></div>
      <div class="credits">Modelli: <a href="https://kenney.nl" target="_blank" rel="noopener">Kenney</a> (CC0) · <a href="https://quaternius.com" target="_blank" rel="noopener">Quaternius</a> (CC0) · <a href="https://poly.pizza/bundle/Race-kit-LcWNxpyXuL" target="_blank" rel="noopener">Race kit</a> di Player11132 [<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC-BY</a>] via Poly Pizza</div></div>`;
  }
  function carico(txt, p) {
    if (OR) {   // [orienta] la barra per fasi (modelli, grafica, primo disegno, quartiere): prima restava ferma all'85% per minuti
      const t = $('caricoTxt'); if (t && txt) t.textContent = txt.replace(/\s*\d+%$/, '');
      if (p !== undefined) { if (p < .85) Orienta.fase('modelli', Math.max(0, (p - .15) / .7)); else if (p < .95) Orienta.fase('grafica', (p - .85) / .1); else if (p < .97) Orienta.fase('disegno', 0); else Orienta.fase('quartiere', .2); }
      return; }
    const t = $('caricoTxt'), b = $('caricoBar'); if (t && txt) t.textContent = txt; if (b && p !== undefined) b.style.width = Math.round(Math.max(.05, Math.min(1, p)) * 100) + '%'; }
  function start() { if (!ui.intro) return; A.init(); showHud(true); ui.intro = false; ui.pronto = false; ui.letterbox = false; $('screen').innerHTML = ''; $('screen').style.pointerEvents = 'none'; cv.focus();
    if (OR) {   // [orienta] le righe della cronaca nate dietro il caricamento ripartono adesso (prima scadevano prima di entrare); un aiuto corto sui tasti
      st.feed.forEach(f => { f.until = Math.max(f.until, st.clock + 9); });
      try { softwareCheck(); } catch (e) { }
      toast(CON.on ? 'Tocca una persona per parlarle. Zaino: obiettivi, mappa, comandi.' : touchMode ? 'Tocca una persona per parlarle. ❚❚ in alto: pausa, obiettivi, comandi.' : 'T parla · E azione · Esc pausa · H comandi · M mappa', 'job'); st.feed[0].until = st.clock + 12; return; }
    toast(window.Risacca ? 'Clic su una persona → Chatta. Lupo è in biblioteca.' : 'Parla con la gente (T): qualcuno ha un lavoro per te.', 'job'); }
  function endScreen() {
    const o = st.over; ui.over = true; ui.letterbox = true; showHud(false); $('bubbles').style.visibility = 'hidden'; $('xhair').hidden = true;
    const named = st.npcs.filter(n => !n.passante && !n.cop).concat(st.npcs.filter(n => n.cop && !n.reinforcement));
    const rows = named.map(n => {
      G.opinions(st, n); const att = G.attitude(st, n);
      const m = n.mem.filter(k => k.actor === 'player' || k.framedBy === 'player').sort((a, c) => G.weight(st, c) - G.weight(st, a))[0];
      let line = 'Non ha mai saputo niente di te.';
      if (n.dead) line = 'È morto. Quello che sapeva non lo racconterà a nessuno.';
      else if (m) {
        const src = m.source === 'visto' ? 'L\'ha visto.' : ['voce', 'radio', 'denuncia'].includes(m.source) ? 'Gliel\'ha detto ' + m.via[m.via.length - 1] + '.' : m.source === 'sentito' ? 'Ha sentito i colpi.' : '';
        const cap = s => s[0].toUpperCase() + s.slice(1);
        if (m.actor === 'player') line = `«${cap(G.youVerb(st, m, n.id))}.» ${src}`;
        else if (m.actor === 'ignoto') line = `Sa che qualcuno ${G.verbPast(st, m, n.id)}, ma non sa chi.`;
        else line = `È convinto che sia stato ${G.nameOf(st, m.actor)}: «${cap(G.verbPast(st, m, n.id))}».${m.framedBy === 'player' ? ' La voce l\'hai messa in giro tu.' : ''}`;
      }
      return `<div class="row"><span data-pt="${n.id}"></span><div><b>${esc(n.name)}</b> · <span class="att ${att.tone}" style="font-family:var(--f-label);font-size:10px">${att.label}</span><br>${esc(line)}</div></div>`;
    }).join('');
    const crimes = st.events.filter(e => G.NEG[e.type] && !e.npcCrime).length, jobs = st.events.filter(e => e.type === 'lavoro').length, dead = st.npcs.filter(n => n.dead).length;
    $('screen').style.pointerEvents = 'auto';
    $('screen').innerHTML = `<div class="in"><div class="tagline">${o.win ? 'LIBERO' : 'FINE'}</div><div class="logo" style="font-size:clamp(34px,6vw,64px)">${o.win ? 'Debito saldato' : 'Non ce l\'hai fatta'}</div>
      <div class="story"><p>${esc(o.reason)}</p><p>Arresti: <b>${st.player.arrests}</b> · Soldi in tasca: <b>${fmt(st.player.money)} lire</b> · ${crimes} crimini, ${jobs} lavori onesti, ${dead} morti nel quartiere.</p></div>
      <div class="lbl" style="font-size:11px">Come ti ricorda il quartiere</div><div class="endlist">${rows}</div>
      <button class="cta" id="again">Ricomincia</button></div>`;
    $('screen').querySelectorAll('[data-pt]').forEach(s => { const n = G.byId(st, s.dataset.pt); s.replaceWith(portrait(Object.assign({}, n.look, { dead: n.dead }))); });
    $('again').onclick = restart;
  }
  // [risveglio2] restart() lo chiama anche unico_salva all'avvio, per rifare la partita salvata: se si è ancora nel caricamento, la schermata
  // («Tocca per entrare») e l'HUD restano come sono (li toglie start()). Prima la schermata spariva e il gioco restava in intro per sempre:
  // la camera ferma sul tetto (il «soffitto arancione»), niente comandi, a ogni avvio con una partita salvata
  function restart() { const intro = ui.intro; if (!intro) showHud(true); $('bubbles').style.visibility = ''; st = G.create((Math.random() * 1e9) | 0); ui.over = false; ui.letterbox = intro; R.snap(st); if (!intro) { $('screen').innerHTML = ''; $('screen').style.pointerEvents = 'none'; cv.focus(); } }

  // ---------- Minimappa ----------
  let miniBase = null;
  function buildMinimap() { // pixel per pixel: sull'isola sono 160.000 caselle
    const K = window.PV_TELEFONO && !/[?&]nodieta\b/.test(location.search) ? 1 : 2;   // [dieta] sul telefono un pixel a casella (ogni casella era 2×2 dello stesso colore: si allarga disegnando, senza sfumare)
    miniBase = document.createElement('canvas'); miniBase.width = G.GW * K; miniBase.height = G.GH * K;
    const x = miniBase.getContext('2d'), img = x.createImageData(G.GW * K, G.GH * K), T = G.T;
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const C = {}; [[T.CLIFF, '#3a3432'], [T.GRAVEL, '#a8a49c'], [T.BLD, '#3a3150'], [T.WATER, '#0f3448'], [T.PIAZZA, '#4a5a66'], [T.VIA, '#2c2934'], [T.QUAY, '#5a5048'], [T.PIER, '#5a5048'], [T.SAND, '#b89a6a'], [T.GRASS, '#2f5a30'], [T.ROCK, '#4a4248'], [T.STAIRS, '#8a7a6a'], [T.WALK, '#6a5a6a'], [T.COB, '#1f1a2c'], [T.TREE, '#1c3a1c'], [T.DIRT, '#5a4430'], [T.FIELD, '#5a5a2a'], [T.DESERT, '#9a7a4a'], [T.SALT, '#b8bcc0'], [T.SHRUB, '#344a24'], [T.FOUNT, '#2a6a8a']].forEach(([k, v]) => { if (k !== undefined) C[k] = hex(v); });
    const W2 = G.GW * K;
    for (let ty = 0; ty < G.GH; ty++) for (let tx = 0; tx < G.GW; tx++) {
      const c = C[G.tileAt(tx, ty)] || [31, 26, 44];
      for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) { const o = ((ty * K + dy) * W2 + tx * K + dx) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255; }
    }
    x.putImageData(img, 0, 0);
  }
  // [orienta] la minimappa gira con la camera (in su è dove guardi), tonda, nitida (misura vera × DPR); la freccia è dove guarda Nino,
  // la N il nord, e una freccia sul bordo punta l'obiettivo quando è fuori. Prima era ferma a 45°: girata la visuale non tornava più niente
  function drawMinimapOr() {
    const c = $('minic'), cs = c.clientWidth || 128, dpr = Math.min(2, devicePixelRatio || 1), S = Math.round(cs * dpr);
    if (c.width !== S) { c.width = S; c.height = S; }
    const x = c.getContext('2d'), p = st.player, z = S / 88, sc = 2 / G.TS * z, r0 = S / 2;
    const B = R.camBasis ? R.camBasis() : null, phi = B ? -Math.PI / 2 - Math.atan2(B.fz, B.fx) : Math.PI / 4;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    x.save(); x.beginPath(); x.arc(r0, r0, r0 - 1, 0, Math.PI * 2); x.clip(); x.fillStyle = '#0a0816'; x.fillRect(0, 0, S, S);
    x.translate(r0, r0); x.rotate(phi); x.translate(-p.x * sc, -p.y * sc);
    x.imageSmoothingEnabled = false; x.drawImage(miniBase, 0, 0, G.GW * 2 * z, G.GH * 2 * z); x.imageSmoothingEnabled = true;
    const R46 = 46 * 1.42, dot = (X, Y, w, h, col) => { x.fillStyle = col; x.fillRect(X * sc - w * z / 2, Y * sc - h * z / 2, w * z, h * z); };
    if (window.Livelli && !p.indoor) Livelli.S(st).portals.forEach(P => { if (!Livelli.CLIMB.has(P.kind) || P.kind === 'interno') return; const c0 = p.lv ? P.u : P.s, X = (c0[0] + .5) * G.TS, Y = (c0[1] + .5) * G.TS; if (Math.abs(X - p.x) > R46 || Math.abs(Y - p.y) > R46) return; if (P.metro) dot(X, Y, 6, 6, '#d0202a'); else dot(X, Y, 2, 2, '#9a9aa8'); });
    st.pickups.forEach(k => { if (!G.pickupVisible(st, k) || Math.abs(k.x - p.x) > R46 || Math.abs(k.y - p.y) > R46) return; dot(k.x, k.y, 2, 2, k.kind === 'valigetta' ? '#ff4fa3' : k.kind === 'salute' || k.kind === 'soldi' ? '#7ee0a0' : '#ffd24a'); });
    st.vehicles.forEach(v => { if (v.hidden || Math.abs(v.x - p.x) > R46 || Math.abs(v.y - p.y) > R46) return; dot(v.x, v.y, 3, 2, v.police ? (Math.sin(st.clock * 12) > 0 ? '#3a7aff' : '#fff') : v.wreck ? '#222' : '#8a8a9a'); });
    st.npcs.forEach(n => { if (n.inside || n.dead || Math.abs(n.x - p.x) > R46 || Math.abs(n.y - p.y) > R46) return; const a = G.attitude(st, n); dot(n.x, n.y, 2.4, 2.4, n.cop ? '#4a8aff' : a.tone === 'bad' ? '#ff5a5a' : a.tone === 'good' ? '#7ee0a0' : a.tone === 'warn' ? '#ffb35c' : '#8a82a0'); });
    const jt = G.jobTarget(st), jd = jt ? Math.hypot(jt.x - p.x, jt.y - p.y) * sc : 0;
    if (jt && jd < r0 - 8 * dpr) { x.save(); x.translate(jt.x * sc, jt.y * sc); x.rotate(-phi); x.fillStyle = '#ffd24a'; x.strokeStyle = '#0a0816'; x.lineWidth = 1.5 * dpr; x.beginPath(); x.arc(0, -6 * dpr, 4.5 * dpr, Math.PI * .85, Math.PI * 2.15); x.lineTo(0, 0); x.closePath(); x.fill(); x.stroke(); x.restore(); }
    // Nino: la freccia è dove guarda; il ventaglio chiaro è quello che inquadra la camera (sempre in su)
    x.translate(p.x * sc, p.y * sc);
    x.save(); x.rotate(-phi); x.fillStyle = 'rgba(255,255,255,.10)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r0 * .8, -Math.PI / 2 - .55, -Math.PI / 2 + .55); x.closePath(); x.fill(); x.restore();
    x.rotate(p.face || 0); x.fillStyle = '#fff'; x.strokeStyle = '#0a0816'; x.lineWidth = 1.5 * dpr; const u = dpr; x.beginPath(); x.moveTo(7 * u, 0); x.lineTo(-5 * u, 4.5 * u); x.lineTo(-2.5 * u, 0); x.lineTo(-5 * u, -4.5 * u); x.closePath(); x.fill(); x.stroke();
    x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0);
    const edge = (ang, rr) => [r0 + Math.cos(ang) * rr, r0 + Math.sin(ang) * rr];
    if (jt && jd >= r0 - 8 * dpr) { const a = Math.atan2(jt.y - p.y, jt.x - p.x) + phi, [ex, ey] = edge(a, r0 - 7 * dpr); x.save(); x.translate(ex, ey); x.rotate(a); x.fillStyle = '#ffd24a'; x.strokeStyle = '#0a0816'; x.lineWidth = 1.5 * dpr; x.beginPath(); x.moveTo(6 * dpr, 0); x.lineTo(-5 * dpr, 5.5 * dpr); x.lineTo(-5 * dpr, -5.5 * dpr); x.closePath(); x.fill(); x.stroke(); x.restore(); }
    { const a = -Math.PI / 2 + phi, [nx, ny] = edge(a, r0 - 9 * dpr); x.font = `700 ${Math.round(11 * dpr)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(10,8,22,.8)'; x.beginPath(); x.arc(nx, ny, 7.5 * dpr, 0, Math.PI * 2); x.fill(); x.fillStyle = '#f0e6d0'; x.fillText('N', nx, ny + .5 * dpr); }
    x.strokeStyle = 'rgba(240,230,208,.45)'; x.lineWidth = 2 * dpr; x.beginPath(); x.arc(r0, r0, r0 - 1 * dpr, 0, Math.PI * 2); x.stroke();
  }
  function drawMinimap() {
    if (OR) return drawMinimapOr();
    const c = $('minic'), x = c.getContext('2d'); c.width = 88; c.height = 88;
    const p = st.player, sc = 2 / G.TS;
    x.fillStyle = '#0a0816'; x.fillRect(0, 0, 88, 88);
    x.save(); x.translate(44 - p.x * sc, 44 - p.y * sc); if (miniBase.width === G.GW * 2) x.drawImage(miniBase, 0, 0); else { x.imageSmoothingEnabled = false; x.drawImage(miniBase, 0, 0, G.GW * 2, G.GH * 2); x.imageSmoothingEnabled = true; }
    const jt = G.jobTarget(st); if (jt) { x.fillStyle = '#ffd24a'; x.fillRect(jt.x * sc - 2, jt.y * sc - 2, 4, 4); }
    // [sottosuolo] le porte di sotto: la metro (quadrato rosso), tombini, pozzi e grate (puntini grigi)
    if (window.Livelli && !p.indoor) Livelli.S(st).portals.forEach(P => { if (!Livelli.CLIMB.has(P.kind) || P.kind === 'interno') return; const c = p.lv ? P.u : P.s, X = (c[0] + .5) * G.TS, Y = (c[1] + .5) * G.TS; if (Math.abs(X - p.x) > 46 || Math.abs(Y - p.y) > 46) return;
      if (P.metro) { x.fillStyle = '#d0202a'; x.fillRect(Math.round(X * sc) - 3, Math.round(Y * sc) - 3, 6, 6); x.fillStyle = '#fff'; x.fillRect(Math.round(X * sc) - 2, Math.round(Y * sc) - 1, 4, 1); } else { x.fillStyle = '#9a9aa8'; x.fillRect(Math.round(X * sc) - 1, Math.round(Y * sc) - 1, 2, 2); } });
    st.pickups.forEach(k => { if (!G.pickupVisible(st, k)) return; x.fillStyle = k.kind === 'valigetta' ? '#ff4fa3' : k.kind === 'salute' || k.kind === 'soldi' ? '#7ee0a0' : '#ffd24a'; x.fillRect(Math.round(k.x * sc) - 1, Math.round(k.y * sc) - 1, 2, 2); });
    st.vehicles.forEach(v => { if (v.hidden) return; x.fillStyle = v.police ? (Math.sin(st.clock * 12) > 0 ? '#3a7aff' : '#fff') : v.wreck ? '#222' : '#8a8a9a'; x.fillRect(Math.round(v.x * sc) - 1, Math.round(v.y * sc) - 1, 3, 2); });
    st.npcs.forEach(n => { if (n.inside || n.dead || Math.abs(n.x - p.x) > 46 || Math.abs(n.y - p.y) > 46) return; const a = G.attitude(st, n); /* [fluido] solo chi cade nella minimappa */ x.fillStyle = n.cop ? '#4a8aff' : a.tone === 'bad' ? '#ff5a5a' : a.tone === 'good' ? '#7ee0a0' : a.tone === 'warn' ? '#ffb35c' : '#8a82a0'; x.fillRect(Math.round(n.x * sc) - 1, Math.round(n.y * sc) - 1, 2, 2); });
    x.fillStyle = '#fff'; x.fillRect(Math.round(p.x * sc) - 1, Math.round(p.y * sc) - 1, 3, 3);
    x.restore();
  }

  // ---------- Fumetti e icone ----------
  const pool = [];
  // [fluido] fumetti, nomi e icone: a ogni fotogramma si riscrivevano contenuto, classe e posizione (left/top, che rifanno
  // l'impaginazione) di ogni etichetta. Ora ognuna si ricorda cosa mostra e si tocca solo quello che cambia; la posizione va
  // in transform (si sposta senza impaginare, a mezzo pixel)
  function bubSet(el, cls, html, sx, sy, rot) {
    if (el.hidden) el.hidden = false;
    if (el.__c !== cls) { el.__c = cls; el.className = cls; }
    if (el.__h !== html) { el.__h = html; el.innerHTML = html; }
    const X = Math.round(sx * 2) / 2, Y = Math.round(sy * 2) / 2;
    if (el.__x !== X || el.__y !== Y || el.__r !== rot) { el.__x = X; el.__y = Y; el.__r = rot;
      if (el.style.left !== '0px') { el.style.left = '0px'; el.style.top = '0px'; }
      el.style.transform = `translate(${X}px,${Y}px) translate(-50%,${rot === undefined ? '-100%' : '-50%'})` + (rot === undefined ? '' : ` rotate(${rot}rad)`); }
  }
  function drawBubbles() {
    const layer = $('bubbles'), W = app.clientWidth, H = app.clientHeight;
    let i = 0;
    const get = () => { let el = pool[i]; if (!el) { el = document.createElement('div'); layer.appendChild(el); pool.push(el); } i++; return el; };
    const p = st.player;
    const sotto = !!(p.lv && p.lv.k === 'ug');   // [regia2] sotto terra la gente di sopra non si vede: niente nomi né fumetti
    // [interfaccia] a interruttore acceso i segni si raccolgono e Interfaccia.scegliGente tiene solo quelli che contano (vicini, pochi)
    const IFC = window.Interfaccia && Interfaccia.on ? [] : null, put = (k, n, d, cls, html, sx, sy, x) => IFC ? IFC.push(Object.assign({ k, n, d, cls, html, sx, sy }, x)) : bubSet(get(), cls, html, sx, sy);
    if (!ui.intro && !sotto && !window.__pulita) st.npcs.forEach(n => {
      if ((n.inside && !inRoom(n)) || n.dead) return;
      if (p.indoor && !inRoom(n)) return;   // dentro un edificio il fuori non si vede (chi è nella stanza sì)
      const d = Math.hypot(n.x - p.x, n.y - p.y); if (d > 30) return;   // [fluido] oltre i 30 m niente fumetti né icone: inutile proiettarli
      const pr = R.project(n.x, 2.35, n.y); if (pr.behind || pr.x < -.05 || pr.x > 1.05 || pr.y < -.05 || pr.y > 1.05) return;
      const sx = pr.x * W, sy = pr.y * H;
      if (n.bark && n.bark.until > st.clock && d < 26) {
        const hot = ['affronta', 'insegue', 'fugge', 'combatte'].includes(n.action.name) || n.framedAngry; const rum = /^Hai sentito/.test(n.bark.text);
        put('bub', n, d, 'bub' + (hot ? ' hot' : rum ? ' rumor' : ''), `<span class="who">${esc(n.first)}</span><span class="t">${esc(n.bark.text)}</span>`, sx, sy - 6, { hot: hot ? 1 : 0, len: String(n.bark.text).length, nl: String(n.first || '').length });   // [ritocchi] len, nl: la misura stimata per non sovrapporre le battute (interfaccia.js)
        return;
      }
      const pm = n.mem.filter(m => m.actor === 'player');
      let ico = null;
      if (G.hostile(st, n)) ico = ['✚', 'fear'];
      else if (n.action.name === 'fugge' || n.action.name === 'insegue' || n.framedAngry) ico = ['!!', 'fear'];
      else if (n.bribed) ico = ['€', 'bribe'];
      else if (pm.some(m => G.NEG[m.type] && m.source === 'visto' && !m.silenced)) ico = ['!', 'seen'];
      else if (pm.some(m => G.NEG[m.type] && !m.silenced)) ico = ['?', 'heard'];
      else if (n.op.trust > .4) ico = ['+', 'friend'];
      if (d < 5.5 && !n.passante && !p.vehicle) {
        const a = G.attitude(st, n);
        const icoT = ico && !(IFC && ico[1] === 'friend' && !Interfaccia.CFG.npc.amici);   // [interfaccia] il «+» degli amici no
        put('tag', n, d, 'tag', `${icoT ? `<span class="ico ${ico[1]}" style="position:static;transform:none">${ico[0]}</span> ` : ''}${esc(n.first)}<span class="att ${a.tone}">${a.label}</span>`, sx, sy);
        if (IFC && ico) IFC.push({ k: 'ico', n, d, cls: 'ico ' + ico[1], html: esc(ico[0]), sx, sy, ico: ico[1] });   // se il nome resta fuori (troppi), resta l'icona
      } else if (ico && d < 30) put('ico', n, d, 'ico ' + ico[1], esc(ico[0]), sx, sy, { ico: ico[1] });
    });
    if (IFC && IFC.length) {   // [interfaccia] la scelta; la scatola del protagonista (dai piedi a sopra la testa) non si copre
      let pl = null; { const a = R.project(p.x, .1, p.y), b = R.project(p.x, 2.05, p.y); if (!a.behind && !b.behind) { const hw = Math.max(14, Math.abs(a.y - b.y) * H * .28); pl = { x0: a.x * W - hw, x1: a.x * W + hw, y0: Math.min(a.y, b.y) * H, y1: Math.max(a.y, b.y) * H }; } }
      Interfaccia.scegliGente(IFC, pl).forEach(c => bubSet(get(), c.cls, c.html, c.sx, c.sy));
    }
    const jt = G.jobTarget(st);
    if (jt && !ui.intro) {
      const pr = R.project(jt.x, 1, jt.y);
      if (pr.behind || pr.x < .03 || pr.x > .97 || pr.y < .03 || pr.y > .97) {
        let px = pr.x, py = pr.y; if (pr.behind) { px = 1 - px; py = 1 - py; }
        const cx = Math.min(.95, Math.max(.05, px)) * W, cy = Math.min(.92, Math.max(.08, py)) * H;
        const a = Math.atan2(py * H - H / 2, px * W - W / 2);
        bubSet(get(), 'edge', '', cx, cy, Math.round(a * 100) / 100);
      }
    }
    for (; i < pool.length; i++) if (!pool[i].hidden) pool[i].hidden = true;
  }

  // ---------- HUD ----------
  let lastHm = null;
  // [fluido] la HUD scrive nel documento solo quello che è cambiato. Prima ogni 0,1 s si riscrivevano soldi, cronaca, suggerimenti
  // e armi: la cronaca («le cose successe») ricreava le sue righe e la loro entrata animata (.fi, 0,3 s) ripartiva da capo
  // dieci volte al secondo: era il testo che lampeggia. Ora ogni riga nasce una volta e resta lo stesso nodo finché scade.
  const setH = (el, h) => { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } };
  const setT = (el, t) => { if (el && el.__t !== t) { el.__t = t; el.textContent = t; } };
  const setS = (el, k, v) => { if (el && el.style[k] !== v) el.style[k] = v; };
  const setHid = (el, v) => { if (el && el.hidden !== v) el.hidden = v; };
  const setCls = (el, c) => { if (el && el.className !== c) el.className = c; };
  function feedDom() {
    const box = $('feed'); if (!box) return;
    if (window.Interfaccia) { if (Interfaccia.on) { box.__if = 1; Interfaccia.avvisi(st, box); return; }   // [interfaccia] la coda corta
      if (box.__if) { box.__if = 0; Interfaccia.avvisi(st, null); box.textContent = ''; box.__items = null; box.__map = null; } }
    const items = st.feed.slice(0, 3), was = box.__items;
    if (was && was.length === items.length && was.every((f, i) => f === items[i])) return;
    const old = box.__map || new Map(), map = new Map();
    items.forEach((f, i) => {
      let el = old.get(f); if (!el) { el = document.createElement('div'); el.className = 'fi ' + (f.kind === 'radio' ? 'rumor' : f.kind); el.textContent = f.text; }
      map.set(f, el); if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    });
    const keep = new Set(map.values()); for (const el of Array.from(box.children)) if (!keep.has(el)) el.remove();   // le righe scadute (e quello che c'era prima)
    box.__map = map; box.__items = items;
  }
  function hud() {
    const p = st.player;
    setH($('money'), `${fmt(p.money)} <small>/ ${fmt(st.debt)} lire</small>`);
    setS($('debtbar'), 'width', Math.min(100, p.money / st.debt * 100) + '%');
    setS($('hp'), 'width', Math.max(0, Math.min(100, p.hp)) + '%'); const hpb = $('hpbar'); if (hpb.classList.contains('low') !== (p.hp < 35)) hpb.classList.toggle('low', p.hp < 35);
    setT($('day'), G.dayName(st.t)); setT($('time'), G.clockStr(st.t));
    const hl = G.hoursLeft(st); setT($('left'), st.deadline > 1e8 ? (OR ? '' : 'nessuna scadenza') : hl <= 1 ? 'meno di un\'ora' : `${hl}h all'alba`); setCls($('left'), hl <= 6 && st.deadline < 1e8 ? 'urgent' : '');
    if (OR) { setHid($('job'), true); Orienta.hud(st, R); }   // [orienta] l'obiettivo ha la sua riga (orienta.js), anche senza un posto dove andare
    else { const jt = G.jobTarget(st); setHid($('job'), !jt); if (jt) setT($('job'), jt.label); }
    const w = G.wanted(st), wEl = $('wanted'); if (wEl.__w !== w) { wEl.__w = w; wEl.querySelectorAll('.star').forEach((s, i) => s.classList.toggle('on', i < w)); } if (wEl.classList.contains('chase') !== !!st.chase) wEl.classList.toggle('chase', !!st.chase);
    feedDom(); if (window.Interfaccia) Interfaccia.tick(st);   // [interfaccia] il nome del posto, piccolo, in alto a sinistra
    const cx = (ui.dialog || ui.book || ui.intro) ? [] : G.context(st);
    if (p.money >= st.debt && !ui.intro && !(OR && st.deadline > 1e8)) { const s = G.byId(st, 'sandro'); if (s && !s.dead && Math.hypot(s.x - p.x, s.y - p.y) > 3) cx.unshift({ key: '★', label: 'Hai i soldi: vai dallo Squalo (Magazzino Neri o sala giochi)' }); }   // [orienta] con la Risacca non c'è debito da saldare
    if (OR) {   // [orienta] E in testa (l'azione del posto), il crimine in coda e rosso (tieni E); T ed F non si ripetono se E fa già la stessa cosa
      const a = (ui.dialog || ui.book || ui.intro || ui.pausa) ? null : ctxE(), cr = ui.pausa ? null : cx.find(c => c.key === 'E'), kb = !touchMode;
      const list = (a && !(touchMode && a.dup === 'F' && touchSet().includes('entra')) ? [{ key: 'E', label: a.label, c: 'e' }] : [])   /* sul telefono «Entra» c'è già tra i pulsanti */.concat(cx.filter(c => c.key !== 'E' && !(a && a.dup === c.key)).map(c => Object.assign({ c: /^[A-Z]$/.test(c.key) ? 'k:' + c.key : '' }, c)), cr ? [{ key: touchMode ? 'tieni' : 'tieni E', label: cr.label, bad: true, c: 'x' }] : []);
      setH($('ctx'), list.map(c => `<button class="chip ${c.bad ? 'bad' : ''}" data-c="${c.c}">${kb || c.c === 'x' ? `<kbd>${esc(c.key)}</kbd>` : ''}${esc(c.label)}</button>`).join(''));
    } else
    setH($('ctx'), cx.map(c => `<span class="chip ${c.bad ? 'bad' : ''}"><kbd>${c.key}</kbd>${esc(c.label)}</span>`).join(''));
    // arma
    const W = G.WEAPONS[p.cur], a = p.arms[p.cur] || {};
    setHid($('weapon'), !!ui.intro);
    setT($('wname'), (p.hand && typeof Azioni !== 'undefined' && Azioni.ITEMS[p.hand] ? Azioni.ITEMS[p.hand].name : W.name) + (p.vehicle && p.cur !== 'pugni' ? ' · dal finestrino' : ''));   // [azioni]
    { const wi = $('wicon'), wk = p.hand || p.cur; if (wi.__w !== wk) { wi.__w = wk; weaponIcon(wi, wk); } }   // [azioni] in mano un attrezzo   // [fluido] si ridisegna quando cambia
    setH($('wammo'), W.melee ? '<small>G pugno veloce</small>' : W.throw ? `${a.mag || 0} <small>bottiglie</small>` : `${a.mag} <small>/ ${a.reserve}</small>`);
    setCls($('wammo'), !W.melee && !W.throw && a.mag === 0 ? 'empty' : '');
    setS($('wrel'), 'width', p.reload > 0 ? (1 - p.reload / W.reload) * 100 + '%' : '0%');
    setH($('wslots'), Object.keys(G.WEAPONS).map(k => `<span class="${k === p.cur ? 'on' : p.arms[k] ? '' : 'off'}">${G.WEAPONS[k].slot} ${k === 'pugni' ? 'pugni' : k}</span>`).join(''));
    // momento cinematografico
    const mo = st.moments[0];
    if (mo && mo !== ui.lastMoment) {
      ui.lastMoment = mo; ui.momentUntil = ui.time + 2.4;
      const m = $('moment');
      if (mo.kind === 'witness') { const names = mo.npcs.map(id => G.byId(st, id).first); m.innerHTML = `${esc(names.join(', '))} ${names.length > 1 ? 'ti hanno visto' : 'ti ha visto'}.<small>Adesso lo sa. Presto lo sapranno anche gli altri.</small>`; ui.flash = .35; }
      else if (mo.kind === 'arrest') { m.innerHTML = 'Arrestato.<small>Tre ore in camera di sicurezza.</small>'; ui.fadeUntil = ui.time + 1.6; }
      else if (mo.kind === 'wasted') { m.innerHTML = 'Ti hanno steso.<small>Ti risvegli in ambulatorio, quattro ore dopo.</small>'; ui.fadeUntil = ui.time + 2; }
      else if (mo.kind === 'jail') { const tn = G.byId(st, mo.npcs[0]); m.innerHTML = `${esc(tn.first)} finisce dentro.<small>Per una cosa che hai fatto tu.</small>`; }
      m.hidden = false;
    }
    if (ui.time > ui.momentUntil) setHid($('moment'), true);   // [fluido] solo se cambia
    if (GUIDA2) guidaHud();   // [guida2]
  }
  // [guida2] LA BARRA DEL MEZZO, LA SCHEDA DEI COMANDI, I TRICK. Alla guida: il nome, la velocità e lo stato del mezzo (rossa e pulsante
  // quando brucia, col conto alla rovescia). Alla prima salita su ogni tipo di mezzo (auto, Vespa e motorini, BMX, barca) una scheda dei
  // comandi per tastiera, tocco o Game Boy, una volta sola (localStorage). In BMX la linea dei trick col moltiplicatore
  const GH2 = { el: null, card: null, tr: null, tipo: null, cardT: 0 };
  const tipo2 = v => { const K = G.VK[v.kind]; return K.pocket ? 'bmx' : K.boat ? 'barca' : K.two ? 'moto' : 'auto'; };
  const visto2 = k => { try { return localStorage.getItem('pv_scheda_' + k) === '1'; } catch (e) { return false; } };
  const segna2 = k => { try { localStorage.setItem('pv_scheda_' + k, '1'); } catch (e) { } };
  function scheda2(t) {
    const m = CON.on ? 'gb' : touchMode ? 'tocco' : PAD.on ? 'pad' : 'tasti';
    const T = {
      tasti: { auto: ['W/S gas e freno', 'A/D (o ←/→) sterzo', 'Spazio freno a mano', 'Shift spinta', 'Clic sulla strada: ci guida da sola', 'H clacson · R radio', 'F scendi'],
        moto: ['W/S gas e freno', 'A/D (o ←/→) sterzo', 'Spazio freno', 'Shift spinta', 'Clic: ci va da sola', 'H clacson', 'F scendi'],
        bmx: ['WASD, frecce o clic: pedali', 'tieni Spazio: salto (in aria A/D: giri)', 'C impennata (W/S equilibrio)', 'Q/E piede fuori', 'H campanello', 'F o P scendi'],
        barca: ['W/S motore', 'A/D timone', 'F scendi'] },
      tocco: { auto: ['Levetta: guida verso dove la spingi', 'Tocca la strada: ci va da sola', 'Freno', 'Scendi'], moto: ['Levetta: guida verso dove la spingi', 'Tocca la strada: ci va da sola', 'Freno', 'Scendi'],
        bmx: ['Levetta o tocca dove andare', 'tieni Salta: salto', 'Impenna'], barca: ['Levetta: timone e motore', 'Scendi'] },
      gb: { auto: ['Levetta: guida verso dove la spingi', 'A freno', 'B scendi'], moto: ['Levetta: guida verso dove la spingi', 'A freno', 'B scendi'],
        bmx: ['Levetta o tocca dove andare', 'tieni A: salto', 'B impenna', 'croce ◄► piede fuori'], barca: ['Levetta: timone e motore', 'B scendi'] },
      pad: { auto: ['Grilletto destro gas, sinistro freno', 'Levetta sinistra sterzo', 'F scendi'], moto: ['Grilletto destro gas, sinistro freno', 'Levetta sinistra sterzo', 'F scendi'],
        bmx: ['Levetta sinistra: pedali e sterzi', 'Salto: tieni il tasto del salto'], barca: ['Grilletti motore', 'Levetta timone'] } };
    const nm = { auto: 'Al volante', moto: 'In sella', bmx: 'In BMX', barca: 'Al timone' }[t];
    return `<b>${nm}</b>` + (T[m][t] || T.tasti[t]).map(x => `<span>${esc(x)}</span>`).join('');
  }
  function guidaHud() {
    if (!GH2.el) {
      const css = document.createElement('style'); css.textContent = `
#veh2{position:absolute;left:50%;bottom:78px;transform:translateX(-50%);min-width:220px;padding:6px 12px;display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center;font-size:13px;pointer-events:none}
#veh2 .bar{height:7px} #veh2 .bar i{background:linear-gradient(90deg,#3fae5a,#9be07a)} #veh2.mid .bar i{background:linear-gradient(90deg,#d8a032,#f2d26a)} #veh2.low .bar i{background:linear-gradient(90deg,#d8323c,#ff7a6a)}
#veh2.fuoco{background:rgba(120,16,10,.82)} #veh2.fuoco .nm{animation:pulse .5s steps(2) infinite} #veh2 .kmh{font-variant-numeric:tabular-nums;font-weight:700} #veh2 .msg{grid-column:1/-1;text-align:center;font-weight:700;color:#ffd0c0}
#card2{position:absolute;left:50%;top:22%;transform:translateX(-50%);max-width:min(92vw,520px);padding:10px 14px;display:flex;flex-wrap:wrap;gap:6px 8px;justify-content:center;align-items:center;font-size:14px;transition:opacity .5s;z-index:5}
#card2 b{width:100%;text-align:center;font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.75} #card2 span{background:rgba(255,255,255,.1);border-radius:6px;padding:3px 8px;white-space:nowrap}
#card2 .x{position:absolute;right:6px;top:2px;cursor:pointer;opacity:.6;background:none;padding:0}
#trick2{position:absolute;left:50%;top:15%;transform:translateX(-50%);text-align:center;pointer-events:none;font:700 15px/1.25 monospace;color:#ffd23a;text-shadow:2px 2px 0 #ff3d8b,0 0 6px rgba(0,0,0,.6);transition:opacity .25s}
#app.console #veh2{bottom:auto;top:8px;font-size:11px;min-width:170px} #app.console #card2{top:30%;font-size:12px}
@media (pointer:coarse){#veh2{bottom:auto;top:110px} #card2{top:30%}}`; document.head.appendChild(css);
      const L = document.querySelector('#app .layer:not(#bubbles):not(#touch)') || app;
      GH2.el = document.createElement('div'); GH2.el.id = 'veh2'; GH2.el.className = 'hud card'; GH2.el.hidden = true; L.appendChild(GH2.el);
      GH2.card = document.createElement('div'); GH2.card.id = 'card2'; GH2.card.className = 'hud card'; GH2.card.hidden = true; L.appendChild(GH2.card);
      GH2.card.addEventListener('pointerdown', e => { e.stopPropagation(); GH2.cardT = 0; });
      GH2.tr = document.createElement('div'); GH2.tr.id = 'trick2'; L.appendChild(GH2.tr);
    }
    const p = st.player, v = p.vehicle && !ui.intro ? st.vehicles.find(q => q.id === p.vehicle) : null;
    setHid(GH2.el, !v);
    if (v) {
      const K = G.VK[v.kind], hp = Math.max(0, v.hp / K.hp), kmh = Math.round(Math.hypot(v.vx || 0, v.vy || 0) * 3.6), fuoco = v.burning > 0;
      const html = `<span class="nm">${esc(K.label)}</span><div class="bar"><i style="width:${(K.pocket ? 1 : hp) * 100}%"></i></div><span class="kmh">${kmh} km/h</span>` + (fuoco ? `<span class="msg">Brucia! F per scendere · ${Math.max(0, v.burning).toFixed(1)} s</span>` : '');
      setH(GH2.el, html); const cls = 'hud card' + (fuoco ? ' fuoco' : hp < .3 && !K.pocket ? ' low' : hp < .6 && !K.pocket ? ' mid' : ''); if (GH2.el.className !== cls) GH2.el.className = cls;
      const t = tipo2(v); if (t !== GH2.tipo) { GH2.tipo = t; if (!visto2(t)) { segna2(t); setH(GH2.card, scheda2(t) + '<span class="x">✕</span>'); GH2.cardT = 11; } }
    } else GH2.tipo = null;
    GH2.cardT = Math.max(0, GH2.cardT - .1); setHid(GH2.card, GH2.cardT <= 0); GH2.card.style.opacity = Math.min(1, GH2.cardT / .6);
    // la linea dei trick (BMX)
    const T0 = st.bmxT; let tr = '';
    if (T0 && v && G.VK[v.kind].pocket) {
      if (T0.line) { const m = Math.min(10, T0.line.tricks.length); tr = `${esc(T0.line.tricks.slice(-4).join(' + '))}<br><span style="font-size:20px">${T0.line.pts} × ${m}</span>`; }
      else if (T0.last && st.clock - T0.last.t < 2.5) tr = T0.last.ok ? `<span style="font-size:22px">+${T0.last.tot}</span>${T0.last.visti ? `<br><span style="font-size:12px;color:#f2f2ea">ti hanno visto in ${T0.last.visti}</span>` : ''}` : `<span style="color:#ff6a5a;text-shadow:2px 2px 0 #3a0d0d">${esc(T0.last.why || 'Caduto!')}</span>`;
      if (v.man) { const b = Math.max(-1, Math.min(1, v.man.b)); tr += `<br><span style="font-size:12px;color:#f2f2ea">giù ${'─'.repeat(Math.round((b + 1) * 5))}●${'─'.repeat(10 - Math.round((b + 1) * 5))} su</span>`; }
    }
    if (GH2.tr.__h !== tr) { GH2.tr.innerHTML = tr; GH2.tr.__h = tr; } GH2.tr.style.opacity = tr ? 1 : 0;
  }
  function crosshair() {
    const x = $('xhair'), p = st.player;
    const M8 = C8 && !p.vehicle && !ui.intro && !ui.dialog && !ui.book && !ui.over ? mira6() : null, mira8 = !!(M8 && !M8.punto && ui.aimPoint);   // [controlli8] mirando sopra la spalla (controller, Game Boy, tasto destro)
    const show = (mouse.active && !touchMode || mira8) && !ui.intro && !ui.dialog && !ui.book && !ui.over && !(window.Editor && Editor.active());   // [editor]
    setHid(x, !show); setS(cv, 'cursor', show && mouse.active && !touchMode ? 'none' : window.Editor && Editor.active() ? Editor.cursor() : 'default');   // [fluido] solo se cambia
    if (!show) return;
    if (CAM7 && (document.pointerLockElement === cv || (mira8 && (!mouse.active || touchMode || PAD.mira || CON.on))) && ui.aimPoint) { const q = R.project(ui.aimPoint.x, 1.25, ui.aimPoint.y), o = cvOff(); if (!q.behind) { mouse.cx = o.x + q.x * o.w; mouse.cy = o.y + q.y * o.h; } }   // [camera7] col puntatore bloccato il mirino sta dove va il colpo
    x.style.left = mouse.cx + 'px'; x.style.top = mouse.cy + 'px';
    const W = G.WEAPONS[p.cur], spread = W.melee || W.throw ? 0 : W.spread + p.bloom + (Math.abs(p.speed) > .5 ? .03 : 0);
    const dist = ui.aimPoint ? Math.hypot(ui.aimPoint.x - p.x, ui.aimPoint.y - p.y) : 8;
    const px = Math.max(10, Math.min(90, Math.tan(spread) * dist * (app.clientHeight / 18) * 2 + 12));
    const ring = $('xring'); ring.style.width = ring.style.height = px + 'px';
    ring.style.borderColor = W.melee ? 'rgba(255,240,210,.35)' : p.reload > 0 ? 'rgba(160,160,180,.7)' : 'rgba(255,240,210,.9)';
    const hm = $('xhm');
    if (st.hitMark && st.clock - st.hitMark.t < .22) { hm.style.opacity = 1 - (st.clock - st.hitMark.t) / .22; hm.style.color = st.hitMark.kill ? '#ff3a4a' : '#fff'; const s = st.hitMark.kill ? 1.4 : 1; hm.style.transform = `translate(-50%,-50%) rotate(45deg) scale(${s})`; }
    else hm.style.opacity = 0;
  }
  function sounds() {
    const p = st.player, W = app.clientWidth;
    st.sfx.forEach(e => {
      let near = 1, pan = 0;
      if (e.x !== undefined) { const d = Math.hypot(e.x - p.x, e.y - p.y); near = 1 / (1 + d * .07); const pr = R.project(e.x, 1, e.y); pan = Math.max(-1, Math.min(1, (pr.x - .5) * 1.6)); }
      A.play(e, near, pan);
    });
    st.sfx.length = 0;
    if (R.sfx) { R.sfx.forEach(e => { let near = 1, pan = 0; if (e.x !== undefined) { const d = Math.hypot(e.x - p.x, e.y - p.y); near = 1 / (1 + d * .07); const pr = R.project(e.x, 1, e.y); pan = Math.max(-1, Math.min(1, (pr.x - .5) * 1.6)); } A.play(e, near, pan); }); R.sfx.length = 0; }
    A.update(st, R, ui);   // [suono] ui: il dialogo, la pausa, il menu (il mix e la musica ovattata)
  }

  // ---------- Touch ----------
  // [mobile] la levetta resta per camminare e guidare; il resto è punta e clicca. I pulsanti a destra cambiano con quello
  // che stai facendo: a piedi, in auto, in BMX, in tavola, con la bomboletta in mano
  let touchBrake = false;
  const touchMode = matchMedia('(pointer: coarse)').matches;
  const MODE_NM = { libero: 'libero', tag: 'tag', throw: 'throw-up', pezzo: 'pezzo', burner: 'burner', tavoletta: 'tavoletta' };
  function sprayColor(d) { const S = ui.spray; if (!S) return; S.col = (S.col + (d || 1) + SPRAY_COLS.length) % SPRAY_COLS.length; toast('Colore: ' + SPRAY_COLS[S.col][1] + '.'); }
  function sprayMode() { if (!window.Writing || st.player.hand !== 'bomboletta') return; const m = Writing.cycleMode(st); toast('Bomboletta: ' + MODE_NM[m] + (m === 'libero' ? '' : m === 'tavoletta' ? ' — trascina sul muro la finestra, poi disegni' : ' — tieni premuto sul muro') + '.'); }
  const TB = {
    entra: { l: 'Entra', big: 1, dn: () => { click.t = null; ui.mark = null; doAct('porta'); } },   // [porte]
    salta: { l: 'Salta', hold: 1, big: 1, dn: () => { if (jumpMode()) G.jumpHold(st, true); else touchBrake = true; }, up: () => { touchBrake = false; G.jumpHold(st, false); } },
    corri: { l: 'Corri', dn: () => { touchRun = !touchRun; }, on: () => touchRun },   // [controlli] non più nella fila (a fondo la levetta corre); resta per ?nolevetta
    picchia: { l: 'Picchia', big: 1, dn: () => picchia() },   // [controlli] il pugno (lo stesso del «Picchia» del menu di una persona)
    arma: { l: 'Arma', dn: () => G.switchWeapon(st, 1) },
    tacc: { l: 'Tacc.', dn: () => toggleBook() },
    freno: { l: 'Freno', hold: 1, big: 1, dn: () => { touchBrake = true; }, up: () => { touchBrake = false; } },
    spinta: { l: 'Spinta', hold: 1, dn: () => { touchBoost = true; }, up: () => { touchBoost = false; } },
    scendi: { l: 'Scendi', dn: () => { click.t = null; ui.mark = null; doAct('veicolo'); } },
    impenna: { l: 'Impenna', hold: 1, dn: () => { touchTrick.wheelie = true; }, up: () => { touchTrick.wheelie = false; } },
    pegsx: { l: '◄ Piede', hold: 1, dn: () => { touchTrick.peg = 1; }, up: () => { touchTrick.peg = 0; } },
    pegdx: { l: 'Piede ►', hold: 1, dn: () => { touchTrick.peg = -1; }, up: () => { touchTrick.peg = 0; } },
    ollie: { l: 'Ollie', sub: 'trascina: trick', hold: 1, big: 1, dn: () => Skate.padCrouch(true), up: () => Skate.padCrouch(false), drag: (dx, dy) => Skate.swipe(dx, dy) },
    frena: { l: 'Frena', hold: 1, dn: () => { Skate.PAD.brake = 1; }, up: () => { Skate.PAD.brake = 0; } },
    modo: { l: () => 'Modo: ' + MODE_NM[(window.Writing && Writing.mode(st)) || 'libero'], dn: sprayMode },
    colore: { l: 'Colore', col: () => ui.spray ? SPRAY_COLS[ui.spray.col][0] : '', dn: () => sprayColor(1) },
  };
  // i pulsanti di adesso: pochi, il principale per primo (va in basso a destra, sotto il pollice)
  function touchSet() {
    const p = st.player;
    if (ui.intro || ui.over || ui.dialog || ui.book || ui.menu || (window.Cantiere && Cantiere.active())) return [];
    if (window.Skate && Skate.on(st)) return ['ollie'];
    if (p.vehicle) return jumpMode() ? ['salta', 'impenna'] : ['freno', 'scendi'];
    if (ui.spray) return window.Writing && Writing.mode(st) === 'tavoletta' ? [] : ['colore', 'modo'];   // [graffiti3] con la tavoletta i colori si scelgono nel pannello
    if (G.actionKey && G.actionKey(st) === 'porta') return ['entra', 'salta'];   // [porte] davanti a una porta: Entra (sul Game Boy il pulsante A)
    if (!LEVA.on) return ['salta'];
    return disarmato() ? ['salta', 'picchia'] : ['salta'];   // [controlli] a mani nude: Salta + Picchia (con l'arma si spara toccando, come prima)
  }
  const disarmato = () => { const p = st.player; return !p.hand && (p.cur === 'pugni' || !G.WEAPONS[p.cur] || !!G.WEAPONS[p.cur].melee); };
  // [controlli] PICCHIA: un pugno verso la persona più vicina davanti (entro 2,4 m, ±75°), se no dove guardi
  function picchia() {
    const p = st.player; if (p.vehicle || ui.intro || ui.over) return; const ad = a => Math.atan2(Math.sin(a), Math.cos(a));
    let best = null, bd = 2.4; for (const n of st.npcs) { if (n.dead || n.inside) continue; const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < bd && Math.abs(ad(Math.atan2(n.y - p.y, n.x - p.x) - p.face)) < 1.3) { bd = d; best = n; } }
    const a = best ? Math.atan2(best.y - p.y, best.x - p.x) : p.face, was = p.cur; p.face = a;
    if (CIN && Cinema.F.colpi && best) { const R = ((G.WEAPONS.pugni || {}).range || 1.8) - .35, ux = Math.cos(a), uy = Math.sin(a), m = Math.min(.9, bd - R);   // [cinema] lo slancio: il bersaglio scelto (fino a 2,4 m) era fuori dalla portata del pugno (1,8 m) e il colpo andava a vuoto; ora si fa il passo verso di lui
      if (m > 0 && G.walkM(p.x + ux * m, p.y + uy * m)) { p.x += ux * m; p.y += uy * m; } }
    p.cur = 'pugni'; try { G.fire(st, a, best ? { x: best.x, y: best.y } : { x: p.x + Math.cos(a) * 1.5, y: p.y + Math.sin(a) * 1.5 }, true); } finally { p.cur = was; }
  }
  const lab = d => typeof d.l === 'function' ? d.l() : d.l;
  let tbKey = '';
  function touchButtons() {
    if (!touchMode) return;
    const list = touchSet(), key = list.map(k => k + ':' + lab(TB[k])).join('|'), box = $('tbtns');
    if (key !== tbKey) {
      tbKey = key; box.innerHTML = '';
      list.forEach(k => {
        const d = TB[k], b = document.createElement('button'); b.dataset.k = k; if (d.big) b.className = 'big';
        b.innerHTML = esc(lab(d)) + (d.sub ? `<small>${esc(d.sub)}</small>` : '');
        let lx = 0, ly = 0, held = false;
        b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); A.init(); if (ui.intro || ui.over) return; try { b.setPointerCapture(e.pointerId); } catch (x) { } held = true; lx = e.clientX; ly = e.clientY; b.classList.add('on'); d.dn(); });
        b.addEventListener('pointermove', e => { if (!held || !d.drag) return; d.drag(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
        const up = () => { if (!held) return; held = false; b.classList.remove('on'); if (d.up) d.up(); };
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
        box.appendChild(b);
      });
    }
    box.querySelectorAll('button').forEach(b => { const d = TB[b.dataset.k]; if (d.on) b.classList.toggle('on', !!d.on()); if (d.col) b.style.borderColor = d.col() || ''; });
  }
  if (touchMode) {
    $('touch').hidden = false; $('bookBtn').style.display = 'none';
    $('debt').addEventListener('click', e => { if (OR && e.target.closest('#sd-hud')) return; if (!ui.intro && !ui.over) toggleBook(); });   // il taccuino: tocca i soldi e l'ora   // [orienta] la cassa comune apre il portafoglio, non tutti e due
    const sEl = $('stick'), kn = $('knob'); let sid = null;
    sEl.addEventListener('pointerdown', e => { A.init(); sid = e.pointerId; sEl.setPointerCapture(sid); mv(e); });   // [camera3] la levetta è sempre relativa a quello che vedi: in su dritto, di lato curvi
    sEl.addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); });
    const end = () => { sid = null; stickB = null; stick.x = stick.y = 0; kn.style.left = '43px'; kn.style.top = '43px'; };
    sEl.addEventListener('pointerup', end); sEl.addEventListener('pointercancel', end);
    { const vEl = $('stick2'), vk = $('knob2'); let vid = null;   // [levette] la levetta della visuale
      const vmv = e => { const r = vEl.getBoundingClientRect(); let dx = (e.clientX - r.left - 58) / 44, dy = (e.clientY - r.top - 58) / 44; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } vstick.x = dx; vstick.y = dy; vk.style.left = 37 + dx * 36 + 'px'; vk.style.top = 37 + dy * 36 + 'px'; };
      vEl.addEventListener('pointerdown', e => { e.stopPropagation(); A.init(); vid = e.pointerId; vEl.setPointerCapture(vid); vmv(e); });
      vEl.addEventListener('pointermove', e => { if (e.pointerId === vid) vmv(e); });
      const vend = () => { vid = null; vstick.x = vstick.y = 0; vk.style.left = '37px'; vk.style.top = '37px'; };
      vEl.addEventListener('pointerup', vend); vEl.addEventListener('pointercancel', vend); }
    function mv(e) { const r = sEl.getBoundingClientRect(); let dx = (e.clientX - r.left - 65) / 50, dy = (e.clientY - r.top - 65) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } stick.x = dx; stick.y = dy; kn.style.left = 43 + dx * 40 + 'px'; kn.style.top = 43 + dy * 40 + 'px'; }
  }

  // ---------- [fluido] Il controller (Gamepad API) ----------
  // Prima il gioco non leggeva il controller: chi lo usava passava da una mappatura sui tasti (WASD, niente corsa, visuale col mouse).
  // Ora si legge a ogni fotogramma, prima del passo del motore. La levetta sinistra cammina rispetto a quello che vedi: zona morta
  // rotonda del 15%, poi una curva (poco inclinata è il passo lento) che arriva alla corsa piena all'85%. La destra gira la visuale
  // (in orizzontale) e la sposta avanti e indietro (in verticale: [visuale5], prima era lo zoom, che resta sulla croce). I tasti diventano quelli della tastiera: A salta (Invio nei menu),
  // B monta o scende, X agisce, Y parla, LB ricarica, RB cambia arma, Back esce, Start il taccuino; il grilletto destro spara dove
  // guardi (alla guida: destro gas, sinistro freno e retro); la croce su e giù fa lo zoom.
  const PAD = { on: false, x: 0, y: 0, m: 0, rot: 0, pan: 0, fire: false, gas: 0, brk: 0, down: [] };
  const PAD_DZ = .15, PAD_RUN = .85, PAD_KEYS = OR ? { 0: ' ', 1: 'f', 2: 'e', 3: 't', 4: 'r', 5: 'q', 8: 'm', 9: 'Escape' } : { 0: ' ', 1: 'f', 2: 'e', 3: 't', 4: 'r', 5: 'q', 8: 'Escape', 9: 'Tab' };   // [orienta] Start la pausa, Back la mappa (il taccuino sta nella pausa)
  // la stessa risposta per il controller e per la levetta a schermo: 0 nella zona morta, 1 (la corsa) da PAD_RUN in su
  // [controlli] LA LEVETTA È L'ACCELERATORE (lo schermo e il Game Boy; tastiera, mouse e controller come prima). Oltre la zona morta
  // la risposta è quadratica (il passo lento si trova facile); quanto spingi è la velocità voluta, e la spinta piena ci arriva dopo un
  // attimo: la parte chiesta sale al più di 1/rampa al secondo (a piedi e in BMX 0,7 s, in auto 1,8 s), scende subito (lasciando si
  // rallenta col freno del passo o del mezzo). Niente più tasto Corri: a fondo si corre. ?nolevetta: com'era
  function levMag(l, rampa) {
    const PRONTA = CIN && Cinema.F.passo;   // [cinema] LA LEVETTA PRONTA: la corsa piena all'85% (era il 92%), la curva meno piatta (1,5 invece del quadrato: a metà corsa ~3,2 m/s, prima 2,3) e la rampa a metà (0,35 s a piedi, 0,9 in auto)
    if (PRONTA) rampa *= .85;   // [prova sul telefono] «lo scatto dà un'accelerazione esagerata»: la rampa dimezzata (0,35 s) era troppo; ora 0,6 s a piedi e in BMX, 1,5 in auto
    const d = Math.max(0, Math.min(1, (l - PAD_DZ) / ((PRONTA ? .85 : .92) - PAD_DZ))), q = PRONTA ? Math.pow(d, 1.5) : d * d, now = performance.now() / 1000, dt = Math.max(0, Math.min(.1, now - LEVA.t)); LEVA.t = now;
    LEVA.m = q > LEVA.m ? Math.min(q, LEVA.m + dt / rampa) : q; return LEVA.m;
  }
  function stickResp(l) { const d = Math.max(0, Math.min(1, (l - PAD_DZ) / (PAD_RUN - PAD_DZ))); return d > 0 ? Math.pow(d, 1.4) : 0; }
  const axis1 = v => { const a = Math.abs(v); return a < PAD_DZ ? 0 : Math.sign(v) * Math.pow((a - PAD_DZ) / (1 - PAD_DZ), 1.6); };
  function padKey(i, down) {
    let k = PAD_KEYS[i]; if (!k) return;
    if ((i === 0 || i === 9) && (ui.intro || ui.over)) k = 'Enter';
    if (!down && k === 'Enter') return;
    document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, bubbles: true, cancelable: true }));
  }
  function padPoll(dt) {
    let g = null;
    try { const L = navigator.getGamepads ? navigator.getGamepads() : null; if (L) for (let i = 0; i < L.length; i++) { const q = L[i]; if (q && q.connected !== false && q.axes && q.axes.length >= 2) { g = q; break; } } } catch (e) { }
    if (!g) { if (PAD.on) { PAD.on = false; PAD.x = PAD.y = PAD.m = PAD.rot = PAD.pan = PAD.gas = PAD.brk = 0; PAD.fire = false; PAD.down.forEach((d, i) => { if (d) padKey(i, false); }); PAD.down = []; } return; }
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0, l = Math.hypot(ax, ay), m = stickResp(l);
    PAD.m = m; PAD.x = m > 0 ? ax / l : 0; PAD.y = m > 0 ? ay / l : 0;
    PAD.rot = -axis1(g.axes[2] || 0) * 1.6; PAD.pan = -axis1(g.axes[3] || 0);   // [visuale5] in su la visuale va avanti
    PAD.rx = g.axes[2] || 0; PAD.ry = g.axes[3] || 0;   // [camera7] la levetta destra cruda: la curva è una sola (camStick)
    const B = g.buttons || [], bv = i => { const b = B[i]; return !b ? 0 : typeof b === 'object' ? (b.pressed ? Math.max(.6, b.value || 0) : b.value || 0) : +b; };
    let any = m > 0 || PAD.rot !== 0 || PAD.pan !== 0;
    for (let i = 0; i < B.length && i < 16; i++) {
      const d = bv(i) > .5; if (d) any = true; if (d === !!PAD.down[i]) continue; PAD.down[i] = d;
      if (PAD_KEYS[i]) padKey(i, d);
      else if (d && (i === 12 || i === 13) && OR && ui.pausa) document.dispatchEvent(new KeyboardEvent('keydown', { key: i === 12 ? 'ArrowUp' : 'ArrowDown', bubbles: true, cancelable: true }));   // [orienta] la croce scorre la pausa
      else if (d && i === 12 && !aPiedi7()) zoomBy(1 / 1.12); else if (d && i === 13 && !aPiedi7()) zoomBy(1.12);   // [camera7] a piedi niente zoom
      else if (d && i === 11 && !CAM7) vistaDopo();   // [camera6] R3 (clic della levetta destra): la vista dopo
    }
    PAD.gas = bv(7); PAD.brk = bv(6); PAD.mira = CAM6 && !st.player.vehicle && PAD.brk > .4;   // [camera6] a piedi L2 tenuto: si mira (il personaggio guarda dove guarda la camera)
    const fire = PAD.gas > .5 && !st.player.vehicle && !ui.dialog && !ui.book && !ui.menu; if (fire && !PAD.fire) mouse.pressed = true; PAD.fire = fire;
    // [morbida] la levetta destra del controller va nella levetta della visuale (conTick, camStick): curva e inerzia come le altre
    if (any) { PAD.on = true; mouse.active = false; mouse.down = false; lastAim = null; ui.aimPoint = null; }
  }

  // ---------- [console] Il Game Boy di Porto Vecchio ----------
  // Sul sito di Artismi il gioco sta dentro un Game Boy fatto apposta, e lo schermo resta pulito: niente levetta, pulsanti, icone,
  // soldi, minimappa né suggerimenti sopra il mondo. I comandi sono tasti veri nella pulsantiera della console; soldi, ora, mappa,
  // taccuino e il resto stanno nel menu (lo zaino), in ordine; sullo schermo un avviso alla volta (CSS: #app.console).
  // La pagina che ospita il gioco si presenta con {pvc:'ciao'}: il gioco risponde {pv:'console', v:2}.
  // Dalla console: {pvc:'levetta', x, y} (da -1 a 1, come la levetta a schermo), {pvc:'levetta2', x, y} ([levette] la visuale: di lato gira
  // attorno al personaggio, in su e in giù lo zoom; dalla v3), {pvc:'tasto', k, giu}, {pvc:'lascia'} (rilascia tutto).
  // Alla console, solo quando cambiano: {pv:'tasti', t:{a, b, croce, bomboletta, bici, zaino}, on:{bomboletta, bici, zaino}, mano, n,
  // audio} (la scritta di ogni tasto, null = ora non fa niente; acceso o spento; quello che hai in mano; le cose da fare qui) e
  // {pv:'stato', giorno, ora, soldi, debito, scade, ricercato}, per il display della console.
  // [gameboy-menu] I tasti di sistema stanno nel menu (lo zaino), solo nel Game Boy: «Schermo intero» manda {pv:'schermo'} (la console mette
  // a tutto schermo se stessa, pulsantiera compresa), «Esci» manda {pv:'esci'} (la console si chiude), l'audio si accende e si spegne qui
  // e lo si dice alla console con {pv:'audio', on} (oltre che con 'tasti'). Vedi conSys.
  //   levetta     cammina e guida, come quella a schermo (inclinata poco è il passo, a fondo la corsa)
  //   croce       a piedi e in auto la visuale: ◄ ► la gira, ▲ ▼ avvicina e allontana; in BMX i trick, come le frecce
  //               della tastiera: ▼ impenna, ◄ ► un piede sulla pedalina (k: sx dx su giu, si tengono premuti)
  //   A           il pulsante principale di adesso (Salta, Freno, Ollie, Colore); nei dialoghi conferma; all'inizio si gioca
  //               (ricominciare la partita sta nel menu, Chi è; a partita finita c'è il pulsante sullo schermo)
  //   B           il secondo (Scendi, Impenna, Modo); a piedi: con l'arma spara dove guarda il personaggio (conAim; nel Game Boy
  //               il tocco sullo schermo non spara), con un oggetto lo usa (la scritta dice come: Scava, Mangia, Scatta…), a mani libere
  //               picchia ([controlli]: si corre spingendo la levetta a fondo); nei menu, nei dialoghi e nel taccuino torna indietro
  //   bomboletta  la tavoletta dei graffiti (accesa quando ce l'hai in mano)
  //   bici        a piedi → BMX → skate → a piedi (accesa quando pedali; al chiuso niente)
  //   zaino       il menu, col numero delle cose da fare qui; col menu aperto lo chiude
  //   rotella     l'audio (una console vecchia; ora sta nel menu)
  const CON = { on: false, run: false, fire: false, rot: 0, zoom: 0, dir: {}, lev2: {}, trick: { wheelie: false, peg: 0 }, held: {}, sent: '', stato: '' };
  const conBmx = () => !!(st.player.vehicle && jumpMode());   // in BMX la croce fa i trick
  const conSend = m => { try { window.parent.postMessage(m, '*'); } catch (e) { } };
  const conFake = k => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const conCmd = (f, ...a) => () => { if (typeof Comandi !== 'undefined' && Comandi[f]) Comandi[f](...a); };
  const conSpray = p => p.hand === 'bomboletta' || p.hand === 'pennarello';
  const SELG = () => typeof Seleziona !== 'undefined' && Seleziona.on ? Seleziona : null;   // [graffiti] lo strumento di selezione
  // i tasti di adesso: {k: {l: scritta, dn, up}}; quelli che mancano ora non fanno niente
  function conMap() {
    const p = st.player, M = {};
    if (ui.over) return M;   // a partita finita c'è il suo pulsante sullo schermo
    if (ui.intro) return M;   // [diretto] mentre carica non c'è niente da premere
    const TV = window.Writing && Writing._ && Writing._.TAV.pad && Writing._.TAV.api;   // [tavoletta] col pannello aperto: A salva, B esce, la croce colore e spessore
    if (TV) { M.a = { l: 'Salva', dn: () => TV.apply() }; M.b = { l: 'Esci', dn: () => TV.close() }; M.croce = { l: '◄► colore · ▲▼ attrezzo' }; M.bomboletta = { l: 'Annulla', dn: () => TV.undo() }; return M; }
    if (ui.dialog || ui.book || ui.menu || ring.n || (window.Cantiere && Cantiere.active()) || (OR && ui.pausa)) {   // [orienta] anche dalla pausa
      M.b = { l: 'Indietro', dn: () => conFake('Escape') };
      if (ui.dialog && $('dialog').querySelectorAll('.opt').length === 1) M.a = { l: 'Ok', dn: () => conFake('Enter') };
      if (ui.menu) M.zaino = { l: 'Chiudi', dn: conCmd('zaino') };
      return M;
    }
    const set = touchSet(), tb = k => ({ l: lab(TB[k]), dn: TB[k].dn, up: TB[k].up });
    const sk = window.Skate && Skate.on(st), veh = p.vehicle && st.vehicles.find(q => q.id === p.vehicle), bmx = veh && veh.kind === 'bmx';
    if (set[0]) M.a = tb(set[0]);
    if (tav2() && !p.vehicle) M.a = { l: 'Dipingi', dn: () => { if (!(Writing.tavDipingi ? Writing.tavDipingi(st) : Writing.tavDown(st, .5, .5))) toast('Davanti non c\'è un muro per la cornice: girati verso una parete.'); } };   // [graffiti2] col Game Boy: la cornice è al centro dello schermo   // [graffiti] il posto scelto dallo strumento di selezione
    if (set[1]) M.b = tb(set[1]);
    else if (!veh && !sk) {
      const Wp = !p.hand && p.cur !== 'pugni' && G.WEAPONS[p.cur], a = Wp && p.arms[p.cur];
      if (Wp) M.b = { l: (Wp.throw ? 'Lancia ×' + ((a.mag || 0) + (a.reserve || 0)) : 'Spara ' + (a.mag || 0) + '/' + (a.reserve || 0)), dn: () => { CON.fire = true; mouse.pressed = true; }, up: () => { CON.fire = false; } };
      else if (conSpray(p)) M.b = { l: 'Posa', dn: conCmd('via') };   // con la tavoletta i pulsanti non ci sono
      else if (p.hand) { const m = typeof Comandi !== 'undefined' && Comandi.mano ? Comandi.mano() : null; M.b = { l: (m && m.verbo) || 'Usa', dn: conCmd('usaMano') }; }
      else M.b = LEVA.on ? { l: 'Picchia', dn: picchia } : { l: 'Corri', dn: () => { CON.run = true; }, up: () => { CON.run = false; } };   // [controlli] a fondo la levetta corre: B picchia
    }
    M.croce = { l: conBmx() ? '▼ impenna · ◄► piede' : '◄► gira · ▲▼ zoom' };
    if (CAM6) { M.levetta2 = { l: conBmx() ? 'gira · ▼ impenna' : 'gira · guarda' }; M.croce = M.levetta2;   /* il Game Boy (v ≥ 3) scrive t.croce sotto la levetta2 */ const i = Visuale.COMANDI6.viste.indexOf(ui.zoom); M.vista = { l: 'Vista ' + (i >= 0 ? ['vicina', 'media', 'alta'][i] : 'libera'), dn: vistaDopo }; }   // [camera6] le scritte della levetta2 e del suo tocco   // [levette] la stessa scritta sotto la levetta della visuale
    if (!p.indoor && (!veh || bmx || sk)) M.bici = { l: sk ? 'A piedi' : bmx ? (window.Skate && Skate.S(st).owned ? 'Skate' : 'A piedi') : 'BMX', dn: conCmd('ruote') };
    if (!veh) M.bomboletta = { l: conSpray(p) ? 'Posa' : 'Graffiti', dn: conCmd('graffiti') };
    // [graffiti] LO STRUMENTO DI SELEZIONE (seleziona.js): con la bomboletta in mano il suo tasto cambia posto (un tocco: il prossimo); tenuto, la
    // levetta sceglie (◄ ► il posto a sinistra o a destra, ▲ ▼ la misura) e il personaggio sta fermo. B posa la bomboletta, A dipinge
    if (!veh && tav2() && SELG()) { M.bomboletta = { l: 'Cambia', dn: () => { SELG().premi(true); setTimeout(() => { if (SELG().presa) { stick.x = stick.y = 0; CON.sent = ''; } }, 300); }, up: () => { SELG().premi(false); CON.sent = ''; } }; if (SELG().presa) M.croce = { l: '◄► posto · ▲▼ misura' }; }
    M.zaino = { l: 'Zaino', dn: conCmd('zaino') };
    return M;
  }
  function conKey(k, down) {
    const TV = window.Writing && Writing._ && Writing._.TAV.pad && Writing._.TAV.api;
    if (TV && (k === 'sx' || k === 'dx' || k === 'su' || k === 'giu')) { if (down) { if (k === 'sx' || k === 'dx') TV.col(k === 'dx' ? 1 : -1); else TV.size(k === 'su' ? 1 : -1); } CON.sent = ''; return; }   // [tavoletta]
    if (k === 'sx' || k === 'dx' || k === 'su' || k === 'giu') {   // la croce, finché la tieni: la visuale, o in BMX i trick
      CON.dir[k] = down; const D = CON.dir, bx = conBmx();
      CON.trick.wheelie = bx && !!D.giu; CON.trick.peg = bx ? (D.sx && !D.dx ? 1 : D.dx && !D.sx ? -1 : 0) : 0;
      CON.rot = bx ? 0 : (D.dx ? 1 : 0) - (D.sx ? 1 : 0); CON.zoom = bx ? 0 : (D.giu ? 1 : 0) - (D.su ? 1 : 0); return;
    }
    if (OR && ui.intro && down && Orienta.pronta) { Orienta.entraOra(); return; }   // [orienta] al cancello, qualunque tasto della console entra
    if (k === 'audio') { if (down) { A.init(); A.toggle(); } CON.sent = ''; return; }
    if (k === 'vista') { if (down) vistaDopo(); return; }   // [camera6] il tocco sulla levetta2 del Game Boy: la vista dopo
    if (down) { const s = conMap()[k]; if (!s) return; CON.held[k] = s; try { s.dn(); } catch (e) { console.warn('[console]', e); } }
    else { const s = CON.held[k]; delete CON.held[k]; if (s && s.up) try { s.up(); } catch (e) { console.warn('[console]', e); } }
    CON.sent = '';   // le scritte cambiano subito, non al prossimo giro dell'HUD
  }
  // [gameboy-menu] i tasti di sistema del menu: 'schermo', 'audio', 'esci'. Rende lo stato dell'audio
  function conSys(k) {
    if (k === 'audio') { A.init(); const on = A.toggle(); CON.sent = ''; conSend({ pv: 'audio', on }); conLabels(); return on; }
    if (k === 'musica') { A.init(); return A.musica ? A.musica() : false; }   // [suono] la musica sì o no (la scelta resta)
    if (k === 'look' && R.direzione) { const o = ['0', 'd', 'a', 'b', 'c'], v = R.direzione(o[(o.indexOf(R.direzione()) + 1) % o.length]), L = R.__lkd && R.__lkd.V[v]; toast('Look: ' + (L ? v.toUpperCase() + ' · ' + L.nome : 'oggi')); conLabels(); return true; }   // [look] le direzioni dal vivo, una dopo l'altra (oggi → D, la scelta del committente → A → B → C); la scelta resta
    if (k === 'misura') return perfAccendi(!PERF.on);   // [prestazioni] il riquadro delle prestazioni dal menu (MISURA_TELEFONO.md)
    if (k === 'schermo' || k === 'esci') { conLetGo(); conSend({ pv: k }); }
    return A.on;
  }
  function conLetGo() { Object.keys(CON.held).forEach(k => conKey(k, false)); CON.dir = {}; CON.trick = { wheelie: false, peg: 0 }; CON.rot = CON.zoom = 0; CON.run = CON.fire = false; stick.x = stick.y = 0; vstick.x = vstick.y = 0; CON.lev2 = {}; }
  // [morbida] LA LEVETTA DELLA VISUALE, UNA SOLA: il controller (levetta destra), il Game Boy e lo schermo (vstick), le frecce. Prima ognuna
  // girava e zoomava a modo suo, subito a piena velocità e lineare: difficile prendere un'inquadratura, e a pochi fotogrammi si vedeva a
  // scatti. Qui: zona morta, curva (poco inclinata gira piano e preciso, a fondo veloce) e inerzia (la velocità sale e scende in ~0,12 s,
  // niente partenze e fermate secche). La rotazione va a ui.drag (render.js la somma alla visuale), lo zoom a zoomBy.
  const CAMS = { vy: 0, vz: 0, giro: 1.9, zoom: 1.1, dz: .12, esp: 1.8, tau: .12 };
  const CAM7K = { giro: 3.5, esp: 1.4, dz: .12, pend: 1.2 };   // [camera7] la levetta della visuale a piedi: rad/s a fondo, la curva, la zona morta, l'inclinazione (unità di ui.tilt al secondo)
  const camCurva = v => { const a = Math.abs(v); if (a <= CAMS.dz) return 0; return Math.sign(v) * Math.pow(Math.min(1, (a - CAMS.dz) / (1 - CAMS.dz)), CAMS.esp); };
  function camStick(dt) {
    let x = 0, y = 0; const libero = !ui.intro && !ui.dialog && !ui.book && !ui.menu;
    if (libero) {
      x += vstick.x; y += vstick.y;
      if (PAD.on) { x += -PAD.rot / 1.6; y += -PAD.pan; }
      if (frecceVisuale()) { x += (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0); y += (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0); }
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } }
    const k = 1 - Math.exp(-dt / (C8 && !st.player.vehicle ? .05 : CAMS.tau));   // [controlli8] a piedi la levetta della visuale risponde subito
    if (CAM7 && !(st.player.vehicle && jumpMode())) {   // [camera7] gira fino a 3,5 rad/s, curva 1,4 (la levetta del controller cruda, le altre come prima); in su e in giù inclina
      if (PAD.on && libero) { x += PAD.rx - (-PAD.rot / 1.6); y += PAD.ry - (-PAD.pan); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } }
      const cv7 = v => { const a = Math.abs(v); return a <= CAM7K.dz ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - CAM7K.dz) / (1 - CAM7K.dz)), CAM7K.esp); };
      CAMS.vy += (-cv7(x) * CAM7K.giro - CAMS.vy) * k; CAMS.vp = (CAMS.vp || 0) + (-cv7(y) * CAM7K.pend - (CAMS.vp || 0)) * k; CAMS.vz = 0; CAMS.trick = {};
      if (Math.abs(CAMS.vy) < 1e-3) CAMS.vy = 0; if (Math.abs(CAMS.vp) < 1e-3) CAMS.vp = 0;
      if (CAMS.vy) ui.drag = (ui.drag || 0) + CAMS.vy * dt; if (CAMS.vp) tiltBy(CAMS.vp * dt);
      if (CAMS.vy || CAMS.vp || ui.drag || camDrag || mouse.aim || (keys[','] || keys['.']) || (keys.pageup || keys.pagedown)) CAMS.tTocco = 0; else CAMS.tTocco = (CAMS.tTocco || 0) + dt;
      const p = st.player, va = p.vehicle ? 0 : Math.abs(p.speed || 0); if (CAMS.tTocco > 2 && va > .5 && ui.tilt) { ui.tilt += (0 - ui.tilt) * (1 - Math.exp(-dt / 1.5)); if (Math.abs(ui.tilt) < .01) ui.tilt = 0; }
      ui.camStickOn = !!(CAMS.vy || CAMS.vp); return; }
    if (CAM6) {   // [camera6] gira e inclina, niente zoom; in bici indietro è l'impennata (e impennando, di lato il piede), se no di lato gira
      const bici = !!(st.player.vehicle && jumpMode()), L = Visuale.levetta6(x, y, bici);
      CAMS.trick = { wheelie: L.impenna, peg: L.piede };
      CAMS.vy += (L.giro - CAMS.vy) * k; CAMS.vp = (CAMS.vp || 0) + (L.pend - (CAMS.vp || 0)) * k; CAMS.vz = 0;
      if (Math.abs(CAMS.vy) < 1e-3) CAMS.vy = 0; if (Math.abs(CAMS.vp) < 1e-3) CAMS.vp = 0;
      if (CAMS.vy) ui.drag = (ui.drag || 0) + CAMS.vy * dt; if (CAMS.vp) tiltBy(CAMS.vp * dt);
      if (CAMS.vy || CAMS.vp || ui.drag || camDrag || (keys[','] || keys['.']) || (keys.pageup || keys.pagedown)) CAMS.tTocco = 0; else CAMS.tTocco = (CAMS.tTocco || 0) + dt;
      // come GTA: camminando senza toccare la visuale da 2 s, l'inclinazione torna piano a quella della vista (da fermi resta)
      const p = st.player, va = p.vehicle ? 0 : Math.abs(p.speed || 0); if (CAMS.tTocco > 2 && va > .5 && ui.tilt) { ui.tilt += (0 - ui.tilt) * (1 - Math.exp(-dt / 1.5)); if (Math.abs(ui.tilt) < .01) ui.tilt = 0; }
      ui.camStickOn = !!(CAMS.vy || CAMS.vp); return; }
    CAMS.vy += (-camCurva(x) * CAMS.giro - CAMS.vy) * k; CAMS.vz += (camCurva(y) * CAMS.zoom - CAMS.vz) * k;
    if (Math.abs(CAMS.vy) < 1e-3) CAMS.vy = 0; if (Math.abs(CAMS.vz) < 1e-3) CAMS.vz = 0;
    if (CAMS.vy) ui.drag = (ui.drag || 0) + CAMS.vy * dt;
    if (CAMS.vz) zoomBy(Math.exp(CAMS.vz * dt));
    ui.camStickOn = !!(CAMS.vy || CAMS.vz);
  }
  function conTick(dt) {
    if (CON.zoom && !ui.intro && !ui.dialog && !ui.book && !ui.menu && !aPiedi7()) zoomBy(1 + CON.zoom * dt);   // [camera7] a piedi niente zoom
    camStick(dt);   // [morbida] la levetta della visuale: controller, Game Boy, schermo, frecce
    if ((keys.pagedown || keys.pageup) && !ui.intro && !ui.dialog && !ui.book && !ui.menu) tiltBy(((keys.pagedown ? 1 : 0) - (keys.pageup ? 1 : 0)) * dt * .9);   // [bassa]   // la croce tenuta: lo zoom
    if (CON.rot) ui.rotUser = true;   // la visuale girata con la croce gira anche il personaggio, da fermo (come col dito)
    if (CON.on && (touchMode || !mouse.active) && !ui.intro) {   // con l'arma in mano il raggio della mira, dove guarda
      const p = st.player; if (!p.vehicle && !p.hand && p.cur !== 'pugni') conAim(); else ui.aimPoint = null;
    }
  }
  // la mira del Game Boy: dove guardano il personaggio e la visuale (da fermo, dove l'hai girato; camminando, dove vai). Niente
  // nemico più vicino scelto da solo: solo chi è proprio lì davanti (11 gradi per parte) prende il colpo preciso
  function conAim() {
    const p = st.player, f = ui.faceIdle !== undefined && !(stick.x || stick.y) ? ui.faceIdle : p.face, W = G.WEAPONS[p.cur] || {}, R0 = Math.min(W.range || 16, 22);
    let best = null, bd = 1e9;
    st.npcs.forEach(n => { if (n.dead || n.inside) return; const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy); if (d < .4 || d > R0) return;
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - f), Math.cos(Math.atan2(dy, dx) - f))); if (da < .19 && d < bd) { bd = d; best = n; } });
    if (best) { ui.aimPoint = { x: best.x, y: best.y }; return Math.atan2(best.y - p.y, best.x - p.x); }
    const L = Math.min(R0, 10); ui.aimPoint = { x: p.x + Math.cos(f) * L, y: p.y + Math.sin(f) * L }; return f;
  }
  // ogni decimo di secondo, con l'HUD: le scritte dei tasti e il display della console, solo se sono cambiati
  function conLabels() {
    if (!CON.on) return;
    const p = st.player, M = conMap(), t = {}; ['a', 'b', 'croce', 'bomboletta', 'bici', 'zaino', 'levetta2', 'vista'].forEach(k => { t[k] = M[k] ? M[k].l : null; });   // [camera6] anche levetta2 e vista
    const m = !ui.intro && typeof Comandi !== 'undefined' && Comandi.mano ? Comandi.mano() : null, mano = m ? m.nome : null;
    const veh = p.vehicle && st.vehicles.find(q => q.id === p.vehicle), on = { bomboletta: conSpray(p), bici: !!(veh && veh.kind === 'bmx') || !!(window.Skate && Skate.on(st)), zaino: !!ui.menu };
    const n = !ui.intro && typeof MenuUI !== 'undefined' && MenuUI.quiCount ? MenuUI.quiCount(st) : 0, key = JSON.stringify(t) + JSON.stringify(on) + mano + n + A.on;
    if (key !== CON.sent) { CON.sent = key; conSend({ pv: 'tasti', t, on, mano, n, audio: A.on }); }
    const hl = G.hoursLeft(st), s = { giorno: G.dayName(st.t), ora: G.clockStr(st.t), soldi: fmt(p.money), debito: fmt(st.debt), scade: st.deadline > 1e8 ? null : hl, ricercato: G.wanted(st) }, sk = JSON.stringify(s);
    if (sk !== CON.stato) { CON.stato = sk; conSend(Object.assign({ pv: 'stato' }, s)); }
  }
  addEventListener('message', e => {
    const d = e.data; if (window.parent === window || e.source !== window.parent || !d || typeof d.pvc !== 'string') return;
    if (d.pvc === 'ciao') {
      if (!CON.on) { CON.on = true; app.classList.add('console'); document.body.classList.add('pv-console'); }   // body: per quello che sta fuori da #app (il DEV)
      CON.sent = CON.stato = ''; conSend({ pv: 'console', v: CAM6 ? 5 : 4 }); conLabels(); return;   /* [camera6] v5: la levetta2 gira e inclina, il suo tocco manda {pvc:'tasto', k:'vista'} */   // [levette] v3: capisce anche la levetta della visuale; [gameboy-menu] v4: schermo intero, audio ed esci stanno nel menu
    }
    if (!CON.on) return;
    if (d.pvc === 'levetta2') {   // [levette] la levetta della visuale del Game Boy (al posto della croce)
      const c = v => Math.max(-1, Math.min(1, +v || 0)); let x = c(d.x), y = c(d.y); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      const TV = window.Writing && Writing._ && Writing._.TAV.pad && Writing._.TAV.api;
      if ((conBmx() && !CAM6) || TV) {   // [camera6] in bici la levetta2 resta la levetta della visuale (indietro impenna: Visuale.levetta6)   // in BMX (i trick) e nella tavoletta (colore, spessore) vale come la croce: le quattro direzioni, come le leggeva il Game Boy
        vstick.x = vstick.y = 0; const ax = Math.abs(x), ay = Math.abs(y), nx = {};
        if (Math.max(ax, ay) > .35) { if (ax >= ay * .45) nx[x < 0 ? 'sx' : 'dx'] = true; if (ay >= ax * .45) nx[y < 0 ? 'su' : 'giu'] = true; }
        ['sx', 'dx', 'su', 'giu'].forEach(k => { if (!!nx[k] !== !!CON.lev2[k]) conKey(k, !!nx[k]); }); CON.lev2 = nx; return; }
      if (Object.keys(CON.lev2).length) { Object.keys(CON.lev2).forEach(k => conKey(k, false)); CON.lev2 = {}; }
      vstick.x = x; vstick.y = y; return; }
    if (d.pvc === 'levetta' && SELG() && SELG().presa && tav2()) { const c = v => Math.max(-1, Math.min(1, +v || 0)); stick.x = stick.y = 0; SELG().levetta(c(d.x), c(d.y)); CON.sent = ''; }   // [graffiti] la bomboletta tenuta: la levetta sceglie, non cammina
    else if (d.pvc === 'levetta') { const c = v => Math.max(-1, Math.min(1, +v || 0)); stick.x = c(d.x); stick.y = c(d.y); const l = Math.hypot(stick.x, stick.y); if (l > 1) { stick.x /= l; stick.y /= l; } }
    else if (d.pvc === 'tasto' && typeof d.k === 'string') conKey(d.k, !!d.giu);
    else if (d.pvc === 'lascia') conLetGo();
  });

  // ---------- [fluido] Quanto si vede ----------
  // ogni 0,2 s: la distanza dal giocatore dell'angolo di schermo più lontano (sul terreno), più un margine. game.js allarga la
  // bolla del dettaglio fino a lì: a zoom largo chi è sul bordo dello schermo non cammina a scatti. Orizzonte in vista: tutto.
  let viewT = 0;
  function viewRadius(dt) {
    if ((viewT -= dt) > 0) return; viewT = .2; const p = st.player; let r = 0;
    for (const [nx, ny] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, 0], [.5, 1], [0, .5], [1, .5]]) { const g = R.screenToGround(nx, ny); if (!g) { r = 1e5; break; } r = Math.max(r, Math.hypot(g.x - p.x, g.y - p.y)); }
    st.viewR = r + 20;
  }

  // ---------- [prestazioni] Quale scheda video usa il browser ----------
  // Se il browser disegna in software (accelerazione hardware spenta, o scheda esclusa) il gioco va a pochi fotogrammi
  // qualunque cosa si alleggerisca: lo si dice subito, con cosa fare.
  function gpuName() {
    if (gpuName.v !== undefined) return gpuName.v;
    const gl0 = R.__models && R.__models.renderer && R.__models.renderer.getContext();
    if (window.PV_GPU) return (gpuName.v = PV_GPU(gl0));   // [avvio] letto una volta, quando il contesto è nato (avvio.js)
    try { const gl = gl0, e = gl && gl.getExtension('WEBGL_debug_renderer_info'); gpuName.v = gl ? String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : ''; } catch (x) { gpuName.v = ''; }
    return gpuName.v;
  }
  const SOFT_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;
  function softwareCheck() {
    const n = gpuName(); if (!n || !SOFT_GPU.test(n)) return;
    if (OR) { toast('La grafica gira senza scheda video: andrà a scatti. Attiva l\'accelerazione hardware del browser (Impostazioni → Sistema).', 'bad'); st.feed[0].until = st.clock + 12; return; }   // [orienta] più corta: prima 5 righe per 30 s sopra l'obiettivo
    toast('Il browser sta disegnando SENZA scheda video (' + (n.match(/swiftshader|llvmpipe|softpipe|basic render[^,)]*|microsoft basic[^,)]*|software[^,)]*|mesa offscreen/i) || [n])[0] + '): per questo va a scatti. Attiva l\'accelerazione hardware: Chrome o Edge → Impostazioni → Sistema → «Usa accelerazione grafica quando disponibile», poi riavvia il browser.', 'bad');
    st.feed[0].until = st.clock + 30;
  }

  // ---------- [prestazioni] Il contatore: F3 (o ?perf nell'indirizzo) ----------
  // fps, il fotogramma peggiore, i millisecondi della logica (G.step) e della grafica lato processore (R.frame),
  // e il tempo vero della scheda video per fase (scena con le ombre, bagliore, pittura, post), se il browser lo concede.
  // [misura] con ?perf il passo del motore e il fotogramma della grafica si misurano a parte (il resto lo misura misura.js)
  const STEP = typeof Misura !== 'undefined' ? Misura.timed((a, b, c) => G.step(a, b, c), 'motore:passo') : (a, b, c) => G.step(a, b, c);
  const FRAME = typeof Misura !== 'undefined' ? Misura.timed((a, b, c) => R.frame(a, b, c), 'grafica:fotogramma') : (a, b, c) => R.frame(a, b, c);
  const PERF = { on: /[?&]perf\b/.test(location.search), el: null, t0: 0, frames: 0, step: 0, frame: 0, worst: 0, reg: [], tA: performance.now(), bar: null, sp: [], vv: [], pp: null };
  addEventListener('keydown', e => { if (e.key === 'F3') { e.preventDefault(); PERF.on = !PERF.on; if (PERF.el) PERF.el.hidden = !PERF.on; } });
  function perfTick(now) {
    if (!PERF.on) { PERF.frames = PERF.step = PERF.frame = PERF.worst = 0; PERF.t0 = now; return; }
    if (!PERF.el) { const d = document.createElement('div'); d.id = 'perf'; d.style.cssText = 'position:absolute;left:50%;top:34px;transform:translateX(-50%);z-index:60;pointer-events:none;background:rgba(8,8,14,.82);color:#e8e0d0;font:11px/1.45 monospace;padding:6px 10px;border:1px solid #444;white-space:pre'; app.appendChild(d); PERF.el = d; if (R.gpuTiming) R.gpuTiming(true); }
    if (now - PERF.t0 < 1000 || !PERF.frames) return;
    const n = PERF.frames, sec = (now - PERF.t0) / 1000, g = R.gpuTimes || { ok: false, ms: {}, info: {} }, ms = g.ms, I = g.info || {};
    const gt = ['scena', 'bagliore', 'pittura', 'post', 'upscale'].map(k => ms[k] !== undefined ? `${k} ${ms[k].toFixed(1)}` : '').filter(Boolean);
    const gsum = Object.values(ms).reduce((a, b) => a + b, 0);
    const frameMs = sec * 1000 / n, gameMs = (PERF.step + PERF.frame) / n, gn = gpuName();
    PERF.el.textContent = `${(n / sec).toFixed(0)} fps · peggiore ${PERF.worst.toFixed(0)} ms\n` +
      `fotogramma ${frameMs.toFixed(0)} ms = gioco ${gameMs.toFixed(0)} ms + attesa ${Math.max(0, frameMs - gameMs).toFixed(0)} ms (scheda video, altri moduli, browser)\n` +
      `scheda: ${gn || 'sconosciuta'}${SOFT_GPU.test(gn) ? '  ⚠ IN SOFTWARE: accelerazione hardware spenta' : ''}\n` +
      (window.PV_PROFILO ? `profilo: ${PV_PROFILO.profilo} (${PV_PROFILO.motivo})${PV_PROFILO.profilo === 'leggera' ? ' · ?alta per il pieno' : ''}\n` : '') +   // [profilo]
      (R.hdStato ? R.hdStato() + '\n' : '') +   // [hd] i regolatori: scala, righe, tela, tetto, grafica ridotta, profilo, antialiasing
     
      `logica ${(PERF.step / n).toFixed(1)} ms · grafica (processore) ${(PERF.frame / n).toFixed(1)} ms\n` +
      (g.ok ? `scheda video ${gsum.toFixed(1)} ms: ${gt.join(' · ')}` : 'scheda video: il browser non dà i tempi') + '\n' +
      `${I.calls || '?'} disegni · ${I.tris ? Math.round(I.tris / 1000) + 'k' : '?'} triangoli · ${I.progs || '?'} shader · ${I.px || ''} · abitanti fuori ${st.npcs.filter(k => !k.dead && !k.inside).length}/${st.npcs.length} · bolla ${st.bubble ? Math.round(st.bubble.r) + ' m' : '-'}` +
      (typeof Misura !== 'undefined' && Misura.ON ? '\n— i moduli più pesanti (ms per fotogramma, tempo proprio) —\n' + Misura.top(12).map(([k, v]) => `${v.toFixed(2).padStart(6)}  ${k}`).join('\n') : '\n(per la classifica dei moduli: ?perf nell\'indirizzo)');
    // [prestazioni] il registro della misura (un rigo al secondo, al più 10 minuti): il riassunto da mandare (perfRiassunto)
    { const r0 = window.__ritmo || {}, ft = window.__fluidoTel; PERF.reg.push({ t: Math.round((now - PERF.tA) / 1000), fps: n / sec, worst: PERF.worst, frame: frameMs, logica: PERF.step / n, grafica: PERF.frame / n,
        calls: I.calls || 0, tris: I.tris || 0, progs: I.progs || 0, px: I.px || '', tetto: r0.tetto || 0, scala: r0.scala, ft: ft ? ft.gradino : null, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
        mezzo: !!st.player.vehicle, fuori: st.npcs.filter(k => !k.dead && !k.inside).length, trem: perfTrem(), pulsa: perfPulsa() });
      PERF.sp.length = 0; PERF.vv.length = 0;
      if (PERF.reg.length > 600) PERF.reg.shift(); }
    PERF.t0 = now; PERF.frames = PERF.step = PERF.frame = PERF.worst = 0;
  }
  // [prestazioni] LA MISURA DAL TELEFONO (v7/squadra/prestazioni/MISURA_TELEFONO.md): il riquadro si accende anche dal menu (il pulsante col
  // contachilometri, accanto all'audio: conSys('misura')), senza ?perf e senza ricompilare. Sotto il riquadro due pulsanti: «Manda la misura»
  // (nell'APK il foglio di condivisione di Android e gli appunti: PVApp.condividi; nel browser gli appunti, o il testo da copiare a mano) e «Chiudi»
  // il tremolio: lo scarto quadratico medio dei punti dello schermo dalla loro media (px CSS); la velocità che pulsa: scarto / media (in %)
  function perfTrem() { const S = PERF.sp, n = S.length / 2; if (n < 4) return null; let mx = 0, my = 0; for (let i = 0; i < S.length; i += 2) { mx += S[i]; my += S[i + 1]; } mx /= n; my /= n;
    let v = 0; for (let i = 0; i < S.length; i += 2) v += (S[i] - mx) ** 2 + (S[i + 1] - my) ** 2; return Math.sqrt(v / n); }
  function perfPulsa() { const V = PERF.vv, n = V.length; if (n < 4) return null; let m = 0; for (const x of V) m += x; m /= n; let v = 0; for (const x of V) v += (x - m) ** 2; return m > .3 ? 100 * Math.sqrt(v / n) / m : null; }
  function perfAccendi(on) {
    PERF.on = !!on; PERF.t0 = performance.now(); PERF.frames = PERF.step = PERF.frame = PERF.worst = 0;
    if (PERF.on) { PERF.reg = []; PERF.tA = performance.now(); }
    if (PERF.el) PERF.el.hidden = !PERF.on;
    if (PERF.on && !PERF.bar) { const b = document.createElement('div'); b.id = 'perf-bar'; b.style.cssText = 'position:absolute;left:8px;bottom:8px;z-index:61;display:flex;gap:6px;pointer-events:auto';
      const bt = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.style.cssText = 'font:12px/1 monospace;padding:7px 10px;color:#e8e0d0;background:rgba(8,8,14,.86);border:1px solid #666;border-radius:4px'; x.addEventListener('click', e => { e.stopPropagation(); f(); }); x.addEventListener('pointerdown', e => e.stopPropagation()); x.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); b.appendChild(x); };
      bt('Manda la misura', perfManda); bt('Chiudi', () => perfAccendi(false)); app.appendChild(b); PERF.bar = b; }
    if (PERF.bar) PERF.bar.hidden = !PERF.on;
    return PERF.on;
  }
  function perfRiassunto() {
    const R0 = PERF.reg.slice(5), L = R0.length ? R0 : PERF.reg, med = (a, k) => { const v = a.map(r => r[k]).filter(x => typeof x === 'number').sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : 0; };
    const q = (a, k, p) => { const v = a.map(r => r[k]).filter(x => typeof x === 'number').sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : 0; };
    const f0 = x => (+x || 0).toFixed(0), f1 = x => (+x || 0).toFixed(1), gn = gpuName(), P = window.PV_PROFILO || {}, Rr = window.__ritmo || {}, ft = window.__fluidoTel || {}, S = window.Salva && window.Salva.stats;
    const lento = L.filter(r => r.fps < 25).length, a30 = L.filter(r => r.fps >= 28).length;
    let t = 'PORTO VECCHIO · MISURA DELLE PRESTAZIONI\n' + new Date().toISOString() + '\n' +
      `telefono: ${navigator.userAgent}\nschermo ${screen.width}x${screen.height} css, dpr ${devicePixelRatio}, finestra ${innerWidth}x${innerHeight}\nscheda: ${gn || '?'} · profilo ${P.profilo || '?'} (${P.motivo || ''})\n` +
      `durata ${L.length} s (i primi 5 s esclusi)\n` +
      `fps: mediana ${f0(med(L, 'fps'))} · 10% peggiore ${f0(q(L, 'fps', .1))} · migliore ${f0(q(L, 'fps', .95))} · secondi sotto 25 fps ${lento}/${L.length} · a 28-30 ${a30}/${L.length}\n` +
      `fotogramma peggiore: mediana ${f0(med(L, 'worst'))} ms · massimo ${f0(q(L, 'worst', 1))} ms\n` +
      `ms a fotogramma: totale ${f0(med(L, 'frame'))} · logica ${f1(med(L, 'logica'))} · grafica (processore) ${f1(med(L, 'grafica'))}\n` +
      `disegni ${f0(med(L, 'calls'))} (max ${f0(q(L, 'calls', 1))}) · triangoli ${f0(med(L, 'tris') / 1000)}k · shader ${f0(med(L, 'progs'))} · scena ${(L[L.length - 1] || {}).px || ''}\n` +
      `regolatori: tetto ${Rr.tetto || 'no'} · scala ${Rr.scala} · gradino del telefono ${ft.gradino} · ${R.hdStato ? R.hdStato() : ''}\n` +
      `memoria JS: ${f0(med(L, 'heap'))} MB (max ${f0(q(L, 'heap', 1))}) · salvataggi ${S ? S.salvati + ', passi tenuti ' + S.tenuti : '-'}\n` +
      `tasselli: ${window.__tasselli ? (window.__tasselli.on ? 'sì' : 'no (' + window.__tasselli.motivo + ')') : '-'}\n` +
      `il personaggio sullo schermo: tremolio ${f1(med(L.filter(r => r.trem !== null), 'trem'))} px · la velocità che pulsa camminando ${f0(med(L.filter(r => r.pulsa !== null), 'pulsa'))}%\n` +
      '— secondo per secondo: t, fps, peggiore ms, logica ms, grafica ms, disegni, tremolio px, pulsa %, sul mezzo —\n' +
      PERF.reg.map(r => [r.t, f0(r.fps), f0(r.worst), f1(r.logica), f1(r.grafica), r.calls, r.trem === null ? '-' : f1(r.trem), r.pulsa === null ? '-' : f0(r.pulsa), r.mezzo ? 'M' : ''].join(' ')).join('\n');
    return t;
  }
  function perfManda() {
    const t = perfRiassunto(), PA = window.PVApp || (window.parent && window.parent !== window && (() => { try { return window.parent.PVApp; } catch (e) { return null; } })());
    if (PA && PA.condividi) { try { PA.condividi(t); return; } catch (e) { } }
    const fatto = () => toast('Misura copiata: incollala in un messaggio.'), aMano = () => { let ta = $('perf-testo'); if (!ta) { ta = document.createElement('textarea'); ta.id = 'perf-testo'; ta.style.cssText = 'position:absolute;inset:10% 6%;z-index:62;font:10px/1.3 monospace;background:#111;color:#eee;pointer-events:auto'; ta.addEventListener('blur', () => ta.remove()); app.appendChild(ta); } ta.value = t; ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } if (ok) fatto(); else toast('Seleziona il testo e copialo'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(fatto, aMano); else aMano(); } catch (e) { aMano(); }
  }

  // ---------- Avvio ----------
  buildMinimap(); introScreen(); showHud(false);
  // i moduli degli edifici (Kenney Building Kit) arrivano prima della scena: la città nasce già montata
  carico('Carico il porto…', .05);
  // [ospite] dentro un altro sito (artismidesignstudio.com) il caricamento lo mostra la pagina che ospita il gioco:
  // le si dice a che punto siamo e quando il menu è pronto, così i caricamenti diventano uno solo
  const host = (p, ready) => { if (!ready) carico(null, p); try { if (window.parent !== window) window.parent.postMessage({ pv: ready ? 'pronto' : 'carico', p }, '*'); } catch (e) { } };
  const KITS = window.PV_KITS || ['bkit', 'rurban', 'food', 'arcade', 'train', 'grave', 'urban', 'natura', 'urbano', 'casa', 'stazione', 'garage', 'tortura'];
  if (window.__pvFetchModel) { const f0 = window.__pvFetchModel; let kd = 0; window.__pvFetchModel = url => { const r = f0(url); if (/kit_/.test(url)) r.then(() => host(.05 + .2 * ++kd / KITS.length), () => { }); return r; }; }
  // [apk_finale] l'avanzamento vero, pesato sui tempi del telefono: i kit fino a .25, la città (R.init) .6, i programmi .65-.8, i primi
  // fotogrammi .8-.99 (prima i kit andavano fino a .85 e poi il contatore restava fermo per quasi tutta l'attesa)
  host(.05);
  const kitWait = window.Kit ? Promise.race([Kit.load('assets/mk/', KITS), new Promise(r => setTimeout(() => r(false), 45000))]).catch(e => { console.warn('Kit:', e); return false; }) : Promise.resolve(false);
  // [avvio] e la pagina letta fino in fondo: con i kit già scaricati (avvio.js) Kit.load finisce subito, e boot() partiva prima che
  // i moduli dopo main.js (personaggi, menu_ui, protagonista_ui…) fossero caricati. Prima ci pensava l'attesa della rete
  const domWait = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : null;
  Promise.all([kitWait, window.Editor ? Editor.load().catch(e => console.warn('[editor]', e)) : null, domWait, window.Tasselli ? Tasselli.pronto : null]).then(() => window.PV_ATTESA && PV_ATTESA.libero()).then(boot);   // [editor] i ritocchi arrivano prima della scena; [ospite] la scena si prepara a pagina ferma
  function boot() {
  let glOk = true;
  if (R.scorcio && R.scorcio.on) try { const c = R.scoCentro(); if (c) { st.player.x = c.px; st.player.y = c.pz; } } catch (e) { console.warn('[scorcio]', e); }   // [scorcio] si parte nello scorcio
  try { if (window.Tasselli && Tasselli.anticipa && Tasselli.attivo()) Tasselli.anticipa(st.player.x, st.player.y); } catch (e) { console.warn('[tasselli] anticipa', e); }   // [ottimizza-car] l'anello vicino si scarica e si apre mentre si fa R.init
  try { R.init(cv, st); } catch (err) { glOk = false; console.error(err); }
  if (!glOk) {
    $('screen').innerHTML = `<div class="in"><div class="logo" style="font-size:clamp(34px,6vw,64px)">Porto Vecchio</div><div class="story"><p>Il gioco usa la grafica 3D del browser (WebGL) e qui non è riuscito ad avviarla.</p><p>Prova ad aprire la pagina in Chrome, Edge o Firefox aggiornati, con l'accelerazione hardware attiva nelle impostazioni del browser.</p></div></div>`;
    host(1, true);   // [ospite] che si legga l'avviso
    return;
  }
  host(.6);   // [apk_finale] la città è fatta
  if (!OR) setTimeout(() => { try { softwareCheck(); } catch (e) { } }, 4000);   // [orienta] l'avviso si dà entrando (dietro il caricamento scadeva prima)   // [prestazioni] avvisa se si disegna senza scheda video
  if (window.Editor) Editor.attach({ get st() { return st; }, ui, G, R, cv, app, toast });   // [editor] F2
  function size() { const w = app.clientWidth || innerWidth, h = app.clientHeight || innerHeight; R.resize(w, h, Math.min(2, devicePixelRatio || 1)); }
  new ResizeObserver(size).observe(app); size();
  // [fluido] i programmi della scheda video si preparano adesso, durante il caricamento, non a scatti mentre si gioca
  try { if (R.preparaArrivo) R.preparaArrivo(); } catch (e) { console.warn('[arrivo]', e); }   // [arrivo] prima il blocco del terreno sotto la camera e il verde: i loro programmi entrano nella compilazione
  if (window.PesoPronti && PesoPronti.ON) PesoPronti.compila(R); else   /* [peso] più la casa tagliata e le due varianti del pavimento */
  try { const M0 = R.__models; if (M0 && M0.renderer && M0.scene && R.getCamera) M0.renderer.compile(M0.scene, R.getCamera()); } catch (e) { console.warn('[compile]', e); }
  host(.65); (window.__tl = window.__tl || {}).compilato = Math.round(performance.now());   // [anelli] la linea del tempo del caricamento (sonde)
  let last = performance.now(), hudT = 0, perfT = 0, perfN = 0, perfDone = false, resAvg = .016, resT = 0;
  const loop = typeof Misura !== 'undefined' ? Misura.timed(loop0, 'main:ciclo') : loop0;   // [misura]
  // [fluido3] sul telefono: risoluzione fissa (niente cali) e, se i 60 fotogrammi non reggono, 30 regolari. Un 30 costante
  // sembra più fluido di un 45 che oscilla (era il tremolio), e la risoluzione dinamica che scendeva era la «perdita di risoluzione»
  const FC = { on: false, t: 0, n: 0 };
  // [ritmo] ora un regolatore solo (peso_ritmo.js): la scala della scena a gradini con isteresi, e il tetto a 30 (o a 60 sugli schermi
  // veloci) quando la scheda non regge, per tutti; quelli qui sotto restano per ?noritmo
  const RIT = typeof PesoRitmo !== 'undefined' && PesoRitmo.ON;
  const PACE = { avg: 1 / 60, debt: 0, off: 0 };   // [fluido]
  // [fluido] lo sguardo avanti della camera: la direzione (nel mondo) che la levetta chiede in questo fotogramma, la stessa data al
  // motore; render.js la sposta verso quel lato dello schermo subito (pochi centesimi di secondo), non dietro alla velocità
  const LEAD = { x: 0, y: 0, m: 0 };
  function leadOf(inp) {
    if (!inp || inp.mag === undefined || !(inp.x || inp.y) || st.player.vehicle || ui.intro) return null;
    const l = Math.hypot(inp.x, inp.y); LEAD.x = inp.x / l; LEAD.y = inp.y / l; LEAD.m = .4 + .6 * Math.min(1, inp.mag); return LEAD;
  }
  // [avvio] [diretto] si entra in partita quando il gioco risponde davvero: disegnati i primi fotogrammi (che caricano tutto sulla
  // scheda video e la aspettano: in SwiftShader 10-45 s ciascuno) e visto almeno un fotogramma sotto i 100 ms. Prima «Gioca» si
  // accendeva appena i programmi erano pronti, e per un minuto restava acceso su una pagina ferma. Se i 100 ms non arrivano mai (scheda
  // lentissima) dopo 12 fotogrammi sotto il secondo si parte lo stesso, e comunque dopo 90 s di fotogrammi.
  const VIVO = { on: true, n: 0, t0: 0 };
  function vivoTick(raw) {
    if (!VIVO.t0) VIVO.t0 = performance.now(); VIVO.n++;
    host(.8 + .19 * Math.min(1, Math.max(VIVO.n / 12, (performance.now() - VIVO.t0) / 90000)));   // [apk_finale] i primi fotogrammi
    if (OR) Orienta.fase('disegno', Math.min(.95, VIVO.n / 3 * .7 + (1 - Math.exp(-(performance.now() - VIVO.t0) / 30000)) * .3));   // [orienta] la fase si muove anche quando i fotogrammi sono lenti
    if (!(VIVO.n >= 3 && raw < .1) && !(VIVO.n >= 12 && raw < 1) && performance.now() - VIVO.t0 < 90000) return;
    // [ottimizza-car] «Gioca» dopo la città vicina: i tasselli dell'impronta in scena (si montano dietro lo schermo di carico, col tetto largo
    // dell'anello vicino), al più 15 s in più (era 45: l'apertura non deve allungarsi). ?nofixvicino come prima
    if (window.Tasselli && Tasselli.attivo && Tasselli.attivo() && !/[?&]nofixvicino\b/.test(location.search)) { const T = Tasselli.stato();
      if (T.vicinoT === null && performance.now() - VIVO.t0 < 15000) { if (!VIVO.citta) { VIVO.citta = true; carico('Monto la città…', .97); } if (OR) Orienta.fase('quartiere', (performance.now() - VIVO.t0) / 15000); return; } }
    VIVO.on = false; (window.__tl = window.__tl || {}).vivo = Math.round(performance.now()); window.__tl.vivoN = VIVO.n;
    // [orienta] pronto: «Premi per entrare» (il tasto, il tocco o il pulsante del controller sblocca anche l'audio). Con un browser
    // pilotato (navigator.webdriver: le prove degli altri blocchi aspettano __tl.gioco) si entra da soli, se non c'è ?premi
    if (OR && !(navigator.webdriver && !/[?&]premi\b/.test(location.search))) {
      ui.pronto = true; window.__tl.pronto = Math.round(performance.now());
      Orienta.pronto(() => { start(); window.__tl.gioco = Math.round(performance.now()); });
      requestAnimationFrame(() => requestAnimationFrame(() => host(1, true))); return; }
    start(); (window.__tl = window.__tl || {}).gioco = Math.round(performance.now());   // [diretto] si gioca
    requestAnimationFrame(() => requestAnimationFrame(() => host(1, true)));   // [ospite] il gioco è disegnato e risponde: si può mostrare
  }
  function loop0(now) {
    if (window.PV_ATTESA && PV_ATTESA.on()) { last = now; requestAnimationFrame(loop); return; }   // [ospite] nascosto, mentre il sito scorre: niente fotogrammi
    if (window.Writing && Writing._ && Writing._.TAV.pad) { last = now; try { conLabels(); } catch (e) { if (typeof Errori !== 'undefined') Errori.nota('main.conLabels', e); } requestAnimationFrame(loop); return; }   // [tavoletta] col pannello aperto (copre tutto) la città non si disegna: il tratto resta fluido anche sul telefono
    if (RIT ? PesoRitmo.salta(now) : FC.on && now - last < 30) { requestAnimationFrame(loop); return; }   // [ritmo] il tetto: questo giro non si disegna
    const tL0 = performance.now();
    const raw = Math.max(0, (now - last) / 1000); last = now;
    if (VIVO.on) vivoTick(raw);
    if (RIT) PesoRitmo.misura(now, raw, !VIVO.on && !ui.intro && ui.time > 6 && !document.hidden && !(window.Studio && Studio.hidesGame()));   // [ritmo]
    // [fluido] passo regolare: i fotogrammi quasi uguali (16,4 / 17,1 ms: il ritmo dello schermo letto dal browser) usano la media,
    // così il movimento non trema; quello che avanza o manca si restituisce a poco a poco (il tempo di gioco non deriva).
    // I salti veri (un fotogramma lungo) passano com'erano, al massimo 50 ms
    // [cadenza] la media impara solo dai fotogrammi «in ritmo»: prima uno scatto da 50 ms la tirava su e per ~20 fotogrammi il gioco
    // avanzava di 20 ms ogni 16,7 (fino a +2,2 ms, poi il debito lo riportava indietro: il personaggio accelerava e frenava dopo ogni scatto).
    // Se il ritmo cambia davvero (il tetto a 30) dopo 4 fotogrammi fuori la media salta al ritmo nuovo (prima ci arrivava a strattoni, fino a 4,7 ms)
    if (raw > 0 && raw < .25) { if (Math.abs(raw - PACE.avg) < PACE.avg * .2) { PACE.avg += (raw - PACE.avg) * .08; PACE.off = 0; } else if (++PACE.off >= 4) { PACE.avg = raw; PACE.off = 0; } } const near = Math.abs(raw - PACE.avg) < PACE.avg * .2;
    let dtv = near ? PACE.avg : raw; PACE.debt += raw - dtv; const pay = PACE.debt * .1; dtv += pay; PACE.debt -= pay; if (!near) PACE.debt = 0;
    const dt = Math.min(.05, Math.max(0, dtv)); ui.time += dt;
    let dtG = dt;   // [cinema] il tempo di gioco davvero passato in questo fotogramma (con i passi: fino a 0,15 s); la grafica anima con lui
    if (!RIT && touchMode && !FC.on && !ui.intro && ui.time > 8 && raw < .25) { FC.t += raw; FC.n++; if (FC.t > 3) { if (FC.t / FC.n > 1 / 52) FC.on = true; FC.t = 0; FC.n = 0; } }
    if (window.Studio && Studio.hidesGame()) { requestAnimationFrame(loop); return; }   // [studio] nell'hangar il mondo dorme
    if (!perfDone && ui.time > 10) { perfT += raw; perfN++; if (perfN >= 180) { if (perfT / perfN > 1 / 22 && (RIT ? PesoRitmo.inFondo() : touchMode || R.res <= .72)) { if (R.__hd && R.__hd.HD.regola) { const giu = R.lowQuality(); perfDone = !giu; perfT = 0; perfN = 0; if (giu) toast('Grafica alleggerita (ombre più rade): la risoluzione resta piena. «Qualità piena» in basso a destra per tornare.'); } else { perfDone = true; R.lowQuality(); toast('Grafica ridotta: questo computer fatica. Per la qualità piena aggiungi ?alta all\'indirizzo.'); } } else { perfT = 0; perfN = 0; } } }   /* [hd] con «regola» la grafica ridotta è a gradini (render.js lowQuality: mai la risoluzione né le ombre spente), uno ogni 3 s di fatica, fino al terzo */   /* [colore1] prima scattava dopo 2 s (i primi secondi sono sempre lenti: shader, blocchi) e lasciava tutto a quadrettoni; ora prima la risoluzione dinamica, e solo se al 70% non regge */
    // [fluido] risoluzione dinamica: media mobile del fotogramma; sopra i 22 ms si scende di un gradino, sotto i 14 ms per 4 s si risale (al massimo un cambio ogni 1,5 s)
    if (!RIT && R.setRes && !touchMode && !ui.intro && raw < .25) { resAvg += (raw - resAvg) * .05; resT += raw;
      // [fluido2] tre gradini soli (100, 85, 72%) e con calma: ogni cambio rifà tutte le immagini intermedie della grafica
      // (uno scatto, e sul telefono memoria che si rimescola). Prima poteva cambiare ogni 1,5 s, proprio quando acceleri o zoomi
      const RL = [1, .85, .72], ri = RL.reduce((b, v, i) => Math.abs(v - R.res) < Math.abs(RL[b] - R.res) ? i : b, 0);
      if (resT > 3 && resAvg > .024 && ri < 2) { R.setRes(RL[ri + 1]); resT = 0; resAvg = .018; }
      else if (resT > 12 && resAvg < .013 && ri > 0) { R.setRes(RL[ri - 1]); resT = 0; } }
    padPoll(dt);   // [fluido] il controller si legge prima di tutto: il comando di questo fotogramma muove già questo fotogramma
    conTick(dt);   // [console]
    let inpF = null;
    const slow = ui.menu && ui.menuSlow && !(OR && ui.pausa);   // [menu] in strada col menu aperto il mondo rallenta, non si ferma; nel covo si ferma   // [orienta] aperto dalla pausa, resta fermo
    const edOn = window.Editor && Editor.active(), ed = edOn ? Editor.view(dt) : null;   // [editor] il mondo si ferma, la camera va dove dice l'editor
    const paused = ui.dialog || ui.book || (ui.menu && !slow) || ui.over || edOn || (OR && (ui.pausa || (ui.intro && ui.pronto)));   // [azioni]   // [orienta] la pausa vera; e il mondo aspetta «Premi per entrare»
    if (slow && !paused && !edOn) G.step(st, dt * .25, { x: 0, y: 0 });
    else if (!paused) {
      const inp = ui.intro ? { x: 0, y: 0, freeze: true } : input(); inpF = inp;   // [fluido] lo stesso comando va al motore e alla camera, nello stesso fotogramma
      if (!ui.intro && (mouse.down || touchFire || mouse.pressed || PAD.fire || CON.fire)) G.fire(st, CON.fire && !mouse.down ? aimAngle() : inp.aim !== undefined ? inp.aim : aimAngle(), ui.aimPoint, mouse.pressed);   // [console] B: si spara dove mira da solo
      mouse.pressed = false;
      tickClick(); sprayTick(dt);
      viewRadius(dt);   // [fluido]
      // [cinema] IL TEMPO PIENO: un fotogramma lungo (il telefono a 8-12 fps) si divide in passi da 50 ms (Cinema.passi), così il mondo
      // va col tempo vero invece che al 40%; il comando è lo stesso per tutti i passi, il colpo parte solo nel primo (G.fire, sopra)
      const PS = CIN ? Cinema.passi(dtv) : { n: 1, dt };
      const tS = performance.now(); for (let k = 0; k < PS.n; k++) STEP(st, PS.dt, inp); const tE = performance.now() - tS; PERF.step += tE; if (CIN) Cinema.costo(tE / PS.n); dtG = PS.n * PS.dt;
    }
    if (st.over && !ui.over) endScreen();
    ui.flash = Math.max(0, ui.flash - dt * 1.2);
    ui.fade = ui.fadeUntil && ui.time < ui.fadeUntil ? Math.min(1, (ui.fadeUntil - ui.time) * 1.5) : 0;
    ui.desat = st.slowmo > 0;
    if (R.hits && R.hits.length) { R.hits.forEach(h => G.propHit(st, h.v, h.m)); R.hits.length = 0; }
    const tF = performance.now(); PERF.frames++; PERF.worst = Math.max(PERF.worst, raw * 1000);
    if ((touchMode || CON.on) && ui.rotUser) { ui.rotUser = false; if (!st.player.vehicle && !(stick.x || stick.y) && R.cam.yaw !== undefined) ui.faceIdle = Math.atan2(-Math.cos(R.cam.yaw), -Math.sin(R.cam.yaw)); }   // [camera4] da fermo, la visuale girata a mano gira anche il personaggio
    if (CIN) Cinema.tick(st, Math.min(.25, raw), G);   // [cinema] la tensione: dallo stato del gioco, col tempo vero
    FRAME(st, CIN ? Math.min(.1, dtG) : dt, { studio: !!window.PV_STUDIO, focus: ed ? ed.focus : (window.Progetto && Progetto.focus && Progetto.focus()) || (ui.intro ? st.player : null),   /* [progetto] la vista progettuale porta la camera dove guardi il progetto (senza ?progetto: null) */   /* [diretto] mentre carica la camera sta già sul personaggio */ mark: edOn ? null : ui.mark, aimPoint: ui.aimPoint, dialogNpc: ui.dialog && ui.dialog.npc, intro: ui.intro, letterbox: ui.letterbox || !!ui.dialog, flash: ui.flash, fade: ui.fade, desat: ui.desat, time: ui.time, reale: raw,   /* [camera4] il tempo vero del fotogramma: la camera va con lui */ zoom: ui.zoom, stick: (touchMode || CON.on) && Math.hypot(stick.x, stick.y) > .15 ? stick : null, lead: leadOf(inpF), pan: (() => { const d = ui.pan; ui.pan = null; return d; })(), tilt: ui.tilt || 0, camMano: camDrag !== null || !!(tg && tg.drag) || pin.size >= 2 || PAD.rot !== 0 || PAD.pan !== 0 || !!(vstick.x || vstick.y) || !!ui.camStickOn || !!(!FRECCE_PASSI && (keys.arrowleft || keys.arrowright || keys.arrowup || keys.arrowdown)) || !!keys['.'] || !!keys[','] || !!mouse.aim,   /* [visuale5] il giocatore sta toccando la camera: niente ricentro */   /* [camera7] anche il destro tenuto */ rot: ed ? ed.rot : (keys['.'] ? 1 : 0) - (keys[','] ? 1 : 0) + (ui.dialog || ui.book || ui.menu ? 0 : CON.rot), drag: (() => { const d = ui.drag || 0; ui.drag = 0; return d; })(), top: !!ui.top, mira: mira6(), puntatore: !CAM6 && !!(mouse.active && !touchMode && !PAD.on && !CON.on),   /* [camera6] coi tasti relativi alla camera il puntatore non fa più girare in tondo: la visuale può ricentrarsi */   /* [camera2] si gioca col puntatore (W va verso di lui): la visuale non gira da sola */ edge: !CAM7 && mouse.active && !ui.dialog && !ui.book && !ui.intro && !edOn ? (mouse.nx < .025 ? -1 : mouse.nx > .975 ? 1 : 0) : 0,   /* [camera7] niente bordo che gira */ muove: !!(inpF && (inpF.x || inpF.y)), tenuto8: C8 && B8.a !== null ? B8.t : undefined });   /* [controlli8] da quanto si tiene la via (il ricentro aspetta) */
    PERF.frame += performance.now() - tF;
    // [prestazioni] il primo passo di PASSO_FISSO.md, la misura: con il riquadro acceso, il personaggio sullo schermo (quanto trema attorno
    // alla sua media, in pixel CSS) e la sua velocità fotogramma per fotogramma camminando (quanto pulsa: scarto / media)
    if (PERF.on) { const p = st.player, q = R.project ? R.project(p.x, 1, p.y) : null, W = app.clientWidth || innerWidth, H = app.clientHeight || innerHeight;
      if (q && !q.behind) PERF.sp.push(q.x * W, q.y * H);
      if (PERF.pp && raw > 0) { const d = Math.hypot(p.x - PERF.pp[0], p.y - PERF.pp[1]); if (d > .02 && d < 3) PERF.vv.push(d / raw); } PERF.pp = [p.x, p.y]; }
    if (C8) { B8dt = dt; const u7 = R.__cam7 && R.__cam7.attivo ? R.__cam7.ultimo : null; if (u7 && u7 !== B8r) { B8r = u7; Camera7.comandi8.dopo(B8, u7); } }   // [controlli8] il giro del ricentro non gira la direzione tenuta
    sounds();
    drawBubbles(); crosshair(); perfTick(now); if (typeof Misura !== 'undefined') Misura.frame();
    if (OR) eTick();   // [orienta] E tenuto: l'anello del crimine
    hudT -= dt; if (hudT <= 0) { hudT = .1; hud(); drawMinimap(); touchButtons(); conLabels(); }
    if (RIT) PesoRitmo.lavoro(performance.now() - tL0);   // [ritmo] il lavoro del processore in questo fotogramma
    requestAnimationFrame(loop);
  }
  // [carico] i programmi della scheda video si preparano insieme (vedi render.js, KHR_parallel_shader_compile): finché non
  // sono pronti il gioco non disegna (il primo fotogramma li aspetterebbe fermo), il pulsante dice a che punto siamo e la
  // pagina resta viva. Oltre i 60 s si parte comunque
  const shT0 = performance.now();
  (function shWait() {
    let f = 1; try { f = R.shadersPronti ? R.shadersPronti() : 1; } catch (e) { }
    if (f < 1 && performance.now() - shT0 < 60000) { carico('Preparo la grafica… ' + Math.round(f * 100) + '%'); host(.65 + .15 * f); setTimeout(shWait, 100); return; }
    carico('Quasi pronto…', .95);   // [avvio] si entra in vivoTick, quando i fotogrammi corrono
    (window.__tl = window.__tl || {}).shader = Math.round(performance.now());
    last = performance.now(); requestAnimationFrame(loop);
  })();
  window.__pv = { perf: on => perfAccendi(on === undefined ? !PERF.on : on), perfRiassunto: () => perfRiassunto(), get perfOn() { return PERF.on; },   /* [prestazioni] la misura dal telefono */ get st() { return st; }, ui, G, R, input: () => input(), keys, mouse, click, pickAt: (x, y) => pickAt(x, y), toast, bmx: doBmx, act: doAct, sprayColor, sprayMode, SPRAY_COLS, touchMode, book: f => toggleBook(f), restart: () => restart(), get console() { return CON.on; }, sys: k => conSys(k), get audio() { return A.on; }, get musica() { return !!A.musicaOn; }, get look() { return R.direzione ? R.direzione() : '0'; },
    closeRing: () => closeRing(), talkClassic: id => { const n = G.byId(st, id); if (n) openTalk(n); }, goTo: (x, y) => { click.t = { kind: 'move', x, y, path: goalPath(x, y), run: true, best: 1e9, bestT: ui.time, fl: st.player.indoor ? st.player.indoor.b + ':' + st.player.indoor.f : '' }; ui.mark = { x, y, t: ui.time, k: 'move' }; }, ctxE: () => ctxE(), talkNear: () => talkNear(), get B8() { return B8; } };   /* [controlli8] la base dei comandi (le sonde a passi) */   // [orienta]   // [mobile] toast…touchMode: per le icone a schermo (comandi.js)   // [console] book, console: per il menu (menu_ui.js)
  }
})();
