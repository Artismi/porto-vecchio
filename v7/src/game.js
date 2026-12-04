
/* Porto Vecchio — logica di gioco (nessuna grafica).
   Mondo in metri: x verso est, y verso sud. Una casella = 2 m. */
var Game = (function () {
  'use strict';
  const W0 = typeof World !== 'undefined' ? World : require('./world.js');
  const TS = W0.TS, GW = W0.GW, GH = W0.GH, WW = GW * TS, WH = GH * TS;
  const MIN_PER_SEC = 1.2, DEBT = 500, START_T = 9 * 60, END_T = 54 * 60;   // [vivi] 1,2 minuti di gioco al secondo (erano 2,5): una giornata dura mezz'ora, a piedi 100 m sono circa un'ora e mezza, non tre   // [unione8] si comincia di mattina, col sole (prima alle 18); lo Squalo arriva sempre all'alba di giovedì
  const PLAYER_NAME = 'Nino';
  // [mondo_fix] i mezzi che non si infilano uno nell'altro (MONDO_FIX.md): la sosta che guarda chi c'è già, il traffico che vede la cassa
  // dell'altro e non solo il centro. ?nomondofix (o PV_NOMONDOFIX=1 in Node, per le sonde): com'era
  const MONDO_FIX = !((typeof location !== 'undefined' && /[?&]nomondofix\b/.test(location.search)) || (typeof process !== 'undefined' && process.env && process.env.PV_NOMONDOFIX === '1'));

  function makeRng(seed) { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b, c, d) => Math.hypot(c - a, d - b);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  // [guida2] LA GUIDA CHE SI CAPISCE: W va dritto, le frecce guidano, il clic porta l'auto lungo il percorso, i mezzi escono da soli dagli
  // incastri (spigoli tondi, retromarcia automatica), urti meno cari e barra del mezzo, sterzo che entra morbido e raggio minimo da auto vera,
  // F sceglie il mezzo che guardi e rubare chiede conferma, la BMX coi trick che contano. ?nofixguida2: com'era (in Node: NOFIXGUIDA2=1)
  // [controlli] LO SCIVOLARE: il mezzo del giocatore contro un muro o un'altra auto non si pianta più. Il contatto lascia una normale
  // (v.cont); finché dura, la velocità contro l'ostacolo si toglie (proiezione sulla tangente), quella lungo resta e, col gas, il muso gira
  // verso il lato dove sterzi (o dove già punta) e il mezzo scorre lungo lo spigolo. ?noscivola: com'era
  const SCIVOLA = !((typeof location !== 'undefined' && /[?&]noscivola\b/.test(location.search)) || (typeof process !== 'undefined' && process.env && process.env.NOSCIVOLA));
  const GUIDA2 = !((typeof location !== 'undefined' && /[?&]nofixguida2\b/.test(location.search)) || (typeof process !== 'undefined' && process.env && process.env.NOFIXGUIDA2));

  // ---------------- MAPPA ----------------
  // L'isola di Porto Vecchio. Al centro il borgo storico (spostato di OX caselle verso est),
  // a ovest il Ponente (pineta, discoteca, cinema, distributore, cantiere, faro), a est la collina
  // dei caruggi e il Lungomare con gli hotel e la spiaggia. La Via al Mare (righe 23-25) attraversa
  // tutta l'isola e prosegue sui ponti verso la terraferma: le corsie del traffico restano dove erano.
  // I dislivelli sono solo visivi (MAP.elev, MAP.ramps): per la logica i muraglioni sono caselle BLD.
  const T = W0.T;
  // ---------------- IL MONDO: l'isola generata da world.js ----------------
  const OX = 0;
  const BUILDINGS = W0.BUILDINGS;
  const grid = W0.grid.slice(), bIndex = W0.bIndex, elev = W0.elev, rampOf = new Int16Array(GW * GH).fill(-1), wallAt = new Uint8Array(GW * GH);
  const setT = (x, y, v) => { if (x >= 0 && y >= 0 && x < GW && y < GH) grid[y * GW + x] = v; };
  const RAMPS = [], ARCHES = [];
  const MAP = { OX, elev, rampOf, ramps: RAMPS, wallAt, arches: ARCHES, vh: W0.vh, VW: W0.VW, zone: W0.zone, Z: W0.Z, roads: W0.roads, lanes: W0.lanes, world: W0, grid };
  // copia della mappa intatta: alberi tagliati e muri sfondati tornano al loro posto a ogni nuova partita
  const MAP0 = { grid: grid.slice(), wallAt: wallAt.slice(), elev: elev.slice(), rampOf: rampOf.slice(), ramps: 0 };
  function restoreMap() { grid.set(MAP0.grid); wallAt.set(MAP0.wallAt); elev.set(MAP0.elev); rampOf.set(MAP0.rampOf); RAMPS.length = MAP0.ramps; }

  const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= GW || ty >= GH) ? T.WATER : grid[(ty | 0) * GW + (tx | 0)];   // [pianta] anche con le caselle frazionarie dei lotti orientati
  const walkT = (tx, ty) => { const v = tileAt(tx, ty); return v !== T.BLD && v !== T.WATER && v !== T.FOUNT && v !== T.TREE && v !== T.CLIFF; };   // [monte] CLIFF: pareti e muri a secco
  const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1], OPP8 = [1, 0, 3, 2, 7, 6, 5, 4], DIR8 = [7, 3, 5, 1, -1, 0, 6, 2, 4];   // le otto direzioni della griglia, l'opposta, e la direzione dal passo (dy + 1) * 3 + dx + 1
  // [pedonale] LE BARRIERE E LE SCALE (W0.barriere, W0.passaggi: world_cittanuova.js, opere()). Il ciglio dei muraglioni coi parapetti e le
  // ringhiere, i corrimano e le testate delle scale dei gradoni, le spallette delle scalinate, i parapetti del lungomare: segmenti sottili
  // che non si attraversano (né a piedi né coi mezzi). walkM li urta (mezzo spessore BR), taglia() dice se un passo li scavalca, la
  // griglia dei percorsi li ha come lati chiusi (BLK: un bit per direzione) e le scale sono i soli passaggi fra il piano basso e quello
  // alto (LINK: dall'attacco in basso all'uscita in cima, coi punti della scala). quotaScala: la quota sui gradini delle scale dei gradoni.
  const BAR = (W0.barriere || []).slice() /* [metro] una copia: le barriere messe dopo (barriera()) non entrano nei dati della mappa */, BR = .15, BCELL = new Map(), BLK = new Uint8Array(GW * GH), LINK = new Map(), SCELL = new Map(), SCALE = (W0.passaggi || []);
  const dSeg = (px, py, b) => { const dx = b[2] - b[0], dy = b[3] - b[1], L2 = dx * dx + dy * dy || 1e-9, t = clamp(((px - b[0]) * dx + (py - b[1]) * dy) / L2, 0, 1); return Math.hypot(b[0] + dx * t - px, b[1] + dy * t - py); };
  const incrocia = (x0, y0, x1, y1, b) => { const rx = x1 - x0, ry = y1 - y0, sx = b[2] - b[0], sy = b[3] - b[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) return false; const qx = b[0] - x0, qy = b[1] - y0, t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
  const vicinoSeg = (x0, y0, x1, y1, b, m) => incrocia(x0, y0, x1, y1, b) || dSeg(b[0], b[1], [x0, y0, x1, y1]) < m || dSeg(b[2], b[3], [x0, y0, x1, y1]) < m;   // scavalca la barriera o ne sfiora una testa
  const celle = (x0, y0, x1, y1, m, f) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / .5)), vis = new Set(); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; for (const ox of [-m, 0, m]) for (const oy of [-m, 0, m]) { const tx = Math.floor((x + ox) / TS), ty = Math.floor((y + oy) / TS); if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) continue; const c = ty * GW + tx; if (!vis.has(c)) { vis.add(c); f(c); } } } };
  BAR.forEach((b, k) => celle(b[0], b[1], b[2], b[3], .8, c => { (BCELL.get(c) || BCELL.set(c, []).get(c)).push(k); }));
  function muroM(x, y, r) { const L = BCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)); if (!L) return false; r = r === undefined ? BR : r; for (let i = 0; i < L.length; i++) if (dSeg(x, y, BAR[L[i]]) < r) return true; return false; }
  function taglia(x0, y0, x1, y1) {
    if (!BAR.length) return false; const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / .5)); let prev = -1;
    for (let i = 0; i <= n; i++) { const c = Math.floor((y0 + (y1 - y0) * i / n) / TS) * GW + Math.floor((x0 + (x1 - x0) * i / n) / TS); if (c === prev) continue;
      if (prev >= 0 && SAL[prev]) { const dx = (c % GW) - (prev % GW), dy = ((c / GW) | 0) - ((prev / GW) | 0), k = DIR8[(dy + 1) * 3 + dx + 1]; if (k >= 0 && SAL[prev] & (1 << k)) return true; }   // un salto di quota
      prev = c; const L = BCELL.get(c); if (L) for (let k = 0; k < L.length; k++) if (incrocia(x0, y0, x1, y1, BAR[L[k]])) return true; }
    return false;
  }
  // i lati chiusi della griglia: il passo da centro a centro che scavalca una barriera
  BCELL.forEach((L, c) => { const cx = c % GW, cy = (c / GW) | 0, x0 = cx * TS + TS / 2, y0 = cy * TS + TS / 2;
    for (let k = 0; k < 8; k++) { const nx = cx + DX8[k], ny = cy + DY8[k]; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const x1 = nx * TS + TS / 2, y1 = ny * TS + TS / 2;
      if (L.some(b => vicinoSeg(x0, y0, x1, y1, BAR[b], .45))) { BLK[c] |= 1 << k; BLK[ny * GW + nx] |= 1 << OPP8[k]; } } });   // anche chi sfiora la testa di un muro (il corpo è largo 70 cm): i varchi stretti si passano coi passaggi delle scale
  // [metro] UNA BARRIERA MESSA DOPO: il parapetto del pozzo delle scale della metropolitana (sottosuolo.js) non si scavalca, come quelle
  // della mappa (il corpo la urta, i percorsi la girano). b = [x0, y0, x1, y1]. Solo dove la mappa ha già le sue barriere (la città
  // nuova): sull'isola di prima BAR vuoto tiene spenti i controlli dei muri sottili e dei salti di quota, e così resta
  const BAR0 = BAR.length > 0;
  function barriera(b) { if (!BAR0) return false; const k = BAR.length, nuove = []; BAR.push(b); celle(b[0], b[1], b[2], b[3], .8, c => { (BCELL.get(c) || BCELL.set(c, []).get(c)).push(k); nuove.push(c); });
    nuove.forEach(c => { const cx = c % GW, cy = (c / GW) | 0, x0 = cx * TS + TS / 2, y0 = cy * TS + TS / 2;
      for (let q = 0; q < 8; q++) { const nx = cx + DX8[q], ny = cy + DY8[q]; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; if (vicinoSeg(x0, y0, nx * TS + TS / 2, ny * TS + TS / 2, b, .45)) { BLK[c] |= 1 << q; BLK[ny * GW + nx] |= 1 << OPP8[q]; } } }); return true; }
  // i salti di quota: fra due caselle lastricate della città (piazza, marciapiede, selciato, banchina, pontile, massicciata; fuori dalle
  // carreggiate e dalle scale) più di un metro di dislivello è un ciglio (la banchina, il rilevato, il terrapieno, il muraglione): non si
  // scende saltando. Le stesse caselle restano raggiungibili dalle loro rampe, scale e vie (le porte e i posti della città tutti: test_pedonale)
  const SAL = new Uint8Array(GW * GH), SALTO = 1, PAV = new Set([T.PIAZZA, T.WALK, T.COB, T.QUAY, T.PIER, T.GRAVEL].filter(v => v !== undefined));
  if (W0.zone && W0.Z && W0.roadW && BAR.length) { const SCP = (W0.pedonali || []).filter(o => o.poly && (o.tipo === 'scala' || o.tipo === 'scalinata')), inScala = c => { const x = (c % GW) * TS + TS / 2, y = ((c / GW) | 0) * TS + TS / 2; return SCP.some(o => { let q = false; const P = o.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; }); };
    const lastra = c => W0.zone[c] === W0.Z.CITTA && W0.roadW[c] === 0 && PAV.has(grid[c]);
    for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) { const c = cy * GW + cx; if (!lastra(c)) continue;
      for (let k = 0; k < 8; k++) { const nx = cx + DX8[k], ny = cy + DY8[k]; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const n = ny * GW + nx; if (!lastra(n) || Math.abs(elev[c] - elev[n]) <= SALTO * (k >= 4 ? 1.414 : 1)) continue;
        if (BCELL.has(c) || BCELL.has(n) || inScala(c) || inScala(n)) continue;   // dove c'è il pezzo (il muraglione, la scala) decide la sua barriera
        SAL[c] |= 1 << k; BLK[c] |= 1 << k; } } }
  // le scale: un passaggio dalla casella dell'attacco a quella dell'uscita (e ritorno), lungo i punti della scala
  // i capi del passaggio: la casella il cui centro si raggiunge dritto dall'attacco in basso (o dall'uscita in cima) senza scavalcare niente
  const libera = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0) || 1, ox = -(y1 - y0) / L * .35, oy = (x1 - x0) / L * .35, n = Math.ceil(L / .25); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; for (const sg of [-1, 0, 1]) if (!walkT(Math.floor((x + ox * sg) / TS), Math.floor((y + oy * sg) / TS))) return false; } return true; };
  const capo = (A, B) => { const ux = B[0] - A[0], uy = B[1] - A[1], l = Math.hypot(ux, uy) || 1, bx = Math.floor(B[0] / TS), by = Math.floor(B[1] / TS); let best = null, bd = 1e9;
    for (let ty = by - 2; ty <= by + 2; ty++) for (let tx = bx - 2; tx <= bx + 2; tx++) { const cx = tx * TS + TS / 2, cy = ty * TS + TS / 2, d = Math.hypot(cx - B[0], cy - B[1]), av = ((cx - B[0]) * ux + (cy - B[1]) * uy) / l;
      if (d > 3.2 || av < -.7 || tx < 0 || ty < 0 || tx >= GW || ty >= GH || !walkT(tx, ty) || taglia(B[0], B[1], cx, cy) || muroM(cx, cy, .3) || !libera(B[0], B[1], cx, cy)) continue;
      const sc = d - av * .5; if (sc < bd) { bd = sc; best = [cx, cy]; } }
    return best; };
  SCALE.forEach((s, id) => { const P0 = s.pts, n = P0.length, a = capo(P0[1], P0[0]), b = capo(P0[n - 2], P0[n - 1]); if (!a || !b) return;
    const P = [a].concat(P0, [b]), ca = Math.floor(a[1] / TS) * GW + Math.floor(a[0] / TS), cb = Math.floor(b[1] / TS) * GW + Math.floor(b[0] / TS); if (ca === cb) return;
    let L = 0; for (let k = 1; k < P.length; k++) L += dist(P[k - 1][0], P[k - 1][1], P[k][0], P[k][1]);
    const pts = P.slice(1, -1).map(q => ({ x: q[0], y: q[1] })), add = (c, to, q) => { (LINK.get(c) || LINK.set(c, []).get(c)).push({ to, cost: L / TS + .5, pts: q, id }); };
    add(ca, cb, pts); add(cb, ca, pts.slice().reverse());
    if (s.salita) { const c = Math.cos(s.rot), sn = Math.sin(s.rot), pw = (lx, lz) => [s.x + lx * c + lz * sn, s.y - lx * sn + lz * c];
      const C = [[s.x0 - 1.6, -1.6], [s.x2 + .4, -1.6], [s.x2 + .4, s.z1 + .3], [s.x0 - 1.6, s.z1 + .3]].map(([u, v]) => pw(u, v)), xs = C.map(q => q[0]), ys = C.map(q => q[1]);
      for (let ty = Math.floor(Math.min(...ys) / TS); ty <= Math.floor(Math.max(...ys) / TS); ty++) for (let tx = Math.floor(Math.min(...xs) / TS); tx <= Math.floor(Math.max(...xs) / TS); tx++) { const k = ty * GW + tx; (SCELL.get(k) || SCELL.set(k, []).get(k)).push(s); } } });
  function suScala(x, y) {   // la scala di un gradone, col suo piede e l'arrivo in cima
    const L = SCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)); if (!L) return false;
    for (const s of L) { const c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = x - s.x, dy = y - s.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c; if (lx >= s.x0 - 1.6 && lx <= s.x2 + .4 && lz >= -1.6 && lz <= s.z1 + .3) return true; }
    return false;
  }
  function quotaScala(x, y) {
    const L = SCELL.size ? SCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)) : null; if (!L) return null;
    for (const s of L) { const c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = x - s.x, dy = y - s.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c;
      if (lx >= s.x0 - .1 && lx <= s.x2 && lz >= s.z0 - .05 && lz <= s.z1 + .1) return s.q + s.h * clamp((lx - s.x0) / ((s.x1 - s.x0) || 1), 0, 1); }
    return null;
  }
  // [suolo2] I PIANI RIALZATI DELLE OPERE NELLA QUOTA DEL SUOLO. Il committente, sulla Piazza dell'Ottagono: «se cammino verso le scale
  // sprofondo nel pavimento: il pavimento vero è sotto, sopra c'è la pedana rialzata della piazza». La quota di chi cammina (render.js
  // groundH) era il terreno (i vertici ogni 2 m) più il marciapiede e la rampa delle scale dei gradoni: le opere che pezzi_citta.js
  // disegna sopra il terreno non c'erano. Sul ciglio dei gradoni il terreno scende in un metro e mezzo dal piano della piazza alla via di
  // sotto, mentre si vede il camminamento in piano fino al muro: fino a 1,3 m di piedi dentro la pedana (strumenti/sonda_suolo.js).
  // Qui, dagli stessi numeri con cui pezzi_citta.js costruisce i pezzi (W0.pezzi: tipo, posto, quota, opzioni), le facce in su che si
  // calpestano, ognuna nel riferimento del suo pezzo (lx lungo X, lz lungo Z, girati con rot):
  //   gradone        il camminamento in cima (h + 5 cm) e la copertina sul ciglio (h + 16 cm), dal muro fino a P dietro; la scala
  //                  addossata a GRADINI VERI (la pedata alla sua alzata, non più la rampa), lo zoccolo al piede, il pianerottolo;
  //                  la cordonata a rampe brevi fra i cordoni
  //   scalinata      gradini e pianerottoli come il profilo (la quota sale a scatti)
  //   facciata_chiesa  i tre gradini del sagrato davanti al portale
  //   fontana, pozzo   il gradino attorno alla vasca, la piattaforma del pozzo (il poligono vero, non un cerchio)
  //   lavatoio       il selciato
  //   passaggio_livello  il riempimento fra le rotaie, le rampe e la strada (anche girati, se il passaggio è obliquo), le banchine
  //   molo_vecchio, darsena, scalo_alaggio  il piano delle banchine e del molo, la testata, i cigli; la rampa dello scalo e le spallette
  //   portico        il pavimento sotto le arcate
  //   binari, sottopasso, muro_garante  la massicciata e il rilevato; la strada sotto il fornice; la platea e il varco del posto di blocco
  // quotaSuolo(x, y, g): con g la quota del terreno sotto, la quota del piano più alto fra terreno e opere (le scale e le scalinate
  // comandano: la pedata è il suolo anche dove il terreno resta più alto di qualche centimetro); null fuori dalle opere. Un indice per
  // casella (SUPC), fatto una volta: a ogni chiamata solo i pezzi della casella. ?nofixsuolo2: com'era (nessuna faccia, la rampa).
  const FIX_SUOLO2 = !(typeof location !== 'undefined' && /[?&]nofixsuolo2\b/.test(location.search));
  // [camera7] A PIEDI COME LA TERZA PERSONA DI GTA (movePlayer, muovi7): di difetto si cammina (3,6 m/s), Maiusc corre (6,4); la levetta e il
  // dito: quanto sono lontani dal centro; si accelera a 20 m/s² e si frena a 30, la svolta ha un tetto di accelerazione laterale (correndo si
  // curva più largo); il corpo è un cerchio che scivola lungo i muri (le caselle piene e le barriere, scivola7); la velocità (e il passo
  // delle gambe, p.speed) è lo spostamento vero (contro il muro niente corsa sul posto); il salto parte quando premi, mezzo metro (sui
  // tetti resta il salto caricato da un tetto all'altro: i giri dei tetti sono misurati su quello).
  // ?nofixcamera7: com'era
  const FIX_CAM7 = !(typeof location !== 'undefined' && /[?&]nofixcamera7\b/.test(location.search));
  const MOV7 = { cammina: 3.6, corre: 6.4, acc: 20, frena: 30, lat: 22, r: .35, salto: .5 };
  // [controlli8] IL PASSO PRONTO (il committente: «il controllo è poco reattivo», «è difficile far scendere le scale dalla piazza»). Sopra
  // camera7: si parte a C8.K.avvio m/s subito (la prima mossa si vede nel fotogramma del tasto), si accelera a 45 m/s² e si frena a 50
  // (prima 20 e 30: 0,17 s al passo, 0,22 s per fermarsi di corsa), la svolta tiene 80 m/s² di lato (prima 22: di corsa una curva larga
  // 0,9 m), il corpo si gira a C8.K.giro rad/s (meno C8.K.giroV per m/s; prima 20 e 1,6: un dietrofront in 0,28 s). Il corpo è un cerchio
  // di 30 cm (prima 35; sui gradini resta 22) e scivola anche sugli spigoli: se un palo, la testa di una ringhiera, lo spigolo di un vicolo
  // storto o lo stipite di un varco ti ferma e a meno di C8.K.angolo m di lato c'è il passaggio, ci si sposta di lato da soli. Lo Spazio
  // premuto fino a C8.K.bufSalto s prima di atterrare salta all'atterraggio. I banchi del mercato non chiudono più la bocca dei vicoli
  // (vic_lanternini restava chiuso fra due banchi, passava solo d'angolo). ?nofixcontrolli8: com'era
  const C8 = { on: FIX_CAM7 && !(typeof location !== 'undefined' && /[?&]nofixcontrolli8\b/.test(location.search)),
    K: { acc: 45, frena: 50, lat: 80, r: .3, avvio: 1.6, giro: 26, giroV: 1.2, giroK: 30, vista: 34, angolo: .6, bufSalto: .15 } };
  const SUPC = new Map(), SUP = [];
  const inPoliReg = (lx, lz, R, n, ry) => { if (lx * lx + lz * lz > R * R) return false; const st = 2 * Math.PI / n; let a = Math.atan2(lx, lz) - ry; a = ((a % st) + st) % st; return Math.hypot(lx, lz) * Math.cos(a - st / 2) <= R * Math.cos(st / 2); };   // il poligono regolare di CylinderGeometry (raggio ai vertici R, il primo vertice su +Z, girato di ry)
  function supAdd(p, F, ext) {   // F: le facce [lx0, lx1, lz0, lz1, f(lx, lz) → quota sopra p.q, scala?]; ext: il riquadro locale [lx0, lx1, lz0, lz1]
    const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), q = p.q || 0, S = { x: p.x, y: p.y, c, s, q, F, tipo: p.tipo }, k = SUP.push(S) - 1;
    const C = [[ext[0], ext[2]], [ext[1], ext[2]], [ext[1], ext[3]], [ext[0], ext[3]]].map(([a, b]) => [p.x + a * c + b * s, p.y - a * s + b * c]), xs = C.map(v => v[0]), ys = C.map(v => v[1]);
    for (let ty = Math.max(0, Math.floor(Math.min(...ys) / TS)); ty <= Math.min(GH - 1, Math.floor(Math.max(...ys) / TS)); ty++) for (let tx = Math.max(0, Math.floor(Math.min(...xs) / TS)); tx <= Math.min(GW - 1, Math.floor(Math.max(...xs) / TS)); tx++) { const i = ty * GW + tx; (SUPC.get(i) || SUPC.set(i, []).get(i)).push(k); }
  }
  const DEF2 = (o, d) => Object.assign({}, d, o || {});
  if (FIX_SUOLO2) (W0.pezzi || []).forEach(p => { try {
    if (p.tipo === 'gradone') { const o = DEF2(p.opz, { L: 12, h: 2.4, P: 4, rampa: true, scala: false }), L = o.L, h = o.h, P = o.P, k = .12, F = [];
      F.push([0, L, -P, -.5, () => h + .05, false], [0, L, -.5, .1, () => h + .16, false]);   // il camminamento e la copertina
      // [controlli8] la scala parte dal filo della copertina (lz ,1), non da za: fra le due restava una fessura di 4 cm senza quota proprio
      // nel varco in cima (la Scala del Mercato, x 1287,90-1287,94): passandoci il corpo cadeva per un fotogramma sul terreno 2,2 m sotto
      if (o.scala || o.rampa) { const W = 1.8, za = h * k * .5, cord = !o.scala, SX = o.scala && o.scalaX ? o.scalaX : null, SC = !cord && SX;
        const a0 = cord ? .14 : .17, n = SC ? o.n : Math.ceil(h / a0), pd = SC ? o.pd : Math.min(cord ? .9 : .32, (L - 1.6) / n), yb = SC ? o.yb : 0, hs = SC ? o.hs : h, aa = hs / n;
        const xi = SC ? SX[0] : Math.max(0, L - n * pd - 1.4), xt = xi + n * pd, xe = SC ? SX[2] : Math.min(L, xt + 1.4);
        F.push([xi, xe, C8.on ? Math.min(za, .1) : za, za + W, cord ? (lx => { const t = (lx - xi) / pd, i = Math.min(n - 1, Math.floor(t)); return lx >= xt ? h : aa * i + aa * .4 + aa * .6 * (t - i); })   // la cordonata: ogni rampa sale da 0,4 a 1 alzata
          : (lx => lx >= xt ? h : yb + aa * Math.min(n, Math.floor((lx - xi) / pd + 1e-6) + 1)), true]);   // i gradini: la pedata i alla sua alzata
        if (SC) F.push([xi - .15, xi, za - .08, za + W + .08, () => yb + .06, true]);   // lo zoccolo al piede
        const D = SC && o.fondo !== undefined ? yb - (o.fondo + .15) : 0;   // [suolo] i gradini del piede (pezzi_citta.js gradiniPiede): dove il terreno scende di traverso
        if (D >= .12) { const ne = Math.ceil(D / .17), a2 = D / ne, p2 = .3; F.push([xi - ne * p2, xi - .15, za, za + W, lx => yb - Math.max(0, Math.ceil((xi - lx) / p2 - 1e-6) - 1) * a2, false]); } }
      supAdd(p, F, [-.2, L + .2, -P, h * k * .5 + 2]); }
    else if (p.tipo === 'scalinata') { const o = DEF2(p.opz, { w: 4, dislivello: 8, pianerottoli: 1, pedata: .36 }), H = o.dislivello, n = Math.max(1, Math.ceil(H / .17)), a = H / n, pd = o.pedata, nf = Math.max(1, o.pianerottoli + 1), W = o.w, T0 = [];
      let x = 0, y = 0; for (let f = 0; f < nf; f++) { const kk = Math.round(n * (f + 1) / nf) - Math.round(n * f / nf); for (let i = 0; i < kk; i++) { y += a; T0.push([x, y]); x += pd; } const lx = f < nf - 1 ? 1.6 - pd : 1.2; x += lx; }
      const X = x; supAdd(p, [[0, X, -W / 2, W / 2, lx => { let r = 0; for (const t of T0) { if (lx >= t[0] - 1e-6) r = t[1]; else break; } return r; }, true]], [0, X, -W / 2, W / 2]); }
    else if (p.tipo === 'facciata_chiesa') { const o = DEF2(p.opz, { w: 14, spessore: 1.2, gradini: 3 }), n = o.gradini; if (n > 0) { const W = o.w, z1 = o.spessore / 2 + n * .4;
      supAdd(p, [[-.6, W + .6, z1 - n * .4, z1, (lx, lz) => .17 * Math.min(n, Math.floor((z1 - lz) / .4 + 1e-6) + 1), false]], [-.6, W + .6, z1 - n * .4, z1]); } }
    else if (p.tipo === 'fontana') { const o = DEF2(p.opz, { r: 2.2, lati: 8 }), R = o.r + .5, n = Math.max(4, o.lati), ry = Math.PI / n;
      supAdd(p, [[-R, R, -R, R, (lx, lz) => inPoliReg(lx, lz, R, n, ry) ? .18 : null, false]], [-R, R, -R, R]); }
    else if (p.tipo === 'pozzo') { const o = DEF2(p.opz, { r: .8 }), R = o.r + .8;
      supAdd(p, [[-R, R, -R, R, (lx, lz) => inPoliReg(lx, lz, R, 16, 0) ? .15 : null, false]], [-R, R, -R, R]); }
    else if (p.tipo === 'lavatoio') { const o = DEF2(p.opz, { L: 6 }), L = o.L, xc = L / 2 + .6, hw = (L + 3.2) / 2, hd = (1.6 + 3.4) / 2;
      supAdd(p, [[xc - hw, xc + hw, -hd, hd, () => .08, false]], [xc - hw, xc + hw, -hd, hd]); }
    else if (p.tipo === 'passaggio_livello') {   // il riempimento fra le rotaie (44 cm), le rampe, la strada, le banchine (la massicciata e le rotaie le toglie render.js po1Strip: il binario vero è quello di writing.js)
      const o = DEF2(p.opz, { w: 8 }), HP = Math.PI / 2, ob = Math.max(.6, Math.min(Math.PI - .6, o.obliquo || HP)), sq = Math.abs(ob - HP) < .001, w = o.w, wx = sq ? w : w / Math.sin(ob), Lt = wx + 14, xc = Lt / 2, sk = sq ? 1 : 1 / Math.sin(ob);
      const c0 = Math.cos(p.rot || 0), s0 = Math.sin(p.rot || 0), Z1 = 4.7 * sk + 5, F = [];
      F.push([-w / 2, w / 2, -1.7 * sk, 1.7 * sk, () => .44, false], [-w / 2, w / 2, -Z1, Z1, (lx, lz) => { const a = Math.abs(lz); return a <= 1.7 * sk ? .44 : a <= 4.7 * sk ? .44 + (.06 - .44) * (a - 1.7 * sk) / (3 * sk) : .06; }, false]);
      for (const sx of [-1, 1]) F.push([sx * (w / 2 + .7) - .7, sx * (w / 2 + .7) + .7, -5.75 * sk - 3.95, 5.75 * sk + 3.95, (lx, lz) => Math.abs(Math.abs(lz) - 5.75 * sk) <= 3.95 ? .12 : null, false]);
      supAdd({ x: p.x + xc * c0, y: p.y - xc * s0, q: p.q, rot: (p.rot || 0) + (sq ? 0 : HP - ob), tipo: p.tipo }, F, [-w / 2 - 1.4, w / 2 + 1.4, -Z1 - 1, Z1 + 1]); }
    else if (p.tipo === 'molo_vecchio') {   // il piano del molo (a quota 0 del pezzo), il secondo braccio, la testata tonda, il ciglio sul lato del porto
      const o = DEF2(p.opz, { L1: 50, L2: 30, w: 7 }), L1 = o.L1, L2 = o.L2, w = o.w, hx = L2 > 0 ? L1 - w / 2 : L1, hz = L2 > 0 ? w / 2 + L2 : 0, rt = w / 2 + .6, F = [];
      F.push([0, L1, -w / 2, w / 2, () => 0, false], [0, L1 - (L2 > 0 ? w : 0), w / 2 - .5, w / 2, () => .15, false]);
      if (L2 > 0) F.push([L1 - w, L1, w / 2, w / 2 + L2, () => 0, false], [L1 - w, L1 - w + .5, w / 2, w / 2 + L2, () => .15, false]);
      F.push([hx - rt, hx + rt, hz - rt, hz + rt, (lx, lz) => Math.hypot(lx - hx, lz - hz) <= rt ? 0 : null, false]);
      supAdd(p, F, [-.5, L1 + rt, -w / 2, Math.max(w / 2, hz + rt)]); }
    else if (p.tipo === 'darsena') {   // le banchine di fondo e dei fianchi (a quota 0), le testate, il ciglio (15 cm)
      const o = DEF2(p.opz, { L: 40, W: 30, banchina: 6 }), L = o.L, W = o.W, B = o.banchina, Lt = L + 2 * B, xc = Lt / 2, F = [[0, Lt, -W / 2 - B, -W / 2, () => 0, false], [xc - (L + .6) / 2, xc + (L + .6) / 2, -W / 2 - .6, -W / 2, () => .15, false]];
      for (const s of [-1, 1]) { const xb = xc + s * (L / 2 + B / 2), xk = xc + s * (L / 2 + .3); F.push([xb - B / 2, xb + B / 2, -W / 2, W / 2, () => 0, false], [xb - B / 2, xb + B / 2, W / 2, W / 2 + B / 2, (lx, lz) => Math.hypot(lx - xb, lz - W / 2) <= B / 2 ? 0 : null, false], [xk - .3, xk + .3, -W / 2, W / 2, () => .15, false]); }
      supAdd(p, F, [0, Lt, -W / 2 - B, W / 2 + B / 2]); }
    else if (p.tipo === 'scalo_alaggio') {   // la rampa di cemento (in piano 3 m, poi giù verso +Z), le spallette con la copertina (15 cm)
      const o = DEF2(p.opz, { L: 12, w: 6, hq: 1.4 }), L = o.L, w = o.w, yE = -o.hq - .8;
      supAdd(p, [[0, w, -3, L, (lx, lz) => lz <= 0 ? 0 : yE * lz / L, false], [-1.25, .05, -3, L, () => .15, false], [w - .05, w + 1.25, -3, L, () => .15, false]], [-1.25, w + 1.25, -3, L]); }
    else if (p.tipo === 'binari') {   // la massicciata a trapezio (30 cm, le scarpe a 45°) e, sul rilevato, il suo piano e la copertina del muro
      const o = DEF2(p.opz, { L: 25, binari: 2, rilevato: true, hRilevato: 2.5 }), L = o.L, n = Math.max(1, o.binari), h = o.rilevato ? o.hRilevato : 0, wb = (n - 1) * 4 + 3.6, Wt = wb + 3.2, F = [];
      F.push([0, L, -wb / 2 - .3, wb / 2 + .3, (lx, lz) => h + .3 - Math.max(0, Math.abs(lz) - wb / 2), false]);
      if (o.rilevato && h > .8) F.push([0, L, -Wt / 2, Wt / 2, () => h, false], [0, L, -Wt / 2 - 1.5 * h, -Wt / 2, (lx, lz) => h * (lz + Wt / 2 + 1.5 * h) / (1.5 * h), false], [0, L, Wt / 2 - .575, Wt / 2 + .175, () => h + .25, false]);
      supAdd(p, F, [0, L, -Wt / 2 - 1.5 * h - .3, Wt / 2 + .3]); }
    else if (p.tipo === 'sottopasso') {   // la strada sotto il fornice (6 cm)
      const o = DEF2(p.opz, { L: 16, w: 5 }), w = o.w, L = Math.max(o.L, w + 6), xc = L / 2;
      supAdd(p, [[xc - (w + .6) / 2, xc + (w + .6) / 2, -7.5, 7.5, () => .06, false]], [xc - (w + .6) / 2, xc + (w + .6) / 2, -7.5, 7.5]); }
    else if (p.tipo === 'muro_garante') {   // la platea davanti al muro, la piazzola e la strada del posto di blocco (5-6 cm)
      const o = DEF2(p.opz, { L: 24, posto_blocco: true }), L = o.L, wv = o.posto_blocco ? 6 : 0, xv = L / 2, F = [[0, L, -1.7, .5, () => .05, false]];
      if (wv) F.push([xv - (wv + 7) / 2, xv + (wv + 7) / 2, -.2, 5.8, () => .05, false], [xv - wv / 2, xv + wv / 2, -4.5, 4.5, () => .06, false]);
      supAdd(p, F, [0, L, -4.5, 5.8]); }
    else if (p.tipo === 'portico') {   // il pavimento del portico (15 cm; lo stesso nel portico d'Ottocento)
      const o = DEF2(p.opz, { campate: 6, campata: 4, profondita: 4 }), L = o.campate * o.campata, P = o.profondita, a = (o.y0 || 0) + .15, s = o.salita || 0;   // [suolo] inclinato come la via (world_cittanuova.js 8b)
      supAdd(p, [[0, L, -.25 - (P + .5) / 2, -.25 + (P + .5) / 2, s || o.y0 ? (lx => Math.max(.15, a + s * Math.max(0, Math.min(1, lx / L)))) : () => .15, false]], [0, L, -.25 - (P + .5) / 2, -.25 + (P + .5) / 2]); }
  } catch (e) { if (typeof console !== 'undefined') console.warn('[suolo2]', p.tipo, e); } });
  function quotaSuolo(x, y, g) {
    const L = SUPC.size ? SUPC.get(Math.floor(y / TS) * GW + Math.floor(x / TS)) : null; if (!L) return null;
    let best = null, scala = null;
    for (let i = 0; i < L.length; i++) { const S = SUP[L[i]], dx = x - S.x, dy = y - S.y, lx = dx * S.c - dy * S.s, lz = dx * S.s + dy * S.c;
      for (const f of S.F) { if (lx < f[0] || lx > f[1] || lz < f[2] || lz > f[3]) continue; const h = f[4](lx, lz); if (h === null) continue; const v = S.q + h;
        if (f[5]) { if (scala === null || v > scala) scala = v; } else if (best === null || v > best) best = v; } }
    if (scala !== null) return best !== null ? Math.max(scala, best) : scala;
    if (best === null) return null;
    return g === undefined || g === null || !(g > best) ? best : g;
  }
  const walkM = BAR.length ? (x, y) => walkT(Math.floor(x / TS), Math.floor(y / TS)) && !muroM(x, y) : (x, y) => walkT(Math.floor(x / TS), Math.floor(y / TS));
  // [pedonale] DOVE I MEZZI NON VANNO (NOV, una casella per cella): 2 = le scale e i gradini (le caselle STAIRS, le scale dei gradoni, le
  // scalinate, i muraglioni), mai; 1 = le piazze pedonali, la piazza alta, le fontane, i sottopassi pedonali e le vie pedonali (rd.pedonale),
  // vietate a chi ci entra da fuori (chi c'è già, posato o spinto, ne esce per la via più corta). La carreggiata di una via dei veicoli
  // (non pedonale, non sterrato) resta sempre libera, tranne i gradini. La usano la fisica dei mezzi (vehicleFree), i percorsi dei mezzi
  // (findPath con veicolo) e la sosta (parkSpot). La BMX tascabile (pocket) sale e scende le scale come prima (i salti).
  const NOV = new Uint8Array(GW * GH);
  { const dentroP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const segna = (o, k) => { let x0, x1, y0, y1; if (o.r !== undefined) { x0 = o.x - o.r; x1 = o.x + o.r; y0 = o.y - o.r; y1 = o.y + o.r; } else { const xs = o.poly.map(q => q[0]), ys = o.poly.map(q => q[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); y0 = Math.min(...ys); y1 = Math.max(...ys); }
      for (let ty = Math.max(0, Math.floor(y0 / TS)); ty <= Math.min(GH - 1, Math.floor(y1 / TS)); ty++) for (let tx = Math.max(0, Math.floor(x0 / TS)); tx <= Math.min(GW - 1, Math.floor(x1 / TS)); tx++) {
        const cx = tx * TS + TS / 2, cy = ty * TS + TS / 2; if (o.r !== undefined ? Math.hypot(cx - o.x, cy - o.y) < o.r : dentroP(o.poly, cx, cy)) { const c = ty * GW + tx; NOV[c] = Math.max(NOV[c], k); } } };
    const lungo = (rd, m, f) => { const P = rd.pts, hw = (rd.w || 4) / 2 + m; for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1];
      for (let ty = Math.max(0, Math.floor((Math.min(ay, by) - hw) / TS)); ty <= Math.min(GH - 1, Math.floor((Math.max(ay, by) + hw) / TS)); ty++) for (let tx = Math.max(0, Math.floor((Math.min(ax, bx) - hw) / TS)); tx <= Math.min(GW - 1, Math.floor((Math.max(ax, bx) + hw) / TS)); tx++)
        if (dSeg(tx * TS + TS / 2, ty * TS + TS / 2, [ax, ay, bx, by]) < hw) f(ty * GW + tx); } };
    (W0.pedonali || []).forEach(o => { if (!o.poly && o.r === undefined) return; segna(o, o.tipo === 'scala' || o.tipo === 'scalinata' || o.tipo === 'muraglione' ? 2 : 1); });
    (W0.roads || []).forEach(rd => { if (rd.pedonale && rd.pts && rd.pts.length > 1) lungo(rd, Math.max(0, TS * .75 - (rd.w || 4) / 2), c => { NOV[c] = Math.max(NOV[c], 1); }); });
    const veic = rd => rd.pts && rd.pts.length > 1 && !rd.pedonale && rd.kind !== 'sterrato' && (rd.kind !== 'vicolo' || (rd.w >= 4.5 && !(rd.monte || rd.traccia || rd.vialetto || rd.sottopasso)));   // le vie dei veicoli (come pedonale.js)
    (W0.roads || []).forEach(rd => { if (veic(rd)) lungo(rd, -.3, c => { if (NOV[c] === 1) NOV[c] = 0; }); });
    if (T.STAIRS !== undefined) for (let c = 0; c < GW * GH; c++) if (grid[c] === T.STAIRS) NOV[c] = 2; }
  const novAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= GW || ty >= GH ? 0 : NOV[ty * GW + tx]; };
  // un punto dove un mezzo può stare: libero a piedi, mai sui gradini; nelle zone pedonali solo se il mezzo ci sta già dentro (ne esce)
  const driveM = (x, y, dentro) => walkM(x, y) && (k => k === 0 || (k === 1 && !!dentro))(novAt(x, y));
  if (typeof window !== 'undefined' && typeof location !== 'undefined' && /[?&]pulglob\b/.test(location.search)) window.__PG_walk = { walkM, driveM, walkT, taglia };   // [pulizia_globale] la fisica del passo, per la prova
  // [costa] il mare: si nuota nell'acqua di mare dentro la mappa; le barche vanno dove è fondo almeno mezzo metro (World.SEA.depth)
  const SEA = W0.SEA || null;
  const seaT = (tx, ty) => tx >= 0 && ty >= 0 && tx < GW && ty < GH && grid[ty * GW + tx] === T.WATER && W0.zone[ty * GW + tx] === W0.Z.MARE;
  const seaM = (x, y) => seaT(Math.floor(x / TS), Math.floor(y / TS));
  const boatM = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return seaT(tx, ty) && (!SEA || SEA.depth[ty * GW + tx] >= .45); };
  // ---- interni: la porta di strada di ogni edificio porta dentro ----
  const INT = typeof Interior !== 'undefined' ? Interior : (typeof require !== 'undefined' ? require('./interior.js') : null);
  const DOOR_OF = new Map(); W0.BUILDINGS.forEach((b, i) => { if (b.door) DOOR_OF.set(b.door[1] * W0.GW + b.door[0], i); });
  // [botteghe] la porta della bottega sotto casa (b.shopFront.door) porta nel suo locale, il portone nell'androne: stesso edificio, due ingressi (L.ent, L.ent2)
  const SHOP_T = new Set(); W0.BUILDINGS.forEach((b, i) => { const S = b.shopFront; if (S && S.door) { const k = S.door[1] * W0.GW + S.door[0]; DOOR_OF.set(k, i); SHOP_T.add(k); } });
  // [porte] nella città nuova 31 caselle sono la porta di due edifici (due case a schiera che si toccano d'angolo): in DOOR_OF
  // vinceva l'ultimo (si entrava nel 342 dalla porta del Bar Da Gino, e la Banja del Lido non si apriva). DOORS_AT tiene tutti
  // gli edifici di ogni casella-porta, e chi entra sceglie quello che ha davanti (doorFront)
  const DOORS_AT = new Map(), addDoor = (k, bi, shop) => { const a = DOORS_AT.get(k); if (a) a.push({ bi, shop }); else DOORS_AT.set(k, [{ bi, shop }]); };
  W0.BUILDINGS.forEach((b, i) => { if (b.door) addDoor(b.door[1] * W0.GW + b.door[0], i, false); const S = b.shopFront; if (S && S.door) addDoor(S.door[1] * W0.GW + S.door[0], i, true); });
  // [porte] la porta davanti al giocatore (a meno di 1,6 m dal centro della sua casella). dir: verso dove spinge o guarda;
  // only: soltanto le porte di quell'edificio (quella cliccata); minDot: quanto bisogna puntare verso l'interno (null: non conta).
  // Fra due edifici sulla stessa casella vince quello verso cui si punta, poi il più vicino.
  function doorFront(st, dir, only, minDot) {
    const p = st.player; if (p.indoor || p.vehicle || p.lv) return null;
    const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS), al = dir ? Math.hypot(dir[0], dir[1]) : 0; let best = null, bs = -1e9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const k = (ty + oy) * GW + tx + ox, A = DOORS_AT.get(k); if (!A) continue;
      for (const D of A) {
        if (only !== undefined && only !== null && D.bi !== only) continue;
        const b = W0.BUILDINGS[D.bi], dr = D.shop ? b.shopFront.door : b.door, dx = (dr[0] + .5) * TS, dy = (dr[1] + .5) * TS, d = Math.hypot(dx - p.x, dy - p.y); if (d >= 1.6) continue;
        const qx = clamp(dx, b.x * TS, (b.x + b.w) * TS) - p.x, qy = clamp(dy, b.y * TS, (b.y + b.h) * TS) - p.y, ql = Math.hypot(qx, qy) || 1;   // il punto della facciata dietro la porta
        const dot = al ? (qx * dir[0] + qy * dir[1]) / (ql * al) : 0; if (minDot != null && dot <= minDot) continue;
        const sc = dot * 2 - d; if (sc > bs) { bs = sc; best = { bi: D.bi, shop: D.shop, d, dot, x: dx, y: dy }; }
      }
    }
    return best;
  }
  // [ritocchi] CAMMINANDO VERSO UNA PORTA SI ENTRA (il committente: «se si cammina verso una porta come per entrare si entra anche senza
  // click»): la levetta spinta (oltre un terzo) verso la facciata dietro la porta entro 35°, il personaggio girato verso di lei entro 35°,
  // a meno di 1,25 m dal centro della casella della porta, per 0,25 s di fila: come il tasto Entra. Mai sul mezzo, sullo skate, in acqua,
  // sui livelli (tetti, sotto terra), né andando a un punto cliccato (lì vale la porta cliccata). Passare accanto o di sbieco non apre
  const PORTA_CAMMINO = { cos: Math.cos(35 * Math.PI / 180), d: 1.25, t: .25, lev: .35 };
  function portaCammino(st, p, ix, iy, dt, inp) {
    const l = Math.hypot(ix || 0, iy || 0);
    if (l < PORTA_CAMMINO.lev || p.vehicle || p.lv || p.indoor || p.swim || (p.sk && p.sk.on) || p.stun > 0 || (inp && (inp.door != null || inp.noDoor === true))) { p.__porta = null; return false; }
    const D = doorFront(st, [ix, iy], null, PORTA_CAMMINO.cos);
    const fx = Math.cos(p.face), fy = Math.sin(p.face);
    const guarda = D && D.d < PORTA_CAMMINO.d && (() => { const b = W0.BUILDINGS[D.bi], ux = clamp(D.x, b.x * TS, (b.x + b.w) * TS) - p.x, uy = clamp(D.y, b.y * TS, (b.y + b.h) * TS) - p.y, ul = Math.hypot(ux, uy) || 1; return (ux * fx + uy * fy) / ul > PORTA_CAMMINO.cos; })();
    if (!guarda) { p.__porta = null; return false; }
    const P = p.__porta && p.__porta.bi === D.bi && p.__porta.shop === D.shop ? p.__porta : (p.__porta = { bi: D.bi, shop: D.shop, t: 0 });
    P.t += dt; if (P.t < PORTA_CAMMINO.t) return false;
    p.__porta = null; const ok = enterBuilding(st, D.bi, D.shop); if (ok) { p.vx = p.vy = 0; } return ok;
  }
  const entNear = (L, o) => L.ent2 && (!L.ent || Math.hypot(o.x - L.ent2.in[0], o.y - L.ent2.in[1]) < Math.hypot(o.x - L.ent.in[0], o.y - L.ent.in[1])) ? L.ent2 : L.ent;
  function enterBuilding(st, bi, shop) {
    const p = st.player, b = W0.BUILDINGS[bi]; if (!INT || !b || p.vehicle) return false;
    const L = INT.layout(b), e = shop && L.ent2 ? L.ent2 : L.ent; if (!e) return false;
    p.indoor = { b: bi, f: 0 }; p.x = e.in[0]; p.y = e.in[1]; p.path = [];
    if (HOOKS.indoor) HOOKS.indoor(st, b, true);
    return true;
  }
  function exitBuilding(st) {
    const p = st.player; if (!p.indoor) return false; const b = W0.BUILDINGS[p.indoor.b], L = INT.layout(b);
    const e = entNear(L, p); p.indoor = null; p.x = e.out[0]; p.y = e.out[1];   // [botteghe] si esce dalla porta da cui si è vicini
    if (HOOKS.indoor) HOOKS.indoor(st, b, false);
    return true;
  }
  const indoorL = o => o.indoor ? INT.layout(W0.BUILDINGS[o.indoor.b]) : null;
  const opaqueM = (x, y) => { const v = tileAt(Math.floor(x / TS), Math.floor(y / TS)); return v === T.BLD || v === T.TREE || v === T.CLIFF; };
  const solidM = (x, y) => { const v = tileAt(Math.floor(x / TS), Math.floor(y / TS)); return v === T.BLD || v === T.FOUNT || v === T.TREE || v === T.CLIFF; };

  const PLACES = W0.PLACES;
  function nearestPlace(x, y) { let b = null, bd = 1e9; for (const p of Object.values(PLACES)) { const d = dist(x, y, p.x, p.y); if (d < bd) { bd = d; b = p; } } return b; }

  // corsie del traffico lungo le strade dell'isola
  const LANES = W0.lanes.map(l => { const cum = [0]; for (let k = 1; k < l.pts.length; k++) cum.push(cum[k - 1] + dist(l.pts[k - 1][0], l.pts[k - 1][1], l.pts[k][0], l.pts[k][1])); return { id: l.id, w: l.w, pts: l.pts, cum, L: cum[cum.length - 1], closed: l.closed }; });
  // incroci: ogni capo di corsia sa su quali altre strade si può proseguire
  LANES.forEach((A, i) => {
    A.conn = [[], []];
    [0, 1].forEach(e => {
      const P = e ? A.pts[A.pts.length - 1] : A.pts[0];
      LANES.forEach((B, j) => {
        if (j === i) return; let best = -1, bd = 1e9;
        for (let k = 0; k < B.pts.length; k++) { const d = dist(P[0], P[1], B.pts[k][0], B.pts[k][1]); if (d < bd) { bd = d; best = k; } }
        if (bd > Math.max(A.w, B.w) / 2 + 4) return;
        if (taglia(P[0], P[1], B.pts[best][0], B.pts[best][1])) return;   // [pedonale] la svolta non passa per un muro
        const sj = B.cum[best];
        if (sj > 4) A.conn[e].push({ j, s: sj, dir: -1 });
        if (sj < B.L - 4) A.conn[e].push({ j, s: sj, dir: 1 });
      });
    });
  });
  function laneAt(L, s) {
    s = L.closed ? ((s % L.L) + L.L) % L.L : clamp(s, 0, L.L);
    let lo = 0, hi = L.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.cum[m] <= s) lo = m; else hi = m; }
    const a = L.pts[lo], b = L.pts[hi], seg = (L.cum[hi] - L.cum[lo]) || 1, t = (s - L.cum[lo]) / seg;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  function lanePos(L, s, dir) { // corsia di destra rispetto al senso di marcia
    const p = laneAt(L, s), h = dir > 0 ? p.ang : p.ang + Math.PI, off = L.w / 4;
    return { x: p.x - Math.sin(h) * off, y: p.y + Math.cos(h) * off, ang: h };
  }
  function nearestLane(x, y, minD, maxD) {
    let best = null, bd = 1e9;
    LANES.forEach((L, i) => { for (let s = 0; s < L.L; s += 6) { const p = laneAt(L, s), d = dist(p.x, p.y, x, y); if (d < minD || d > maxD) continue; const sc = Math.abs(d - (minD + maxD) / 2); if (sc < bd) { bd = sc; best = { i, s }; } } });
    return best;
  }
  // una casella libera vicino a un punto, fuori dalla carreggiata (per parcheggiare)
  // [mondo_fix] chi c'è già: la cassa (kind, ang) messa in (x, y) si infila in un mezzo di terra non nascosto? (le scatole orientate, SAT,
  // come collideVehicles, con m di margine). La sosta dell'avvio la chiedeva a parkSpot senza guardare i mezzi: il commissariato e la
  // pompa di benzina della città compatta stanno a pochi metri, e la volante finiva sulla Vespa di Beppe, la 126 sulla Campagnola
  function mezzoQui(st, x, y, ang, kind, m, self, lista) {   // self: il mezzo stesso (non conta); lista: solo questi (di difetto tutti)
    const K = VK[kind]; if (!st || !K) return null; const ext = (K2, g, q) => K2.len / 2 * Math.abs(Math.cos(g) * q[0] + Math.sin(g) * q[1]) + K2.wid / 2 * Math.abs(-Math.sin(g) * q[0] + Math.cos(g) * q[1]);
    for (const o of (lista || st.vehicles)) { const KO = VK[o.kind]; if (o === self || !KO || o.hidden || KO.boat || Math.abs(o.x - x) > 8 || Math.abs(o.y - y) > 8) continue;
      let sep = false; for (const q of [[Math.cos(ang), Math.sin(ang)], [-Math.sin(ang), Math.cos(ang)], [Math.cos(o.ang), Math.sin(o.ang)], [-Math.sin(o.ang), Math.cos(o.ang)]]) { const d = (o.x - x) * q[0] + (o.y - y) * q[1]; if (ext(K, ang, q) + ext(KO, o.ang, q) + (m || 0) <= Math.abs(d)) { sep = true; break; } }
      if (!sep) return o; }
    return null;
  }
  function parkSpot(x, y, wantRoad, st, kind, ang, self) {   // [mondo_fix] con st e kind: anche fuori dalle casse dei mezzi che ci sono già
    const tx0 = Math.floor(x / TS), ty0 = Math.floor(y / TS);
    for (let r = 0; r < 14; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = tx0 + dx, ty = ty0 + dy, v = tileAt(tx, ty); if (!walkT(tx, ty)) continue;
      if (!wantRoad && v === T.VIA) continue;
      let ok = true; for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) if (!walkT(tx + i, ty + j) || (!wantRoad && tileAt(tx + i, ty + j) === T.VIA) || NOV[clamp(ty + j, 0, GH - 1) * GW + clamp(tx + i, 0, GW - 1)]) ok = false;   // [pedonale] mai sui gradini né nelle zone pedonali
      if (ok && !walkM(tx * TS + TS / 2, ty * TS + TS / 2)) ok = false;   // [verifica] non sopra un muretto o una ringhiera (la casella è buona, il muro sottile no: la Vespa di Gino al bar nasceva sul muretto)
      if (ok && kind && MONDO_FIX && mezzoQui(st, tx * TS + TS / 2, ty * TS + TS / 2, ang || 0, kind, .3, self)) ok = false;
      if (ok) return { x: tx * TS + TS / 2, y: ty * TS + TS / 2 };
    }
    return { x, y };
  }

  // A* con heap binario
  const PF = { gen: 0, cap: 70000 };
  // [guida2] la larghezza libera di una casella per i mezzi (LARG, a richiesta): la sezione più stretta fra quattro assi dal centro (dritta,
  // di traverso) e la distanza dal muro più vicino (FRM). Un'auto evita i vicoli più stretti di lei e i centri di casella a ridosso del muro
  const LARG = new Float32Array(GW * GH).fill(-1), FRM = new Float32Array(GW * GH), W4 = new Float32Array(GW * GH);
  function larg(c) {
    if (LARG[c] >= 0) return LARG[c]; const x = (c % GW) * TS + TS / 2, y = ((c / GW) | 0) * TS + TS / 2, ok = (px, py) => walkM(px, py) && novAt(px, py) !== 2;
    const run = (dx, dy) => { let n = 0; for (let k = .5; k <= 4; k += .5) { if (!ok(x + dx * k, y + dy * k)) break; n = k; } return n; };
    let w = 99, f = 99, w4 = 99; for (const [dx, dy] of [[1, 0], [0, 1], [.7071, .7071], [.7071, -.7071]]) { const a = run(dx, dy), b = run(-dx, -dy); w = Math.min(w, a + b); f = Math.min(f, a, b); if (!dy || !dx) w4 = Math.min(w4, a + b); }
    FRM[c] = f; W4[c] = w4; return (LARG[c] = w);
  }
  // [guida2] i passaggi di una casella (2 m: vicoli pedonali, varchi fra due case) per l'auto del giocatore sono muri: ci si incastrava di
  // traverso senza poter più girare né uscire. La Vespa e la BMX ci passano
  const stretto = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) return false; const c = ty * GW + tx; larg(c); return W4[c] < 2.4; };
  function clearLineV(x0, y0, x1, y1, r, dn) {   // [guida2] la linea dritta con i due fianchi del mezzo (r) liberi
    const d = dist(x0, y0, x1, y1), n = Math.ceil(d / .5), l = d || 1, ox = -(y1 - y0) / l * r, oy = (x1 - x0) / l * r;
    for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (!driveM(x, y, dn) || !driveM(x + ox, y + oy, dn) || !driveM(x - ox, y - oy, dn)) return false; }
    return true;
  }
  function findPath(sx, sy, gx, gy, roadCost, veicolo, clr, morbido) {
    if (clr && !morbido) { const P = findPath(sx, sy, gx, gy, roadCost, veicolo, clr, 1); return P.length ? P : findPath(sx, sy, gx, gy, roadCost, veicolo, clr, 2); }   // [guida2] prima senza i varchi dove l'auto non passa; se non c'è altra via, anche da lì
    let s = [clamp(Math.floor(sx / TS), 0, GW - 1), clamp(Math.floor(sy / TS), 0, GH - 1)];
    let g = [Math.floor(gx / TS), Math.floor(gy / TS)];
    if (!walkT(g[0], g[1])) return [];
    // [pedonale] un mezzo: niente scale né zone pedonali (si esce da quella in cui si sta); la meta dentro una zona vietata diventa la casella
    // libera più vicina fuori (la volante si ferma al bordo della piazza, gli agenti proseguono a piedi)
    const VEI = !!veicolo, nS = VEI ? NOV[s[1] * GW + s[0]] : 0;
    if (VEI && NOV[clamp(g[1], 0, GH - 1) * GW + clamp(g[0], 0, GW - 1)]) { let best = null, bd = 1e9;
      for (let r = 1; r < 24 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const tx = g[0] + i, ty = g[1] + j; if (tx < 0 || ty < 0 || tx >= GW || ty >= GH || NOV[ty * GW + tx] || !walkT(tx, ty)) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = [tx, ty]; } }
      if (!best) return []; g = best; gx = best[0] * TS + TS / 2; gy = best[1] * TS + TS / 2; }
    // [pedonale] una casella a cavallo di un muraglione: se il suo centro sta dall'altra parte del muro, si parte (o si arriva) dalla
    // casella accanto il cui centro sta dalla parte del punto
    if (BAR.length) { const lato = (c, x, y) => { if (!taglia(x, y, c[0] * TS + TS / 2, c[1] * TS + TS / 2)) return c; let best = c, bd = 1e9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const tx = c[0] + i, ty = c[1] + j, cx = tx * TS + TS / 2, cy = ty * TS + TS / 2, d = Math.hypot(cx - x, cy - y); if (d < bd && walkT(tx, ty) && !taglia(x, y, cx, cy)) { bd = d; best = [tx, ty]; } }
        return best; };
      s = lato(s, sx, sy); g = lato(g, gx, gy); }
    // buffer riusati fra una ricerca e l'altra: l'isola ha 160.000 caselle
    const N = GW * GH; if (!PF.came) { PF.came = new Int32Array(N); PF.cost = new Float32Array(N); PF.seen = new Uint32Array(N); PF.shut = new Uint32Array(N); PF.via = new Int32Array(N); }
    const gen = ++PF.gen, came = PF.came, cost = PF.cost, seen = PF.seen, shut = PF.shut, via = PF.via;   // via: il passaggio (la scala) da cui si è arrivati, -1 a passo di griglia
    const C = i => seen[i] === gen ? cost[i] : 1e9;
    const si = s[1] * GW + s[0], gi = g[1] * GW + g[0], gi0 = gi;
    // [leggera] il mucchio in array tipizzati riusati: stesso algoritmo, stessi confronti e stessi scambi di prima (quindi stessi percorsi),
    // senza i due array nuovi a ogni scambio ([a, b] = [b, a]) che erano quasi metà del tempo della ricerca e lavoro per il raccoglitore
    if (!PF.hp) { PF.hp = new Int32Array(1 << 15); PF.hfv = new Float64Array(1 << 15); }
    let hp = PF.hp, hv = PF.hfv, hn = 0;
    const push = (n, f) => { if (hn === hp.length) { const a = new Int32Array(hn * 2), b = new Float64Array(hn * 2); a.set(hp); b.set(hv); PF.hp = hp = a; PF.hfv = hv = b; }
      hp[hn] = n; hv[hn] = f; let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= hv[i]) break; const tn = hp[p], tf = hv[p]; hp[p] = hp[i]; hv[p] = hv[i]; hp[i] = tn; hv[i] = tf; i = p; } };
    const pop = () => { const top = hp[0]; hn--; if (hn > 0) { hp[0] = hp[hn]; hv[0] = hv[hn]; let i = 0; for (; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hn && hv[l] < hv[m]) m = l; if (r < hn && hv[r] < hv[m]) m = r; if (m === i) break; const tn = hp[m], tf = hv[m]; hp[m] = hp[i]; hv[m] = hv[i]; hp[i] = tn; hv[i] = tf; i = m; } } return top; };
    seen[si] = gen; cost[si] = 0; came[si] = -1; push(si, 0);
    const hx = g[0], hy = g[1]; let found = si === gi, steps = 0;
    // [fluido] il tetto di caselle esplorate cresce con la distanza: una meta irraggiungibile si scopre subito, non dopo 70.000 caselle (30-40 ms, uno scatto)
    const span = Math.abs(hx - s[0]) + Math.abs(hy - s[1]), cap = Math.min(PF.cap, 1500 + span * span * 3);
    while (hn > 0 && !found) {
      const cur = pop(); if (shut[cur] === gen) continue; shut[cur] = gen; if (cur === gi) { found = true; break; }
      if (++steps > cap) break;
      const cx = cur % GW, cy = (cur / GW) | 0;
      for (let k = 0; k < 8; k++) {
        const dx = DX8[k], dy = DY8[k];
        const nx = cx + dx, ny = cy + dy; if (!walkT(nx, ny)) continue;
        if (VEI) { const q = NOV[ny * GW + nx]; if (q === 2 || (q === 1 && !(nS === 1 && NOV[cur] === 1))) continue; }   // [pedonale] i mezzi
        let kc = 1; if (clr) { const ni0 = ny * GW + nx, w0 = larg(ni0); if (morbido === 1 && w0 < 2 * clr - .2 && ni0 !== gi0) continue; kc = w0 < 2 * clr - .2 ? 10 : w0 < 2 * clr + .8 ? 2.2 : 1; if (FRM[ni0] < clr - .1) kc *= 1.6; }   // [guida2] i vicoli stretti costano cari all'auto
        if (BLK[cur] & (1 << k)) continue;   // [pedonale] un muraglione, un parapetto, il fianco di una scala
        if (k >= 4 && (!walkT(cx + dx, cy) || !walkT(cx, cy + dy))) continue;
        const ni = ny * GW + nx; if (shut[ni] === gen) continue;
        const nc = cost[cur] + (k >= 4 ? 1.414 : 1) * kc * (grid[ni] === T.VIA ? (roadCost || 1) : roadCost > 1.5 && grid[ni] !== T.WALK && grid[ni] !== T.PIAZZA ? 1.25 : 1);   // [inverno] a piedi si preferisce il marciapiede
        if (nc < C(ni)) { seen[ni] = gen; cost[ni] = nc; came[ni] = cur; via[ni] = -1; push(ni, nc + Math.hypot(nx - hx, ny - hy) * 1.05); }
      }
      // [pedonale] le scale: dall'attacco all'uscita (i soli passaggi fra il piano basso e quello alto)
      const LK = LINK.size && !VEI ? LINK.get(cur) : null;   // [pedonale] i mezzi non prendono le scale
      if (LK) for (let q = 0; q < LK.length; q++) { const l = LK[q], ni = l.to; if (shut[ni] === gen || !walkT(ni % GW, (ni / GW) | 0)) continue; const nc = cost[cur] + l.cost;
        if (nc < C(ni)) { seen[ni] = gen; cost[ni] = nc; came[ni] = cur; via[ni] = q; PF.vl = PF.vl || new Map(); PF.vl.set(ni, l); push(ni, nc + Math.hypot((ni % GW) - hx, ((ni / GW) | 0) - hy) * 1.05); } }
    }
    if (!found) return [];
    const raw = []; let c = gi;
    while (c !== si && c !== -1) { raw.push({ x: (c % GW) * TS + TS / 2, y: ((c / GW) | 0) * TS + TS / 2 }); if (via[c] >= 0) { const l = PF.vl.get(c); for (let q = l.pts.length - 1; q >= 0; q--) raw.push(l.pts[q]); } c = came[c]; }
    raw.reverse(); if (raw.length) raw[raw.length - 1] = { x: gx, y: gy }; else raw.push({ x: gx, y: gy });
    const out = []; let ax = sx, ay = sy, i = 0;
    // [passo] a piedi la scorciatoia non taglia la carreggiata: si raddrizza solo dentro i tratti dello stesso tipo
    // (marciapiede con marciapiede, strada con strada) e il tratto di strada resta quello scelto dalla ricerca: corto, dritto, dall'altra parte
    const ped = roadCost > 1.5, onRoad = q => grid[Math.floor(q.y / TS) * GW + Math.floor(q.x / TS)] === T.VIA;
    const lineOffRoad = (x0, y0, x1, y1) => { const d = dist(x0, y0, x1, y1), k = Math.ceil(d / .7); for (let m = 1; m < k; m++) { const x = x0 + (x1 - x0) * m / k, y = y0 + (y1 - y0) * m / k; if (grid[Math.floor(y / TS) * GW + Math.floor(x / TS)] === T.VIA) return false; } return true; };
    const cls = ped ? raw.map(onRoad) : null, startRoad = ped ? onRoad({ x: sx, y: sy }) : false;
    while (i < raw.length) {
      let j = raw.length - 1;
      if (ped) { const c0 = i ? cls[i - 1] : startRoad; let e = i; while (e + 1 < raw.length && cls[e + 1] === cls[i]) e++; if (cls[i] !== c0) e = i; j = e; }   // non oltre il cambio di tipo
      while (j > i && !((clr ? clearLineV(ax, ay, raw[j].x, raw[j].y, Math.min(clr, .95), nS === 1) : clearLine(ax, ay, raw[j].x, raw[j].y)) && (!ped || cls[j] || lineOffRoad(ax, ay, raw[j].x, raw[j].y)))) j--;
      out.push(raw[j]); ax = raw[j].x; ay = raw[j].y; i = j + 1;
    }
    return out;
  }
  function clearLine(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1), n = Math.ceil(d / .5);
    // [audit] prima a passo largo (un campione su quattro, solo il centro): la linea che sbatte contro un muro si scopre con 1/20 delle
    // prove. Il risultato è identico: sono le stesse prove del giro fine, in un altro ordine (ne basta una per tornare falso). La lisciatura
    // del percorso (findPath) prova centinaia di linee lunghe che falliscono, e i passanti la chiamano di continuo
    if (n > 8) for (let i = 4; i <= n; i += 4) if (!walkM(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    for (let i = 1; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (!walkM(x, y) || !walkM(x + .45, y) || !walkM(x - .45, y) || !walkM(x, y + .45) || !walkM(x, y - .45)) return false;
    }
    if (!BAR.length) return true;   // [pedonale] la linea dritta (e i due fianchi di chi cammina) non scavalca un muro sottile né ne sfiora la testa
    const l = d || 1, ox = -(y1 - y0) / l * .4, oy = (x1 - x0) / l * .4;
    return !taglia(x0, y0, x1, y1) && !taglia(x0 + ox, y0 + oy, x1 + ox, y1 + oy) && !taglia(x0 - ox, y0 - oy, x1 - ox, y1 - oy);
  }
  function los(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1), n = Math.ceil(d / .6);
    for (let i = 1; i < n; i++) if (opaqueM(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }

  // ---------------- ARMI E VEICOLI ----------------
  const WEAPONS = {
    pugni: { name: 'Pugni', melee: true, rate: .38, dmg: 14, range: 1.8, slot: 1 },
    pistola: { name: 'Beretta 92', rate: .19, dmg: 30, spread: .035, mag: 15, reload: 1.1, range: 24, pellets: 1, shell: true, kick: .14, shake: .07, bloom: .045, noise: 34, slot: 2, color: '#ffe7a0' },
    lupara: { name: 'Lupara', rate: .72, dmg: 15, spread: .19, mag: 2, reload: 1.5, range: 13, pellets: 8, knock: 1.1, kick: .45, shake: .28, bloom: .08, noise: 38, slot: 3, color: '#ffd080' },
    mitra: { name: 'Skorpion', rate: .075, dmg: 14, spread: .075, mag: 30, reload: 1.35, range: 19, pellets: 1, auto: true, shell: true, kick: .07, shake: .05, bloom: .028, noise: 34, slot: 4, color: '#fff0b0' },
    molotov: { name: 'Molotov', throw: true, rate: .8, range: 14, slot: 5 },
    coltello: { name: 'Coltello', melee: true, rate: .45, dmg: 34, range: 1.7, slot: 6 },   // [azioni]
  };
  const VK = {
    vespa: { r: .6, len: 1.9, wid: .7, max: 12.5, accel: 9, turn: 3.3, hp: 60, label: 'Vespa', two: true },
    cinquecento: { r: .95, len: 3.24, wid: 1.44, max: 13, accel: 7, turn: 2.7, hp: 100, label: 'Fiat 126' },   // [modelli2] la 126 o la Panda (veicoli3d.js)
    ritmo: { r: 1.05, len: 3.78, wid: 1.6, max: 16, accel: 8, turn: 2.4, hp: 120, label: 'Fiat Ritmo' },   // [modelli2] Ritmo, 127, Uno o Delta
    giulia: { r: 1.05, len: 4.1, wid: 1.6, max: 17, accel: 8.5, turn: 2.4, hp: 130, label: 'Alfa Giulia' },
    ape: { r: .9, len: 2.8, wid: 1.3, max: 9, accel: 5, turn: 2.8, hp: 70, label: 'Ape Piaggio' },
    polizia: { r: 1.05, len: 4.3, wid: 1.66, max: 18, accel: 9, turn: 2.5, hp: 160, label: 'Alfetta della Polizia' },
    furgone: { r: 1.15, len: 4.9, wid: 1.9, max: 13, accel: 6, turn: 2.1, hp: 170, label: 'Furgone', mesh: 'ritmo', scale: [1.15, 1.45, 1.25] },
    fuoristrada: { r: 1.1, len: 4.2, wid: 1.8, max: 15.5, accel: 8, turn: 2.4, hp: 190, label: 'Fuoristrada', mesh: 'giulia', scale: [1.12, 1.3, 1.02], offroad: true },
    camion: { r: 1.4, len: 5.9, wid: 2.1, max: 11, accel: 4.5, turn: 1.8, hp: 260, label: 'Camion', mesh: 'ritmo', scale: [1.27, 1.6, 1.5] },
    campagnola: { r: 1.1, len: 3.9, wid: 1.75, max: 15, accel: 8.5, turn: 2.5, hp: 210, label: 'Campagnola dei Grigi', mesh: 'cinquecento', scale: [1.25, 1.3, 1.3], military: true, offroad: true },
    blindato: { r: 1.45, len: 5.4, wid: 2.25, max: 12, accel: 5, turn: 1.9, hp: 480, label: 'Blindato della Guardia', mesh: 'ritmo', scale: [1.38, 1.55, 1.38], military: true, armor0: 3 },
    rx7: { r: 1.05, len: 4.3, wid: 1.7, max: 21, accel: 10.5, turn: 2.5, hp: 120, label: 'Mazda RX-7', mesh: 'giulia', glb: 'rx7' },
    gtr: { r: 1.08, len: 4.5, wid: 1.75, max: 22, accel: 11, turn: 2.5, hp: 130, label: 'Skyline GT-R', mesh: 'giulia', glb: 'gtr' },
    bursley: { r: 1.12, len: 4.9, wid: 1.9, max: 19, accel: 10, turn: 2.2, hp: 160, label: 'Bursley Defiance', mesh: 'giulia', glb: 'bursley' },
    // [costa] le barche: vanno solo per mare (boatM), scivolano di lato, girano poco da ferme
    gozzo: { r: 1.1, len: 5, wid: 1.75, max: 6.5, accel: 2, turn: 1.15, hp: 90, label: 'Gozzo', boat: true, art: 'il', m0: true },
    lancia: { r: 1.25, len: 6, wid: 2.1, max: 9, accel: 2.8, turn: 1.05, hp: 110, label: 'Lancia a motore', boat: true, art: 'la' },
    motoscafo: { r: 1.4, len: 7, wid: 2.4, max: 17, accel: 5, turn: 1.1, hp: 120, label: 'Motoscafo', boat: true, art: 'il', m0: true },
    // [chiatta] la chiatta a pedali: telaio da catamarano su due tubi di PVC, una bici al centro che con la catena fa girare due ruote a pale.
    // Va piano (si pedala, ~10 km/h), è larga e leggera. Il timone sta a poppa, tra i due tubi; si guida col manubrio.
    chiatta: { r: 1.3, len: 5.2, wid: 2.6, max: 2.8, accel: 1.1, turn: .95, hp: 70, label: 'Chiatta a pedali', boat: true, art: 'la', pedali: true },
    // [bmx] la bici tascabile: si tira fuori con P quando vuoi e quando scendi torna in tasca. Niente motore, niente fari, non brucia.
    bmx: { r: .5, len: 1.5, wid: .74, max: 9, accel: 6, turn: 3.8, hp: 45, label: 'BMX', two: true, pocket: true },
    // [vievive] l'autobus urbano della linea 1 (Fiat 421) e il Ciao, il motorino di tutti
    autobus: { r: 1.6, len: 10.8, wid: 2.5, max: 11, accel: 1.6, turn: 1.2, hp: 420, label: 'Autobus', mesh: 'ritmo', scale: [1.56, 2, 2.86] },
    ciao: { r: .5, len: 1.65, wid: .72, max: 8.5, accel: 6, turn: 3.4, hp: 45, label: 'Piaggio Ciao', two: true },
  };
  // fisica: massa (kg) e aderenza laterale (m/s²). Vespa e Ape scivolano meno, le berline derapano.
  Object.assign(VK.vespa, { m: 150, grip: 24 }); Object.assign(VK.cinquecento, { m: 560, grip: 19 }); Object.assign(VK.ritmo, { m: 860, grip: 20 });
  Object.assign(VK.giulia, { m: 1050, grip: 21 }); Object.assign(VK.ape, { m: 420, grip: 15 }); Object.assign(VK.polizia, { m: 1150, grip: 22 });
  Object.assign(VK.furgone, { m: 1900, grip: 18 }); Object.assign(VK.fuoristrada, { m: 1600, grip: 24 }); Object.assign(VK.camion, { m: 3600, grip: 17 }); Object.assign(VK.campagnola, { m: 1500, grip: 23 }); Object.assign(VK.blindato, { m: 6200, grip: 21 });
  Object.assign(VK.gozzo, { m: 700, grip: 2.6 }); Object.assign(VK.lancia, { m: 950, grip: 2.8 }); Object.assign(VK.motoscafo, { m: 1200, grip: 3.4 }); Object.assign(VK.chiatta, { m: 260, grip: 2.2 });   // [chiatta]
  Object.assign(VK.autobus, { m: 9000, grip: 18 }); Object.assign(VK.ciao, { m: 70, grip: 22 });   // [vievive]
  Object.assign(VK.bmx, { m: 95, grip: 23 }); Object.assign(VK.rx7, { m: 1250, grip: 22 }); Object.assign(VK.gtr, { m: 1400, grip: 23 }); Object.assign(VK.bursley, { m: 1600, grip: 19 });
  for (const k in VK) VK[k].I = (VK[k].len * VK[k].len + VK[k].wid * VK[k].wid) / 12; // inerzia / massa
  // [guida2] più senso di velocità: le auto e i motorini corrono un terzo di più (e spingono un po' di più), la BMX appena; le barche no.
  // rmin: il raggio di sterzata più stretto (un'auto vera ~4,5 m; prima a passo d'uomo girava su 1,7 m, come un giocattolo)
  if (GUIDA2) for (const k in VK) { const K = VK[k]; K.rmin = (K.pocket ? 1.6 : K.two ? 2.4 : clamp(K.len * 1.1, 3.6, 7.5)); if (K.boat) continue; if (K.pocket) { K.max *= 1.1; continue; } K.max *= 1.3; K.accel *= 1.18; }
  const PICKUP_LABEL = { pistola: 'Beretta 92', lupara: 'Lupara', mitra: 'Skorpion', molotov: 'Molotov', munizioni: 'Munizioni', salute: 'Cassetta del pronto soccorso', soldi: 'Soldi', valigetta: 'Valigetta dei Marsigliesi' };

  // ---------------- PERSONAGGI ----------------
  const CAST = [
    { id: 'gino', name: 'Gino Ferraro', role: 'Barista del Bar Da Gino', home: 'aurora', shop: 'bar', tr: { cor: .6, loq: .9, avid: .4, legge: .5 }, sched: [[6, 'bar'], [23, 'aurora']], look: { skin: '#d9a47c', top: '#f1ece2', bottom: '#2b2b38', hair: '#1f1a17', hat: 'none', build: 1.15, extra: 'moustache,apron' } },
    { id: 'wu', name: 'Wu Lin', role: 'Bottegaio', home: 'stella', shop: 'wu', tr: { cor: .3, loq: .5, avid: .7, legge: .8 }, sched: [[7, 'wu'], [21, 'piazza'], [23, 'stella']], look: { skin: '#e3bf92', top: '#2f5a4a', bottom: '#1d2230', hair: '#111', hat: 'cap', hatCol: '#8a1f1f', build: .95, extra: 'glasses' } },
    { id: 'marta', name: 'Marta Sala', role: 'Pensionata, sa tutto di tutti', home: 'stella', tr: { cor: .2, loq: 1, avid: .2, legge: .9 }, sched: [[7, 'chiesa'], [10, 'piazza'], [12, 'wu'], [13, 'stella'], [16, 'chiesa'], [18, 'piazza'], [20, 'bar'], [22, 'stella']], look: { skin: '#e8c3a4', top: '#6b4f8a', bottom: '#4a3a5a', hair: '#cfcac4', hat: 'bun', build: .85, extra: 'shawl' } },
    { id: 'tonino', name: 'Tonino Esposito', role: 'Scaricatore di porto', home: 'aurora', tr: { cor: .9, loq: .4, avid: .5, legge: .2 }, sched: [[5, 'calata'], [16, 'osteria'], [23, 'aurora']], look: { skin: '#b9825c', top: '#3b5b86', bottom: '#2a2a2a', hair: '#222', hat: 'beanie', hatCol: '#c9412c', build: 1.35, extra: '' } },
    { id: 'lucia', name: 'Lucia Bentivoglio', role: 'Infermiera', home: 'mare', tr: { cor: .5, loq: .6, avid: .2, legge: .7 }, sched: [[7, 'ambulatorio'], [19, 'wu'], [20, 'piazza'], [22, 'mare']], look: { skin: '#f0cfb2', top: '#e9f1f0', bottom: '#e9f1f0', hair: '#7a3b1f', hat: 'long', build: .95, extra: '' } },
    { id: 'sandro', name: 'Sandro «lo Squalo» Neri', role: 'Ricettatore. Gli devi dei soldi', home: 'magazzino', faction: 'squalo', hp: 110, weapon: 'pistola', tr: { cor: .8, loq: .3, avid: .95, legge: 0 }, sched: [[10, 'magazzino'], [17, 'flipper'], [21, 'magazzino']], look: { skin: '#d7a57e', top: '#f4f1e8', bottom: '#f4f1e8', hair: '#0f0f0f', hat: 'slick', build: 1.1, extra: 'shades,gold' } },
    { id: 'rocco', name: 'Rocco «Mani di pietra»', role: 'Scagnozzo dello Squalo', home: 'magazzino', faction: 'squalo', hp: 120, weapon: 'lupara', tr: { cor: .95, loq: .2, avid: .7, legge: 0 }, sched: [[10, 'magazzino'], [17, 'flipper'], [21, 'magazzino']], look: { skin: '#c28e66', top: '#2a2a30', bottom: '#1a1a20', hair: '#0f0f0f', hat: 'none', build: 1.4, extra: 'gold' } },
    { id: 'tano', name: 'Tano Scarpa', role: 'Scagnozzo dello Squalo', home: 'magazzino', faction: 'squalo', hp: 90, weapon: 'pistola', tr: { cor: .8, loq: .5, avid: .7, legge: 0 }, sched: [[10, 'calata'], [16, 'magazzino'], [20, 'lungomare'], [23, 'magazzino']], look: { skin: '#d6a47a', top: '#6a3a2a', bottom: '#2a2a2a', hair: '#2a1a12', hat: 'fedora', hatCol: '#2a2420', build: 1.05, extra: 'moustache' } },
    { id: 'elena', name: 'Elena Vitale', role: 'Studentessa', home: 'mare', tr: { cor: .5, loq: .8, avid: .3, legge: .6 }, sched: [[9, 'biblioteca'], [13, 'piazza'], [15, 'biblioteca'], [19, 'flipper'], [23, 'mare']], look: { skin: '#f2d2b6', top: '#4d7fbf', bottom: '#2a3b66', hair: '#3a2a1f', hat: 'pony', build: .9, extra: '' } },
    { id: 'beppe', name: 'Beppe Carli', role: 'Meccanico di Vespe', home: 'aurora', tr: { cor: .4, loq: .7, avid: .6, legge: .5 }, sched: [[7, 'officina'], [20, 'osteria'], [23, 'aurora']], look: { skin: '#caa07c', top: '#3f4f3a', bottom: '#3f4f3a', hair: '#5b4a3a', hat: 'flat', hatCol: '#4b3d33', build: 1.05, extra: 'overalls' } },
    { id: 'rosa', name: 'Rosa Amato', role: 'Fioraia', home: 'stella', tr: { cor: .3, loq: .8, avid: .4, legge: .7 }, sched: [[7, 'fiori'], [18, 'chiesa'], [19, 'piazza'], [21, 'stella']], look: { skin: '#e9c1a0', top: '#c43c52', bottom: '#2f2a3a', hair: '#1b1b1b', hat: 'scarf', hatCol: '#f2c14e', build: .9, extra: '' } },
    { id: 'nico', name: 'Nico Galli', role: 'Fattorino', home: 'mare', tr: { cor: .6, loq: .6, avid: .6, legge: .4 }, sched: [[8, 'molo'], [12, 'wu'], [14, 'magazzino'], [18, 'flipper'], [1, 'mare']], look: { skin: '#d8b08c', top: '#e0a72e', bottom: '#2c3a55', hair: '#2a1b12', hat: 'capback', hatCol: '#1f6f5c', build: .95, extra: '' } },
    { id: 'pietro', name: 'Don Pietro', role: 'Parroco di San Rocco', home: 'chiesa', tr: { cor: .5, loq: .7, avid: .1, legge: .9 }, sched: [[6, 'chiesa'], [10, 'piazza'], [12, 'chiesa'], [17, 'osteria'], [19, 'piazza'], [21, 'chiesa']], look: { skin: '#e1b995', top: '#15151c', bottom: '#15151c', hair: '#8a8580', hat: 'none', build: 1.0, extra: 'collar' } },
    { id: 'marcel', name: 'Marcel Fabre', role: 'Contrabbandiere marsigliese', home: 'miramare', faction: 'marsiglia', nocturnal: true, hp: 95, weapon: 'mitra', tr: { cor: .9, loq: .3, avid: .9, legge: 0 }, sched: [[0, 'pontile']], look: { skin: '#d9b08e', top: '#2a3a4a', bottom: '#1a1a22', hair: '#3a2a1a', hat: 'beanie', hatCol: '#1a1a22', build: 1.15, extra: '' } },
    { id: 'jeanluc', name: 'Jean-Luc Bonnet', role: 'Contrabbandiere marsigliese', home: 'miramare', faction: 'marsiglia', nocturnal: true, hp: 85, weapon: 'pistola', tr: { cor: .8, loq: .4, avid: .8, legge: 0 }, sched: [[0, 'pontile']], look: { skin: '#e8c8a8', top: '#7a2a2a', bottom: '#20202a', hair: '#c8a060', hat: 'none', build: 1.0, extra: 'shades' } },
    { id: 'didier', name: 'Didier Roux', role: 'Contrabbandiere marsigliese', home: 'miramare', faction: 'marsiglia', nocturnal: true, hp: 85, weapon: 'mitra', tr: { cor: .85, loq: .3, avid: .8, legge: 0 }, sched: [[0, 'pontile']], look: { skin: '#c89a78', top: '#3a4a2a', bottom: '#20202a', hair: '#111', hat: 'capback', hatCol: '#223344', build: 1.1, extra: 'moustache' } },
    { id: 'carla', name: 'Agente Carla Russo', role: 'Polizia di Stato', home: 'commissariato', hp: 100, weapon: 'pistola', tr: { cor: .8, loq: .5, avid: .2, legge: 1 }, sched: [[0, 'commissariato']], cop: true, look: { skin: '#e6c0a0', top: '#23355e', bottom: '#1b2440', hair: '#2a1d14', hat: 'police', build: 1.0, extra: 'belt' } },
    { id: 'ferri', name: 'Agente Ferri', role: 'Polizia di Stato', home: 'commissariato', hp: 100, weapon: 'pistola', tr: { cor: .7, loq: .4, avid: .6, legge: .8 }, sched: [[0, 'commissariato']], cop: true, standby: true, look: { skin: '#c99a76', top: '#23355e', bottom: '#1b2440', hair: '#111', hat: 'police', build: 1.15, extra: 'belt,moustache' } },
  ];
  const PASSANTI = [['Franca Riva', '#8c6a4f'], ['Mimmo Serra', '#5a6e8c'], ['Ada Colombo', '#9a5b7a'], ['Gigi Longo', '#6d7b4a'], ['Teresa Fumagalli', '#7a4f3a'], ['Paolo Greco', '#4a6a6e']];
  const FRIENDS = [['gino', 'tonino'], ['gino', 'marta'], ['marta', 'rosa'], ['marta', 'pietro'], ['rosa', 'pietro'], ['wu', 'rosa'], ['elena', 'nico'], ['beppe', 'gino'], ['sandro', 'nico'], ['lucia', 'carla'], ['beppe', 'tonino'], ['elena', 'lucia'], ['lucia', 'marta'], ['carla', 'ferri'], ['wu', 'lucia'], ['sandro', 'rocco'], ['sandro', 'tano'], ['rocco', 'tano'], ['marcel', 'jeanluc'], ['marcel', 'didier'], ['jeanluc', 'didier']];
  const PATROL = ['commissariato', 'lungomare', 'piazza', 'vico', 'calata', 'bar', 'fontana', 'piazzetta', 'osteria'];
  const PUBLIC = ['piazza', 'fontana', 'calata', 'vico', 'lungomare', 'osteria', 'bar', 'wu', 'flipper', 'molo', 'fiori', 'piazzetta'];
  const DRIVER_LOOKS = [
    { skin: '#e0b894', top: '#6a5a4a', bottom: '#2a2a33', hair: '#3a2a1a', hat: 'none', build: 1.05, extra: 'moustache' },
    { skin: '#f0cfb2', top: '#a04a6a', bottom: '#2a2a33', hair: '#6a3a1a', hat: 'long', build: .9, extra: '' },
    { skin: '#c99a76', top: '#3a5a7a', bottom: '#2a2a33', hair: '#111', hat: 'flat', hatCol: '#3a3a44', build: 1.1, extra: '' },
    { skin: '#dcae88', top: '#e0d8c8', bottom: '#3a3a44', hair: '#888', hat: 'none', build: 1.0, extra: 'glasses' },
  ];

  const SEV = { vandalismo: .35, scippo: .5, aggressione: .75, rapina: .85, furto_vespa: .6, furto_auto: .65, investimento: .7, corruzione: .4, lavoro: .4, spari: .88, ferimento: .95, omicidio: 1, esplosione: .95, molotov: .9 };
  const NOISE = { vandalismo: 8, scippo: 3, aggressione: 12, rapina: 22, furto_vespa: 10, furto_auto: 12, investimento: 14, corruzione: 2, lavoro: 0, spari: 34, ferimento: 34, omicidio: 34, esplosione: 70, molotov: 16 };
  const NEG = { vandalismo: 1, scippo: 1, aggressione: 1, rapina: 1, furto_vespa: 1, furto_auto: 1, investimento: 1, corruzione: 1, spari: 1, ferimento: 1, omicidio: 1, esplosione: 1, molotov: 1 };
  const LABEL = { vandalismo: 'Vetrina rotta', scippo: 'Scippo', aggressione: 'Aggressione', rapina: 'Rapina', furto_vespa: 'Furto di Vespa', furto_auto: 'Furto d\'auto', investimento: 'Investimento', corruzione: 'Corruzione', lavoro: 'Lavoro onesto', spari: 'Spari', ferimento: 'Ferimento', omicidio: 'Omicidio', esplosione: 'Esplosione', molotov: 'Molotov' };
  const ESCALATE = { scippo: 'aggressione', investimento: 'aggressione', ferimento: 'omicidio' };
  // agganci per i moduli esterni (Risacca): create, think, move, step, verb
  const HOOKS = {};
  // [logica] LA CATENA DEI CERVELLI, letta da una lista (squadra/logica/ANALISI.md §5, RICERCA.md R1). Chi decide che cosa fa un NPC era
  // l'ordine dei <script>: ognuno avvolgeva HOOKS.think e il primo dall'esterno che diceva «è mio» se lo prendeva. Ora i cervelli si
  // iscrivono con G.cervello({ nome, think, rango }) e l'ordine è CATENA, qui: lo stesso di prima (vievive ⊃ scontri ⊃ ordine ⊃
  // convivenza ⊃ fazioni ⊃ azioni ⊃ popolo), poi HOOKS.think (la Risacca, la base), poi il motore (think qui sotto).
  // I RANGHI (la «dual utility» di Dill: prima la categoria, poi l'ordine): ogni cervello vale il suo posto in CATENA (70 … 10); un
  // cervello può dire per un NPC un rango diverso (rango(st, n) → numero, o null per il suo posto). Oggi una regola sola:
  //   cede  15   l'agente di ordine.js fuori servizio (o in borghese, o in caserma ad aspettare) che ha un piano di azioni.js
  //              (pop.emer: ripulire il muro, andare da qualcuno) lo fa: prima ordine se lo teneva e il piano non partiva mai.
  // think(st, n, base): base() è il resto della catena (HOOKS.think), per chi la vuole consultare prima di sé (popolo, da vicino);
  // chi l'ha consultata decide per ultimo.
  const CATENA = ['vievive', 'scontri', 'ordine', 'convivenza', 'fazioni', 'azioni', 'popolo'];
  const RANGHI = { cede: 15 };
  const CERVELLI = [];
  function cervello(c) {
    if (!c || !c.nome || typeof c.think !== 'function') return;
    const i = CERVELLI.findIndex(x => x.nome === c.nome); if (i >= 0) CERVELLI.splice(i, 1);
    const k = CATENA.indexOf(c.nome); c.posto = k >= 0 ? (CATENA.length - k) * 10 : 5;   // chi non è in CATENA viene dopo, nell'ordine in cui si iscrive
    CERVELLI.push(c); CERVELLI.sort((a, b) => b.posto - a.posto);
  }
  const CV_ORD = [];
  function pensaCervelli(st, n) {
    let L = CERVELLI, mosso = false;
    for (const c of CERVELLI) { const r = c.rango ? c.rango(st, n) : null; c.__r = r === null || r === undefined ? c.posto : r; if (c.__r !== c.posto) mosso = true; }
    if (mosso) { CV_ORD.length = 0; for (const c of CERVELLI) CV_ORD.push(c); CV_ORD.sort((a, b) => b.__r - a.__r || b.posto - a.posto); L = CV_ORD; }
    let usata = false; const base = () => { usata = true; return !!(HOOKS.think && HOOKS.think(st, n)); };
    for (const c of L) { if (c.think(st, n, base)) { n.__cervello = c.nome; return true; } if (usata) return false; }
    if (base()) { n.__cervello = 'base'; return true; }
    return false;
  }

  // ---------------- STATO ----------------
  function create(seed) {
    restoreMap(); applyLayout();
    const rng = makeRng(seed || 1986);
    const st = {
      rng, t: START_T, clock: 0, nextId: 1, over: null, debt: DEBT, deadline: END_T, slowmo: 0, hitstop: 0, shake: 0,
      player: { x: 0, y: 0, face: -Math.PI / 2, money: 20, arrests: 0, vehicle: null, carrying: null, speed: 0, anim: 0, stun: 0, hp: 100, hurtT: -99, arms: { pugni: {} }, cur: 'pugni', cool: 0, reload: 0, bloom: 0, punch: 0, kills: 0 },
      npcs: [], vehicles: [], pickups: [], proj: [], fires: [], fx: [], sfx: [], wallHits: {}, facadeHits: {}, breaches: 0, rooms: [],
      events: [], log: [], feed: [], links: [], timers: [], chats: {}, job: null, jobCd: {}, lastSeen: null, chase: false, moments: [], robbed: {},
      hazards: [], shotEv: null, copKilled: false, reinf: null, reinfCd: 0, pendingEnd: null, hitMark: null, kick: null, panicAt: -99, drvN: 0,
    };
    const pl = st.player; { const q = parkSpot(PLACES.calata.x - 4, PLACES.calata.y, true); pl.x = q.x; pl.y = q.y; }
    CAST.forEach(c => st.npcs.push(makeNpc(st, JSON.parse(JSON.stringify(c)))));
    PASSANTI.forEach(([name, col], i) => {
      const home = ['stella', 'aurora', 'mare'][i % 3];
      const pick = () => PUBLIC[Math.floor(rng() * PUBLIC.length)];
      const sched = [[7, pick()], [10, pick()], [13, pick()], [16, pick()], [18, pick()], [20, pick()], [22, home]];
      const skins = ['#e6c2a2', '#c99a76', '#dcb08c', '#b8845e'];
      st.npcs.push(makeNpc(st, { id: 'p' + i, name, role: 'Abitante del quartiere', home, tr: { cor: .3 + rng() * .5, loq: .4 + rng() * .5, avid: .2 + rng() * .6, legge: .3 + rng() * .6 }, sched, passante: true,
        look: { skin: skins[i % 4], top: col, bottom: '#2a2a33', hair: ['#2a1d14', '#555', '#b58a58', '#111'][i % 4], hat: ['none', 'flat', 'long', 'none', 'bun', 'fedora'][i], hatCol: '#3a3a44', build: .9 + rng() * .3, extra: '' } }));
    });
    // veicoli parcheggiati vicino ai loro luoghi, fuori dalla carreggiata
    const V = (id, kind, place, dx, dy, ang, color, owner, extra) => { const pl = PLACES[place]; if (!pl) return; const q = parkSpot(pl.x + (dx || 0), pl.y + (dy || 0), false, st, kind, ang); st.vehicles.push(makeVehicle(st, Object.assign({ id, kind, x: q.x, y: q.y, ang, color, owner }, extra || {}))); };
    V('v_beppe', 'vespa', 'officina', 2, 1, 0, '#e8d9a8', 'beppe');
    V('v_osteria', 'vespa', 'osteria', 3, 1, Math.PI, '#58b8a6', 'tonino');
    V('v_miramare', 'vespa', 'miramare', 3, 1, 0, '#d8473f', 'lucia');
    V('v_bar', 'vespa', 'bar', -3, 1, 0, '#8ab4e8', 'gino');
    V('v_sandro', 'bursley', 'magazzino', 5, 2, Math.PI / 2, '#16161c', 'sandro');
    V('v_ape', 'ape', 'calata', 6, 0, 0, '#7a9ab0', 'tonino');
    V('pk_benzina', 'cinquecento', 'benzina', 3, 2, 0, '#f4a6c0');
    V('pk_lido', 'vespa', 'spiaggia', -4, -3, 0, '#ff9ec7');
    V('pk_flamingo', 'ritmo', 'flamingo', 4, 2, 0, '#3cc7b8');
    V('pk_oceano', 'giulia', 'oceano', 4, 2, Math.PI, '#f2ead6');
    V('pk_miramare', 'rx7', 'miramare', -4, 2, 0, '#f2f2f2');
    V('pk_disco', 'gtr', 'disco', 4, 2, Math.PI, '#2a4ad8');
    V('pk_cantiere', 'ape', 'cantiere', 4, 2, Math.PI / 2, '#e8c35a');
    V('pk_cinema', 'vespa', 'cinema', 3, 1, Math.PI, '#b8e0ff');
    V('pk_camion', 'camion', 'cantiere', -8, 3, 0, '#c8642a');
    V('pk_furgone', 'furgone', 'magazzino', -6, 2, 0, '#e8e0d0');
    V('pk_masseria', 'fuoristrada', 'masseria', 4, 3, 0, '#5a6a3a');
    V('pk_sg', 'cinquecento', 'sangiacomo', 5, 3, 0, '#c8b040');
    V('gr_camp1', 'campagnola', 'commissariato', 4, 3, 0, '#5c6650', null, { military: true });
    V('gr_camp2', 'campagnola', 'rocca', -6, 4, 0, '#5c6650', null, { military: true });
    V('gr_blind', 'blindato', 'rocca', 8, 4, Math.PI / 2, '#4a5446', null, { military: true });
    V('gr_camp3', 'campagnola', 'poligono', 4, 2, 0, '#6a6a50', null, { military: true });
    // [costa] le barche che si possono prendere: i gozzi, le lance e i motoscafi ormeggiati ai pontili (World.SEA.moorings con drive)
    if (SEA) SEA.moorings.forEach((m, k) => { if (m.drive) st.vehicles.push(makeVehicle(st, { id: 'bt' + k, kind: m.kind, x: m.x, y: m.y, ang: m.ang, color: m.col || null, moored: m.at })); });
    // [arcipelago] chi vive sulle isole: i soldati delle basi della Tutela, i guerrieri della tribù, gli isolani dei villaggi.
    // Restano attorno al loro accampamento (sched: un posto solo); niente vita quotidiana (non hanno n.pop).
    if (SEA && SEA.camps) SEA.camps.forEach(C => {
      const SOLD = ['Brega', 'Ferri', 'Calò', 'Dessì', 'Manca', 'Orrù', 'Spano', 'Zedda'], TRIB = ['il Tatuato', 'Denti di Squalo', 'Mano Rossa', 'Occhio di Sale', 'la Corteccia', 'il Fumo', 'il Muto', 'la Lancia', 'il Vecchio', 'Pelle di Lucertola'], ISOL = ['Nanni', 'Peppa', 'Tore', 'Mimmia', 'Bastiano', 'Rina'];
      for (let k = 0; k < C.n; k++) {
        const base = C.type === 'base', trib = C.type === 'tribu', skin = ['#d8b08a', '#c49a74', '#a87a56', '#8a5e3e', '#e2c2a2'][(k * 3 + C.id.length) % 5];
        const c = base ? { name: 'Soldato ' + SOLD[k % SOLD.length], role: 'Soldato della Tutela, di guardia all\'' + C.name.toLowerCase().replace(/^(presidio|batteria|stazione)/, m => m), weapon: k % 3 === 2 ? 'pistola' : 'mitra', hp: 80, look: { skin, top: '#4e5640', bottom: '#3c4232', hair: '#1e1a16', hat: 'beanie', hatCol: '#3c4232', build: 1.05, extra: '' } }
          : trib ? { name: TRIB[k % TRIB.length][0].toUpperCase() + TRIB[k % TRIB.length].slice(1), role: 'Guerriero della tribù dell\'Isola Grande del Sud (dicono che mangino gli uomini)', weapon: 'coltello', hp: 70, look: { skin, top: k % 2 ? '#7a4a2a' : '#a86a3a', bottom: '#4a3420', hair: '#141008', hat: 'none', build: 1.1, extra: '' } }
          : { name: ISOL[k % ISOL.length] + ' dell\'isola', role: 'Isolano di ' + C.name, hp: 50, look: { skin, top: ['#c8b890', '#7a9ab0', '#b86a4a'][k % 3], bottom: '#3a3a44', hair: '#2a2018', hat: k % 2 ? 'flat' : 'none', hatCol: '#5a4a3a', build: .95, extra: '' } };
        const n = makeNpc(st, Object.assign({ id: 'isola_' + C.id + '_' + k, home: C.place, tr: { cor: base ? .7 : trib ? .9 : .3, loq: .3, avid: .3, legge: base ? 1 : 0 }, sched: [[0, C.place]], faction: C.faction || undefined, passante: !C.faction }, c));
        const a = k / C.n * 6.283, pl = PLACES[C.place]; n.x = pl.x + Math.cos(a) * 3; n.y = pl.y + Math.sin(a) * 3; if (!walkM(n.x, n.y)) { n.x = pl.x; n.y = pl.y; }
        n.camp = C; n.isola = true; st.npcs.push(n);
      }
    });
    // traffico lungo le strade dell'isola, nei due sensi di marcia
    const TR = [['rx7', '#e8e8e8'], ['cinquecento', '#f3c6d4'], ['ritmo', '#b8302a'], ['bursley', '#c87a20'], ['giulia', '#2f4a3a'], ['cinquecento', '#6ab8c8'], ['ritmo', '#f2e2a0'], ['giulia', '#efe6d2'], ['ritmo', '#7fd0b0'], ['cinquecento', '#d86a4a'], ['furgone', '#d8d0c0'], ['ape', '#9ab07a'], ['camion', '#3a6a9a'], ['ritmo', '#c8c8d0']];
    const laneIx = id => Math.max(0, LANES.findIndex(l => l.id === id));
    const plan = [['litoranea', .02, 1], ['litoranea', .14, -1], ['litoranea', .3, 1], ['litoranea', .45, -1], ['litoranea', .61, 1], ['litoranea', .77, -1], ['litoranea', .9, 1], ['monte', .3, 1], ['macchia', .5, -1], ['deserto', .4, 1], ['porto', .5, -1], ['nord', .4, 1]];
    plan.forEach(([lid, f, dir], i) => {
      const L = LANES[laneIx(lid)], s = L.L * f, q = lanePos(L, s, dir), [kind, color] = TR[i % TR.length];
      st.vehicles.push(makeVehicle(st, { id: 'tr' + i, kind, x: q.x, y: q.y, ang: q.ang, color, traffic: true, dir, lane: { i: laneIx(lid), s, dir }, speed: 6, driverLook: DRIVER_LOOKS[i % DRIVER_LOOKS.length] }));
    });
    // oggetti da raccogliere
    const P = (kind, place, dx, dy, extra) => { const pl = PLACES[place]; if (!pl) return; const q = parkSpot(pl.x + dx, pl.y + dy, true); st.pickups.push(Object.assign({ id: st.nextId++, kind, x: q.x, y: q.y, takenAt: null, respawn: null }, extra || {})); };
    P('pistola', 'molo', 0, 2, { ammo: 30, respawn: 240 });
    P('lupara', 'magazzino', -4, 3, { ammo: 10, respawn: 300 });
    P('molotov', 'vico', 2, 2, { ammo: 3, respawn: 180 });
    P('munizioni', 'cantiere', 3, 3, { ammo: 30, respawn: 150 });
    P('salute', 'ambulatorio', 2, 2, { respawn: 120 });
    P('salute', 'sangiacomo', 2, 2, { respawn: 150 });
    P('valigetta', 'pontile', 0, 3, { amount: 200, nightOnly: true });
    placeHazards(st);
    addLog(st, 'Porto Vecchio, 1986. Sei fuori da ieri. Lo Squalo rivuole i suoi 500.000 lire entro l\'alba di giovedì.', 'info');
    if (HOOKS.create) HOOKS.create(st);
    return st;
  }
  function makeVehicle(st, o) {
    const K = VK[o.kind];
    return Object.assign({ speed: 0, hp: K.hp, rider: null, traffic: false, stolen: false, lent: false, mine: false, hidden: false, burning: 0, wreck: false, siren: false, crew: [], lastHitBy: null, honk: 0, stuck: 0 }, o);
  }
  function makeNpc(st, c) {
    const n = Object.assign(c, {
      first: c.id === 'pietro' ? 'Don Pietro' : c.name.replace('Agente ', '').split(' ')[0],
      x: 0, y: 0, face: st.rng() * 6.28, path: [], goal: null, goalPlace: null, wait: 0, inside: false, stun: 0, jailedUntil: 0,
      mem: [], reported: {}, action: { name: 'routine', scores: [], why: '', since: 0 }, thinkAt: st.rng() * .3, bark: null, barkCd: 0,
      op: { fear: 0, trust: 0, grudge: 0 }, alert: 0, bribed: false, framedAngry: false, speedNow: 0, anim: st.rng() * 10, gesture: 0,
      hp: c.hp || 60, maxHp: c.hp || 60, dead: false, hitT: -99, panic: 0, fleeFrom: null, aggro: false, cool: 0, mag: c.weapon ? WEAPONS[c.weapon].mag : 0, reloadT: 0, burst: 0, react: 0, seenP: null, strafe: 1, strafeT: 0, burn: 0, warned: false,
    });
    if (c.id === 'sandro') n.first = 'Sandro';
    const p = PLACES[placeFor(st, n)] || PLACES[n.home];
    n.x = p.x + (st.rng() - .5) * 3; n.y = p.y + (st.rng() - .5) * 2;
    if (!walkM(n.x, n.y)) { n.x = p.x; n.y = p.y; }
    doveInstalla(n);   // [vita1] C2
    if (n.standby || (n.nocturnal && !isNight(st))) { n.inside = true; n.action.name = 'dentro'; }
    return n;
  }

  const byId = (st, id) => st.npcs.find(n => n.id === id);
  function nameOf(st, id) { if (id === 'player') return PLAYER_NAME; if (id === 'ignoto') return 'qualcuno'; if (id === 'automobilista') return 'un automobilista'; const n = byId(st, id); return n ? n.first : '?'; }
  function rel(a, b) { if (!a || !b) return .25; for (const [x, y] of FRIENDS) if ((x === a && y === b) || (x === b && y === a)) return .8; return .25; }
  const hour = st => Math.floor(st.t / 60) % 24;
  const day = st => Math.floor(st.t / 1440) + 1;
  const isNight = st => { const h = hour(st); return h >= 20 || h < 6; };
  const clockStr = t => String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const DAYS = ['martedì', 'mercoledì', 'giovedì', 'venerdì'];
  const dayName = t => DAYS[Math.floor(t / 1440)] || '';
  function placeFor(st, n) {
    if (n.cop) return n.standby ? 'commissariato' : PATROL[Math.floor(st.t / 40) % PATROL.length];
    const h = hour(st); let cur = n.sched[n.sched.length - 1][1];
    for (const [s, p] of n.sched) if (h >= s) cur = p;
    if (n.nocturnal && !isNight(st)) return n.home;
    return cur;
  }
  function addLog(st, text, kind, eventId) { st.log.unshift({ t: st.t, text, kind, eventId }); if (st.log.length > 120) st.log.pop(); }
  function feed(st, text, kind) { if (st.feed.some(f => f.text === text)) return; st.feed.unshift({ text, kind, until: st.clock + 6 }); if (st.feed.length > 5) st.feed.pop(); }
  const alive = n => !n.dead;

  // ---------------- PERCEZIONE E MEMORIA ----------------
  const visionRange = st => isNight(st) ? 11 : 15;
  function canSee(st, n, x, y, k) {
    if (n.dead || n.inside || n.stun > 0 || n.jailedUntil > st.t) return false;
    const d = dist(n.x, n.y, x, y);
    if (d > visionRange(st) * (k || 1)) return false;
    if (d > 2.2 && Math.abs(angDiff(Math.atan2(y - n.y, x - n.x), n.face)) > 1.15) return false;
    return los(n.x, n.y, x, y);
  }
  const seesPlayer = (st, n) => !st.player.indoor && !(st.player.lv && st.player.lv.k === 'ug') && canSee(st, n, st.player.x, st.player.y, st.player.sneak && !st.player.vehicle ? .5 : 1); // strisciando ti vedono solo da vicino
  function seesPlayerCombat(st, n) { // in combattimento si guarda intorno
    if (n.dead || n.inside || n.stun > 0 || st.player.indoor) return false;
    const d = dist(n.x, n.y, st.player.x, st.player.y);
    if (n.camp && n.aggro && d < 24) return true;   // [arcipelago] sulle isole, una volta scoperto, ti seguono anche a orecchio (giungla e capanne non nascondono)
    return d < (isNight(st) ? 17 : 22) && los(n.x, n.y, st.player.x, st.player.y);
  }
  const fresh = (st, m) => Math.max(.35, Math.exp(-(st.t - m.t) / (60 * 24)));
  const weight = (st, m) => (SEV[m.type] || .5) * m.conf * fresh(st, m);

  function addMemory(st, n, m) {
    if (n.dead) return null;
    const ex = n.mem.find(k => k.eventId === m.eventId);
    if (ex) {
      let ch = false;
      if (ex.actor === 'ignoto' && m.actor !== 'ignoto') { ex.actor = m.actor; ex.framedBy = m.framedBy; if (m.source !== 'visto') { ex.source = m.source; ex.via = m.via || []; } ch = true; }
      else if (ex.actor !== m.actor && m.actor !== 'ignoto' && ex.source !== 'visto' && m.conf > ex.conf + .08) { ex.actor = m.actor; ex.framedBy = m.framedBy; ex.via = m.via; ex.source = m.source; ch = true; }
      if (m.source === 'visto' && ex.source !== 'visto') { ex.source = 'visto'; ex.via = []; ex.actor = m.actor; ex.distorted = false; ex.type = ex.trueType; ex.framedBy = null; ch = true; }
      if (m.conf > ex.conf + .05) { ex.conf = m.conf; ch = true; }
      if (ch) onLearn(st, n, ex);
      return ch ? ex : null;
    }
    const mm = Object.assign({ id: st.nextId++, via: [], distorted: false, silenced: false, closed: false, framedBy: null }, m);
    if (n.cop && mm.actor === 'player' && st.casiChiusi && st.casiChiusi[mm.eventId] !== undefined) mm.closed = true;   // [logica] un caso già chiuso arriva chiuso
    mm.trueType = mm.trueType || mm.type;
    n.mem.push(mm);
    if (n.mem.length > 30) { n.mem.sort((a, b) => weight(st, b) - weight(st, a)); n.mem.length = 30; }
    onLearn(st, n, mm);
    return mm;
  }
  function onLearn(st, n, m) {
    if (m.actor === n.id && m.framedBy === 'player' && !n.framedAngry) {
      n.framedAngry = true;
      feed(st, `${n.first} ha scoperto che vai dicendo in giro che è stato lui.`, 'bad');
      addLog(st, `${clockStr(st.t)} · ${n.name} sa che l'hai incastrato.`, 'bad');
    }
    // chi viene a sapere che hai fatto del male a uno dei suoi, ti dà la caccia
    if (n.faction && m.actor === 'player' && (m.type === 'ferimento' || m.type === 'omicidio') && byId(st, m.target) && byId(st, m.target).faction === n.faction) aggroFaction(st, n.faction);
    if (n.cop && (SEV[m.type] || 0) >= .7 && !m.distorted) {   // [logica] e mai una voce gonfiata strada facendo (ESCALATE: lo scippo che diventa «aggressione»); la radio della questura porta i fatti gravi; uno scippo resta di chi l'ha visto o denunciato (le chiusure le fa closePoliceCases per tutti)
      st.npcs.filter(k => k.cop && k !== n && !k.dead).forEach(other => {
        if (other.mem.find(k => k.eventId === m.eventId && k.actor === m.actor)) return;
        const c = Object.assign({}, m); delete c.id; c.source = 'radio'; c.via = (m.via || []).concat([n.first]);
        const ex = other.mem.find(k => k.eventId === m.eventId);
        if (!ex) other.mem.push(Object.assign({ id: st.nextId++ }, c));
        else if (ex.actor !== m.actor || ex.closed !== m.closed) Object.assign(ex, { actor: m.actor, framedBy: m.framedBy, closed: m.closed, silenced: m.silenced && ex.silenced });
      });
    }
  }

  function perceive(st, n, ev, spotlight) {
    if (n.dead || n.inside || n.jailedUntil > st.t) return;
    const base = { eventId: ev.id, type: ev.type, target: ev.target, owner: ev.owner, place: ev.place, shop: ev.shop, t: ev.t, accepted: ev.accepted };
    if (n.id === ev.target || (ev.type === 'rapina' && n.shop === ev.shopId)) {
      if (ev.type === 'scippo') {
        const noticed = seesPlayer(st, n) || st.rng() < .3;
        if (noticed) addMemory(st, n, Object.assign(base, { actor: ev.actor || 'player', conf: .95, source: 'visto' }));
        else st.timers.push({ at: st.t + 20, kind: 'discover', npc: n.id, ev: ev.id });
      } else addMemory(st, n, Object.assign(base, { actor: ev.actor || 'player', conf: 1, source: 'visto' }));
      return;
    }
    const other = ev.actor && ev.actor !== 'player';
    if (other && n.id === ev.actor) return;
    if (canSee(st, n, ev.x, ev.y) && (other || seesPlayer(st, n))) {
      addMemory(st, n, Object.assign(base, { actor: ev.actor || 'player', conf: isNight(st) ? .82 : .95, source: 'visto' }));
      if (NEG[ev.type] && spotlight) spotlight.push(n);
    } else if (dist(n.x, n.y, ev.x, ev.y) <= ev.noise && ev.noise >= 8) {
      addMemory(st, n, Object.assign(base, { actor: 'ignoto', conf: .45, source: 'sentito' }));
      n.face = Math.atan2(ev.y - n.y, ev.x - n.x);
      st.timers.push({ atClock: st.clock + .8, kind: 'glance', npc: n.id, ev: ev.id });
    }
  }

  function emit(st, type, extra) {
    const p = st.player;
    const ev = Object.assign({ id: st.nextId++, type, actor: 'player', target: null, x: p.x, y: p.y, t: st.t, sev: SEV[type], noise: NOISE[type] * (p.sneak && !p.vehicle ? .4 : 1) }, extra || {});
    ev.place = nearestPlace(ev.x, ev.y).name;
    st.events.unshift(ev); if (st.events.length > 60) st.events.pop();
    const spot = [];
    st.npcs.forEach(n => perceive(st, n, ev, spot));
    const quiet = st.clock - (st.lastMomentAt || -99) < 14 || st.clock - (st.lastShotAt || -99) < 4;
    if (NEG[ev.type] && ev.type !== 'corruzione' && ev.type !== 'spari' && !quiet && ev.actor === 'player') {
      const named = spot.filter(n => !n.faction || !n.aggro).slice(0, 3);
      if (named.length) { st.moments.push({ kind: 'witness', npcs: named.map(n => n.id), until: st.clock + 1.6, ev: ev.id });
        const grave = !(typeof Cinema !== 'undefined' && Cinema.F.momenti) || ['omicidio', 'ferimento', 'rapina', 'esplosione', 'investimento', 'molotov'].includes(ev.type);   // [cinema] LA GERARCHIA: il rallentatore solo per i fatti grossi; uno scippo, un graffito, un'auto rubata si scrivono e basta (prima ogni testimone fermava il mondo come un'uccisione)
        if (grave) st.slowmo = .8; st.lastMomentAt = st.clock; }
    }
    if (['omicidio', 'esplosione', 'rapina'].includes(type)) feed(st, `Radio Porto: ${LABEL[type].toLowerCase()} a ${ev.place}.`, 'radio');
    return ev;
  }
  function panicAround(st, x, y, r, secs) {
    st.panicAt = st.clock;
    st.npcs.forEach(n => {
      if (n.dead || n.inside || n.cop || n.faction) return;
      const d = dist(n.x, n.y, x, y); if (d > r) return;
      if (d > r * .55 && !los(n.x, n.y, x, y)) return;
      // [passo] chi sta già scappando continua; gli altri prima si fermano, si girano a guardare, poi reagiscono (ognuno coi suoi tempi)
      if (n.panic > 0) { n.panic = Math.max(n.panic, secs * (1.2 - n.tr.cor * .5)); n.fleeFrom = { x, y }; return; }
      if (n.alarm && n.alarm.react > st.clock) return;
      n.alarm = { x, y, d, r, secs, t0: st.clock, react: st.clock + .3 + st.rng() * .55 + (1 - n.tr.cor) * .25 + d / 70 };
    });
  }
  // [passo] il momento fra il rumore e la reazione: fermo, la testa e poi il corpo verso il rumore; poi si scappa, o (chi ha
  // coraggio ed è lontano) si resta a guardare
  function alarmStep(st, n, dt) {
    const A = n.alarm; if (!A) return false;
    const look = Math.atan2(A.y - n.y, A.x - n.x);
    if (st.clock < A.react) { n.speedNow = 0; n.face += angDiff(look, n.face) * Math.min(1, dt * (st.clock - A.t0 > .25 ? 7 : 2)); return true; }
    n.alarm = null;
    if (n.tr.cor > .72 && A.d > A.r * .5 && st.rng() < .6) { n.wait = 1.5 + st.rng() * 2; n.face = look; if (st.clock > n.barkCd) { say(st, n, ['Che succede laggiù?', 'Ma cosa…', 'Hai sentito?'][Math.floor(st.rng() * 3)], 2); n.barkCd = st.clock + 4; } return false; }
    if (st.clock > n.barkCd) say(st, n, ['Sparano!', 'Aiuto!', 'Tutti giù!', 'Madonna santa!', 'Scappate!'][Math.floor(st.rng() * 5)], 2);
    n.panic = Math.max(n.panic, A.secs * (1.2 - n.tr.cor * .5)); n.fleeFrom = { x: A.x, y: A.y }; n.path = [];
    return false;
  }

  // ---------------- FAZIONI E POLIZIA ----------------
  function aggroFaction(st, f) {
    let first = false;
    st.npcs.forEach(n => { if (n.faction === f && !n.dead && !n.aggro) { n.aggro = true; first = true; n.inside = false; if (n.action.name === 'dentro') n.action.name = 'routine'; } });
    if (first) {
      if (f === 'squalo') { feed(st, 'Gli uomini dello Squalo ti danno la caccia.', 'bad'); addLog(st, `${clockStr(st.t)} · Gli uomini dello Squalo ti danno la caccia.`, 'bad'); }
      if (f === 'marsiglia') { feed(st, 'I Marsigliesi aprono il fuoco.', 'bad'); }
      if (f === 'isola:tribu') { feed(st, 'La tribù ti ha visto: arrivano coi coltelli.', 'bad'); addLog(st, `${clockStr(st.t)} · Sull'Isola Grande del Sud la tribù ti dà la caccia.`, 'bad'); }
      else if (f.startsWith('isola:')) { feed(st, 'I soldati della Tutela aprono il fuoco.', 'bad'); addLog(st, `${clockStr(st.t)} · Ti hanno sparato i soldati della base sull'isola.`, 'bad'); }
    }
  }
  function hostile(st, n) {
    if (n.dead || n.jailedUntil > st.t) return false;
    if (n.cop) return wantedLevel(st) >= 2;
    if (n.faction === 'squalo') { const s = byId(st, 'sandro'); return n.aggro || n.framedAngry || (s && s.framedAngry) || (s && s.dead); }
    if (n.faction === 'marsiglia') return n.aggro;
    if (n.faction && n.faction.startsWith('isola:')) return n.aggro;   // [arcipelago] soldati delle basi e guerrieri della tribù
    return false;
  }
  function wantedLevel(st) {
    let a = 0; st.npcs.forEach(n => { if (n.cop && !n.dead) { opinions(st, n); a = Math.max(a, n.alert); } });
    let lv = a < .45 ? 0 : a < .8 ? 1 : a < .93 ? 2 : 3;
    if (lv > 0 && (st.copKilled || st.player.kills >= 3)) lv = Math.min(4, Math.max(3, lv + 1));
    if (HOOKS.wantedCap) lv = HOOKS.wantedCap(st, lv);   // [scontri] in piazza, con le bottiglie, si rischia la cella e non il piombo
    return lv;
  }

  // ---------------- AZIONI DEL GIOCATORE ----------------
  function nearestNpc(st, range) {
    let best = null, bd = range || 1.8;
    for (const n of st.npcs) { if (n.dead || n.inside || n.jailedUntil > st.t) continue; const d = dist(n.x, n.y, st.player.x, st.player.y); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  function vehDist(st, v) { const K = VK[v.kind], q = vLocal(v, st.player.x, st.player.y); return Math.hypot(Math.max(0, Math.abs(q.lx) - K.len / 2), Math.max(0, Math.abs(q.ly) - K.wid / 2)); }
  // [porte] cosa fa il tasto azione (F) a piedi: entra dalla porta che hai davanti, se la guardi o se è più vicina del mezzo; se no il mezzo
  function actionKey(st) { const p = st.player; if (p.vehicle) return 'veicolo'; const D = doorFront(st, [Math.cos(p.face), Math.sin(p.face)]); if (!D) return 'veicolo'; const v = nearestVehicle(st, 1.8); return !v || D.dot > .5 || D.d < vehDist(st, v) ? 'porta' : 'veicolo'; }   // guardando la porta, la porta
  function nearestVehicle(st, range) {
    let best = null, bd = 1e9; const p = st.player, fx = Math.cos(p.face || 0), fy = Math.sin(p.face || 0);
    for (const v of st.vehicles) { if (v.rider || v.hidden || v.wreck || v.burning) continue; const K = VK[v.kind], q = vLocal(v, st.player.x, st.player.y); const d = Math.hypot(Math.max(0, Math.abs(q.lx) - K.len / 2), Math.max(0, Math.abs(q.ly) - K.wid / 2)); if (d >= (range || 1.8)) continue;
      // [guida2] F prende il mezzo che guardi (e preferisce il tuo, o quello prestato, alla volante): prima il più vicino di un palmo
      let sc = d; if (GUIDA2) { const dx = v.x - p.x, dy = v.y - p.y, l = Math.hypot(dx, dy) || 1, dot = (dx * fx + dy * fy) / l; sc += (1 - dot) * .7 + (v.police ? .5 : 0) - (v.lent || v.mine ? .5 : 0); }
      if (sc < bd) { bd = sc; best = v; } }
    return best;
  }
  // [guida2] salire su questo mezzo è un furto? (main.js chiede conferma: F tenuto o premuto due volte, la volante con un avviso in più)
  const isTheft = v => !!v && !v.lent && !v.mine;
  function shopkeeperHere(st) {
    const n = nearestNpc(st, 2.4);
    if (n && n.shop && PLACES[n.shop] && dist(n.x, n.y, PLACES[n.shop].x, PLACES[n.shop].y) < 5) return n;
    return null;
  }
  function vehicleName(st, v) { if (v.kind === 'bmx') return 'la BMX'; if (VK[v.kind].art) return `${VK[v.kind].art} ${VK[v.kind].label.toLowerCase()}${v.owner ? ' di ' + nameOf(st, v.owner) : ''}`; if (v.kind === 'vespa') return `la Vespa${v.owner ? ' di ' + nameOf(st, v.owner) : ''}`; return `la ${VK[v.kind].label}${v.owner ? ' di ' + nameOf(st, v.owner) : ''}`; }
  function context(st) {
    const p = st.player, out = [];
    if (st.over) return out;
    if (p.vehicle) { const v = st.vehicles.find(k => k.id === p.vehicle); out.push({ key: 'F', label: v.kind === 'bmx' ? 'Scendi dalla BMX (torna in tasca)' : v.kind === 'vespa' ? 'Scendi dalla Vespa' : VK[v.kind].boat ? 'Scendi dalla barca' : 'Scendi dall\'auto' }); return out; }
    const n = nearestNpc(st, 2.2), v = nearestVehicle(st, 1.8), sk = shopkeeperHere(st);
    if (n) out.push({ key: 'T', label: `Parla con ${n.first}` });
    if (sk) out.push({ key: 'E', label: `Rapina ${PLACES[sk.shop].name}`, bad: true });
    else if (n && !n.cop && !n.faction) out.push({ key: 'E', label: `Scippa ${n.first}`, bad: true });
    const D = doorFront(st, [Math.cos(p.face), Math.sin(p.face)]);   // [porte] davanti a una porta (più vicina del mezzo): F entra
    if (D && (!v || D.dot > .5 || D.d < vehDist(st, v))) { const b = W0.BUILDINGS[D.bi]; out.push({ key: 'F', label: 'Entra' + (b.name ? ': ' + b.name : '') }); }
    else if (v) out.push({ key: 'F', label: (GUIDA2 && isTheft(v) ? 'Tieni: ' : '') + (v.lent ? 'Sali sulla Vespa di Beppe' : v.mine && VK[v.kind].boat ? `Sali sul${VK[v.kind].m0 ? '' : 'la'} ${VK[v.kind].label.toLowerCase()}` : v.traffic ? `Tira giù l'automobilista (${VK[v.kind].label})` : `Ruba ${vehicleName(st, v)}`), bad: !v.lent && !v.mine });
    return out;
  }

  function exitVehicle(st) {
    const p = st.player, v = st.vehicles.find(k => k.id === p.vehicle); if (!v) { p.vehicle = null; return; }
    if (Math.abs(v.speed) > 7 && !VK[v.kind].pocket) { p.stun = .7; damagePlayer(st, 12, v.ang + Math.PI, 'caduta'); }
    v.rider = null; p.vehicle = null;
    const r = VK[v.kind].r + .6;
    if (VK[v.kind].boat) {   // [costa] dalla barca si scende sul pontile o sulla riva più vicina; se non c'è, si finisce in acqua
      const K = VK[v.kind], ext = a => Math.abs(Math.cos(a - v.ang)) * K.len / 2 + Math.abs(Math.sin(a - v.ang)) * K.wid / 2; let done = false;
      for (let rr = .5; rr < 4.6 && !done; rr += .5) for (let k = 0; k < 16 && !done; k++) { const a = v.ang + k / 16 * Math.PI * 2, x = v.x + Math.cos(a) * (ext(a) + rr), y = v.y + Math.sin(a) * (ext(a) + rr); if (walkM(x, y)) { p.x = x; p.y = y; done = true; } }
      if (!done) { p.x = v.x + Math.cos(v.ang + Math.PI / 2) * (VK[v.kind].wid / 2 + .7); p.y = v.y + Math.sin(v.ang + Math.PI / 2) * (VK[v.kind].wid / 2 + .7); p.swim = true; }
    } else
    for (const off of [-Math.PI / 2, Math.PI / 2, Math.PI, 0]) {   // prima dal lato del guidatore, la sinistra
    const x = v.x + Math.cos(v.ang + off) * r, y = v.y + Math.sin(v.ang + off) * r; if (walkM(x, y)) { p.x = x; p.y = y; break; } }
    scaleVel(v, .3);
    if (VK[v.kind].pocket) st.vehicles = st.vehicles.filter(k => k !== v);   // [bmx] la pieghi e la rimetti in tasca
  }
  // [bmx] P: tira fuori la BMX dalla tasca e ci salti sopra; se ci sei già, scendi e la rimetti in tasca
  function bmx(st) {
    const p = st.player;
    if (st.over || p.stun > 0) return { ok: false };
    if (p.vehicle) { const v = st.vehicles.find(k => k.id === p.vehicle); if (v && v.kind === 'bmx') { exitVehicle(st); return { ok: true, msg: 'Pieghi la BMX e te la rimetti in tasca.' }; } return { ok: false, msg: 'Prima scendi da qui.' }; }
    if (p.indoor) return { ok: false, msg: 'Al chiuso la BMX resta in tasca.' };
    if (p.lv) return { ok: false, msg: 'Qui non c\'è spazio per pedalare.' };
    if (p.swim) return { ok: false, msg: 'In acqua? La BMX resta in tasca.' };
    if (p.carrying) return { ok: false, msg: 'Hai le mani occupate.' };
    if (!walkM(p.x, p.y)) return { ok: false, msg: 'Qui non ci stai, con la BMX.' };
    st.vehicles = st.vehicles.filter(k => k.kind !== 'bmx');
    const v = makeVehicle(st, { id: 'bmx', kind: 'bmx', x: p.x, y: p.y, ang: p.face, color: '#f0e2a8', mine: true, rider: 'player' });
    st.vehicles.push(v); p.vehicle = v.id; p.path = [];
    return { ok: true, msg: 'Tiri fuori la BMX dalla tasca e ci salti sopra.' };
  }
  function act(st, type) {
    const p = st.player, rng = st.rng;
    if (st.over || p.stun > 0) return { ok: false };
    if (type === 'porta') {   // [porte] il tasto azione davanti a una porta: si entra (l'edificio verso cui si guarda)
      const D = doorFront(st, [Math.cos(p.face), Math.sin(p.face)]); if (!D) return { ok: false, msg: 'Qui non c\'è una porta.' };
      return enterBuilding(st, D.bi, D.shop) ? { ok: true, msg: '' } : { ok: false, msg: 'Questa porta non si apre.' };
    }
    if (type === 'veicolo') {
      if (p.vehicle) { exitVehicle(st); return { ok: true, msg: '' }; }
      const v = nearestVehicle(st, 1.8); if (!v) return { ok: false, msg: 'Nessun mezzo qui vicino.' };
      if (v.traffic && Math.abs(v.speed) > 3.5) return { ok: false, msg: 'Va troppo veloce. Mettiti davanti per fermarla.' };
      p.carrying = null;
      if (v.traffic) {
        v.traffic = false; v.stolen = true; v.mine = true;
        const d = makeNpc(st, { id: 'drv' + (++st.drvN), name: 'Automobilista', role: 'Gli hai rubato l\'auto', home: ['stella', 'aurora', 'mare'][st.drvN % 3], tr: { cor: .4, loq: .8, avid: .4, legge: .8 }, sched: [[0, 'piazza']], passante: true, driver: true, look: v.driverLook || DRIVER_LOOKS[0] });
        d.first = 'L\'automobilista'; d.x = v.x + Math.cos(v.ang + Math.PI / 2) * 1.6; d.y = v.y + Math.sin(v.ang + Math.PI / 2) * 1.6; if (!walkM(d.x, d.y)) { d.x = v.x; d.y = v.y - 2; }
        d.stun = .6; st.npcs.push(d);
        const ev = emit(st, 'furto_auto', { target: d.id, owner: d.id });
        d.panic = 5; d.fleeFrom = { x: p.x, y: p.y };
        addLog(st, `${clockStr(st.t)} · Hai tirato fuori un automobilista dalla sua ${VK[v.kind].label}.`, 'bad', ev.id);
        v.rider = 'player'; p.vehicle = v.id; v.driverLook = null;
        return { ok: true, msg: `Apri la portiera e lo tiri giù. La ${VK[v.kind].label} è tua.` };
      }
      v.rider = 'player'; p.vehicle = v.id;
      if (!v.lent && !v.mine) {
        v.mine = true; v.stolen = true;
        const ev = emit(st, v.kind === 'vespa' ? 'furto_vespa' : 'furto_auto', { owner: v.owner, target: null, vehId: v.id });
        if (v.owner) st.timers.push({ at: st.t + 30, kind: 'discoverVehicle', npc: v.owner, ev: ev.id, kindV: v.kind });
        if (v.owner === 'sandro') aggroFaction(st, 'squalo');
        addLog(st, `${clockStr(st.t)} · Hai rubato ${vehicleName(st, v)}.`, 'bad', ev.id);
        if (VK[v.kind].boat) { const nm = vehicleName(st, v); if (VK[v.kind].pedali) return { ok: true, msg: `Sciogli la cima, monti in sella e dai la prima pedalata. ${nm[0].toUpperCase() + nm.slice(1)} è tua, per ora.` };   /* [chiatta] */ return { ok: true, msg: `Sciogli la cima e tiri l'avviamento. ${nm[0].toUpperCase() + nm.slice(1)} è ${VK[v.kind].m0 ? 'tuo' : 'tua'}, per ora.` }; }   // [costa]
        return { ok: true, msg: v.kind === 'vespa' ? `Colleghi i fili. ${vehicleName(st, v)[0].toUpperCase() + vehicleName(st, v).slice(1)} è tua, per ora.` : `Un cacciavite nel blocchetto e parte. ${vehicleName(st, v)[0].toUpperCase() + vehicleName(st, v).slice(1)} è tua.` };
      }
      return { ok: true, msg: '' };
    }
    if (p.vehicle) return { ok: false };
    if (type === 'scippo') {
      const sk = shopkeeperHere(st);
      if (sk) {
        const key = sk.shop; if (st.t - (st.robbed[key] || -9999) < 12 * 60) return { ok: false, msg: 'La cassa è vuota. L\'hai già svuotata.' };
        st.robbed[key] = st.t; const gain = (key === 'wu' ? 150 : 120) + (p.cur !== 'pugni' ? 30 : 0); p.money += gain;
        sk.gesture = 2;
        const ev = emit(st, 'rapina', { target: sk.id, shopId: key, shop: PLACES[key].name });
        addLog(st, `${clockStr(st.t)} · Hai rapinato ${PLACES[key].name} (+${gain}.000 lire).`, 'bad', ev.id);
        st.sfx.push({ k: 'cash' });
        return { ok: true, msg: `${sk.first} ti riempie il sacchetto con le mani che tremano. +${gain}.000 lire.` };
      }
      const tg = nearestNpc(st, 1.8); if (!tg || tg.cop || tg.faction) return { ok: false, msg: 'Nessuno a portata di mano.' };
      let gain = st.t - (tg.robbedAt || -999) < 180 ? 0 : 15 + Math.floor(rng() * 30); tg.robbedAt = st.t;
      if (tg.pop && typeof tg.pop.money === 'number') { gain = Math.max(0, Math.min(gain, Math.floor(tg.pop.money))); tg.pop.money -= gain; }   // [logica] i soldi vengono dal portafoglio vero (come il borseggio di oggetti.js), non dal nulla
      p.money += gain;
      const ev = emit(st, 'scippo', { target: tg.id });
      addLog(st, `${clockStr(st.t)} · Hai scippato ${tg.name} (+${gain}.000 lire).`, 'bad', ev.id);
      if (gain) st.sfx.push({ k: 'cash' });
      return { ok: true, msg: gain ? `Il portafoglio di ${tg.first}: ${gain}.000 lire.` : `${tg.first} non ha più niente addosso.` };
    }
    return { ok: false };
  }

  // ---------------- COMBATTIMENTO ----------------
  function giveWeapon(st, w, ammo) {
    const p = st.player, W = WEAPONS[w];
    if (w === 'molotov') { p.arms.molotov = { mag: ((p.arms.molotov && p.arms.molotov.mag) || 0) + ammo }; return; }
    if (!p.arms[w]) p.arms[w] = { mag: Math.min(W.mag, ammo), reserve: Math.max(0, ammo - W.mag) };
    else p.arms[w].reserve += ammo;
  }
  function switchWeapon(st, id) {
    const p = st.player, owned = Object.keys(WEAPONS).filter(k => p.arms[k] && (k !== 'molotov' || p.arms.molotov.mag > 0));
    if (typeof id === 'number') { const i = owned.indexOf(p.cur); id = owned[(i + id + owned.length) % owned.length]; }
    if (!p.arms[id] || (id === 'molotov' && !(p.arms.molotov.mag > 0))) return false;
    if (id !== p.cur) { p.cur = id; p.reload = 0; p.cool = Math.max(p.cool, .15); st.sfx.push({ k: 'switch' }); }
    return true;
  }
  // [cantiere] le armi del giocatore con le modifiche del banco delle armi
  const pW = (st, k) => (HOOKS.playerWeapon ? HOOKS.playerWeapon(st, k, WEAPONS[k]) : WEAPONS[k]);
  function reload(st) {
    const p = st.player, W = pW(st, p.cur), a = p.arms[p.cur];
    if (!W.mag || W.throw || p.reload > 0 || a.mag >= W.mag || a.reserve <= 0) return false;
    p.reload = W.reload; st.sfx.push({ k: 'reload', w: p.cur }); return true;
  }
  // il giocatore preme il grilletto
  function fire(st, aim, aimPoint, pressed) {
    const p = st.player;
    if (st.over || p.stun > 0 || p.cool > 0 || p.reload > 0) return false;
    if (p.swim && !p.vehicle) return false;   // [costa] a nuoto non si spara
    const W = pW(st, p.cur), a = p.arms[p.cur];
    if (!W.auto && !pressed && !W.melee) return false;
    if (W.melee) {
      if (p.vehicle) return false;
      p.cool = W.rate; p.punch = .25; st.sfx.push({ k: 'swing' });
      let best = null, bd = W.range;
      st.npcs.forEach(n => { if (n.dead || n.inside) return; const d = dist(n.x, n.y, p.x, p.y); if (d < bd && Math.abs(angDiff(Math.atan2(n.y - p.y, n.x - p.x), aim)) < 1.0) { bd = d; best = n; } });
      if (best) {
        st.sfx.push({ k: 'punch' }); st.fx.push({ k: 'hitpuff', x: best.x, y: best.y });
        best.stun = Math.max(best.stun, 1.1);
        const firstHit = st.clock - (best.lastPunched || -99) > 6; best.lastPunched = st.clock;
        damage(st, best, W.dmg, 'player', aim, 'pugni');
        if (firstHit && !best.dead) { const ev = emit(st, 'aggressione', { target: best.id }); addLog(st, `${clockStr(st.t)} · Hai colpito ${best.name}.`, 'bad', ev.id); }
        st.hitMark = { t: st.clock, kill: best.dead };
        if (typeof Cinema !== 'undefined' && Cinema.F.colpi) {   // [cinema] IL PUGNO CHE ARRIVA: un attimo fermo (il colpo si sente), la camera che sobbalza, chi lo prende arretra di mezzo metro
          st.hitstop = Math.max(st.hitstop || 0, best.dead ? .1 : .05); st.shake = Math.max(st.shake, best.dead ? .5 : .3);
          if (!best.dead && !best.vehicle) { best.kbx = Math.cos(aim) * 3.2; best.kby = Math.sin(aim) * 3.2; } }
      }
      return true;
    }
    if (W.throw) {
      if (!(a.mag > 0)) return false;
      a.mag--; p.cool = W.rate; p.punch = .3;
      let tx = aimPoint ? aimPoint.x : p.x + Math.cos(aim) * 8, ty = aimPoint ? aimPoint.y : p.y + Math.sin(aim) * 8;
      const d = Math.min(W.range, dist(p.x, p.y, tx, ty)); tx = p.x + Math.cos(aim) * d; ty = p.y + Math.sin(aim) * d;
      const Tf = .5 + d / 22, g = 18;
      st.proj.push({ x: p.x, y: p.y, z: 1.5, vx: (tx - p.x) / Tf, vy: (ty - p.y) / Tf, vz: (-1.5 + .5 * g * Tf * Tf) / Tf, g, kind: 'molotov', owner: 'player' });
      st.sfx.push({ k: 'throw' });
      if (a.mag <= 0) { delete p.arms.molotov; p.cur = 'pugni'; }
      return true;
    }
    if (a.mag <= 0) { if (!reload(st)) { st.sfx.push({ k: 'empty' }); p.cool = .25; } return false; }
    a.mag--; p.cool = W.rate;
    const moving = Math.abs(p.speed) > .5 ? .03 : 0;
    const spread = W.spread + p.bloom + moving;
    shoot(st, p, p.cur, aim, spread, 'player');
    p.bloom = Math.min(.18, p.bloom + W.bloom);
    st.kick = { a: aim, amt: W.kick, t: st.clock }; st.shake = Math.max(st.shake, W.shake);
    // l'evento «spari» viene registrato una volta per raffica
    const last = st.shotEv;
    if (!last || st.clock - last.clock > 7 || dist(last.x, last.y, p.x, p.y) > 12) {
      const ev = emit(st, 'spari', {}); st.shotEv = { clock: st.clock, x: p.x, y: p.y, id: ev.id };
      addLog(st, `${clockStr(st.t)} · Hai sparato a ${ev.place}.`, 'bad', ev.id);
    }
    st.lastShotAt = st.clock;
    panicAround(st, p.x, p.y, 26, 7);
    if (a.mag <= 0) reload(st);
    return true;
  }
  // colpo generico (giocatore o NPC)
  function shoot(st, s, wid, ang, spread, who) {
    const W = who === 'player' ? pW(st, wid) : WEAPONS[wid];
    const sx = s.x + Math.cos(ang) * .55, sy = s.y + Math.sin(ang) * .55;
    const myVeh = who === 'player' ? st.player.vehicle : null;
    st.fx.push({ k: 'muzzle', x: sx, y: sy, a: ang, w: wid, npc: who !== 'player' });
    if (W.shell) st.fx.push({ k: 'shell', x: s.x, y: s.y, a: ang });
    st.sfx.push({ k: 'shot', w: wid, x: s.x, y: s.y, npc: who !== 'player' });
    let anyHit = false, anyKill = false;
    for (let k = 0; k < W.pellets; k++) {
      const a = ang + (st.rng() - .5) * 2 * spread + (st.rng() - .5) * spread * .6;
      const ca = Math.cos(a), sa = Math.sin(a);
      let hx = sx + ca * W.range, hy = sy + sa * W.range, hit = null, hitKind = 'none';
      for (let t = 0; t < W.range; t += .22) {
        const x = sx + ca * t, y = sy + sa * t;
        if (solidM(x, y)) { hx = x; hy = y; hitKind = 'wall'; break; }
        let found = false;
        { const hz = hazardAt(st, x, y, .45); if (hz) { hit = hz; hitKind = 'hazard'; found = true; } }
        for (const n of st.npcs) {
          if (n === s || n.dead || n.inside || n.jailedUntil > st.t) continue;
          if (Math.abs(n.x - x) < .45 && Math.abs(n.y - y) < .45 && dist(n.x, n.y, x, y) < .42) { hit = n; hitKind = 'npc'; found = true; break; }
        }
        if (!found && who !== 'player' && !st.player.vehicle && dist(st.player.x, st.player.y, x, y) < .42) { hit = 'player'; hitKind = 'player'; found = true; }
        if (!found) for (const v of st.vehicles) {
          if (v.hidden || v.id === myVeh || (s.vehicleId && s.vehicleId === v.id)) continue;
          if (Math.abs(v.x - x) < 2.5 && Math.abs(v.y - y) < 2.5 && insideVehicle(v, x, y, -.05)) { hit = v; hitKind = 'vehicle'; found = true; break; }
        }
        if (found) { hx = x; hy = y; break; }
      }
      const tlen = dist(sx, sy, hx, hy);
      const fall = tlen > W.range * .55 ? 1 - .55 * (tlen - W.range * .55) / (W.range * .45) : 1;
      const dmg = W.dmg * fall * (who === 'player' ? 1 : .55);
      st.fx.push({ k: 'tracer', x0: sx, y0: sy, x1: hx, y1: hy, w: wid, npc: who !== 'player' });
      if (hitKind === 'wall') st.fx.push({ k: 'spark', x: hx, y: hy, a });
      else if (hitKind === 'npc') { st.fx.push({ k: 'blood', x: hx, y: hy, a }); const wasDead = hit.dead; damage(st, hit, dmg, who, a, wid); anyHit = true; if (!wasDead && hit.dead) anyKill = true; }
      else if (hitKind === 'player') { st.fx.push({ k: 'blood', x: hx, y: hy, a }); damagePlayer(st, dmg, a, s.id); }
      else if (hitKind === 'hazard') { st.fx.push({ k: 'metal', x: hx, y: hy, a }); hurtHazard(st, hit, dmg, who); }
      else if (hitKind === 'vehicle') { st.fx.push({ k: 'metal', x: hx, y: hy, a }); damageVehicle(st, hit, dmg * .8, who); if (hit.rider === 'player' && who !== 'player') damagePlayer(st, dmg * .25, a, s.id); }
    }
    if (who === 'player' && anyHit) { st.hitMark = { t: st.clock, kill: anyKill }; st.sfx.push({ k: anyKill ? 'kill' : 'hit' }); }
  }
  function damage(st, n, dmg, attacker, ang, wid) {
    if (n.dead) return;
    n.hp -= dmg; n.hitT = st.clock;
    const kb = (WEAPONS[wid] && WEAPONS[wid].knock) || .35;
    const nx = n.x + Math.cos(ang) * kb * .5, ny = n.y + Math.sin(ang) * kb * .5; if (walkM(nx, ny)) { n.x = nx; n.y = ny; }
    if (n.inside) n.inside = false;
    if (attacker === 'player') {
      if (n.faction) aggroFaction(st, n.faction);
      if (n.id === 'sandro' || n.id === 'rocco' || n.id === 'tano') aggroFaction(st, 'squalo');
      n.aggro = true;
    }
    if (n.hp <= 0) { kill(st, n, attacker, ang); return; }
    n.stun = Math.max(n.stun, .18);
    if (!n.faction && !n.cop) { n.panic = 8; n.fleeFrom = attacker === 'player' ? { x: st.player.x, y: st.player.y } : { x: n.x - Math.cos(ang) * 5, y: n.y - Math.sin(ang) * 5 }; }
    if (attacker === 'player' && wid !== 'pugni' && st.clock - (n.lastWoundEv || -99) > 4) {
      n.lastWoundEv = st.clock;
      const ev = emit(st, 'ferimento', { target: n.id }); addLog(st, `${clockStr(st.t)} · Hai ferito ${n.name}.`, 'bad', ev.id);
      if (!n.faction && !n.cop) say(st, n, ['Mi ha colpito!', 'Aaah! Aiuto!', 'Non sparare!'][Math.floor(st.rng() * 3)], 2);
    }
  }
  function kill(st, n, attacker, ang) {
    n.dead = true; n.hp = 0; n.deathT = st.clock; n.face = ang + Math.PI; n.path = []; n.action = { name: 'morto', scores: [], why: 'È morto.' }; n.bark = null; n.stun = 0; n.panic = 0;
    st.fx.push({ k: 'bloodpool', x: n.x, y: n.y });
    if (n.weapon) { st.pickups.push({ id: st.nextId++, kind: n.weapon, x: n.x + .4, y: n.y, ammo: n.weapon === 'lupara' ? 8 : n.weapon === 'mitra' ? 40 : 20, drop: true }); }
    const cash = n.faction === 'marsiglia' ? 60 : n.faction === 'squalo' ? 40 : n.cop ? 0 : 5 + Math.floor(st.rng() * 15);
    if (cash) st.pickups.push({ id: st.nextId++, kind: 'soldi', x: n.x - .3, y: n.y + .3, amount: cash, drop: true });
    if (n.cop && attacker === 'player') st.copKilled = true;
    if (attacker === 'player') {
      st.player.kills++;
      const ev = emit(st, 'omicidio', { target: n.id, x: n.x, y: n.y });
      addLog(st, `${clockStr(st.t)} · Hai ucciso ${n.name}.`, 'bad', ev.id);
      st.hitstop = .07; st.slowmo = Math.max(st.slowmo, .35);
    } else { const o = n.pop && n.pop.sex === 'f' ? 'a' : 'o', inv = n.__causa === 'investito' && st.clock - (n.__causaT || -99) < 1; addLog(st, `${clockStr(st.t)} · ${n.name} è mort${o} ${inv ? 'investit' + o + ' da un\'auto' : n.burn > 0 ? 'nel fuoco' : 'nella sparatoria'}.`, 'info'); }   // [logica] la causa vera: investito, bruciato o sparatoria
    if (st.job && st.job.giver === n.id) { st.job = null; feed(st, 'Il lavoro è saltato.', 'bad'); }
    if (n.id === 'sandro' && !st.over && st.deadline < 1e8) {   // [logica] la fine «niente più debito» solo nella premessa del debito; con la Risacca (st.deadline infinita) resta la caccia della Famiglia, qui sotto
      st.deadline = 1e9;
      st.pendingEnd = { at: st.clock + 7, win: true, reason: attacker === 'player' ? 'Lo Squalo è morto e con lui il tuo debito. Ma adesso tutto il porto sa chi sei.' : 'Lo Squalo è morto in una sparatoria. Il tuo debito è finito sott\'acqua con lui.' };
      feed(st, 'Lo Squalo è morto. Il debito non esiste più.', 'money');
      aggroFaction(st, 'squalo');
    } else if (n.id === 'sandro') aggroFaction(st, 'squalo');
    st.sfx.push({ k: 'death', x: n.x, y: n.y });
  }
  function damagePlayer(st, dmg, ang, src) {
    const p = st.player; if (st.over) return;
    if (p.vehicle) { const v = st.vehicles.find(k => k.id === p.vehicle); if (v) dmg *= .5; }
    if (p.armor) dmg *= 1 - p.armor;   // [guardaroba] giubbotto, elmetto, paraspalle
    p.hp -= dmg; p.hurtT = st.clock; p.lastHurtBy = src; st.shake = Math.max(st.shake, .18);
    st.fx.push({ k: 'hurt', a: ang }); st.sfx.push({ k: 'hurt' });
    if (p.hp <= 0) wasted(st);
  }
  // [urti] urto: la velocità d'impatto (m/s) quando il danno viene da un muro o da un altro mezzo. Gli urti da soli portano il mezzo
  // «a pezzi» (fuma, 12% della salute) ma non lo fanno esplodere, salvo uno schianto vero (oltre 18 m/s, 65 km/h): prima tre o
  // quattro musate contro gli spigoli a 40 km/h facevano saltare in aria un'auto in 15-84 s di guida, e una Vespa urtata da un'auto
  // (si prende quasi tutto il danno: pesa 150 kg) esplodeva al primo colpo. Una moto per un urto non brucia mai. Spari, fuoco ed
  // esplosioni (urto non dato) restano come prima
  function damageVehicle(st, v, dmg, by, urto) {
    if (v.wreck) return;
    dmg *= 1 - Math.min(.8, ((v.armor || 0) + (VK[v.kind].armor0 || 0) * (v.armor === undefined ? 1 : 0)) * .22); // le lamiere saldate reggono i colpi
    if (urto !== undefined) { const K0 = VK[v.kind], floor = K0.two || urto <= (GUIDA2 && v.rider === 'player' ? 25 : 18) ? K0.hp * .12 : 0; if (v.hp <= floor) dmg = 0; else dmg = Math.min(dmg, v.hp - floor); }   // [guida2] col giocatore dentro un urto brucia l'auto solo oltre 90 km/h (le velocità sono più alte)
    v.hp -= dmg; if (by) v.lastHitBy = by;
    if (v.traffic) { v.panicT = st.clock; }
    if (VK[v.kind].pocket) { if (v.hp <= 0) { v.hp = VK[v.kind].hp; if (v.rider === 'player') { exitVehicle(st); st.player.stun = .6; feed(st, 'Voli giù dalla BMX. Per fortuna si raddrizza: è di nuovo in tasca.', 'bad'); } } return; }   // [bmx] non brucia: ti butta giù e torna in tasca
    if (v.hp <= 0 && !v.burning) { v.burning = GUIDA2 && v.rider === 'player' ? 5 : 3.2; v.hp = 0; st.sfx.push({ k: 'ignite', x: v.x, y: v.y }); if (GUIDA2 && v.rider === 'player') feed(st, 'Brucia! F per scendere.', 'bad'); }   // [guida2] dentro ci sei tu: 5 s per scendere, e lo dice
  }
  // [guida2] il mezzo che brucia col giocatore dentro: a un soffio dallo scoppio ti butti fuori da solo, lontano dalle fiamme
  function ejectBurning(st, v) {
    const p = st.player; scaleVel(v, .2); exitVehicle(st); const a = Math.atan2(p.y - v.y, p.x - v.x);
    p.kbx = Math.cos(a) * 6.5; p.kby = Math.sin(a) * 6.5; p.airT = st.clock; p.airDur = .45; p.airH = .6; p.airSpin = 0; p.stun = .5;
    feed(st, 'Ti butti fuori un attimo prima che salti in aria!', 'bad');
  }
  function explode(st, v) {
    if (v.traffic || v.vvTr) v.exTr = true;   // [guida2] un'auto del traffico: il relitto poi si sgombera
    v.wreck = true; v.burning = 0; v.speed = 0; v.siren = false; v.traffic = false;
    st.fx.push({ k: 'explosion', x: v.x, y: v.y }); st.sfx.push({ k: 'explosion', x: v.x, y: v.y });
    blastMap(st, v.x, v.y, 3.6);
    st.shake = Math.max(st.shake, dist(v.x, v.y, st.player.x, st.player.y) < 20 ? .7 : .25);
    st.fires.push({ x: v.x, y: v.y, r: 1.6, until: st.clock + 8, owner: v.lastHitBy });
    const byPlayer = v.lastHitBy === 'player' || v.rider === 'player';
    if (v.rider === 'player') { exitVehicle(st); damagePlayer(st, 55, 0, 'esplosione'); st.player.stun = 1; }
    st.npcs.forEach(n => {
      if (n.dead || n.inside) return; const d = dist(n.x, n.y, v.x, v.y);
      if (d < 5.5) { const a = Math.atan2(n.y - v.y, n.x - v.x); n.stun = 1.5; damage(st, n, 130 * (1 - d / 5.5), byPlayer ? 'player' : 'env', a, 'lupara'); }
    });
    if (!v.rider && dist(st.player.x, st.player.y, v.x, v.y) < 5.5 && !st.player.vehicle) damagePlayer(st, 70 * (1 - dist(st.player.x, st.player.y, v.x, v.y) / 5.5), 0, 'esplosione');
    v.vx = 0; v.vy = 0; v.w = (st.rng() - .5) * 3; v.speed = 0; v._spd = 0;
    st.vehicles.forEach(o => {
      if (o === v || o.hidden) return; const d = dist(o.x, o.y, v.x, v.y); if (d > 9) return;
      if (!o.wreck && d < 6) damageVehicle(st, o, 55, v.lastHitBy);
      ensureVel(o); const k = (1 - d / 9) * 14 * 1000 / VK[o.kind].m, a = Math.atan2(o.y - v.y, o.x - v.x);
      o.vx += Math.cos(a) * k; o.vy += Math.sin(a) * k; o.w += (st.rng() - .5) * k * .9; o.speed = fwd(o); o._spd = o.speed; loosen(st, o, 4);
    });
    panicAround(st, v.x, v.y, 40, 10);
    if (byPlayer) { const ev = emit(st, 'esplosione', { x: v.x, y: v.y }); addLog(st, `${clockStr(st.t)} · Hai fatto saltare ${vehicleName(st, v)}.`, 'bad', ev.id); }
    if (v.crew) v.crew = [];
  }
  function wasted(st) {
    const p = st.player; if (p.dead) return;
    if (p.vehicle) exitVehicle(st);
    const fee = Math.ceil(p.money * .3);
    p.money -= fee; p.hp = 100; p.arms = { pugni: {} }; p.cur = 'pugni'; p.carrying = null; p.stun = 0;
    if (st.job && !st.job.crime) st.job = null;
    p.x = PLACES.ambulatorio.x; p.y = PLACES.ambulatorio.y + 1; st.t += 240;
    closePoliceCases(st);
    st.npcs.forEach(n => { if (n.faction === 'marsiglia') n.aggro = false; });
    addLog(st, `${clockStr(st.t)} · Ti sei risvegliato in ambulatorio. Quattro ore perse, ${fee}.000 lire di spese, armi sparite.`, 'bad');
    feed(st, `Ti hanno ricucito in ambulatorio. −${fee}.000 lire, armi perse.`, 'bad');
    st.moments.push({ kind: 'wasted', until: st.clock + 2.8 });
    if (p.arrests >= 3) return;
  }
  function closePoliceCases(st) {
    const chiusi = new Set();
    st.npcs.forEach(n => { if (n.cop) { n.mem.forEach(m => { if (m.actor === 'player') { m.closed = true; chiusi.add(m.eventId); } }); n.alert = 0; n.path = []; if (!n.dead) n.action.name = 'pattuglia'; } });
    // [logica] un caso chiuso non si denuncia più: chi l'aveva visto non va a raccontarlo («ti ha denunciato» dopo la cella); lo ricorda ancora
    const CC = st.casiChiusi || (st.casiChiusi = {}); chiusi.forEach(id => { CC[id] = st.t; });   // [logica] e resta chiuso anche per chi lo viene a sapere dopo (addMemory, pendingReport)
    if (chiusi.size) st.npcs.forEach(n => { if (!n.cop && n.reported) n.mem.forEach(m => { if (chiusi.has(m.eventId)) n.reported[m.eventId] = true; }); });
    st.lastSeen = null; st.copKilled = false; st.player.kills = 0;
    st.npcs = st.npcs.filter(n => !n.reinforcement || n.dead);
    if (st.reinf) { const car = st.vehicles.find(v => v.id === st.reinf.car); if (car && !car.wreck) car.leaving = true; st.reinf = null; }
  }

  // ---------------- DIALOGHI ----------------
  function verbPast(st, m, listenerId) {
    const T = m.target === listenerId ? 'me' : nameOf(st, m.target);
    const ow = m.owner === listenerId ? 'mia' : 'di ' + nameOf(st, m.owner);
    switch (m.type) {
      case 'scippo': return T === 'me' ? 'mi ha scippato' : `ha scippato ${T}`;
      case 'aggressione': return T === 'me' ? 'mi ha picchiato' : `ha picchiato ${T}`;
      case 'rapina': return m.target === listenerId ? 'mi ha rapinato' : `ha rapinato ${m.shop || 'un negozio'}`;
      case 'furto_vespa': return ow === 'mia' ? 'mi ha rubato la Vespa' : m.owner ? `ha rubato la Vespa ${ow}` : 'ha rubato una Vespa';
      case 'furto_auto': return ow === 'mia' ? 'mi ha rubato la macchina' : m.owner ? `ha rubato la macchina ${ow}` : 'ha rubato una macchina';
      case 'investimento': return T === 'me' ? 'mi ha investito' : `ha investito ${T}`;
      case 'corruzione': return `ha provato a comprare ${T === 'me' ? 'me' : T}`;
      case 'lavoro': return T === 'me' ? 'mi ha dato una mano' : `ha dato una mano a ${T}`;
      case 'spari': return 'ha sparato in mezzo alla strada';
      case 'ferimento': return T === 'me' ? 'mi ha sparato' : `ha sparato a ${T}`;
      case 'omicidio': return `ha ammazzato ${T === 'me' ? 'qualcuno' : T}`;
      case 'esplosione': return 'ha fatto saltare in aria una macchina';
      case 'molotov': return 'ha lanciato una molotov';
      case 'vandalismo': return 'ha rotto una vetrina a sassate';   // [trame]
    }
    return (HOOKS.verb && HOOKS.verb(st, m, T)) || 'ha fatto qualcosa';
  }
  function youVerb(st, m, listenerId) { return verbPast(st, m, listenerId).replace(/^mi ha /, 'mi hai ').replace(/^ha /, 'hai '); }
  function sourcePhrase(st, n, m) {
    if (m.source === 'visto') return 'Ti ho visto con i miei occhi:';
    if (m.source === 'voce' || m.source === 'radio' || m.source === 'denuncia') return `${m.via[m.via.length - 1] || 'Qualcuno'} mi ha detto che`;
    return 'Lo so e basta:';
  }
  function worstAboutPlayer(st, n) {
    return n.mem.filter(m => m.actor === 'player' && NEG[m.type] && !(m.type === 'corruzione' && m.accepted && m.target === n.id)).sort((a, b) => weight(st, b) - weight(st, a))[0];
  }
  // [coerenza] cosa pensa di te, in una parola: decide il tono di tutto quello che ti viene a dire (le scene che vengono da te, lo scrocco,
  // i matti, le manie). Chi ha paura o ce l'ha con te non ti chiede una sigaretta un minuto dopo averti detto che hai sparato.
  // 'paura' | 'rancore' | 'complice' (sa, ma sta dalla tua: chi ha poco rispetto per la legge) | 'sospetto' | null (niente di brutto)
  function tono(st, n) {
    if (!n || !n.op || !n.mem) return null;
    const w = worstAboutPlayer(st, n), ww = w ? weight(st, w) : 0, tr = n.tr || {};
    if (n.op.fear > .3 || (ww > .5 && (tr.cor || .5) < .4)) return 'paura';
    if (n.op.grudge > .25 || (w && w.target === n.id)) return 'rancore';
    if (ww > .25) return (tr.legge || .5) < .38 ? 'complice' : 'sospetto';
    return null;
  }

  const JOBS = {
    wu: { title: 'Casse dal molo', pickup: 'molo', drop: 'wu', pay: 40, ask: 'Al molo dei pescatori c\'è una cassa di verdura per me. Me la porti?', item: 'una cassa di verdura' },
    gino: { title: 'Ghiaccio per il bar', pickup: 'calata', drop: 'bar', pay: 30, ask: 'Mi serve il ghiaccio dalla calata, stasera si lavora. Vai?', item: 'un blocco di ghiaccio' },
    rosa: { title: 'Fiori per Don Pietro', pickup: 'fiori', drop: 'chiesa', pay: 25, ask: 'Porta questi gigli in chiesa a Don Pietro. Per l\'altare.', item: 'un mazzo di gigli' },
    lucia: { title: 'Medicine per la signora Marta', pickup: 'ambulatorio', drop: 'stella', pay: 30, ask: 'La signora Marta aspetta le sue gocce, Condominio Stella. Me le porti tu?', item: 'le gocce di Marta' },
    tonino: { title: 'Scarico al pontile', pickup: 'pontile', drop: 'osteria', pay: 35, ask: 'Al pontile est c\'è una cassa di vino per l\'osteria. Ho la schiena a pezzi. Di notte però stai lontano: ci sono i Marsigliesi.', item: 'una cassa di vino' },
    beppe: { title: 'Consegna in Vespa', pickup: 'officina', drop: 'miramare', pay: 60, vespa: true, ask: 'Ti presto la mia Vespa: porta questo pezzo di ricambio al portiere del Miramare. E riportamela intera.', item: 'un carburatore' },
    sandro: { title: 'Portami un mezzo', drop: 'magazzino', pay: 100, crime: true, ask: 'Vuoi fare in fretta? Portami un mezzo qui al magazzino. Una Vespa: 100. Una macchina: 160. Non chiedo di chi è.' },
  };
  function jobRefusal(st, n) {
    if (!JOBS[n.id] || n.id === 'sandro') return null;
    const w = worstAboutPlayer(st, n);
    const bad = w && (w.target === n.id || w.owner === n.id || rel(n.id, w.target) >= .7 || rel(n.id, w.owner) >= .7 || SEV[w.type] * w.conf >= .5);
    if (n.op.grudge > .3 || n.op.fear > .45 || bad) {
      if (w) return `${sourcePhrase(st, n, w)} ${youVerb(st, w, n.id)}. ${n.op.fear > n.op.grudge ? 'Lasciami in pace.' : 'Con me hai chiuso.'}`;
      return 'Non mi fido di te. Gira al largo.';
    }
    return null;
  }
  function talk(st, n) {
    opinions(st, n);
    const lines = [], opts = [];
    const w = worstAboutPlayer(st, n);
    if (hostile(st, n)) lines.push(n.cop ? 'Getta l\'arma! Mani in alto!' : 'Tu sei morto, Nino.');
    else if (n.framedAngry) lines.push('Vai in giro a dire che sono stato io? Hai una bella faccia tosta.');
    else if (n.id === 'sandro') lines.push(st.player.money >= st.debt && st.deadline < 1e8 ? `Allora, ${PLAYER_NAME}? Sento odore di soldi.` : st.deadline > 1e8 && !(typeof location !== 'undefined' && /[?&]nofixorienta\b/.test(location.search)) ? `${PLAYER_NAME}. Con me i conti restano aperti. Non dimenticarlo.` : `${PLAYER_NAME}. Ti restano ${hoursLeft(st)} ore. Io non aspetto.`);   // [orienta] con la Risacca non c'è scadenza: niente più «Infinity ore»
    else if (n.faction === 'squalo') lines.push(['Lo Squalo è di là. Non farlo aspettare.', 'Hai i soldi? No? Allora sparisci.'][Math.floor(st.rng() * 2)]);
    else if (n.faction === 'marsiglia') lines.push(['Dégage. Ici c\'est pas pour toi.', 'Casse-toi, petit. Vai via.'][Math.floor(st.rng() * 2)]);
    else if (n.op.fear > .5) lines.push('Stammi lontano. Non ho fatto niente.');
    else if (w && n.op.grudge > .25) lines.push(`${sourcePhrase(st, n, w)} ${youVerb(st, w, n.id)}. Cosa vuoi ancora?`);
    else if (n.op.trust > .35) lines.push(n.shop === 'bar' ? `${PLAYER_NAME}! Il caffè per te lo offre la casa.` : `Ciao ${PLAYER_NAME}. Grazie ancora per l\'altra volta.`);
    else if (n.cop) lines.push(n.alert >= .45 ? 'Tu. Ti stavamo cercando.' : 'Documenti in regola? Circolare.');
    else lines.push(['Sì?', 'Dimmi.', 'Ciao. Ti conosco?', 'Mmh?'][Math.floor(st.rng() * 4)]);
    if (hostile(st, n)) { opts.push({ id: 'ciao', label: 'Vattene.' }); return { npc: n.id, lines, opts }; }
    if (n.id === 'sandro' && st.player.money >= st.debt && st.deadline < 1e8) opts.push({ id: 'paga', label: `Paga lo Squalo (${st.debt}.000 lire)` });   // [logica] il debito c'è solo nella sua premessa (con la Risacca no)
    if (n.id === 'sandro') opts.push({ id: 'ferro', label: 'Mi serve un ferro.' });
    if (JOBS[n.id]) opts.push({ id: 'lavoro', label: n.id === 'sandro' ? 'Hai un lavoretto?' : 'Hai un lavoro per me?' });
    opts.push({ id: 'voci', label: 'Cosa si dice in giro?' });
    if (w && !w.silenced && !n.bribed && !n.cop) opts.push({ id: 'corrompi', label: 'Tieni, e dimentica quello che sai (30.000 lire)' });
    if (st.events.some(e => NEG[e.type] && e.type !== 'corruzione') && !n.cop && !n.faction) opts.push({ id: 'calunnia', label: 'Metti in giro una voce…' });
    opts.push({ id: 'ciao', label: 'Niente, ci vediamo.' });
    return { npc: n.id, lines, opts };
  }
  function hoursLeft(st) { return Math.max(0, Math.ceil((st.deadline - st.t) / 60)); }
  function talkChoice(st, n, choice, arg) {
    const p = st.player; opinions(st, n);
    n.face = Math.atan2(p.y - n.y, p.x - n.x);
    if (choice === 'paga') {
      if (st.deadline > 1e8) return { lines: ['Quale debito? Con te non ho conti aperti. Per ora.'], end: true };   // [logica] la premessa della Risacca
      if (p.money < st.debt) return { lines: ['Non farmi perdere tempo.'], end: true };
      p.money -= st.debt; st.over = { win: true, reason: 'Hai pagato lo Squalo. Il debito è saldato.' };
      return { lines: ['Contati. Tutti. Sei un uomo libero, Nino. Per stavolta.'], end: true };
    }
    if (choice === 'ferro') {
      const has = !!p.arms.pistola;
      if (!arg) return { lines: [has ? 'Vuoi colpi? Venti la scatola.' : 'Una Beretta pulita, mai usata. Sessanta. I colpi a parte.'], opts: [has ? { id: 'ferro', arg: { buy: 'munizioni' }, label: 'Scatola di colpi (20.000 lire)' } : { id: 'ferro', arg: { buy: 'pistola' }, label: 'Prendo la Beretta con 30 colpi (60.000 lire)' }, { id: 'ferro', arg: { buy: 'molotov' }, label: 'Tre bottiglie «speciali» (30.000 lire)' }, { id: 'ciao', label: 'Ci penso.' }] };
      const price = { pistola: 60, munizioni: 20, molotov: 30 }[arg.buy];
      if (p.money < price) return { lines: ['Senza soldi niente ferro. Le regole le sai.'], end: true };
      p.money -= price;
      if (arg.buy === 'pistola') { giveWeapon(st, 'pistola', 30); switchWeapon(st, 'pistola'); }
      if (arg.buy === 'munizioni') giveWeapon(st, 'pistola', 30);
      if (arg.buy === 'molotov') giveWeapon(st, 'molotov', 3);
      st.sfx.push({ k: 'pickup' });
      return { lines: ['Non te l\'ho data io. Non ci siamo mai visti.'], end: true, result: 'good' };
    }
    if (choice === 'lavoro') {
      if (st.job) return { lines: ['Prima finisci quello che stai facendo.'], end: false };
      if (st.jobCd[n.id] && st.t < st.jobCd[n.id]) return { lines: ['Per oggi basta così, grazie. Ripassa più tardi.'], end: false };
      const r = jobRefusal(st, n); if (r) return { lines: [r], end: false, refused: true };
      const J = JOBS[n.id];
      st.job = { giver: n.id, title: J.title, stage: J.pickup ? 'pickup' : 'drop', pickup: J.pickup, drop: J.drop, pay: J.pay, item: J.item, vespa: !!J.vespa, crime: !!J.crime };
      if (J.vespa) { const v = st.vehicles.find(k => k.id === 'v_beppe'); if (v && !v.stolen) { v.lent = true; v.mine = true; } }
      feed(st, `Lavoro: ${J.title}`, 'job');
      return { lines: [J.ask, n.id === 'sandro' ? '' : 'Paga: ' + st.job.pay + '.000 lire.'].filter(Boolean), end: true };
    }
    if (choice === 'voci') {
      const known = n.mem.filter(m => m.actor !== 'ignoto' || m.source !== 'sentito').sort((a, b) => weight(st, b) - weight(st, a));
      if (!known.length) return { lines: [n.faction === 'marsiglia' ? 'Rien. On dit rien.' : 'Tutto tranquillo, per ora. Il solito.'], end: false };
      const m = known[0];
      const who = m.actor === 'player' ? PLAYER_NAME : nameOf(st, m.actor);
      const heard = m.source === 'visto' ? 'L\'ho visto io.' : m.source === 'sentito' ? 'Ho sentito i colpi.' : `Me l\'ha detto ${m.via[m.via.length - 1] || 'qualcuno'}.`;
      const wit = knowers(st, m.eventId).filter(k => k.mem.source === 'visto' && k.npc.id !== n.id && !k.npc.dead).map(k => k.npc.first);
      const act = m.actor === 'ignoto' ? `qualcuno ${verbPast(st, m, n.id)}` : `${who} ${verbPast(st, m, n.id)}`;
      const lines = [`Si dice che ${act}, ${m.place}. ${heard}`];
      if (wit.length && m.source !== 'visto') lines.push(`Pare che l'abbia visto ${wit[0]}.`);
      if (isNight(st) && st.rng() < .5 && !n.faction) lines.push('E stanotte al Pontile Est ci sono di nuovo quei francesi. Hanno una valigetta che non mollano mai.');
      return { lines, end: false };
    }
    if (choice === 'corrompi') {
      if (p.money < 30) return { lines: ['Con questi spiccioli? Ma per favore.'], end: false };
      p.money -= 30;
      const w = worstAboutPlayer(st, n);
      const chance = clamp(n.tr.avid - n.tr.legge * .55 + .35 - (w ? SEV[w.type] * .25 : 0) + n.op.fear * .3 + (p.cur !== 'pugni' ? .1 : 0), .03, .95);
      const ok = st.rng() < chance;
      if (ok) { n.mem.forEach(m => { if (m.actor === 'player' && NEG[m.type]) m.silenced = true; }); n.bribed = true; }
      else p.money += 30;
      const ev = emit(st, 'corruzione', { target: n.id, accepted: ok });
      addLog(st, `${clockStr(st.t)} · ${ok ? 'Hai comprato il silenzio di' : 'Hai provato a comprare'} ${n.name}.`, ok ? 'info' : 'bad', ev.id);
      return { lines: [ok ? 'Non ho visto niente. Non so niente. Chi sei tu?' : 'Tieniteli i tuoi soldi. E adesso lo sanno anche gli altri.'], end: true, result: ok ? 'good' : 'bad' };
    }
    if (choice === 'calunnia') {
      if (!arg) {
        const evs = st.events.filter(e => NEG[e.type] && e.type !== 'corruzione').slice(0, 4);
        return { lines: ['Una voce? Su cosa?'], opts: evs.map(e => ({ id: 'calunnia', arg: { ev: e.id }, label: `${LABEL[e.type]}${e.target ? ' · ' + nameOf(st, e.target) : e.shop ? ' · ' + e.shop : ''} · ${clockStr(e.t)}` })).concat([{ id: 'ciao', label: 'Lascia stare.' }]) };
      }
      if (!arg.who) {
        const cands = ['sandro', 'rocco', 'tano', 'marcel', 'nico', 'tonino'].filter(id => id !== n.id && byId(st, id) && !byId(st, id).dead);
        return { lines: ['E chi sarebbe stato?'], opts: cands.map(id => ({ id: 'calunnia', arg: { ev: arg.ev, who: id }, label: `È stato ${nameOf(st, id)}.` })).concat([{ id: 'ciao', label: 'Lascia stare.' }]) };
      }
      const ev = st.events.find(e => e.id === arg.ev), mine = n.mem.find(m => m.eventId === ev.id);
      if (mine && mine.source === 'visto' && mine.actor === 'player') {
        n.mem.push({ id: st.nextId++, eventId: -st.nextId, type: 'corruzione', trueType: 'corruzione', actor: 'player', target: n.id, place: nearestPlace(p.x, p.y).name, t: st.t, conf: .9, source: 'visto', via: [], liar: true });
        return { lines: ['Ma se c\'eri tu! Ti ho visto. E adesso vuoi dare la colpa a un altro?'], end: true, result: 'bad' };
      }
      if (arg.who === n.id) return { lines: ['Io? Ma sei matto?'], end: true };
      const culprit = byId(st, arg.who);
      const believe = st.rng() < clamp(.55 + n.op.trust * .5 - n.op.grudge * .6 + (culprit && culprit.faction ? .2 : 0), .1, .95);
      if (!believe) return { lines: [`${nameOf(st, arg.who)}? Non ci credo. Non è il tipo.`], end: true };
      addMemory(st, n, { eventId: ev.id, type: ev.type, trueType: ev.type, actor: arg.who, target: ev.target, owner: ev.owner, place: ev.place, shop: ev.shop, t: ev.t, conf: .78, source: 'voce', via: [PLAYER_NAME], framedBy: 'player' });
      addLog(st, `${clockStr(st.t)} · Hai raccontato a ${n.name} che è stato ${nameOf(st, arg.who)}.`, 'info', ev.id);
      feed(st, `${n.first} ci ha creduto. La voce su ${nameOf(st, arg.who)} ora gira.`, 'rumor');
      return { lines: [`${nameOf(st, arg.who)}? L'ho sempre detto che quello è un poco di buono.`], end: true, result: 'good' };
    }
    return { lines: [], end: true };
  }

  // ---------------- LAVORI E RACCOLTA ----------------
  function jobTarget(st) {
    const j = st.job; if (!j) return null;
    if (j.crime) return { x: PLACES.magazzino.x, y: PLACES.magazzino.y, label: 'Porta un mezzo rubato al Magazzino Neri' };
    const pl = PLACES[j.stage === 'pickup' ? j.pickup : j.drop];
    return { x: pl.x, y: pl.y, label: j.stage === 'pickup' ? `Prendi ${j.item}: ${pl.name}` : `Consegna ${j.item}: ${pl.name}` };
  }
  function updateJob(st) {
    const j = st.job, p = st.player; if (!j) return;
    const tg = jobTarget(st);
    if (dist(p.x, p.y, tg.x, tg.y) > (p.vehicle ? 3.8 : 2.6)) return;
    if (j.crime) {
      if (!p.vehicle) return;
      const v = st.vehicles.find(k => k.id === p.vehicle);
      if (v.owner === 'sandro') { feed(st, 'Sandro: «Questa è la MIA macchina, idiota.»', 'bad'); return; }
      if (v.lent) { feed(st, 'Sandro: «Quella Vespa la conoscono tutti. Portami altro.»', 'bad'); return; }
      if (VK[v.kind].pocket) { feed(st, 'Sandro: «Una bicicletta? Mi prendi in giro? Portami una macchina.»', 'bad'); return; }   // [bmx]
      const pay = v.kind === 'vespa' ? 100 : v.kind === 'polizia' ? 250 : 160;
      v.rider = null; v.hidden = true; p.vehicle = null; p.x = tg.x; p.y = tg.y;
      p.money += pay; feed(st, `+${pay}.000 lire. Sandro fa sparire ${v.kind === 'vespa' ? 'la Vespa' : 'la macchina'}.`, 'money'); st.sfx.push({ k: 'cash' });
      addLog(st, `${clockStr(st.t)} · Hai venduto un mezzo rubato allo Squalo (+${pay}.000 lire).`, 'info');
      st.jobCd.sandro = st.t + 180; st.job = null; return;
    }
    if (j.stage === 'pickup') { j.stage = 'drop'; p.carrying = j.item; feed(st, `Hai preso ${j.item}.`, 'job'); st.sfx.push({ k: 'pickup' }); return; }
    if (j.stage === 'drop') {
      p.carrying = null; p.money += j.pay; st.sfx.push({ k: 'cash' });
      const giver = byId(st, j.giver);
      const ev = emit(st, 'lavoro', { target: j.giver });
      addLog(st, `${clockStr(st.t)} · Lavoro fatto per ${giver.name} (+${j.pay}.000 lire).`, 'good', ev.id);
      addMemory(st, giver, { eventId: ev.id, type: 'lavoro', target: giver.id, place: ev.place, t: st.t, actor: 'player', conf: 1, source: 'visto' });
      feed(st, `+${j.pay}.000 lire. ${giver.first} ti deve un favore.`, 'money');
      st.jobCd[j.giver] = st.t + 120;
      if (j.vespa) { const v = st.vehicles.find(k => k.id === 'v_beppe'); if (v) { v.lent = false; v.mine = false; if (p.vehicle === v.id) exitVehicle(st); } }
      st.job = null;
    }
  }
  function pickupVisible(st, k) {
    if (k.takenAt !== null && k.takenAt !== undefined) return false;
    if (k.nightOnly && !isNight(st)) return false;
    return true;
  }
  function updatePickups(st) {
    const p = st.player;
    st.pickups = st.pickups.filter(k => !(k.drop && k.takenAt !== null && k.takenAt !== undefined));
    st.pickups.forEach(k => {
      if (k.takenAt !== null && k.takenAt !== undefined) { if (k.respawn && st.t > k.takenAt + k.respawn) k.takenAt = null; return; }
      if (!pickupVisible(st, k) || dist(p.x, p.y, k.x, k.y) > (p.vehicle ? 1.6 : 1.1)) return;
      if (k.kind === 'salute' && p.hp >= 100) return;
      k.takenAt = st.t;
      if (WEAPONS[k.kind]) { const had = !!p.arms[k.kind]; giveWeapon(st, k.kind, k.ammo); if (!had) switchWeapon(st, k.kind); feed(st, `${had ? 'Munizioni' : 'Hai trovato'}: ${PICKUP_LABEL[k.kind]}${k.kind === 'molotov' ? ` ×${k.ammo}` : ''}`, 'job'); }
      else if (k.kind === 'munizioni') { const w = p.arms.mitra ? 'mitra' : p.arms.pistola ? 'pistola' : p.arms.lupara ? 'lupara' : null; if (!w) { k.takenAt = null; return; } p.arms[w].reserve += w === 'lupara' ? 8 : k.ammo; feed(st, `Munizioni per ${WEAPONS[w].name}`, 'job'); }
      else if (k.kind === 'salute') { p.hp = 100; feed(st, 'Ti sei medicato.', 'good'); }
      else if (k.kind === 'soldi') { p.money += k.amount; feed(st, `+${k.amount}.000 lire`, 'money'); }
      else if (k.kind === 'valigetta') {
        p.money += k.amount; feed(st, `La valigetta dei Marsigliesi: +${k.amount}.000 lire!`, 'money');
        addLog(st, `${clockStr(st.t)} · Hai preso la valigetta dei Marsigliesi (+${k.amount}.000 lire).`, 'bad');
        aggroFaction(st, 'marsiglia');
      }
      st.sfx.push({ k: k.kind === 'soldi' || k.kind === 'valigetta' ? 'cash' : 'pickup' });
    });
  }

  // ---------------- OPINIONI ----------------
  function opinions(st, n) {
    let fear = 0, trust = 0, grudge = 0;
    for (const m of n.mem) {
      if (m.actor !== 'player') continue;
      const c = m.conf * fresh(st, m), self = m.target === n.id || m.owner === n.id, fr = rel(n.id, m.target) >= .7 || rel(n.id, m.owner) >= .7;
      const k = self ? 2.2 : fr ? 1.4 : .6, timid = 1.2 - n.tr.cor;
      switch (m.type) {
        case 'scippo': grudge += .35 * c * k; trust -= .25 * c * (self ? 2 : 1); fear += .06 * c; break;
        case 'aggressione': fear += .45 * c * timid; grudge += .3 * c * k; trust -= .3 * c; break;
        case 'rapina': fear += .5 * c * timid; grudge += .3 * c * k; trust -= .3 * c; break;
        case 'furto_vespa': case 'furto_auto': grudge += .3 * c * k; trust -= .2 * c; break;
        case 'investimento': fear += .35 * c * timid; grudge += .3 * c * k; trust -= .25 * c; break;
        case 'spari': fear += .5 * c * timid; grudge += .08 * c; trust -= .3 * c; break;
        case 'molotov': fear += .55 * c * timid; grudge += .1 * c; trust -= .3 * c; break;
        case 'esplosione': fear += .65 * c * timid; trust -= .35 * c; break;
        case 'ferimento': fear += .6 * c * timid; grudge += .45 * c * k; trust -= .5 * c; break;
        case 'omicidio': fear += .9 * c * timid; grudge += .6 * c * k; trust -= .8 * c; break;
        case 'lavoro': trust += .42 * c * (self ? 2 : fr ? 1 : .5); if (self) grudge -= .2 * c; break;
        case 'corruzione': if (self && m.accepted) trust += .15 * c; else { trust -= .2 * c * n.tr.legge; grudge += (m.liar ? .3 : .06) * c; } break;
      }
    }
    if (n.framedAngry) grudge += .8;
    // [logica] gli spostamenti dati da fuori (opSpingi: un regalo, un borseggio scoperto, un appuntamento mancato): si sommano qui, calano
    // fino a zero nella loro durata e poi si tolgono. L'opinione resta una sola, calcolata qui (prima le scritture dirette a n.op si
    // perdevano al pensiero dopo, 0,35 s)
    if (n.opAdj && n.opAdj.length) {
      let k = 0;
      for (const e of n.opAdj) { const f = 1 - (st.t - e.t) / e.dur; if (f <= 0) continue; trust += (e.trust || 0) * f; grudge += (e.grudge || 0) * f; fear += (e.fear || 0) * f; n.opAdj[k++] = e; }
      n.opAdj.length = k;
    }
    n.op = { fear: clamp(fear, 0, 1), trust: clamp(trust, 0, 1), grudge: clamp(grudge, 0, 1) };
    if (n.cop) {
      let a = 0;
      for (const m of n.mem) if (m.actor === 'player' && NEG[m.type] && !m.silenced && !m.closed) a = Math.max(a, SEV[m.type] * m.conf * fresh(st, m));
      n.alert = a;
    }
    return n.op;
  }
  // [logica] IL PUNTO UNICO PER SPOSTARE UN'OPINIONE da fuori (RICERCA.md R3, alla RimWorld: effetto, durata, tetto). d: { trust, grudge, fear }
  // (anche negativi); dur in minuti di gioco (di difetto un giorno). Al più 12 spostamenti per persona (via il più vecchio); vale subito
  function opSpingi(st, n, d, dur, src) {
    if (!n || n.dead || !d || !n.mem) return;   // solo gli NPC (il giocatore non ha opinioni su di sé)
    const L = n.opAdj || (n.opAdj = []);
    L.push({ t: st.t, dur: Math.max(1, dur || 24 * 60), trust: d.trust || 0, grudge: d.grudge || 0, fear: d.fear || 0, src: src || '' });
    if (L.length > 12) L.splice(0, L.length - 12);
    if (n.op) n.op = { fear: clamp((n.op.fear || 0) + (d.fear || 0), 0, 1), trust: clamp((n.op.trust || 0) + (d.trust || 0), 0, 1), grudge: clamp((n.op.grudge || 0) + (d.grudge || 0), 0, 1) };
  }
  const priceFor = n => Math.round((1 + n.op.grudge * .8 - n.op.trust * .3) * 100);
  function dangerAt(st, n, placeId) {
    let d = 0; const nm = PLACES[placeId] ? PLACES[placeId].name : '';
    for (const m of n.mem) { if (!NEG[m.type] || m.type === 'corruzione' || st.t - m.t > 8 * 60) continue; if (m.place !== nm) continue; d = Math.max(d, SEV[m.type] * m.conf); }
    return d;
  }
  function pendingReport(st, n) {
    if (n.cop || n.faction || n.tr.legge < .15 || n.dead) return null;
    let best = null, bs = 0;
    for (const m of n.mem) {
      if (m.actor === 'ignoto' || !NEG[m.type] || m.silenced || n.reported[m.eventId] || m.conf < .5 || m.liar) continue;
      if (m.type === 'corruzione' && m.accepted) continue;
      if (m.actor === 'player' && st.casiChiusi && st.casiChiusi[m.eventId] !== undefined) continue;   // [logica] il caso è chiuso: non si denuncia più
      if (m.actor === 'player' && n.op.trust > n.op.grudge + .25 && m.target !== n.id && SEV[m.type] < .9) continue;
      const s = SEV[m.type] * m.conf; if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  function framedTarget(st, cop) {
    let best = null, bs = .38;
    for (const m of cop.mem) {
      if (m.actor === 'player' || m.actor === 'ignoto' || m.closed || !NEG[m.type]) continue;
      const tn = byId(st, m.actor); if (!tn || tn.dead || tn.jailedUntil > st.t || tn.inside) continue;
      const s = SEV[m.type] * m.conf; if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  // ---------------- DECISIONI ----------------
  // [ritocchi] il fumetto si legge (il committente: «oggi non si legge nulla»): dura 1,2 s + 0,06 s a lettera (2-6 s; una durata di scena
  // oltre i 6 s resta la sua), e chi parla fermo si gira verso chi ascolta (il più vicino entro 3,2 m, fermo anche lui), e quello verso di lui
  function say(st, n, text, dur) {
    const L = String(text || '').length, dd = dur > 6 ? dur : Math.max(2, Math.min(6, 1.2 + .06 * L));
    n.bark = { text, until: st.clock + dd }; n.barkCd = st.clock + 8;
    if (!st.npcs || n.dead || (n.speedNow || 0) > .3) return;
    const p = st.player; let b = null, bd = 3.2;
    for (const k of st.npcs) { if (k === n || k.dead || !!k.inside !== !!n.inside) continue; const d = Math.hypot(k.x - n.x, k.y - n.y); if (d < bd && d > .2) { bd = d; b = k; } }
    if (!b || (b.speedNow || 0) > .3 || (p && Math.hypot(p.x - n.x, p.y - n.y) < bd)) return;   // chi parla al giocatore resta com'è
    n.face = Math.atan2(b.y - n.y, b.x - n.x); b.face = Math.atan2(n.y - b.y, n.x - b.x); n.__hd = n.face; b.__hd = b.face; }
  const COMBAT_BARKS = {
    cop: ['Polizia! Getta l\'arma!', 'Fermo o sparo!', 'Centrale, sparatoria in corso!', 'A terra!', 'Centrale, sparatoria! Sì, lo so che è la mia pausa!', 'Ogni proiettile è un modulo da compilare, maledetto!', 'Arrenditi! Ho la suocera a cena, non ho tempo!'],
    squalo: ['Lo Squalo ti saluta!', 'Vieni fuori, Nino!', 'Sei un uomo morto!', 'Te la sei cercata!', 'Nino! Lo Squalo dice che ti vuole bene! Ma deve spararti!', 'Esci, che mia madre mi aspetta per pranzo!'],
    marsiglia: ['Tirez! Tirez!', 'Putain, il est là!', 'Crève, petit!', 'À gauche! À gauche!', 'Mais qui a pris ma baguette?! Pardon. Tirez!'],
    // [arcipelago]
    'isola:tribu': ['Uuh-ah! Uuh-ah!', 'Carne fresca!', 'Circondatelo!', 'Il fuoco è acceso!'],
    tutela_isola: ['Fuoco! Fuoco!', 'Intruso nella zona militare!', 'Copritemi!', 'Non farlo scappare!'],
  };
  const barksOf = n => COMBAT_BARKS[n.cop ? 'cop' : n.faction] || (n.faction && n.faction.startsWith('isola:') ? COMBAT_BARKS.tutela_isola : COMBAT_BARKS.squalo);
  function think(st, n) {
    if (n.dead) return;
    opinions(st, n);
    if (n.jailedUntil > st.t) { n.action = { name: 'in cella', scores: [], why: 'È al commissariato per un fermo.' }; return; }
    if (n.jailedUntil && n.jailedUntil <= st.t) { n.jailedUntil = 0; n.inside = false; }
    if (pensaCervelli(st, n)) return;   // [logica] la catena dei cervelli (CATENA, RANGHI), poi HOOKS.think
    n.__cervello = 'motore';
    const hos = hostile(st, n);
    if (n.inside) {
      n.action = { name: 'dentro', scores: [], why: `È dentro ${(PLACES[n.goalPlace || n.home] || PLACES[n.home]).name}.` };
      if (n.cop && n.standby && (wantedLevel(st) >= 2 || (wantedLevel(st) >= 1 && st.chase))) { n.inside = false; n.standby = false; say(st, n, 'Esco anch\'io. Dov\'è?'); }
      if (hos && n.faction === 'squalo') { n.inside = false; }
      return;
    }
    if (n.stun > 0) { n.action = { name: 'a terra', scores: [], why: 'È a terra.' }; return; }
    const p = st.player, d = dist(n.x, n.y, p.x, p.y), sees = seesPlayer(st, n), o = n.op, cur = n.action.name;
    const sc = []; const add = (name, v, why) => sc.push({ name, v: Math.max(0, v) + (name === cur ? .05 : 0), why });
    const lv = n.cop ? wantedLevel(st) : 0;
    if (sees && n.cop && lv >= 1) st.lastSeen = { x: p.x, y: p.y, clock: st.clock };
    // [arcipelago] le basi della Tutela avvisano e poi sparano; la tribù attacca chi entra nel villaggio o si fa vedere da vicino.
    // Se ti allontani molto dall'isola, si calmano.
    if (n.camp && n.faction) { const C = n.camp, dc = dist(p.x, p.y, C.x, C.y);
      if (!n.aggro && C.type === 'tribu' && (dc < C.r + 4 || (sees && d < 15))) { aggroFaction(st, n.faction); say(st, n, ['Uuh-ah! Uuh-ah!', 'Carne fresca!', 'Prendetelo!'][Math.floor(st.rng() * 3)], 3); }
      if (!n.aggro && C.type === 'base' && dc < C.r + 34 && ((sees && d < 32) || d < 12 || dc < C.r + 8)) {   // nella base ti scoprono comunque: ci sono le sentinelle
        if (!n.warned) { n.warned = true; n.warnT = st.clock; n.face = Math.atan2(p.y - n.y, p.x - n.x); say(st, n, 'Zona militare della Tutela! Torna indietro!', 3); }
        else if (dc < C.r * .7 || st.clock - n.warnT > 9) aggroFaction(st, n.faction); }
      if (n.aggro && dc > C.r + 150) { n.aggro = false; n.warned = false; } }
    // i Marsigliesi avvisano chi si avvicina alla valigetta. [eventi] Solo lì, al Pontile: mentre vanno e vengono dal Miramare passano
    // per la calata, e chi stava fermo a farsi gli affari suoi si prendeva l'avviso e poi una raffica di mitra
    const caseP = n.faction === 'marsiglia' && !n.aggro && isNight(st) && PLACES.pontile && dist(p.x, p.y, PLACES.pontile.x, PLACES.pontile.y) < 18;
    if (caseP && d < 4.5 && !p.vehicle) aggroFaction(st, 'marsiglia');
    if (caseP && d < 11 && sees) {
      if (!n.warned) { n.warned = true; say(st, n, 'Hé! Toi! Reste loin. Stai lontano!', 3); }
      else if (d < 6.5 || (p.cur !== 'pugni' && p.cur !== 'molotov' && d < 10)) { aggroFaction(st, 'marsiglia'); }
    }
    if (hos && n.weapon) {
      const seeC = seesPlayerCombat(st, n);
      if (seeC) n.seenP = { x: p.x, y: p.y, clock: st.clock };
      const recent = n.seenP && st.clock - n.seenP.clock < (n.cop ? 16 : 30);
      add('combatte', seeC || recent ? 2 : 0, seeC ? `Ti ha sotto tiro (${WEAPONS[n.weapon].name}).` : 'Ti cerca dove ti ha visto l\'ultima volta.');
      if (n.hp < n.maxHp * .3 && !n.cop) add('fugge', 2.2, 'È ferito gravemente: scappa.');
    }
    if (n.cop) {
      const fresh8 = st.lastSeen && st.clock - st.lastSeen.clock < 14;
      add('insegue', lv === 1 && (sees || fresh8) ? .6 + n.alert : 0, `Allerta ${Math.round(n.alert * 100)}%: ${sees ? 'ti vede' : 'va dove sei stato visto l\'ultima volta'}.`);
      if (lv >= 2 && !seesPlayerCombat(st, n) && st.lastSeen && st.clock - st.lastSeen.clock < 30) add('insegue', 1.2, 'Cerca il sospetto armato dove è stato visto.');
      const fm = framedTarget(st, n);
      if (fm) add('arresta', .5 + SEV[fm.type] * fm.conf * .5, `Crede che ${nameOf(st, fm.actor)} sia colpevole: ${LABEL[fm.type].toLowerCase()} (${m2src(fm)}).`);
      add('pattuglia', .35, `Giro di pattuglia: ${PLACES[placeFor(st, n)].name}.`);
      if (n.id === 'ferri' && n.standby === false && n.alert < .3) add('rientra', .45, 'Nessuno da cercare: torna in commissariato.');
      if (n.reinforcement && lv === 0) add('rientra', .9, 'Allarme rientrato.');
    } else {
      const sched = placeFor(st, n);
      add('routine', .35, `Alle ${clockStr(st.t)} va di solito a ${PLACES[sched].name}.`);
      if (n.panic > 0 && !hos) add('fugge', 1.6, 'Spari! Scappa al riparo.');
      if (!n.faction && sees && d < 13 && o.fear > .12) add('fugge', o.fear * 1.35 * (1 - d / 15) + .1, `Ha paura di te (${Math.round(o.fear * 100)}%) e sei a ${Math.round(d)} metri.`);
      // una pistola puntata addosso
      if (!n.faction && sees && d < 9 && p.cur !== 'pugni' && p.cur !== 'molotov' && Math.abs(angDiff(Math.atan2(n.y - p.y, n.x - p.x), p.face)) < .22) { add('fugge', 1.4, 'Gli stai puntando una pistola addosso.'); if (st.clock > n.barkCd) say(st, n, ['Non sparare! Ti prego!', 'Ho famiglia!', 'Calma, calma…'][Math.floor(st.rng() * 3)], 2); }
      const pr = pendingReport(st, n);
      if (pr && n.panic <= 0) add('denuncia', SEV[pr.type] * pr.conf * (.35 + n.tr.legge) * .8 - o.fear * .12, `Vuole denunciare ${pr.actor === 'player' ? 'te' : nameOf(st, pr.actor)}: ${LABEL[pr.type].toLowerCase()} (${m2src(pr)}).`);
      if (sees && d < 10 && !n.faction && n.panic <= 0) add('affronta', o.grudge * n.tr.cor * 1.25 - o.fear * .45 + (n.framedAngry ? .5 : 0) - (p.cur !== 'pugni' ? .4 : 0), n.framedAngry ? 'Sa che l\'hai incastrato. Vuole chiarire.' : `Rancore ${Math.round(o.grudge * 100)}%, coraggio ${Math.round(n.tr.cor * 100)}%.`);
      const danger = dangerAt(st, n, sched);
      if (danger > 0 && o.fear > .15 && sched !== n.home) add('evita', danger * o.fear * 1.6 + .1, `A ${PLACES[sched].name} è successo qualcosa di brutto: preferisce stare a casa.`);
    }
    sc.sort((a, b) => b.v - a.v);
    const best = sc[0];
    n.action = { name: best.name, scores: sc.map(s => ({ name: s.name, v: +s.v.toFixed(2), why: s.why })), why: best.why, since: cur === best.name ? n.action.since : st.clock };
    if (best.name !== cur) { n.path = []; n.wait = 0; n.goalPlace = null; if (best.name === 'combatte') { n.react = 0; if (st.clock > n.barkCd) say(st, n, barksOf(n)[Math.floor(st.rng() * 4)], 2.2); } }
    if (sees && !n.cop && !hos) maybeBark(st, n, d);
    if (n.cop && sees && lv === 1 && cur !== 'insegue') say(st, n, 'Fermo! Polizia!');
  }
  const m2src = m => m.source === 'visto' ? 'l\'ha visto' : m.source === 'voce' ? 'per sentito dire' : m.source;
  function maybeBark(st, n, d) {
    if (st.clock < n.barkCd || d > 8) return;
    const a = n.action.name;
    if (a === 'fugge') return n.panic > 0 ? null : say(st, n, n.op.fear > .5 ? 'Aiuto! Stammi lontano!' : 'Meglio girare al largo…');
    if (n.framedAngry && d < 5) return say(st, n, 'Sei tu che vai in giro a parlare di me, eh?');
    const top = n.mem.filter(m => m.actor === 'player').sort((x, y) => weight(st, y) - weight(st, x))[0];
    if (!top) return;
    if (top.silenced && n.bribed) return say(st, n, 'Io non ho visto niente, eh.');
    if (NEG[top.type] && d < 6) {
      if (top.source === 'sentito') return;
      // [coerenza] quello che dice dopo viene da quello che prova: chi ha paura si allontana, chi è dalla tua ti avverte, gli altri prendono le distanze
      const T = tono(st, n), cosa = top.source === 'visto' ? `Ti ho visto: ${youVerb(st, top, n.id)}.` : `${top.via[top.via.length - 1] || 'Si'} dice che ${youVerb(st, top, n.id)}.`;
      const poi = T === 'paura' ? ['Io non ho visto niente, va bene?', 'Stammi lontano, per favore.', 'Io ho famiglia, eh.']
        : T === 'rancore' ? ['Con me hai chiuso.', 'Non farti più vedere da queste parti.', 'Prima o poi la paghi.']
        : T === 'complice' ? ['Stai attento, che i Grigi ti cercano.', 'Io sto zitto. Ma altri no.', 'Fai piano, che qui parlano tutti.']
        : ['Io non voglio problemi.', 'Non so se è vero. Spero di no.', 'Vedi di non farlo davanti a casa mia.'];
      n.__tonoT = st.clock;   // per un po' niente chiacchiere leggere col giocatore (matti.js, eventi.js)
      return say(st, n, `${cosa} ${poi[Math.floor(st.rng() * poi.length)]}`, 3.6);
    }
    if (top.type === 'lavoro' && d < 6) return say(st, n, top.source === 'visto' ? 'Ciao Nino! Grazie ancora.' : `Ho sentito che ${youVerb(st, top, n.id)}. Bravo.`);
  }

  // ---------------- VOCI ----------------
  function rumorText(st, m, speakerId) {
    const who = m.actor === 'player' ? PLAYER_NAME : m.actor === 'ignoto' ? 'qualcuno' : nameOf(st, m.actor);
    return `Hai sentito? ${who} ${verbPast(st, m, speakerId || '__')}!`.replace(' ha dato una mano a', ' ha aiutato');
  }
  function shareOne(st, sp, ls) {
    if (sp.cop && !ls.cop) return false;   // [logica] l'agente ascolta (è la denuncia), ma i fatti della questura non li racconta in giro
    const cand = sp.mem.filter(m => !m.silenced && m.conf >= .3 && !m.liar && (m.actor !== 'ignoto' || m.source !== 'sentito' || m.type === 'rapina' || m.type === 'spari'))
      .filter(m => { const k = ls.mem.find(x => x.eventId === m.eventId); return !k || (k.actor === 'ignoto' && m.actor !== 'ignoto') || (k.actor !== m.actor && k.source !== 'visto' && m.conf > k.conf + .08); })
      .sort((a, b) => weight(st, b) - weight(st, a));
    const m = cand[0]; if (!m) return false;
    const r = rel(sp.id, ls.id);
    if (st.rng() > sp.tr.loq * (.45 + r)) return false;
    let type = m.type, distorted = m.distorted;
    if (ESCALATE[type] && st.rng() < .12) { type = ESCALATE[type]; distorted = true; }
    const copy = { eventId: m.eventId, type, trueType: m.trueType, actor: m.actor, target: m.target, owner: m.owner, place: m.place, shop: m.shop, t: m.t, accepted: m.accepted, conf: m.conf * (r > .5 ? .86 : .76), source: ls.cop ? 'denuncia' : 'voce', via: (m.via || []).concat([sp.first]), distorted, framedBy: m.framedBy };
    if (!addMemory(st, ls, copy)) return false;
    if (ls.cop && NEG[type] && m.actor === 'player') { sp.reported[m.eventId] = true; addLog(st, `${clockStr(st.t)} · ${sp.name} ha raccontato alla polizia: ${LABEL[type].toLowerCase()}.`, 'bad', m.eventId); }
    st.links.push({ a: sp.id, b: ls.id, until: st.clock + 2.4, type, actor: m.actor });
    say(st, sp, rumorText(st, copy, sp.id), 3.6);
    // [logica] una riga per voce ogni 15 s, non una per coppia (sullo stesso fatto erano più di cento in quattro minuti): il registro dei
    // passaggi resta in st.links e nella memoria di ognuno
    if (m.actor === 'player' || m.framedBy) { const VF = st.voceFeed || (st.voceFeed = {}); if (st.clock - (VF[m.eventId] || -99) >= 15) { VF[m.eventId] = st.clock; feed(st, `La voce corre: ${sp.first} → ${ls.first}`, 'rumor'); } }
    sp.gesture = 1.5;
    return true;
  }
  function gossip(st) {
    const out = st.npcs.filter(n => !n.dead && !n.inside && n.stun <= 0 && n.jailedUntil <= st.t && n.action.name !== 'fugge' && n.action.name !== 'combatte');
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      if (dist(a.x, a.y, b.x, b.y) > 3.2 || !los(a.x, a.y, b.x, b.y)) continue;
      if (a.faction !== b.faction && (a.faction || b.faction) && !(a.cop || b.cop)) continue; // i gangster non chiacchierano coi civili
      const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
      if (st.t - (st.chats[key] || -999) < 30) continue;
      if (st.rng() > .35) continue;
      st.chats[key] = st.t;
      const x = shareOne(st, a, b), y = shareOne(st, b, a);
      if (x || y) { a.face = Math.atan2(b.y - a.y, b.x - a.x); b.face = Math.atan2(a.y - b.y, a.x - b.x); a.wait = Math.max(a.wait, 2.2); b.wait = Math.max(b.wait, 2.2); }
    }
  }

  // ---------------- MOVIMENTO ----------------
  function goTo(n, x, y, roadCost) { n.path = findPath(n.x, n.y, x, y, roadCost || 3.2); n.goal = { x, y }; }
  // [passo] si cammina come le persone: ognuno col suo passo e il suo lato (si tiene la destra), le svolte si arrotondano,
  // in curva si rallenta un po'. Il corpo segue la direzione con un poco di ritardo, non scatta.
  const pHash = n => { if (n.__ph === undefined) { let h = 7; const s0 = String(n.id); for (let i = 0; i < s0.length; i++) h = (h * 31 + s0.charCodeAt(i)) % 10007; n.__ph = h / 10007; } return n.__ph; };
  function stepAlong(n, speed, dt, keepFace) {
    n.speedNow = 0;
    if (!n.path.length) return true;
    const h = pHash(n), last = n.path.length === 1;
    // [passo] chi era fermo da un po' e riparte: un attimo per guardare dove va e girarsi, poi si incammina (chi corre no)
    if (speed < 2.5 && !keepFace) {
      if ((n.__still || 0) > 1.5 && !n.__dep) n.__dep = .35 + h * .5;
      if (n.__dep > 0) { const w0 = n.path[0]; n.__dep -= dt; n.__still = 0; n.face += angDiff(Math.atan2(w0.y - n.y, w0.x - n.x), n.face) * Math.min(1, dt * (n.__dep < .25 ? 7 : 1.5)); n.__hd = n.face; if (n.__dep > 0) return false; }
    }
    n.__dep = 0; n.__still = 0;
    speed *= .9 + h * .2;
    // vicino a una svolta si punta già al punto dopo (se lo spigolo è libero)
    if (!last && Math.hypot(n.path[0].x - n.x, n.path[0].y - n.y) < .7 && walkM((n.x + n.path[1].x) / 2, (n.y + n.path[1].y) / 2)) n.path.shift();
    let w = n.path[0];
    // il suo lato: un po' a destra della linea, mai sull'ultimo punto (lì ci deve arrivare)
    if (n.path.length > 1 && !keepFace) {
      const nx2 = n.path[1].x - w.x, ny2 = n.path[1].y - w.y, L = Math.hypot(nx2, ny2) || 1, off = .12 + h * .35;
      const ox = w.x - ny2 / L * off, oy = w.y + nx2 / L * off; if (walkM(ox, oy)) w = { x: ox, y: oy };
    }
    const dx = w.x - n.x, dy = w.y - n.y, d = Math.hypot(dx, dy);
    if (d < 1e-3) { n.path.shift(); return !n.path.length; }
    const ta = Math.atan2(dy, dx);
    // la direzione di marcia gira con un limite (più svelta per chi corre); con una svolta stretta si rallenta
    if (n.__hd === undefined || !isFinite(n.__hd)) n.__hd = ta;
    const turn = angDiff(ta, n.__hd), maxT = (5 + speed * 1.5) * dt;
    n.__hd += Math.max(-maxT, Math.min(maxT, turn));
    const slow = Math.max(.35, Math.cos(Math.min(Math.PI / 2, Math.abs(angDiff(ta, n.__hd))))), s = speed * slow * dt;
    if (!keepFace) n.face += angDiff(n.__hd, n.face) * Math.min(1, dt * 8);
    n.speedNow = speed * slow;
    if (d <= Math.max(s, .12)) { const q = n.path.shift(); n.x = q === w ? w.x : n.x + dx; n.y = q === w ? w.y : n.y + dy; if (!n.path.length) { n.x = q.x; n.y = q.y; } return !n.path.length; }
    // si va nella direzione di marcia; se non si può (un muro) si va dritti al punto
    const mx = Math.cos(n.__hd) * s, my = Math.sin(n.__hd) * s;
    if (walkM(n.x + mx, n.y + my) && !taglia(n.x, n.y, n.x + mx, n.y + my)) { n.x += mx; n.y += my; } else { if (!taglia(n.x, n.y, n.x + dx / d * s, n.y + dy / d * s)) { n.x += dx / d * s; n.y += dy / d * s; } n.__hd = ta; }   // [pedonale] dritti al punto, ma non attraverso un muraglione
    return false;
  }
  // [passo] chi cammina vicino al giocatore non passa attraverso gli altri: ci si scansa (appena, ognuno la sua metà)
  // [seduti] chi sta seduto al suo posto (panchina, cinema, tavolino delle carte, spiaggia…: il blocco della giornata con un oggetto,
  // fermo) non si sposta di peso: prima separate(), lo scostamento a griglia e pushOutOfVehicles lo facevano scivolare di 0,3-1 m
  // al secondo quando gli altri seduti accanto o un'auto lo sfioravano. Lo scostamento lo fa tutto chi è in piedi
  const SIT_OBJ = { panchina: 1, cinema: 1, carte: 1, spiaggia: 1, tavola: 1, barbiere: 1, tv: 1, radio: 1, bancone: 1, banco_chiesa: 1, canna: 1, libri: 1, album: 1 };
  const seated = n => (n.speedNow || 0) < .3 && !n.dead && n.stun <= 0 && ((n.pop && n.pop.cur && SIT_OBJ[n.pop.cur.obj] && n.action && n.action.name === 'routine') || (n.__posto && n.__posto.arrived && /^(siede|siede_terra|carte|tavola|dorme)$/.test(n.__posto.pose || '')));   // anche chi riempie un posto (popolo.js) seduto
  const SEP2 = new Map(), SEP2L = [], SEP2P = [];
  function separate(st) {
    const p = st.player, cell = SEP2, L = SEP2L; cell.clear(); L.length = 0; let pi = 0;   // [fluido] chiavi numeriche e caselle riusate (prima una stringa per persona e nove per vicino)
    for (const n of st.npcs) { if (n.dead || n.inside || n.room || n.stun > 0 || (n.pop && !n.pop.near) || Math.abs(n.x - p.x) > 60 || Math.abs(n.y - p.y) > 60) continue; const k = (Math.floor(n.x / 1.2) + 8192) * 16384 + Math.floor(n.y / 1.2) + 8192; let C = cell.get(k); if (!C) { C = SEP2P[pi] || (SEP2P[pi] = []); pi++; C.length = 0; cell.set(k, C); } C.push(n); L.push(n); }
    for (let q = pi; q < SEP2P.length && SEP2P[q].length; q++) SEP2P[q].length = 0;
    for (const n of L) {
      const cx = Math.floor(n.x / 1.2), cy = Math.floor(n.y / 1.2);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const C = cell.get((cx + ox + 8192) * 16384 + cy + oy + 8192); if (!C) continue;
        for (const k of C) { if (k === n || k.id < n.id) continue; const dx = k.x - n.x, dy = k.y - n.y, d = Math.hypot(dx, dy), R = .62; if (d >= R || d < 1e-4) continue;
          const sn = seated(n), sk = seated(k); if (sn && sk) continue;   // [seduti] due seduti vicini restano dove sono
          const push = (R - d) / 2, ux = dx / d, uy = dy / d, a = sn ? 0 : sk ? (n.speedNow > .3 ? 1 : .6) : (n.speedNow > .3 ? .5 : .3), b = sk ? 0 : sn ? (k.speedNow > .3 ? 1 : .6) : (k.speedNow > .3 ? .5 : .3);
          if (walkM(n.x - ux * push * a, n.y - uy * push * a)) { n.x -= ux * push * a; n.y -= uy * push * a; }
          if (walkM(k.x + ux * push * b, k.y + uy * push * b)) { k.x += ux * push * b; k.y += uy * push * b; } } }
    }
  }
  function wanderSpot(st, place) {
    for (let i = 0; i < 10; i++) {
      const tx = place.tx + Math.round((st.rng() - .5) * 5), ty = place.ty + Math.round((st.rng() - .5) * 4);
      if (walkT(tx, ty)) return { x: tx * TS + TS / 2 + (st.rng() - .5) * 1.2, y: ty * TS + TS / 2 + (st.rng() - .5) * 1.2 };
    }
    return { x: place.x, y: place.y };
  }
  function moveNpc(st, n, dt) {
    knockback(st, n, dt);
    if (n.dead) { n.speedNow = 0; return; }
    n.anim += dt * (n.speedNow > 0 ? n.speedNow * 3.2 : 1);
    if (n.gesture > 0) n.gesture -= dt;
    if (n.panic > 0) n.panic -= dt;
    if (n.cool > 0) n.cool -= dt;
    if (n.stun > 0) { n.stun -= dt; n.speedNow = 0; return; }
    if (n.alarm && !n.inside && alarmStep(st, n, dt)) return;   // [passo]
    if (!(n.speedNow > .3)) n.__still = (n.__still || 0) + dt;   // [passo] da quanto è fermo (per la partenza)
    if (n.jailedUntil > st.t) { n.x = PLACES.commissariato.x; n.y = PLACES.commissariato.y - 1; n.inside = true; return; }
    const a = n.action.name, p = st.player;
    if (HOOKS.move && HOOKS.move(st, n, dt, a)) return;
    if (a === 'dentro') {
      if (n.cop) return;
      const want = placeFor(st, n);
      const stay = want === n.home && (n.nocturnal ? !isNight(st) : isNight(st));
      if (!stay) { n.inside = false; n.action.name = 'routine'; n.goalPlace = null; }
      return;
    }
    if (n.wait > 0 && a !== 'fugge' && a !== 'insegue' && a !== 'combatte') { n.wait -= dt; n.speedNow = 0; return; }
    if (a === 'combatte') return combatMove(st, n, dt);
    if (a === 'fugge') {
      const src = n.panic > 0 && n.fleeFrom ? n.fleeFrom : p;
      // [scontri] si scappa verso un luogo vicino (entro 200 m: il più lontano dell'isola stava spesso su un'altra isola, e la
      // ricerca fallita esplorava tutta la mappa a ogni fotogramma); se il percorso non c'è si corre via e si riprova tra 2 s
      if (!n.path.length && st.clock > (n.__fleeRe || 0)) { let best = null, bd = -1e9; for (const pl of Object.values(PLACES)) { const dn = dist(pl.x, pl.y, n.x, n.y); if (dn > 200) continue; const s = dist(pl.x, pl.y, src.x, src.y) - dn * .5; if (s > bd) { bd = s; best = pl; } } if (best) goTo(n, best.x, best.y); if (!n.path.length) n.__fleeRe = st.clock + 2; }
      if (n.path.length) { stepAlong(n, 3.6, dt); return; }
      { const a = Math.atan2(n.y - src.y, n.x - src.x); for (const o of [0, .6, -.6, 1.2, -1.2]) { const sx = n.x + Math.cos(a + o) * 3.6 * dt, sy = n.y + Math.sin(a + o) * 3.6 * dt; if (walkM(sx, sy)) { n.x = sx; n.y = sy; n.speedNow = 3.6; n.face = a + o; break; } } }
      return;
    }
    if (a === 'denuncia') {
      const cops = st.npcs.filter(k => k.cop && !k.inside && !k.dead);
      const cop = cops.find(k => dist(n.x, n.y, k.x, k.y) < 12 && canSee(st, n, k.x, k.y));
      const tx = cop ? cop.x : PLACES.commissariato.x, ty = cop ? cop.y : PLACES.commissariato.y;
      if (dist(n.x, n.y, tx, ty) < 2) { deliverReport(st, n, cop || st.npcs.find(k => k.cop && !k.dead)); n.path = []; return; }
      if (!n.path.length || !n.goal || dist(n.goal.x, n.goal.y, tx, ty) > 3) goTo(n, tx, ty);
      stepAlong(n, 1.9, dt); return;
    }
    if (a === 'affronta') {
      if (dist(n.x, n.y, p.x, p.y) > 1.6) { if (!n.path.length || dist(n.goal.x, n.goal.y, p.x, p.y) > 2) goTo(n, p.x, p.y); stepAlong(n, 2.2, dt); }
      else { n.face = Math.atan2(p.y - n.y, p.x - n.x); n.speedNow = 0; if (n.framedAngry && n.tr.cor > .7 && st.clock > (n.shoveAt || 0) && !p.vehicle) { n.shoveAt = st.clock + 6; p.kbx = Math.cos(n.face) * 5.5; p.kby = Math.sin(n.face) * 5.5; damagePlayer(st, 8, n.face, n.id); /* [anim] lo spintone ti manda indietro di un metro e barcolli; prima p.stun = .8 = a terra come morto */ say(st, n, 'Questa è per le voci che metti in giro!'); } }
      return;
    }
    if (a === 'insegue') {
      const tgt = seesPlayer(st, n) ? p : st.lastSeen;
      if (!tgt) return;
      const pv = p.vehicle ? st.vehicles.find(v => v.id === p.vehicle) : null;
      if (wantedLevel(st) === 1 && dist(n.x, n.y, p.x, p.y) < 1.3 && (!pv || Math.abs(pv.speed) < 2.5)) { arrest(st, n); return; }
      if (!n.path.length || dist(n.goal.x, n.goal.y, tgt.x, tgt.y) > 2) goTo(n, tgt.x, tgt.y, 1);
      stepAlong(n, n.id === 'ferri' ? 4.6 : 4.3, dt); return;
    }
    if (a === 'arresta') {
      const fm = framedTarget(st, n); if (!fm) return;
      const tn = byId(st, fm.actor);
      if (dist(n.x, n.y, tn.x, tn.y) < 1.4) { jailNpc(st, n, tn, fm); return; }
      if (!n.path.length || dist(n.goal.x, n.goal.y, tn.x, tn.y) > 2) goTo(n, tn.x, tn.y, 1);
      stepAlong(n, 2.6, dt); return;
    }
    if (a === 'rientra') {
      if (n.reinforcement) {
        const car = st.vehicles.find(v => v.id === n.car);
        if (!car || car.wreck || dist(n.x, n.y, car.x, car.y) < 2.2) { n.gone = true; return; }
        if (!n.path.length) goTo(n, car.x, car.y, 1); stepAlong(n, 2.4, dt); return;
      }
      const c = PLACES.commissariato;
      if (dist(n.x, n.y, c.x, c.y) < 1.5) { n.inside = true; n.standby = true; n.action.name = 'dentro'; return; }
      if (!n.path.length) goTo(n, c.x, c.y); stepAlong(n, 1.8, dt); return;
    }
    const placeId = a === 'evita' ? n.home : placeFor(st, n), place = PLACES[placeId];
    if (n.goalPlace !== placeId) { n.goalPlace = placeId; const s = n.shop === placeId ? { x: place.x, y: place.y } : wanderSpot(st, place); goTo(n, s.x, s.y); }
    const arrived = stepAlong(n, n.cop ? 1.7 : 1.35, dt);
    if (arrived) {
      const homeTime = n.nocturnal ? !isNight(st) : isNight(st);
      if ((placeId === n.home) && n.id !== 'sandro' && !n.faction && (homeTime || n.cop) && dist(n.x, n.y, place.x, place.y) < 3 && (n.cop ? n.standby : true)) { n.inside = true; n.action.name = 'dentro'; return; }
      if (placeId === n.home && n.nocturnal && homeTime && dist(n.x, n.y, place.x, place.y) < 3) { n.inside = true; n.action.name = 'dentro'; return; }
      if (dist(n.x, n.y, place.x, place.y) > 8) { goTo(n, place.x, place.y); return; }
      n.wait = 2 + st.rng() * 5;
      if (n.shop === placeId) { n.face = Math.PI / 2 * (place.ty > 7 ? -1 : 1); goTo(n, place.x + (st.rng() - .5) * 1.2, place.y); }
      else { const s = wanderSpot(st, place); goTo(n, s.x, s.y); }
    }
  }
  function combatMove(st, n, dt) {
    const p = st.player, W = WEAPONS[n.weapon];
    const seeC = seesPlayerCombat(st, n), d = dist(n.x, n.y, p.x, p.y);
    if (W.melee && seeC) {   // [arcipelago] col coltello: si corre addosso (aggirando capanne e alberi), si colpisce da vicino
      const ang = Math.atan2(p.y - n.y, p.x - n.x); n.face = ang; n.mcool = (n.mcool || 0) - dt;
      const busy = st.npcs.filter(k => k !== n && k.camp === n.camp && !k.dead && k.aggro && dist(k.x, k.y, p.x, p.y) < 1.7).length;
      if (busy >= 2 && d < 4.5) { const sa = ang + Math.PI / 2 * (pHash(n) < .5 ? 1 : -1), sx = n.x + Math.cos(sa) * 1.6 * dt, sy = n.y + Math.sin(sa) * 1.6 * dt; if (walkM(sx, sy)) { n.x = sx; n.y = sy; n.speedNow = 1.6; } if (d < 3) { const bx = n.x - Math.cos(ang) * 1.5 * dt, by = n.y - Math.sin(ang) * 1.5 * dt; if (walkM(bx, by)) { n.x = bx; n.y = by; } } return; }   // al massimo due addosso: gli altri girano attorno
      if (d > 1.35 || p.vehicle) { if (!n.path.length || !n.goal || dist(n.goal.x, n.goal.y, p.x, p.y) > 1.5) goTo(n, p.x, p.y, 1); if (n.path.length) stepAlong(n, 3.9, dt); else { const sx = n.x + Math.cos(ang) * 3.9 * dt, sy = n.y + Math.sin(ang) * 3.9 * dt; if (walkM(sx, sy)) { n.x = sx; n.y = sy; n.speedNow = 3.9; } } n.anim += dt * 6; return; }
      if (n.mcool <= 0) { n.mcool = 1.3 + st.rng() * .7; n.gesture = .3; damagePlayer(st, 5 + st.rng() * 4, ang, 'coltello'); st.sfx.push({ k: 'swing', x: n.x, y: n.y }); }
      return; }
    if (n.reloadT > 0) { n.reloadT -= dt; if (n.reloadT <= 0) n.mag = W.mag; }
    if (!seeC) {
      n.react = 0; const tgt = n.seenP; if (!tgt) return;
      if (!n.path.length || dist(n.goal.x, n.goal.y, tgt.x, tgt.y) > 2) goTo(n, tgt.x, tgt.y, 1);
      stepAlong(n, 3.4, dt); return;
    }
    const ang = Math.atan2(p.y - n.y, p.x - n.x);
    n.face += angDiff(ang, n.face) * Math.min(1, dt * 9);
    n.react += dt;
    // posizione: distanza ideale e movimento laterale
    const ideal = n.weapon === 'lupara' ? 5 : n.weapon === 'mitra' ? 8 : 9;
    n.strafeT -= dt; if (n.strafeT <= 0) { n.strafe = st.rng() < .5 ? -1 : 1; n.strafeT = 1.2 + st.rng() * 1.8; }
    let mx = Math.cos(ang + Math.PI / 2) * n.strafe * .8, my = Math.sin(ang + Math.PI / 2) * n.strafe * .8;
    if (d > ideal + 2) { mx += Math.cos(ang) * 1.2; my += Math.sin(ang) * 1.2; }
    else if (d < ideal - 3) { mx -= Math.cos(ang); my -= Math.sin(ang); }
    const l = Math.hypot(mx, my) || 1, sp = 2.4;
    const nx = n.x + mx / l * sp * dt, ny = n.y + my / l * sp * dt;
    if (walkM(nx, ny) && walkM(nx + .3, ny) && walkM(nx - .3, ny)) { n.x = nx; n.y = ny; n.speedNow = sp; } else { n.strafe *= -1; n.speedNow = 0; }
    n.anim += dt * 4;
    // fuoco
    if (n.reloadT > 0 || n.react < .5 || n.cool > 0) return;
    if (n.mag <= 0) { n.reloadT = W.reload * 1.2; return; }
    if (W.auto) { if (n.burst <= 0) { n.burst = 3 + Math.floor(st.rng() * 4); } }
    const moving = p.vehicle ? .06 : Math.abs(p.speed) > 3 ? .05 : 0;
    const skill = n.cop ? .07 : n.faction === 'marsiglia' ? .08 : n.camp ? .2 : .1;   // [arcipelago] i soldati delle isole sparano male
    shoot(st, n, n.weapon, Math.atan2(p.y - n.y, p.x - n.x), W.spread + skill + moving + d * .004, n.id);
    n.mag--;
    if (W.auto) { n.burst--; n.cool = n.burst > 0 ? W.rate * 1.3 : .8 + st.rng() * .6; }
    else n.cool = W.rate * (n.weapon === 'lupara' ? 1.6 : 2.6) + st.rng() * .35;
    panicAround(st, n.x, n.y, 22, 6);
    if (st.clock > n.barkCd && st.rng() < .15) say(st, n, barksOf(n)[Math.floor(st.rng() * 4)], 1.8);
  }
  function deliverReport(st, n, cop) {
    let told = 0;
    for (const m of n.mem) {
      if (m.actor === 'ignoto' || !NEG[m.type] || m.silenced || n.reported[m.eventId] || m.conf < .5 || m.liar) continue;
      if (m.type === 'corruzione' && m.accepted) continue;
      if (m.actor === 'player' && st.casiChiusi && st.casiChiusi[m.eventId] !== undefined) continue;   // [logica] caso chiuso
      n.reported[m.eventId] = true; told++;
      if (cop) addMemory(st, cop, { eventId: m.eventId, type: m.type, trueType: m.trueType, actor: m.actor, target: m.target, owner: m.owner, place: m.place, shop: m.shop, t: m.t, conf: Math.min(1, m.conf * .95), source: 'denuncia', via: (m.via || []).concat([n.first]), distorted: m.distorted, framedBy: m.framedBy });
      if (m.actor === 'player') { if (n._repLogged !== st.t) { addLog(st, `${clockStr(st.t)} · ${n.name} ti ha denunciato.`, 'bad', m.eventId); feed(st, `${n.first} ti ha denunciato alla polizia.`, 'bad'); } n._repLogged = st.t; }
      else addLog(st, `${clockStr(st.t)} · ${n.name} ha denunciato ${nameOf(st, m.actor)}.`, 'info', m.eventId);
    }
    if (told) say(st, n, 'Agente, devo dirle una cosa.');
    n.action.name = 'routine'; n.goalPlace = null;
  }
  function jailNpc(st, cop, tn, m) {
    tn.jailedUntil = st.t + 240; tn.inside = true; tn.path = [];
    st.npcs.forEach(c => { if (c.cop) c.mem.forEach(k => { if (k.actor === tn.id) k.closed = true; }); });
    say(st, cop, `${tn.first}, vieni con me. ${LABEL[m.type]}.`);
    const own = !m.framedBy && st.events.some(e => e.id === m.eventId && e.actor === tn.id);
    if (own) addLog(st, `${clockStr(st.t)} · ${cop.name} ha arrestato ${tn.name}: ${LABEL[m.type].toLowerCase()}.`, 'bad', m.eventId);
    else { addLog(st, `${clockStr(st.t)} · ${cop.name} ha arrestato ${tn.name} per un fatto commesso da te.`, 'info', m.eventId); feed(st, `La polizia ha arrestato ${tn.first}. Al posto tuo.`, 'rumor'); }
    if (HOOKS.jailed) HOOKS.jailed(st, cop, tn, m, own);
    st.moments.push({ kind: 'jail', npcs: [tn.id, cop.id], until: st.clock + 1.5 });
    if (tn.id === 'sandro' && st.deadline < 1e8) { st.deadline += 240; feed(st, 'Lo Squalo è in cella: la scadenza slitta di 4 ore.', 'money'); }   // [logica] la scadenza c'è solo nella premessa del debito
    if (m.framedBy === 'player') tn.framedAngry = true;
  }
  // [logica] LA PENA PROPORZIONATA: per un fatto da poco (il caso aperto più grave sotto 0,7: scippo, vandalismo, furto, un controllo
  // andato male) è un fermo: un'ora, multa del 15%, e non conta fra i tre arresti (né per il sequestro della cassa di soldi.js, che
  // guarda p.arrests). Per i fatti gravi (aggressione, rapina, ferimento, omicidio, un agente ucciso) l'arresto di prima: tre ore, 30%
  function gravitaAperta(st) {
    let g = 0; for (const n of st.npcs) if (n.cop && !n.dead) for (const m of n.mem) if (m.actor === 'player' && NEG[m.type] && !m.closed && !m.silenced) g = Math.max(g, SEV[m.trueType || m.type] || 0);   // la pena per quello che hai fatto davvero, non per la voce gonfiata
    return st.copKilled || st.player.kills > 0 ? 1 : g;
  }
  function arrest(st, cop) {
    const p = st.player, lieve = gravitaAperta(st) < .7, fine = Math.ceil(p.money * (lieve ? .15 : .3));
    if (p.vehicle) exitVehicle(st);
    p.money -= fine; if (lieve) p.fermi = (p.fermi || 0) + 1; else p.arrests++; p.carrying = null; if (st.job && !st.job.crime) st.job = null;
    const lost = Object.keys(p.arms).filter(k => k !== 'pugni').length;
    p.arms = { pugni: {} }; p.cur = 'pugni';
    p.x = PLACES.commissariato.x; p.y = PLACES.commissariato.y + 1; st.t += lieve ? 60 : 180;
    closePoliceCases(st);
    addLog(st, `${clockStr(st.t)} · ${lieve ? 'Fermato. Un\'ora' : 'Arrestato. Tre ore'} in camera di sicurezza, multa di ${fine}.000 lire${lost ? ', armi sequestrate' : ''}.`, 'bad');
    feed(st, `${lieve ? 'Fermato' : 'Arrestato'} da ${cop.first}. Multa di ${fine}.000 lire${lost ? ', armi sequestrate' : ''}.`, 'bad');
    st.moments.push({ kind: 'arrest', until: st.clock + 2.5 });
    if (p.arrests >= 3) st.over = { win: false, reason: st.deadline < 1e8 ? 'Terzo arresto. Stavolta non esci: torni dentro, e lo Squalo ti aspetta fuori.' : 'Terzo arresto. Stavolta la Tutela non ti lascia uscire: per la Risacca sei bruciato.' };   // [logica] la premessa della Risacca non ha lo Squalo
  }

  // ---------------- GIOCATORE E VEICOLI ----------------
  // [salto] tieni premuto (Spazio) per caricare, rilascia per saltare: più carichi, più vai in alto. A piedi e in BMX
  // (il bunny hop), non in auto né a nuoto. p.jz è l'altezza da terra, p.jvz la velocità in su; la BMX salta con te (v.jz).
  const JUMP = { g: 18, maxCharge: .7, foot: [3, 5.2], bmx: [3.6, 6.8] }, PACE_BMX = [1, .55, .8, 1];
  function canJump(st) { const p = st.player; if (st.over || p.stun > 0 || p.swim || p.jz > 0) return false; if (!p.vehicle) return true; const v = st.vehicles.find(k => k.id === p.vehicle); return !!(v && VK[v.kind].pocket); }
  function jumpHold(st, on) {
    const p = st.player;
    if (on && FIX_CAM7 && !p.vehicle && !p.lv) { p.jcharge = null; if (!canJump(st)) { if (C8.on && p.jz > 0) p.jbuf = st.clock; return; } p.jvz = Math.sqrt(2 * JUMP.g * MOV7.salto); p.jz = .001; p.jumpT = st.clock; st.sfx.push({ k: 'jump', x: p.x, y: p.y }); return; }   // [camera7] a piedi si salta quando premi   // [controlli8] in aria: si salta all'atterraggio (p.jbuf)
    if (on) { if (p.jcharge == null && canJump(st)) p.jcharge = 0; return; }
    if (p.jcharge == null) return; const k = clamp(p.jcharge / JUMP.maxCharge, 0, 1); p.jcharge = null;
    if (!canJump(st)) return;
    const R = p.vehicle ? JUMP.bmx : JUMP.foot, sp = Math.abs(p.speed || 0);
    p.jvz = R[0] + (R[1] - R[0]) * k + Math.min(.6, sp * .05); p.jz = .001; p.jumpT = st.clock;
    if (GUIDA2 && p.vehicle) { const v = st.vehicles.find(q => q.id === p.vehicle); if (v) { v.hopQ = quotaSuolo(v.x, v.y); v.airYaw = 0; v.airMax = 0; v.sopra = null; } }
    st.sfx.push({ k: 'jump', x: p.x, y: p.y });
  }
  function jumpStep(st, dt) {
    const p = st.player, v = p.vehicle ? st.vehicles.find(k => k.id === p.vehicle) : null;
    if (p.jcharge != null) { if (!canJump(st)) p.jcharge = null; else p.jcharge = Math.min(JUMP.maxCharge, p.jcharge + dt); }
    if (p.jz > 0) {
      if (FIX_CAM7) { p.jz += p.jvz * dt - .5 * JUMP.g * dt * dt; p.jvz -= JUMP.g * dt; }   // [camera7] il volo esatto: la stessa altezza a ogni frequenza
      else { p.jvz -= JUMP.g * dt; p.jz += p.jvz * dt; }
      if (p.jz <= 0) { p.landV = -p.jvz; p.jz = 0; p.jvz = 0; p.landT = st.clock; st.sfx.push({ k: 'land', x: p.x, y: p.y }); if (GUIDA2 && v && VK[v.kind].pocket) { v.jz = 0; bmxLand(st, v); }
        if (C8.on && !p.vehicle && p.jbuf != null) { const b = st.clock - p.jbuf; p.jbuf = null; if (b <= C8.K.bufSalto) jumpHold(st, true); } }   // [controlli8] lo Spazio premuto poco prima
    }
    if (v) { v.jz = p.jz || 0; v.jvz = p.jvz || 0; if (GUIDA2 && VK[v.kind].pocket) bmxLine(st, v, dt); }
  }
  // [bmx] i trick con le frecce (la bici si guida col punta e clicca): giù tenuta = impennata, destra/sinistra tenuta = un piede
  // sulla pedalina di quel lato, il corpo fuori. v.wheelie (0-1) e v.peg (-1 destra … +1 sinistra) salgono e scendono morbidi.
  function bmxTricks(v, t, dt, st) {
    const k = Math.min(1, dt * 7), w = t && t.wheelie ? 1 : 0, pg = t ? (t.peg || 0) : 0;
    if (GUIDA2 && st) { bmxManual(st, v, t, dt); if (st.clock - (v.manStop || -9) < .6) { v.wheelie = 0; return; } }
    v.wheelie = (v.wheelie || 0) + (w - (v.wheelie || 0)) * k; if (v.wheelie < .002) v.wheelie = 0;
    v.peg = (v.peg || 0) + (pg - (v.peg || 0)) * k; if (Math.abs(v.peg) < .002) v.peg = 0;
  }
  // [guida2] L'IMPENNATA IN EQUILIBRIO (manual): b > 0 il muso troppo su (oltre 1 ti ribalti: caduta), b < 0 il muso giù (sotto -1 la ruota
  // davanti tocca: l'impennata finisce, senza cadere). L'equilibrio scappa da solo (instabile, un po' di vento); S tira su, W spinge giù.
  // Senza W/S (tocco, Game Boy, clic) scappa più piano e verso il basso: dura qualche secondo e finisce pulita. Vale 70 punti al secondo
  function bmxManual(st, v, t, dt) {
    const p = st.player, on = !!(t && t.wheelie) && !p.jz && Math.hypot(v.vx || 0, v.vy || 0) > 1.2;
    if (!on) { if (v.man) { if (v.man.t > .5) bmxTrick(st, 'Impennata ' + v.man.t.toFixed(1) + ' s', 70 * v.man.t); v.man = null; } return; }
    const M = v.man || (v.man = { b: .1, t: 0, n: 0 }), lean = t.lean || 0, tasti = t.lean !== undefined;
    M.n += ((st.rng() - .5) * 2 - M.n) * Math.min(1, dt * 3);
    M.b += (M.b * (tasti ? 1.35 : .7) + M.n * (tasti ? .9 : .5) + lean * 2.4 - (tasti ? 0 : .25)) * dt; M.t += dt;
    if (M.b > 1) { bmxBail(st, v, 'Ribaltato all\'indietro!'); return; }
    if (M.b < -1) { if (M.t > .5) bmxTrick(st, 'Impennata ' + M.t.toFixed(1) + ' s', 70 * M.t); v.man = null; v.wheelie = 0; v.manStop = st.clock; }
  }
  function movePlayer(st, dt, inp) {
    const p = st.player;
    if (p.cool > 0) p.cool -= dt;
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { const W = WEAPONS[p.cur], a = p.arms[p.cur]; if (a && W.mag) { const need = W.mag - a.mag, take = Math.min(need, a.reserve); a.mag += take; a.reserve -= take; } } }
    p.bloom = Math.max(0, p.bloom - dt * .35);
    if (p.punch > 0) p.punch -= dt;
    if (st.clock - p.hurtT > 7 && p.hp < 100) p.hp = Math.min(100, p.hp + dt * 3);
    if (!p.vehicle) knockback(st, p, dt);
    jumpStep(st, dt);   // [salto]
    if (p.stun > 0) { p.stun -= dt; p.speed = 0; p.vx = p.vy = 0; return; }
    if (p.vehicle) { p.vx = p.vy = 0; return driveVehicle(st, st.vehicles.find(v => v.id === p.vehicle), dt, inp); }
    if (p.sk && p.sk.on && typeof Skate !== 'undefined' && Skate.move(st, dt, inp)) return;   // [skate] in tavola si muove lo skate
    const ix = inp.x, iy = inp.y;
    p.swim = !p.indoor && !p.lv && seaM(p.x, p.y);   // [costa] in acqua si nuota
    if (FIX_CAM7 && !p.indoor && !p.lv) muovi7(st, p, dt, inp);   // [camera7] fuori, a terra
    else if (ix || iy) { if (FIX_CAM7) p.vx = p.vy = 0;
      const l = Math.hypot(ix, iy); let sp = p.swim ? (inp.sprint ? 2.7 : 1.8) : (p.sneak ? 1.7 : inp.pace >= 3 ? 7.8 : inp.sprint ? 6.4 : (p.cur !== 'pugni' && p.cur !== 'molotov' ? 3.8 : 4.2)) * (p.loadK || 1);   // [oggetti] col carico addosso si va piano
      if (inp.mag !== undefined && !p.swim && !p.sneak && !(inp.pace >= 3)) sp = (1.3 + 5.1 * Math.min(1, inp.mag)) * (p.loadK || 1);   // [levetta] più il dito è lontano dal centro, più si va svelti (dal passo alla corsa)
      p.__st = st;   // [monte] i livelli (sotto terra, sul ponte) sanno dove si cammina
      const hitWall = tryMove(p, ix / l * sp * dt, iy / l * sp * dt, .35, !p.indoor && !p.lv && !p.carrying);   // [costa] il giocatore può entrare in mare (con un peso in braccio no)
      p.swim = !p.indoor && !p.lv && seaM(p.x, p.y);
      const LVm = typeof Livelli !== 'undefined' ? Livelli : null;
      if (LVm && LVm.moved(st, ix / l, iy / l, hitWall)) { /* [monte] gestito dai livelli */ }
      else if (p.indoor) {
        const L = indoorL(p);
        const e = entNear(L, p), ox = e.out[0] - e.in[0], oy = e.out[1] - e.in[1], ol = Math.hypot(ox, oy) || 1;   // [botteghe] portone o porta della bottega
        const doorX = e.side === 'N' || e.side === 'S' ? e.x : e.side === 'W' ? L.box[0] : L.box[0] + L.box[2], doorY = e.side === 'W' || e.side === 'E' ? e.y : e.side === 'N' ? L.box[1] : L.box[1] + L.box[3];
        if (INT.outside(L, p.x, p.y) || (p.indoor.f === 0 && Math.hypot(p.x - doorX, p.y - doorY) < 1.1 && (ix * ox + iy * oy) / (l * ol) > .3)) exitBuilding(st);
        else if (L.stairs && INT.stairGo) { const g = INT.stairGo(L, p.indoor.f, p.x, p.y); if (g) { p.indoor.f = g.f; p.x = g.x; p.y = g.y; p.path = []; if (HOOKS.indoor) HOOKS.indoor(st, L.b, true); } }   // [interni] scale di più piani
        else if (L.stairs && INT.onStairTop(L, p.x, p.y)) { const f = p.indoor.f; p.indoor.f = f ? 0 : 1; const q = f ? L.stairs.foot : L.stairs.landing; p.x = q[0]; p.y = q[1]; if (HOOKS.indoor) HOOKS.indoor(st, L.b, true); }
      } else if (inp.door !== undefined && inp.door !== null) {
        // [porte] si entra solo dalla porta cliccata (inp.door, l'edificio): camminare coi tasti o con la levetta lungo un muro non apre
        // più le porte che si sfiorano (prima bastavano 5° verso il muro: 54 porte su 80). Coi tasti si entra col tasto azione (F, act
        // 'porta'; sul telefono e sul Game Boy il pulsante Entra). Non serve più sbattere contro il muro (hitWall): alcune case della città
        // nuova hanno la casella dietro la porta senza muro (la casa bi 489, larga una casella) e lì non si entrava mai
        const D = doorFront(st, [ix, iy], inp.door, .35); if (D) enterBuilding(st, D.bi, D.shop);   // [botteghe] la porta della bottega o il portone
      } else if (!p.lv) portaCammino(st, p, ix, iy, dt, inp);   // [ritocchi] camminando verso la porta si entra
      const back = inp.aim !== undefined && Math.abs(angDiff(Math.atan2(iy, ix), inp.aim)) > 2.2;
      const ta = inp.aim !== undefined ? inp.aim : Math.atan2(iy, ix); p.face += angDiff(ta, p.face) * (1 - Math.exp(-dt * 28)); p.speed = back ? -sp : sp;   // [fluido] girarsi non dipende dai fotogrammi (1 - e^-k·dt) ed è svelto: un dietrofront in ~0,1 s (prima ~0,2 s e più lento coi fotogrammi lunghi)
    } else { p.speed = 0; if (inp.aim !== undefined) p.face += angDiff(inp.aim, p.face) * (1 - Math.exp(-dt * 14)); }   // [fluido]
    p.anim += dt * (p.speed ? Math.abs(p.speed) * 3 : 1);
    if ((!p.lv || (p.lv.k !== 'ug' && p.lv.k !== 'tetto' && p.lv.k !== 'scala')) && !p.indoor) pushOutOfVehicles(st, p, .35);   // [monte] sotto terra le auto sono sopra la testa; [tetti4] sui tetti e sulle scale sono sotto i piedi; [regia] dentro le case sono fuori
  }
  // [camera7] il passo a piedi fuori: la velocità con l'accelerazione e la frenata, la svolta col tetto laterale, lo scivolare lungo i muri
  function muovi7(st, p, dt, inp) {
    const ix = inp.x || 0, iy = inp.y || 0, l = Math.hypot(ix, iy), K = C8.on ? Object.assign({}, MOV7, C8.K) : MOV7;   // [controlli8] i numeri del passo pronto
    let sp = 0;
    if (l > 0) { sp = p.swim ? (inp.sprint ? 2.7 : 1.8) : p.sneak ? 1.7 : inp.pace >= 3 ? 7.8 : inp.sprint ? K.corre : (typeof Cinema !== 'undefined' && Cinema.F.passo ? 4.6 : K.cammina);   // [cinema] coi tasti il passo di serie è un'andatura vera da 4,6 m/s (la corsa a 0,92×): a 3,6 si vedeva la corsa a 0,72×, una corsetta svogliata
      if (inp.mag !== undefined && !p.swim && !p.sneak && !(inp.pace >= 3)) sp = 1.3 + 5.1 * Math.min(1, inp.mag);   // la levetta e il dito: dal passo alla corsa
      sp *= p.loadK || 1; }
    let ux0 = l > 0 ? ix / l : 0, uy0 = l > 0 ? iy / l : 0;
    if (CINS() && l > 0 && !p.indoor && !p.lv && SCELL.size) { const A = asseScala(p.x, p.y); if (A) { const k = ux0 * A[0] + uy0 * A[1]; if (Math.abs(k) > .3) { const sg = Math.sign(k), qx = ux0 + A[0] * sg * .8, qy = uy0 + A[1] * sg * .8, ql = Math.hypot(qx, qy); ux0 = qx / ql; uy0 = qy / ql; } } }   // [cinema] sulla scala la levetta che sale o scende va lungo i gradini: si finisce sopra o sotto, non contro il corrimano
    const tx = ux0 * sp, ty = uy0 * sp; let vx = p.vx || 0, vy = p.vy || 0;
    if (C8.on && l > 0 && sp > 0 && Math.hypot(vx, vy) < K.avvio * .5) { const a0 = Math.min(sp, K.avvio); vx = ix / l * a0; vy = iy / l * a0; }   // [controlli8] la partenza: subito al passo lento, niente avvio molle
    let dx = tx - vx, dy = ty - vy; const v = Math.hypot(vx, vy);
    if (v > .05) { const ux = vx / v, uy = vy / v, a = dx * ux + dy * uy, qx = dx - a * ux, qy = dy - a * uy, ql = Math.hypot(qx, qy), a2 = clamp(a, -K.frena * dt, K.acc * dt), qk = ql > K.lat * dt ? K.lat * dt / ql : 1;
      dx = a2 * ux + qx * qk; dy = a2 * uy + qy * qk; }
    else { const dl = Math.hypot(dx, dy), m = K.acc * dt; if (dl > m) { dx *= m / dl; dy *= m / dl; } }
    vx += dx; vy += dy;
    const ox = p.x, oy = p.y; p.__st = st;
    const hitWall = (vx || vy) ? scivola7(p, vx * dt, vy * dt, K.r, !p.carrying) : false;   // [costa] in mare sì, con un peso in braccio no
    if (CINS() && l > 0 && sp > 0 && hitWall && !p.swim && !p.indoor && !p.lv) aggira(p, ux0, uy0, sp, dt, ox, oy); else if (!hitWall) { p.__muro = 0; p.__muroLato = 0; }   // [cinema] contro il muro si scivola verso il passaggio
    if (dt > 0) { vx = (p.x - ox) / dt; vy = (p.y - oy) / dt; }   // la velocità è quella vera: contro il muro resta solo lo scivolare
    p.vx = vx; p.vy = vy; p.swim = !p.indoor && !p.lv && seaM(p.x, p.y);
    if (l > 0) { const LVm = typeof Livelli !== 'undefined' ? Livelli : null; if (LVm) LVm.moved(st, ix / l, iy / l, hitWall);   // [monte] le scale a pioli, i tetti: i livelli sanno dove si sale
      if (inp.door !== undefined && inp.door !== null && !p.lv) { const D = doorFront(st, [ix, iy], inp.door, .35); if (D) enterBuilding(st, D.bi, D.shop); } }   // [porte] solo dalla porta cliccata
    if (!p.indoor) portaCammino(st, p, ix, iy, dt, inp);   // [ritocchi] camminando verso la porta si entra
    const sn = Math.hypot(vx, vy), vd = Math.atan2(vy, vx);
    const ta = inp.aim !== undefined ? inp.aim : l > 0 ? Math.atan2(iy, ix) : sn > .3 ? vd : null;
    if (ta !== null) { const d = angDiff(ta, p.face), w = C8.on ? Math.max(14, K.giro - K.giroV * sn) : Math.max(8, 20 - 1.6 * sn), st1 = d * (1 - Math.exp(-dt * (C8.on ? K.giroK : l > 0 || sn > .3 ? 22 : 14))); p.face += Math.sign(st1) * Math.min(Math.abs(st1), w * dt); }   // girarsi ha un tetto che scende con la velocità   // [controlli8] più svelto
    p.speed = sn < .05 ? 0 : Math.abs(angDiff(vd, p.face)) > 2.2 ? -sn : sn;   // all'indietro (mirando) le gambe al contrario
  }
  // [cinema] SCORRERE ATTORNO AGLI OSTACOLI (DA_FUORI.md §5; il committente: «se spingi contro un muro, a meno che tu non sia completamente
  // dritto, piano drifti a destra o a sinistra», «la tendenza a scorrere attorno agli ostacoli»). scivola7 toglie solo la parte della spinta
  // contro il muro (dritti contro, niente), e spigolo8 aiuta solo se il varco è a meno di 0,6 m. Qui: se la levetta è tenuta e da 0,1 s
  // non si avanza (meno di un terzo del passo voluto), si cerca di lato, fino a CINK.cerca m, il primo punto da cui la via in avanti è
  // libera (e libera la strada di lato per arrivarci); ci si va scorrendo lungo il muro, da CINK.min m/s fino a metà del passo, con una
  // rampa di 0,25 s. Il lato: quello dove la spinta già scivolava, se no quello del varco più vicino; una volta scelto si tiene finché
  // si spinge (niente avanti e indietro davanti a un muro dritto). Sulle scale (asseScala) la levetta va lungo i gradini.
  // ?nocinema_scivola (in Node NOCINEMA_SCIVOLA=1): com'era
  const CINK = { cerca: 1.6, passo: .15, min: 1.2, frazione: .45, attesa: .1, rampa: .25 };
  const CINS = () => typeof Cinema !== 'undefined' && Cinema.F.scivola;
  function asseScala(x, y) {   // la direzione in salita della scala sotto i piedi (la rampa e il suo piede, come quotaScala), o null
    const L = SCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)); if (!L) return null;
    for (const s of L) { const c = Math.cos(s.rot), sn = Math.sin(s.rot), dx = x - s.x, dy = y - s.y, lx = dx * c - dy * sn, lz = dx * sn + dy * c;
      if (lx >= s.x0 - .8 && lx <= s.x1 + .4 && lz >= s.z0 - .2 && lz <= s.z1 + .2) return [c, -sn, clamp((lx - s.x0) / ((s.x1 - s.x0) || 1), 0, 1)]; }   // la direzione in salita e dove sei (0 il piede, 1 la cima)
    return null;
  }
  function aggira(p, ux, uy, sp, dt, ox, oy) {
    const want = sp * dt; if (want < 1e-4) return;
    if ((p.x - ox) * ux + (p.y - oy) * uy > want * .33) { p.__muro = 0; return; }
    p.__muro = (p.__muro || 0) + dt; if (p.__muro < CINK.attesa) return;
    const A = SCELL.size ? asseScala(p.x, p.y) : null;
    if (A) {   // sulla scala, contro il corrimano: si va lungo i gradini, verso dove la levetta pende (o verso il capo più vicino): sopra o sotto, mai a metà
      const k = ux * A[0] + uy * A[1], sg = Math.abs(k) > .05 ? Math.sign(k) : A[2] > .5 ? 1 : -1, vs = Math.max(CINK.min, sp * CINK.frazione) * Math.min(1, (p.__muro - CINK.attesa) / CINK.rampa) * dt;
      const qx = p.x + A[0] * sg * vs, qy = p.y + A[1] * sg * vs; if (posto8(qx, qy, .21, false) && !taglia(p.x, p.y, qx, qy)) { p.x = qx; p.y = qy; return; } }
    const r = SCELL.size && suScala(p.x, p.y) ? .22 : C8.K.r, nx = -uy, ny = ux, lat = (p.x - ox) * nx + (p.y - oy) * ny, av = Math.max(.5, r * 2 + .2);
    const lati = p.__muroLato ? [p.__muroLato, -p.__muroLato] : Math.abs(lat) > want * .08 ? [Math.sign(lat), -Math.sign(lat)] : [1, -1];
    let lato = 0;
    for (let s = CINK.passo; s <= CINK.cerca + 1e-6 && !lato; s += CINK.passo) for (const sg of lati) {
      const qx = p.x + nx * s * sg, qy = p.y + ny * s * sg;
      if (!posto8(qx, qy, r, false) || !posto8(qx + ux * av, qy + uy * av, r, false) || taglia(p.x, p.y, qx, qy) || taglia(qx, qy, qx + ux * av, qy + uy * av)) continue;
      let via = true; for (let t = CINK.passo; t < s - 1e-6; t += CINK.passo) if (!posto8(p.x + nx * t * sg, p.y + ny * t * sg, r, false)) { via = false; break; }
      if (via) { lato = sg; break; } }
    if (!lato) { p.__muroLato = 0; return; }
    p.__muroLato = lato;
    const vs = Math.max(CINK.min, sp * CINK.frazione) * Math.min(1, (p.__muro - CINK.attesa) / CINK.rampa), m = vs * dt, qx = p.x + nx * m * lato, qy = p.y + ny * m * lato;
    if (posto8(qx, qy, r * .98, false) && !taglia(p.x, p.y, qx, qy)) { p.x = qx; p.y = qy; }
  }
  // [camera7] il cerchio (raggio r) che scivola: il passo intero, poi fuori dalle caselle piene (il punto più vicino della casella) e dalle
  // barriere (il punto più vicino del segmento), fino a quattro volte. Se il punto d'arrivo non va (un ciglio, una barriera scavalcata), il passo di prima
  function scivola7(o, dx, dy, r, swim) {
    if (C8.on && !o.vehicle) r = Math.min(r, C8.K.r);   // [controlli8] il corpo di 30 cm
    if (SCELL.size && (suScala(o.x, o.y) || suScala(o.x + dx, o.y + dy))) r = Math.min(r, .22);   // [pedonale] sui gradini l'ingombro di una persona
    const x0 = o.x, y0 = o.y, solido = (tx, ty) => !walkT(tx, ty) && !(swim && seaT(tx, ty)), RB = r + BR * .5;
    const GIUNTE = CINS();
    let x = x0 + dx, y = y0 + dy, hit = false;
    for (let it = 0; it < 4; it++) { let mosso = false;
      for (let ty = Math.floor((y - r) / TS); ty <= Math.floor((y + r) / TS); ty++) for (let tx = Math.floor((x - r) / TS); tx <= Math.floor((x + r) / TS); tx++) { if (!solido(tx, ty)) continue;
        let cx = clamp(x, tx * TS, tx * TS + TS), cy = clamp(y, ty * TS, ty * TS + TS);
        if (GIUNTE) { const lx = cx !== x && solido(cx === tx * TS ? tx - 1 : tx + 1, ty), ly = cy !== y && solido(tx, cy === ty * TS ? ty - 1 : ty + 1);   // [cinema] LE GIUNTE: il lato fra due caselle piene accanto non è uno spigolo (scivolando lungo un muro di più caselle, a ogni giuntura il cerchio veniva spinto indietro in diagonale: lungo il muro ci si fermava)
          if (lx && ly) continue; if (lx) cx = x; if (ly) cy = y; }
        const ex = x - cx, ey = y - cy, d = Math.hypot(ex, ey); if (d >= r) continue;
        hit = mosso = true; if (d > 1e-6) { x += ex / d * (r - d); y += ey / d * (r - d); } else { x = x0; y = y0; } }
      const L = BAR.length ? BCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)) : null;
      if (L) for (let i = 0; i < L.length; i++) { const b = BAR[L[i]], bx = b[2] - b[0], by = b[3] - b[1], L2 = bx * bx + by * by || 1e-9, t = clamp(((x - b[0]) * bx + (y - b[1]) * by) / L2, 0, 1), qx = b[0] + bx * t, qy = b[1] + by * t, ex = x - qx, ey = y - qy, d = Math.hypot(ex, ey);
        if (d >= RB) continue; hit = mosso = true; if (d > 1e-6) { x = qx + ex / d * RB; y = qy + ey / d * RB; } else { x = x0; y = y0; } }
      if (!mosso) break; }
    const okP = swim ? (walkM(x, y) || seaM(x, y)) : walkM(x, y);
    if (!okP || taglia(x0, y0, x, y)) { if (C8.on && spigolo8(o, x0, y0, dx, dy, x0, y0, r, swim)) return true; return tryMove(o, dx, dy, r, swim); }
    if (C8.on && hit && spigolo8(o, x0, y0, dx, dy, x, y, r, swim)) return true;
    o.x = x; o.y = y; return hit;
  }
  // [controlli8] il cerchio (raggio r) sta in (x, y) senza toccare caselle piene, barriere, cigli?
  // [verifica] I TRONCHI: gli alberi dei viali, delle piazze e dei giardini (render.js, alberiCitta35 e leafyTree) stanno su caselle
  // camminabili; il personaggio ci passava attraverso e la chioma tagliata dal retino lo mostrava dentro l'albero. Il tronco ora si urta
  // (solo il giocatore: i percorsi della gente restano quelli della griglia). [x, y, raggio]
  const TRONCHI = new Map(), TRONCHI_K = new Set();
  function tronchi(L) { (L || []).forEach(t => { const x = t.x, y = t.z !== undefined ? t.z : t.y, c = Math.floor(y / TS) * GW + Math.floor(x / TS), k = Math.round(x * 10) + ',' + Math.round(y * 10); if (!(x >= 0) || !(y >= 0) || TRONCHI_K.has(k)) return; TRONCHI_K.add(k); (TRONCHI.get(c) || TRONCHI.set(c, []).get(c)).push([x, y, t.big ? .32 : .22]); }); }
  function posto8(x, y, r, swim) {
    if (!(swim ? (walkM(x, y) || seaM(x, y)) : walkM(x, y))) return false;
    if (TRONCHI.size) for (let cy = Math.floor(y / TS) - 1; cy <= Math.floor(y / TS) + 1; cy++) for (let cx = Math.floor(x / TS) - 1; cx <= Math.floor(x / TS) + 1; cx++) { const L = TRONCHI.get(cy * GW + cx); if (L) for (let i = 0; i < L.length; i++) if (Math.hypot(x - L[i][0], y - L[i][1]) < r + L[i][2]) return false; }   // [verifica] il tronco degli alberi di città
    for (let ty = Math.floor((y - r) / TS); ty <= Math.floor((y + r) / TS); ty++) for (let tx = Math.floor((x - r) / TS); tx <= Math.floor((x + r) / TS); tx++) { if (walkT(tx, ty) || (swim && seaT(tx, ty))) continue;
      if (Math.hypot(x - clamp(x, tx * TS, tx * TS + TS), y - clamp(y, ty * TS, ty * TS + TS)) < r - 1e-4) return false; }
    const L = BAR.length ? BCELL.get(Math.floor(y / TS) * GW + Math.floor(x / TS)) : null, RB = r + BR * .5;
    if (L) for (let i = 0; i < L.length; i++) if (dSeg(x, y, BAR[L[i]]) < RB - 1e-4) return false;
    return true;
  }
  // [controlli8] LO SPIGOLO: il passo (dx, dy) da (x0, y0) è finito in (x, y) con meno di un terzo dell'avanzata voluta. Se a meno di
  // C8.K.angolo m di lato (prima il lato dove già scivola) il cerchio passa dritto, ci si sposta di lato di quanto si sarebbe avanzati
  // (la velocità resta la tua, la direzione del corpo pure). Rende true se ha spostato o
  function spigolo8(o, x0, y0, dx, dy, x, y, r, swim) {
    const L = Math.hypot(dx, dy); if (L < 1e-5) return false;
    const ux = dx / L, uy = dy / L, got = ((x - x0) * ux + (y - y0) * uy) / L; if (got > .33) return false;
    const nx = -uy, ny = ux, lat = (x - x0) * nx + (y - y0) * ny, av = Math.max(.3, L * 2), lati = Math.abs(lat) > L * .2 ? [Math.sign(lat)] : [1, -1];
    for (let s = .06; s <= C8.K.angolo + 1e-6; s += .06) for (const sg of lati) {
      const qx = x0 + nx * s * sg, qy = y0 + ny * s * sg;
      if (!posto8(qx, qy, r, swim) || !posto8(qx + ux * av, qy + uy * av, r, swim) || taglia(x0, y0, qx, qy) || taglia(qx, qy, qx + ux * av, qy + uy * av)) continue;
      const m = Math.min(s, L), px = x0 + nx * m * sg + ux * Math.max(0, got) * L, py = y0 + ny * m * sg + uy * Math.max(0, got) * L;
      if (!posto8(px, py, r * .98, swim) || taglia(x0, y0, px, py)) continue;
      o.x = px; o.y = py; return true; }
    return false;
  }
  function tryMove(o, dx, dy, r, swim) {
    if (SCELL.size && !o.lv && !o.indoor && (suScala(o.x, o.y) || suScala(o.x + dx, o.y + dy))) r = Math.min(r, .22);   // [pedonale] sui gradini e al loro piede (larghi 1,8 m, di sbieco) l'ingombro è quello di una persona, non il riquadro largo
    const LVf = o.lv && typeof Livelli !== 'undefined' ? Livelli.freeFn(o, r) : null, L = LVf ? null : indoorL(o);   // [monte]
    const wm = swim ? (x, y) => walkM(x, y) || seaM(x, y) : walkM;   // [costa] chi nuota passa anche per l'acqua
    const free = LVf || (L ? (x, y) => INT.walk(L, o.indoor.f, x, y, r) : (x, y) => wm(x - r, y - r) && wm(x + r, y - r) && wm(x - r, y + r) && wm(x + r, y + r));
    let hit = false; const sc = LVf || L ? () => false : taglia;   // [pedonale] all'aperto il passo non scavalca un muro sottile (un fotogramma lungo non ci passa attraverso)
    if (free(o.x + dx, o.y) && !sc(o.x, o.y, o.x + dx, o.y)) o.x += dx; else hit = true;
    if (free(o.x, o.y + dy) && !sc(o.x, o.y, o.x, o.y + dy)) o.y += dy; else hit = true;
    return hit;
  }
  // ---------------- [vita1] C2 · DOVE STA UNA PERSONA (AUDIT_VITA §7.0) ----------------
  // n.inside voleva dire tre cose (in casa, in un mezzo, sparito di scena) e 68 righe lo rimettevano a false senza guardare il mezzo:
  // chi guidava restava disegnato in piedi al centro dell'auto, la testa fuori dal tetto. Ora il posto è uno solo:
  //   n.dove ∈ { 'fuori', 'casa', 'mezzo', 'scena_fuori' }, n.dentro = { id } (la casa, il mezzo, la scena; null se non serve)
  // n.inside resta, come getter (dove !== 'fuori'): le letture di tutti i moduli continuano a valere. Si scrive con
  //   G.entra(n, dove, id)   — 'casa' (o qualunque «dentro»), 'mezzo' col suo id, 'scena_fuori' (sparito di scena)
  //   G.esci(n, punto)       — da un mezzo: la portiera del suo lato, un punto libero di walkM, mai «riappare dove era»;
  //                             da casa: in punto (o dove sta, che è già la porta)
  // Una scrittura vecchia (n.inside = false) su chi è in un mezzo passa da G.esci (e si avvisa una volta): la persona scende dalla
  // portiera invece di restare in piedi dentro l'auto. n.inside = true su chi ha n.inVeh lo mette 'mezzo', altrimenti 'casa'.
  const DOVE = { fuori: 1, casa: 1, mezzo: 1, scena_fuori: 1 }, DOVE_N = new WeakSet(), DOVE_AVV = {};
  let ST_ = null;   // l'ultima partita che ha fatto un passo (per G.esci senza st)
  const vehOf = (st, id) => { if (!st || id == null) return null; for (const v of st.vehicles) if (v.id === id) return v; return null; };
  function doveInstalla(n) {
    if (!n || DOVE_N.has(n)) return n; DOVE_N.add(n);
    const d = Object.getOwnPropertyDescriptor(n, 'inside'), was = d && 'value' in d ? !!d.value : d && d.get ? !!d.get.call(n) : false;
    if (!DOVE[n.dove]) n.dove = was ? (n.inVeh ? 'mezzo' : 'casa') : 'fuori';
    if (n.dentro === undefined) n.dentro = n.dove === 'mezzo' ? { id: n.inVeh } : null;
    Object.defineProperty(n, 'inside', { get: insideGet, set: insideSet, enumerable: true, configurable: true });
    return n;
  }
  function insideGet() { return this.dove !== 'fuori'; }
  function insideSet(x) {
    const n = this;
    const vm = n.dove === 'mezzo' ? vehOf(ST_, (n.dentro && n.dentro.id) || n.inVeh) : null, lontano = n.dove === 'mezzo' && (!vm || dist(n.x, n.y, vm.x, vm.y) > 3);
    if (x) {
      if (n.dove === 'fuori') { const v = n.inVeh ? vehOf(ST_, n.inVeh) : null; if (v) { n.dove = 'mezzo'; n.dentro = { id: v.id }; } else { n.dove = 'casa'; n.dentro = null; } }
      else if (lontano) { esci(n, { x: n.x, y: n.y }, ST_); n.dove = 'casa'; }   // portato altrove da un modulo (in casa, in cella): non è più a bordo
      return;
    }
    if (n.dove === 'fuori') return;
    if (n.dove !== 'mezzo' && n.car) { const c = vehOf(ST_, n.car); if (c && !c.hidden && dist(n.x, n.y, c.x, c.y) < 1.5) { n.dove = 'mezzo'; n.dentro = { id: c.id }; } }   // l'equipaggio «dentro» al centro della sua auto è a bordo: scende dalla portiera
    if (n.dove === 'mezzo') {
      if (lontano && walkM(n.x, n.y)) { esci(n, { x: n.x, y: n.y }, ST_); return; }   // un modulo l'ha già messo altrove: scende lì
      if (!DOVE_AVV.legacy) { DOVE_AVV.legacy = true; let da = ''; try { da = String(new Error().stack).split('\n').slice(2, 4).map(q => q.trim()).join(' / '); } catch (e) { } if (typeof console !== 'undefined') console.warn(`[vita1] n.inside = false su chi è in un mezzo (${n.id}): scende con G.esci (${da})`); }
      esci(n, null, ST_); return;
    }
    n.dove = 'fuori'; n.dentro = null;
  }
  function entra(n, dove, id) {
    doveInstalla(n); if (!DOVE[dove] || dove === 'fuori') dove = 'casa';
    n.dove = dove; n.dentro = id != null ? { id } : null;
    return n;
  }
  // la portiera: il lato del guidatore è la sinistra (veicoli3d e carMesh hanno il sedile a +x, col muso verso +z: nel mondo ang - 90°);
  // il passeggero (o il secondo dell'equipaggio) scende a destra (lato 1). Si prova il punto davanti alla portiera, poi un poco avanti e
  // indietro, poi l'altro lato, il muso e la coda, poi una spirale fino a 8 m; un punto va bene se è camminabile, fuori da ogni mezzo e
  // senza nessuno in piedi a meno di 45 cm. Poi, fino a 20 m, basta camminabile
  function portaLibera(st, v, n, lato) {
    const K = VK[v.kind] || { len: 4, wid: 1.7 }, c = Math.cos(v.ang), s = Math.sin(v.ang), side = lato || -1, hw = K.wid / 2 + .5, hl = K.len / 2 + .6;
    const libero = (x, y) => {
      if (!walkM(x, y)) return false;
      if (st) {
        for (const w of st.vehicles) { if (w.hidden || Math.abs(w.x - x) > 7 || Math.abs(w.y - y) > 7) continue; if (insideVehicle(w, x, y, .2)) return false; }
        for (const k of st.npcs) { if (k === n || k.dead || k.inside || Math.abs(k.x - x) > .45 || Math.abs(k.y - y) > .45) continue; if (dist(k.x, k.y, x, y) < .45) return false; }
      }
      return true;
    };
    const at = (lx, ly) => [v.x + c * lx - s * ly, v.y + s * lx + c * ly];
    const C = [[.1, side * hw], [.7, side * hw], [-.5, side * hw], [.1, side * (hw + .5)], [.1, -side * hw], [.7, -side * hw], [-.5, -side * hw], [hl, 0], [-hl, 0], [hl, side * hw], [-hl, side * hw]];
    for (const [lx, ly] of C) { const [x, y] = at(lx, ly); if (libero(x, y)) return { x, y }; }
    for (let r = 1; r <= 8; r += .5) for (let k = 0; k < 16; k++) { const a = v.ang + side * Math.PI / 2 + k / 16 * Math.PI * 2, R = r + Math.max(hw, Math.abs(Math.cos(a - v.ang)) * hl), x = v.x + Math.cos(a) * R, y = v.y + Math.sin(a) * R; if (libero(x, y)) return { x, y }; }
    for (let r = 8; r <= 20; r += 1) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r; if (walkM(x, y)) return { x, y }; }
    return null;
  }
  // scendere da un mezzo (o uscire di casa / di scena): punto = { x, y } dove mettersi, o { lato: 1 } per il lato del passeggero
  function esci(n, punto, st) {
    st = st || ST_; doveInstalla(n);
    if (n.dove === 'mezzo') {
      const id = (n.dentro && n.dentro.id) || n.inVeh || n.car, v = vehOf(st, id) || (n.inVeh ? vehOf(st, n.inVeh) : null);
      if (v) {
        if (v.rider === 'npc:' + n.id) { v.rider = null; delete v.__hp0; v.vx = v.vy = v.w = 0; }
        const q = punto && punto.x != null ? punto : portaLibera(st, v, n, punto && punto.lato);
        if (q) { n.x = q.x; n.y = q.y; }
        else { const h = n.pop && (n.pop.homeT || n.pop.at); if (h) { n.x = h.x; n.y = h.y; } }   // nemmeno a 20 m un punto buono: alla porta di casa, mai al centro dell'auto
        n.face = Math.atan2(n.y - v.y, n.x - v.x);
      } else if (punto && punto.x != null) { n.x = punto.x; n.y = punto.y; }
      n.inVeh = null; n.path = []; n.speedNow = 0;
    } else if (punto && punto.x != null) { n.x = punto.x; n.y = punto.y; }
    n.dove = 'fuori'; n.dentro = null;
    return n;
  }
  const inMezzo = n => !!n && n.dove === 'mezzo';
  // [vita1] F3 · chi si vede al volante (render.js la legge; strumenti/sonda_vita.js conta con la stessa regola): la figura vera entro
  // veroR (manhattan) dalla camera e col budget, altrimenti l'autista seduto (ripiego); anche chi guida il suo mezzo (rider 'npc:<id>')
  // e i mezzi di vievive (v.guida: l'autobus)
  const AUTISTA = { veroR: 45, ripiego: 'seduto', npcId: true, guida: true };
  // coordinate locali del veicolo: lx lungo il muso, ly di lato
  function vLocal(v, x, y) { const c = Math.cos(v.ang), s = Math.sin(v.ang), dx = x - v.x, dy = y - v.y; return { lx: dx * c + dy * s, ly: -dx * s + dy * c }; }
  function insideVehicle(v, x, y, r) { const K = VK[v.kind], q = vLocal(v, x, y); return Math.abs(q.lx) < K.len / 2 + r && Math.abs(q.ly) < K.wid / 2 + r; }
  function vehicleFree(v, x, y, ang) {
    const K = VK[v.kind], c = Math.cos(ang), s = Math.sin(ang), hl = K.len / 2 - .05, hw = K.wid / 2 - .05, dn = novAt(v.x, v.y) === 1, pass = K.boat ? boatM : K.pocket ? walkM : GUIDA2 && v.rider === 'player' && !K.two ? (px, py) => driveM(px, py, dn) && !stretto(px, py) : (px, py) => driveM(px, py, dn);   // [costa]   // [pedonale] i mezzi non salgono le scale né entrano nelle zone pedonali
    for (const [a, b] of GUIDA2 && !K.boat ? hullOf(K) : HULL8(hl, hw)) if (!pass(x + a * c - b * s, y + a * s + b * c)) return false;
    return true;
  }
  // [controlli] il contatto del mezzo del giocatore: la normale (verso fuori dall'ostacolo), quando, e la velocità che aveva arrivando
  function contatto(st, v, nx, ny, sp0, m) { const l = Math.hypot(nx, ny); if (!(l > 1e-6)) return; const C = v.cont, sp = sp0 !== undefined ? sp0 : Math.hypot(v.vx || 0, v.vy || 0), fresco = C && st.clock - C.t < .25;
    v.cont = { nx: nx / l, ny: ny / l, t: st.clock, sp: fresco ? Math.max(C.sp * .985, sp) : sp, m: m === undefined ? Infinity : m }; }   // m: il peso dell'ostacolo (il muro: infinito)
  // [controlli] la normale del muro attorno al punto toccato: la media delle direzioni libere (otto, a 30 e 60 cm); ripiego: gli assi
  function normaleMuro(v, cp, ax, ay) {
    const K = VK[v.kind], dn = novAt(v.x, v.y) === 1, pass = K.pocket ? walkM : GUIDA2 && !K.two ? (x, y) => driveM(x, y, dn) && !stretto(x, y) : (x, y) => driveM(x, y, dn);
    let nx = 0, ny = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); for (const r of [.3, .6]) if (pass(cp.x + c * r, cp.y + s * r)) { nx += c; ny += s; } }
    const l = Math.hypot(nx, ny); if (l < .5 || nx * ax + ny * ay > 0) return [ax, ay]; return [nx / l, ny / l];
  }
  const HULL8 = (hl, hw) => [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [hl, 0], [-hl, 0], [0, hw], [0, -hw]];
  // [guida2] il telaio con gli spigoli tondi (un arco di tre punti per spigolo, più i fianchi a metà e a un quarto): contro lo spigolo di un
  // muro il mezzo scivola e gira invece di piantarsi (prima otto punti a scatola: lo spigolo vivo s'incastrava nell'angolo della casella)
  function hullOf(K) {
    if (K._hull) return K._hull; const hl = K.len / 2 - .05, hw = K.wid / 2 - .05, rc = Math.min(hw * .85, hl * .4), q = .7071, H = [[hl, 0], [-hl, 0], [0, hw], [0, -hw], [hl * .5, hw], [hl * .5, -hw], [-hl * .5, hw], [-hl * .5, -hw]];
    for (const sx of [1, -1]) for (const sy of [1, -1]) H.push([sx * hl, sy * (hw - rc)], [sx * (hl - rc + rc * q), sy * (hw - rc + rc * q)], [sx * (hl - rc), sy * hw]);
    return (K._hull = H);
  }
  // [fluido] LE POSIZIONI IN FILA (v7/FLUIDO.md): le persone sono oggetti a dizionario (decine di campi aggiunti a mano) e i mezzi hanno
  // forme diverse, quindi leggere n.x o v.x nei giri «tutti contro tutti» (ogni persona contro ogni mezzo, ogni mezzo contro ogni persona)
  // costava una ricerca per nome e una scatola per numero: 311 × 115 a passo. Qui, all'inizio del giro delle persone e di quello dei mezzi,
  // le posizioni si copiano in array di numeri, e la prova grossolana (la scatola larga più 1 m) si fa lì. Chi la passa ha la prova vera di
  // prima, sui campi veri, nello stesso ordine: stesso risultato. ?nofluidogiri com'era
  const PFL = { on: !(typeof location !== 'undefined' && /[?&]nofluidogiri\b/.test(location.search)), vOn: false, nOn: false, vN: 0, nN: 0,
    vX: new Float64Array(256), vY: new Float64Array(256), vR: new Float64Array(256), nX: new Float64Array(1024), nY: new Float64Array(1024) };
  function pfMezzi(st) {
    const V = st.vehicles, N = V.length; if (N > PFL.vX.length) { PFL.vX = new Float64Array(N * 2); PFL.vY = new Float64Array(N * 2); PFL.vR = new Float64Array(N * 2); }
    for (let i = 0; i < N; i++) { const v = V[i], K = VK[v.kind]; PFL.vX[i] = v.x; PFL.vY[i] = v.y; PFL.vR[i] = K ? K.len / 2 + K.wid / 2 : 1e9; }
    PFL.vN = N; PFL.vOn = true;
  }
  function pfPersone(st) {
    const A = st.npcs, N = A.length; if (N > PFL.nX.length) { PFL.nX = new Float64Array(N * 2); PFL.nY = new Float64Array(N * 2); }
    for (let i = 0; i < N; i++) { const n = A[i]; PFL.nX[i] = n.x; PFL.nY[i] = n.y; }
    PFL.nN = N; PFL.nOn = true;
  }
  // pushOutOfVehicles per il giro delle persone: le stesse prove, i mezzi lontani scartati sull'array (con 1 m di margine)
  function pushOutFast(st, o, r) {
    const V = st.vehicles; if (!PFL.vOn || PFL.vN !== V.length || o === st.player) return pushOutOfVehicles(st, o, r);
    let ox = o.x, oy = o.y; const X = PFL.vX, Y = PFL.vY, RR = PFL.vR, r2 = 2 * r + 1;
    for (let i = 0; i < PFL.vN; i++) {
      const R = RR[i] + r2, ex = ox - X[i], ey = oy - Y[i]; if (ex > R || ex < -R || ey > R || ey < -R) continue;
      const v = V[i]; if (v.hidden) continue;
      const K = VK[v.kind], dx = ox - v.x, dy = oy - v.y, R0 = K.len / 2 + K.wid / 2 + 2 * r; if (dx > R0 || dx < -R0 || dy > R0 || dy < -R0) continue;
      const c = Math.cos(v.ang), s = Math.sin(v.ang), qlx = dx * c + dy * s, qly = -dx * s + dy * c, px = K.len / 2 + r - Math.abs(qlx), py = K.wid / 2 + r - Math.abs(qly);
      if (px <= 0 || py <= 0) continue;
      let nx = ox, ny = oy;
      if (px < py) { const d = Math.sign(qlx || 1) * px; nx += c * d; ny += s * d; } else { const d = Math.sign(qly || 1) * py; nx += -s * d; ny += c * d; }
      if (walkM(nx, ny)) { o.x = nx; o.y = ny; ox = nx; oy = ny; }
    }
  }
  function pushOutOfVehicles(st, o, r) {
    for (const v of st.vehicles) {
      if (v.hidden || v.rider === 'player' && o === st.player) continue;
      // [momenti] lontano non serve il conto (né l'oggetto {lx, ly} di vLocal, per ogni mezzo per ogni persona a ogni passo: MB di spazzatura)
      const K = VK[v.kind], dx = o.x - v.x, dy = o.y - v.y, R0 = K.len / 2 + K.wid / 2 + 2 * r; if (dx > R0 || dx < -R0 || dy > R0 || dy < -R0) continue;
      const c = Math.cos(v.ang), s = Math.sin(v.ang), qlx = dx * c + dy * s, qly = -dx * s + dy * c, px = K.len / 2 + r - Math.abs(qlx), py = K.wid / 2 + r - Math.abs(qly);
      if (px <= 0 || py <= 0) continue;
      if (SCIVOLA && o === st.player && cerchioFuori(v, K, o, r, qlx, qly, c, s)) continue;   // [controlli]
      let nx = o.x, ny = o.y;
      if (px < py) { const d = Math.sign(qlx || 1) * px; nx += c * d; ny += s * d; } else { const d = Math.sign(qly || 1) * py; nx += -s * d; ny += c * d; }
      if (walkM(nx, ny)) { o.x = nx; o.y = ny; }
    }
  }
  // [controlli] il giocatore a piedi contro un'auto: un cerchio contro il rettangolo vero (il punto più vicino della scatola), non la
  // scatola allargata. Sugli spigoli si gira attorno liscio (prima la spinta lungo l'asse più corto della scatola allargata faceva un gradino
  // e negli spigoli si veniva spinti di lato anche senza toccare); fuori di r + 1 cm, o quanto si può se dietro c'è un muro
  function cerchioFuori(v, K, o, r, qlx, qly, c, s) {
    const hl = K.len / 2, hw = K.wid / 2, cx = clamp(qlx, -hl, hl), cy = clamp(qly, -hw, hw), ex = qlx - cx, ey = qly - cy, d = Math.hypot(ex, ey);
    if (d >= r) return true;   // il cerchio non tocca la scatola vera (solo quella allargata, negli spigoli): niente da fare
    const prova = (lx, ly) => { const x = v.x + lx * c - ly * s, y = v.y + lx * s + ly * c; if (!walkM(x, y)) return false; o.x = x; o.y = y; return true; };
    if (d <= 1e-4) return false;   // il centro dentro la scatola: la spinta di prima, sul lato più vicino
    for (const f of [1, .66, .33]) { const k = (d + (r + .01 - d) * f) / d; if (prova(cx + ex * k, cy + ey * k)) return true; }   // fra l'auto e il muro: quanto si può
    return true;   // nemmeno un terzo: si resta (si scivola lungo il fianco, come prima)
  }
  // ---------------- FISICA DEI VEICOLI ----------------
  // Ogni mezzo ha una velocità vera (vx, vy) e una velocità di rotazione (w). v.speed resta la componente
  // in avanti, per chi la legge (traffico, polizia, grafica). Le gomme tengono fino a K.grip m/s² di
  // accelerazione laterale: oltre, il mezzo scivola e l'aderenza cala (derapata) finché non rallenta.
  // Il freno a mano toglie aderenza al posteriore e fa girare la coda.
  const fwd = v => v.vx * Math.cos(v.ang) + v.vy * Math.sin(v.ang);
  function ensureVel(v) {
    if (v.vx === undefined || v._spd !== v.speed) { // qualcuno ha cambiato v.speed da fuori: la velocità segue il muso
      const lat = v.vx === undefined ? 0 : -v.vx * Math.sin(v.ang) + v.vy * Math.cos(v.ang);
      v.vx = Math.cos(v.ang) * v.speed - Math.sin(v.ang) * lat; v.vy = Math.sin(v.ang) * v.speed + Math.cos(v.ang) * lat; v._spd = v.speed;
    }
    if (v.w === undefined) { v.w = 0; v.steer = 0; v.slip = 0; v.skid = 0; v.longA = 0; v.latA = 0; }
  }
  function scaleVel(v, k) { ensureVel(v); v.vx *= k; v.vy *= k; v.w *= k; v.speed = fwd(v); v._spd = v.speed; }
  function loosen(st, v, secs) { if (v.traffic || (v.police && v.rider === 'npc')) v.looseUntil = Math.max(v.looseUntil || 0, st.clock + secs); }
  // primo punto del telaio che finisce dentro qualcosa di solido
  function vehicleHitPoint(v, x, y, ang) {
    const K = VK[v.kind], c = Math.cos(ang), s = Math.sin(ang), hl = K.len / 2 - .05, hw = K.wid / 2 - .05, dn = novAt(v.x, v.y) === 1, pass = K.boat ? boatM : K.pocket ? walkM : GUIDA2 && v.rider === 'player' && !K.two ? (px, py) => driveM(px, py, dn) && !stretto(px, py) : (px, py) => driveM(px, py, dn);   // [costa] [pedonale]
    let bx = 0, by = 0, n = 0;
    for (const [a, b] of GUIDA2 && !K.boat ? hullOf(K) : HULL8(hl, hw)) { const px = x + a * c - b * s, py = y + a * s + b * c; if (!pass(px, py)) { bx += px; by += py; n++; } }
    return n ? { x: bx / n, y: by / n } : null;
  }
  function moveVehicleBody(v, dx, dy, oldAng) { // compatibilità: spostamento secco, senza fisica
    if (!vehicleFree(v, v.x, v.y, v.ang)) { if (vehicleFree(v, v.x, v.y, oldAng)) v.ang = oldAng; }
    if (vehicleFree(v, v.x + dx, v.y + dy, v.ang)) { v.x += dx; v.y += dy; return false; }
    let hit = false;
    if (vehicleFree(v, v.x + dx, v.y, v.ang)) v.x += dx; else hit = true;
    if (vehicleFree(v, v.x, v.y + dy, v.ang)) v.y += dy; else hit = true;
    return hit;
  }
  // integra posizione e rotazione; contro muri e facciate rimbalza, striscia e gira su se stesso
  function physStep(st, v, dt) {
    const K = VK[v.kind], oldAng = v.ang;
    if (!vehicleFree(v, v.x, v.y, v.ang)) { v.ang += v.w * dt; v.x += v.vx * dt; v.y += v.vy * dt; v.speed = fwd(v); v._spd = v.speed; return; } // già incastrato (o fuori mappa): esce senza urti
    v.ang += v.w * dt;
    if (!vehicleFree(v, v.x, v.y, v.ang)) {
      // [guida2] la rotazione contro il muro: prima si prova a girare scostandosi di un dito (il muso o la coda si staccano dal muro), poi si rinuncia
      let ok = false; if (GUIDA2 && v.rider === 'player' && !K.boat) { const c0 = Math.cos(v.ang), s0 = Math.sin(v.ang); for (const [a, b] of [[0, .09], [0, -.09], [-.09, 0], [.09, 0], [-.07, .07], [-.07, -.07], [.07, .07], [.07, -.07]]) { const x = v.x + a * c0 - b * s0, y = v.y + a * s0 + b * c0; if (vehicleFree(v, x, y, v.ang)) { v.x = x; v.y = y; ok = true; break; } } }
      if (!ok) { v.ang = oldAng; v.w *= -.35; } }
    const steps = Math.max(1, Math.ceil(Math.hypot(v.vx, v.vy) * dt / .35)), h = dt / steps;
    for (let k = 0; k < steps; k++) {
      const dx = v.vx * h, dy = v.vy * h;
      if (vehicleFree(v, v.x + dx, v.y + dy, v.ang)) { v.x += dx; v.y += dy; continue; }
      const cp = vehicleHitPoint(v, v.x + dx, v.y + dy, v.ang) || { x: v.x + dx, y: v.y + dy };
      let hx = !vehicleFree(v, v.x + dx, v.y, v.ang), hy = !vehicleFree(v, v.x, v.y + dy, v.ang);
      if (!hx && !hy) { if (Math.abs(dx) > Math.abs(dy)) hx = true; else hy = true; }
      const vnx = hx ? v.vx : 0, vny = hy ? v.vy : 0, vn = Math.hypot(vnx, vny);
      if (!hx) v.x += dx; if (!hy) v.y += dy;
      // urto: la componente contro il muro rimbalza, quella lungo il muro striscia
      const G2 = GUIDA2 && v.rider === 'player' && !K.boat, e = G2 ? .12 : .28, dvx = hx ? -(1 + e) * v.vx : 0, dvy = hy ? -(1 + e) * v.vy : 0;   // [guida2] il mezzo del giocatore rimbalza meno e striscia di più lungo il muro
      const sp0 = Math.hypot(v.vx, v.vy);
      v.vx += dvx; v.vy += dvy;
      if (hx) v.vy *= G2 ? .93 : .82; if (hy) v.vx *= G2 ? .93 : .82;
      // il colpo fuori asse fa girare il mezzo
      const rx = cp.x - v.x, ry = cp.y - v.y;
      v.w = clamp(v.w + (rx * dvy - ry * dvx) / K.I * (G2 ? .3 : .9), -7, 7);
      if (G2 && SCIVOLA) { const n = normaleMuro(v, cp, hx ? -Math.sign(dx) : 0, hy ? -Math.sign(dy) : 0); contatto(st, v, n[0], n[1], sp0); }   // [controlli]
      if (G2 && vn < sp0 * .6 && sp0 > 2) { const ta = hx ? (v.vy >= 0 ? Math.PI / 2 : -Math.PI / 2) : (v.vx >= 0 ? 0 : Math.PI), fw = Math.cos(angDiff(ta, v.ang)) > 0 ? ta : ta + Math.PI; v.w += clamp(angDiff(fw, v.ang) * 3, -2, 2); }   // [guida2] di striscio: il muso si allinea al muro e si va avanti
      if (vn > 1) onWallHit(st, v, vn, cp, Math.atan2(vny, vnx));
      break;
    }
    v.speed = fwd(v); v._spd = v.speed;
  }
  function onWallHit(st, v, vn, cp, ang) {
    if (!VK[v.kind].boat) vehicleBump(st, v, vn, cp, ang);   // [costa] una barca contro il molo non sfonda niente
    const pl = v.rider === 'player';
    if (vn > 7) damageVehicle(st, v, (vn - 7) * (pl && GUIDA2 ? 1.2 : 3.5), pl ? 'player' : null, vn);   // [guida2] il muro costa un terzo al giocatore: quattro urti a 40 km/h non fanno più un rottame   // [urti] sotto i 25 km/h di botta contro il muro niente danno
    if (vn > 3) { st.fx.push({ k: 'carhit', x: cp.x, y: cp.y, v: vn, a: ang, wall: true }); if (pl || dist(v.x, v.y, st.player.x, st.player.y) < 30) st.sfx.push({ k: vn > 9 ? 'crash' : 'bump', x: cp.x, y: cp.y, v: vn }); }
    if (pl) { st.shake = Math.max(st.shake, clamp(vn * .045, .1, .8)); if (vn > 13) st.hitstop = Math.max(st.hitstop || 0, .06); }
    loosen(st, v, 1.5);
  }
  // guida: want = direzione voluta, throttle -1..1, brake = freno, hand = freno a mano
  // potenziamenti dell'officina: motore (accelerazione e velocità), assetto (tenuta e sterzo), nitro (spinta con Shift)
  function tuned(v) {
    const K0 = VK[v.kind], u = v.up; if (!u) return K0;
    const key = (u.motore | 0) + ',' + (u.assetto | 0) + ',' + (u.nitro | 0);
    if (v._tk !== key) { const m = u.motore | 0, a = u.assetto | 0; v._tk = key; v._K = Object.assign({}, K0, { accel: K0.accel * (1 + .11 * m), max: K0.max * (1 + .07 * m), grip: K0.grip * (1 + .08 * a), turn: K0.turn * (1 + .06 * a) }); }
    return v._K;
  }
  function vehicleMotion(st, v, dt, want, throttle, brake, sprint, hand, steerIn) {
    const K = tuned(v); ensureVel(v);
    const c = Math.cos(v.ang), s = Math.sin(v.ang);
    let vf = v.vx * c + v.vy * s, vl = -v.vx * s + v.vy * c;
    const vf0 = vf, spd = Math.abs(vf), PL = GUIDA2 && v.rider === 'player' && !K.boat;   // [guida2] solo il mezzo del giocatore (i guidatori del gioco sono tarati sul vecchio)
    if (PL && K.pocket && v.jz > .05) {   // [guida2] la BMX in aria: le gomme non tengono, A/D (o lo sterzo) fanno girare la bici su se stessa (180, 360)
      if (steerIn !== undefined) v.w += (clamp(steerIn, -1, 1) * 7.5 - v.w) * Math.min(1, dt * 9); else v.w *= Math.exp(-dt * 2);
      v.steer = 0; v.longA = 0; v.latA = 0; v.skid = 0; v.slip = vl; physStep(st, v, dt); return; }
    // sterzo: le ruote girano verso la direzione voluta, con un po' di ritardo
    let steer = 0;
    if (steerIn !== undefined) steer = clamp(steerIn, -1, 1);
    else if (want !== null) steer = clamp(angDiff(want, v.ang) * 1.7, -1, 1) * (vf < -.3 ? -1 : 1);
    if (PL && steerIn !== undefined && (Math.abs(steer) > Math.abs(v.steer) || steer * v.steer < 0) && Math.abs(steer) > .02) { const r = dt / (K.pocket ? .15 : .25); v.steer += clamp(steer - v.steer, -r, r); }   // [guida2] lo sterzo dei tasti entra in 0,25 s (prima in un decimo: a interruttore); torna al centro svelto
    else v.steer += (steer - v.steer) * Math.min(1, dt * (steerIn !== undefined && Math.abs(steer) < Math.abs(v.steer) ? 11 : 9));
    // longitudinale
    const max = (sprint ? K.max * (1.15 + .06 * ((v.up && v.up.nitro) | 0)) : K.max) * (v.boost || 1) * (v.pace || 1);   // [bmx] v.pace: quanto forte pedali
    if (throttle > 0) {
      const off = want === null ? 0 : Math.abs(angDiff(want, v.ang));
      let a = K.accel * (v.boost || 1) * (PL && v.accK ? v.accK : 1) * (off < 1.2 ? 1 : off < 2.4 ? .45 : .2) * (1 - clamp(vf / max, 0, 1) * .35);   // [controlli] v.accK
      if (vf < 0) a += 10;
      const tmax = max * Math.min(1, throttle);   // [levetta] gas a metà: velocità a metà
      if (vf < tmax) vf = Math.min(tmax, vf + a * dt); else vf -= Math.min(vf - tmax, (throttle < 1 ? 3 : 4) * dt);
    } else if (throttle < 0) { if (vf > .6) vf -= (PL ? 9.5 : 16) * dt; else vf = Math.max(-5, vf - K.accel * .7 * dt); }   // [guida2] la frenata di un'auto vera, ~9,5 m/s² (era 16: si inchiodava)
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (K.boat ? .8 + Math.abs(vf) * .07 : 2.6) * dt);   // [costa] in mare si va avanti per abbrivio
    if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (PL ? 10 : 19) * dt);
    if (hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 3.5 * dt);
    // aderenza laterale: oltre la soglia si scivola (e si continua a scivolare finché non si rallenta)
    let grip = K.grip;
    const slideOn = Math.abs(vl) > (v.sliding ? 1.6 : 3.2); v.sliding = slideOn;
    if (hand) grip *= K.two ? .55 : .42;
    else if (slideOn) grip *= K.two ? .8 : .66;
    if (throttle > 0 && Math.abs(v.steer) > .75 && spd > 9 && !K.two) grip *= .88; // gas in curva: la coda allarga
    if (PL && SCIVOLA && v.glideT > st.clock) grip *= .3;   // [controlli] mentre scorre lungo l'ostacolo le gomme non si mangiano lo scivolare
    vl -= Math.sign(vl) * Math.min(Math.abs(vl), grip * dt);
    // imbardata: lo sterzo chiede una velocità di rotazione, le gomme la concedono fino al limite di aderenza
    const turnK = K.boat ? clamp(spd / 2.5, throttle ? .35 : .1, 1) : clamp(spd / 3.2, 0, 1) * (1 - .32 * clamp((spd - 11) / 9, 0, 1));   // [costa] l'elica fa girare la barca anche quasi ferma
    let wT = v.steer * K.turn * turnK * (vf < -.3 ? -1 : 1);
    if (!hand && spd > 2 && !K.boat) { const lim = (slideOn ? grip * 1.25 : K.grip * 1.12) / spd; wT = clamp(wT, -lim, lim); }
    if (!hand) wT = clamp(wT, -2.6, 2.6);   // niente trottole a bassa velocità
    if (hand && spd > 4) wT *= 1.55;
    if (PL && !K.boat && K.rmin) { const rm = K.rmin * (.55 + .45 * clamp((spd - 1) / 3, 0, 1)), lim = spd / (hand ? rm * .55 : rm); wT = clamp(wT, -lim, lim); }   // [guida2] il raggio minimo: da ferma l'auto non gira su se stessa, in marcia curva su ~4,5 m; a passo d'uomo (manovra) un po' più stretto, per uscire dai vicoli
    v.w += (wT - v.w) * Math.min(1, dt * (hand ? 3.2 : slideOn ? 3.6 : 8.5));
    v.vx = vf * c - vl * s; v.vy = vf * s + vl * c;
    v.longA = (vf - vf0) / Math.max(dt, 1e-3); v.latA = v.w * vf; v.slip = vl;
    v.skid = clamp((Math.abs(vl) - 1.2) / 3.5, 0, 1);
    if (brake && spd > 5) v.skid = Math.max(v.skid, .7);
    if (hand && spd > 4) v.skid = Math.max(v.skid, .8);
    if (throttle > 0 && spd < 4 && vf0 >= -0.1 && !K.two && v.rider === 'player' && sprint) v.skid = Math.max(v.skid, .6); // sgommata in partenza
    if (K.boat) { v.skid = 0; v.wake = clamp(spd / K.max, 0, 1); }   // [costa] niente gomme: la scia
    if (PL && SCIVOLA && v.cont && st.clock - v.cont.t < .2 && throttle > 0) scivolaMezzo(st, v, K, dt, throttle, steer);   // [controlli]
    physStep(st, v, dt);
  }
  // [controlli] LO SCIVOLARE LUNGO L'OSTACOLO (il mezzo del giocatore col gas, appena toccato un muro o un'auto: v.cont). La tangente si
  // sceglie dallo sterzo (il lato verso cui il muso gira) o, senza sterzo, da dove il muso già punta; il muso gira verso la tangente (un
  // poco in fuori, per staccarsi) anche da fermo, la velocità contro l'ostacolo si toglie e lungo la tangente resta almeno il 70% di quella
  // d'arrivo. Muso dritto contro e nessuno sterzo: niente (lì ci pensa sblocca, la manovra all'indietro)
  function scivolaMezzo(st, v, K, dt, thr, sIn) {
    const C = v.cont, hx = Math.cos(v.ang), hy = Math.sin(v.ang), hn = hx * C.nx + hy * C.ny; if (hn > .45) return;
    if (Math.abs(sIn) <= .12 && C.m < massOf(v) * 2) return;   // un'auto come la tua, senza sterzare: la spingi (lo speronamento di prima)
    const tx = -C.ny, ty = C.nx, ht = hx * tx + hy * ty;
    let side = 0; if (Math.abs(hn) < .15) side = Math.sign(ht) || 0; else if (Math.abs(sIn) > .12) side = Math.sign(sIn) * Math.sign(hn); else if (Math.abs(ht) > .2) side = Math.sign(ht);
    if (!side) return;
    const gx = side * tx, gy = side * ty, ga = Math.atan2(gy + C.ny * .25, gx + C.nx * .25), e = angDiff(ga, v.ang), R = K.pocket ? 4.5 : K.two ? 3.5 : 2.2;
    if (Math.abs(e) > .03 && (Math.abs(sIn) <= .12 || Math.sign(e) === Math.sign(sIn))) v.w = clamp(e * 7, -R, R);
    let vx = v.vx, vy = v.vy; const vn = vx * C.nx + vy * C.ny; if (vn < 0) { vx -= vn * C.nx; vy -= vn * C.ny; }
    const vt = vx * gx + vy * gy, want = Math.min(K.max * Math.min(1, thr), Math.max(1.6, C.sp * .7));
    if (vt < want) { const d = Math.min(want - vt, Math.max(K.accel * 2, 8) * dt); vx += gx * d; vy += gy * d; }
    v.vx = vx; v.vy = vy; v.glideT = st.clock + .12;
  }
  // mezzo lasciato a sé: rotola o resta frenato, si ferma per attrito
  function freeRoll(st, v, dt, parked) {
    const K = VK[v.kind]; ensureVel(v);
    const c = Math.cos(v.ang), s = Math.sin(v.ang);
    let vf = v.vx * c + v.vy * s, vl = -v.vx * s + v.vy * c;
    if (Math.abs(vf) < .02 && Math.abs(vl) < .02 && Math.abs(v.w) < .02) { v.vx = v.vy = v.w = 0; v.speed = 0; v._spd = 0; v.skid = 0; return; }
    const fr = parked ? 7 : 2.4, lg = K.grip * (parked ? .55 : .7);
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), fr * dt);
    vl -= Math.sign(vl) * Math.min(Math.abs(vl), lg * dt);
    v.w *= Math.exp(-dt * (parked ? 3.5 : 2)); if (Math.abs(v.w) < .03) v.w = 0;
    v.vx = vf * c - vl * s; v.vy = vf * s + vl * c;
    v.slip = vl; v.skid = clamp((Math.abs(vl) - 1) / 3, 0, 1); v.latA = v.w * vf; v.longA = 0; v.steer *= .9;
    physStep(st, v, dt);
  }
  // calamita di corsia: se vai quasi parallelo a una strada e non sterzi, una piccola spinta ti allinea (mai oltre ±.25)
  function roadMagnet(v) {
    let best = null, bd = 1e9;
    (W0.roads || []).forEach(rd => { if (!rd.pts) return;
      for (let k = 0; k < rd.pts.length - 1; k++) {
        const ax = rd.pts[k][0], ay = rd.pts[k][1], dx = rd.pts[k + 1][0] - ax, dy = rd.pts[k + 1][1] - ay, L2 = dx * dx + dy * dy || 1;
        const t = clamp(((v.x - ax) * dx + (v.y - ay) * dy) / L2, 0, 1), d = Math.hypot(v.x - (ax + dx * t), v.y - (ay + dy * t));
        if (d < bd) { bd = d; best = { ang: Math.atan2(dy, dx), d, rw: rd.w || 6 }; }
      } });
    if (!best || best.d > best.rw * .5 + 1.5) return 0;
    let e = angDiff(best.ang, v.ang); if (Math.abs(e) > Math.PI / 2) e = angDiff(best.ang + Math.PI, v.ang);
    return Math.abs(e) > .6 ? 0 : clamp(e * .6, -.25, .25);
  }
  function driveVehicle(st, v, dt, inp) {
    const p = st.player;
    if (!v || v.wreck) { p.vehicle = null; return; }
    ensureVel(v);
    // tastiera (WASD rispetto al mezzo): W gas, S freno e retromarcia, A/D sterzo, spazio freno a mano, shift spinta
    if (inp.drive) { const d = inp.drive, spd0 = Math.abs(v.speed || 0); let sIn = d.steer || 0, thr = d.thr || 0;
      if (d.verso && isFinite(d.want) && typeof Cinema !== 'undefined' && Cinema.F.tempo) sIn = clamp(angDiff(d.want, v.ang) * 1.8, -1, 1);   // [cinema] «verso dove spingi»: lo sterzo si rifà a ogni passo del motore (con due passi per fotogramma, lo sterzo vecchio del primo faceva girare troppo: si correggeva in ritardo)
      sIn *= 1 - .3 * clamp((spd0 - 12) / 14, 0, 1);                       // a velocità alta lo sterzo è meno nervoso
      if (VK[v.kind].pocket && isFinite(d.want) && !p.jz && typeof Cinema !== 'undefined' && Cinema.F.scivola) {   // [cinema] LA BMX CHE GIRA CONTRO IL MURO: la levetta (telefono, Game Boy) chiede di tornare indietro e la bici è piano (o ferma contro l'ostacolo): si gira sul posto alzando la ruota dietro, come col clic (prima sterzava in tondo contro il muro)
        const off = angDiff(d.want, v.ang), spd = Math.abs(fwd(v)), contro = v.cont && st.clock - v.cont.t < .3;
        const giri = v.pivot && st.clock - v.pivot < .12;   // già girando: si gira finché il muso è quasi dove vuoi (niente ripartenza di sbieco)
        if (Math.abs(off) > (giri ? .4 : contro ? .9 : 1.3) && spd < (contro || giri ? 4.5 : 3.2) && !(v.pivotNo && st.clock - v.pivotNo < .9) && giraBmx(st, v, d.want, 6, dt)) {
          v.vx = v.vy = 0; v.speed = 0; v.w = 0; v.pivot = st.clock; if (v.sb) { v.sb.t = 0; v.sb.rev = 0; v.sb.px = undefined; }   // la manovra all'indietro di sblocca non parte mentre si gira
          vehicleMotion(st, v, dt, null, 0, true, false, false, 0); p.x = v.x; p.y = v.y; p.face = v.ang; p.speed = v.speed; return; } }
      if (d.assist && d.thr > 0 && !d.hb && spd0 > 6 && Math.abs(sIn) < .05) sIn += roadMagnet(v);   // calamita leggera: la strada tira l'auto dritta
      if (GUIDA2 && thr > 0 && !d.hb && !VK[v.kind].boat && !VK[v.kind].two) sIn = clamp(sIn + evita(v) * .8 * (1 - Math.min(1, Math.abs(d.steer || 0)) * .6), -1, 1);   // [guida2] lo scanso dei muri (solo le auto: Vespa e BMX vanno dove dici tu)
      if (GUIDA2 && !VK[v.kind].boat && !(VK[v.kind].pocket && p.jz > 0)) { const U = sblocca(st, v, dt, thr, sIn); if (U) { thr = U.thr; sIn = U.steer; } }   // [guida2] incastrato col gas giù: retromarcia da solo verso il lato libero
      if (VK[v.kind].pocket) { bmxTricks(v, inp.trick, dt, st); v.pace = 1; if (GUIDA2 && v.man) thr = Math.max(thr, .55); v.pedal = thr > 0 && !p.jz && Math.abs(v.peg) <= .5; }   // [bmx]   // [guida2] in impennata si pedala da soli (W/S tengono l'equilibrio)
      v.accK = d.acc > 0 ? d.acc : 1;   // [controlli] la levetta del telefono: la spinta piena arriva in fretta (BMX ~1 s, auto ~2 s)
      vehicleMotion(st, v, dt, null, thr, !!(GUIDA2 && d.brake), !!d.boost, !!d.hb, sIn); p.x = v.x; p.y = v.y; p.face = v.ang; p.speed = v.speed; runOver(st, v, 'player'); return; }
    const want = (inp.x || inp.y) ? Math.atan2(inp.y, inp.x) : null;
    const rev = inp.back && v.speed < 1.2;
    const throttle = rev ? -1 : want !== null ? 1 : 0;
    let thr = throttle;
    if (VK[v.kind].pocket) {   // [bmx] più clicchi svelto, più forte pedali; in aria non si pedala
      bmxTricks(v, inp.trick, dt, st); if (Math.abs(v.peg) > .5) thr = Math.min(thr, 0);   // sulla pedalina un piede è fuori: si va a ruota libera
      v.pace = inp.pace ? PACE_BMX[inp.pace] : 1; v.pedal = thr > 0 && !p.jz;
      if (GUIDA2 && want !== null && !p.jz) {   // [guida2] col clic: la meta dietro (o di lato, piano) si gira sul posto alzando la ruota dietro, invece di girare in tondo contro il muro
        const off = angDiff(want, v.ang), spd = Math.abs(fwd(v));
        if (Math.abs(off) > 1.3 && spd < 3.2 && !(v.pivotNo && st.clock - v.pivotNo < .9) && giraBmx(st, v, want, 5, dt)) { v.w = 0; v.pivot = st.clock;
          vehicleMotion(st, v, dt, null, 0, true, false, false, 0); p.x = v.x; p.y = v.y; p.face = v.ang; p.speed = v.speed; return; }
        if (inp.left !== undefined) v.pace = Math.min(v.pace, clamp(.3 + inp.left * .09, .3, 1));   // vicino alla meta si rallenta (prima ci girava attorno)
        if (Math.abs(off) > .55) v.pace = Math.min(v.pace, .5);
        const U = sblocca(st, v, dt, thr, Math.sign(off)); if (U) { vehicleMotion(st, v, dt, null, U.thr, false, false, false, U.steer); p.x = v.x; p.y = v.y; p.face = v.ang; p.speed = v.speed; return; }
      }
    }
    vehicleMotion(st, v, dt, rev ? null : want, thr, inp.back && v.speed >= 1.2, inp.sprint, inp.brake);
    p.x = v.x; p.y = v.y; p.face = v.ang; p.speed = v.speed;
    runOver(st, v, 'player');
  }
  // [ritocchi] LA BMX GIRATA SUL POSTO (il committente: «la bici a volte si incastra ancora un po'»): si gira verso want a rate rad/s; se la
  // posa girata tocca, un saltello indietro (0,1-0,3 m); se non basta (il vicolo più stretto della bici: fra i due versi le pose di traverso
  // toccano tutte, e prima si restava fermi per sempre a spingere), la bici si alza e si gira in aria verso la posa libera più vicina alla
  // levetta (entro 30°, spostata al più 0,35 m), a 9 rad/s. Se nemmeno quella c'è: false, e per 0,9 s niente giro sul posto (v.pivotNo): la
  // levetta torna gas e sterzo, e la manovra di sblocca può partire
  function giraBmx(st, v, want, rate, dt) {
    const off = angDiff(want, v.ang), r = Math.sign(off) * Math.min(Math.abs(off), rate * dt);
    if (vehicleFree(v, v.x, v.y, v.ang + r)) { v.ang += r; v.hopT = 0; return true; }
    for (const b of [.1, .2, .3]) { const bx = v.x - Math.cos(v.ang) * b, by = v.y - Math.sin(v.ang) * b; if (vehicleFree(v, bx, by, v.ang + r)) { v.x = bx; v.y = by; v.ang += r; return true; } }   // il muso nel muro: un saltello indietro e si gira
    let M = v.hop && Math.abs(angDiff(v.hop.want, want)) < .05 && vehicleFree(v, v.hop.x, v.hop.y, v.hop.a) ? v.hop : null;
    if (!M) { cerca: for (const sr of [0, .12, .25, .35]) for (let k = 0; k < (sr ? 8 : 1); k++) for (const da of [0, .15, -.15, .3, -.3, .5, -.5]) {
      const x = v.x + Math.cos(k * Math.PI / 4) * sr, y = v.y + Math.sin(k * Math.PI / 4) * sr, a = want + da; if (vehicleFree(v, x, y, a)) { M = { x, y, a, want }; break cerca; } } }
    if (!M || Math.abs(angDiff(M.a, v.ang)) < 1e-3) { v.hop = null; v.pivotNo = st.clock; return false; }
    v.hop = M; const dA = angDiff(M.a, v.ang), q = Math.min(1, 9 * dt / Math.abs(dA)); v.ang += dA * q; v.x += (M.x - v.x) * q; v.y += (M.y - v.y) * q; v.hopT = (v.hopT || 0) + dt;
    if (q >= 1) v.hop = null; return true;
  }
  // [guida2] L'USCITA DAGLI INCASTRI: gas (o retro) tenuto e il mezzo sotto mezzo metro al secondo per un secondo: fa da solo 0,9 s di manovra
  // nel verso opposto, girando il muso verso il lato dove c'è più spazio. Poi il comando torna al giocatore
  function raggio(v, a, max) { let d = 0; const hl = VK[v.kind].len / 2, dn = novAt(v.x, v.y) === 1, pass = VK[v.kind].pocket ? walkM : GUIDA2 && v.rider === 'player' && !VK[v.kind].two ? (x, y) => driveM(x, y, dn) && !stretto(x, y) : (x, y) => driveM(x, y, dn); for (d = .5; d < max; d += .5) if (!pass(v.x + Math.cos(a) * (hl + d), v.y + Math.sin(a) * (hl + d))) break; return d; }
  // [guida2] incastrato di traverso fra due spigoli (né avanti né indietro né girare): cerca la posa libera più vicina, entro mezzo metro e
  // trenta gradi, da cui un passo nel verso voluto è libero, e ci mette il mezzo (uno scarto che non si vede)
  function svincola(v, dir) {
    const c0 = Math.cos(v.ang), s0 = Math.sin(v.ang);
    for (const r of [0, .08, .16, .25, .35, .5, .7]) for (let k = 0; k < (r ? 8 : 1); k++) for (const da of [0, .06, -.06, .12, -.12, .2, -.2, .35, -.35, .5, -.5]) {
      const a = k * Math.PI / 4, x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r, an = v.ang + da, st = .3 * dir;
      if (vehicleFree(v, x, y, an) && vehicleFree(v, x + Math.cos(an) * st, y + Math.sin(an) * st, an)) { v.x = x; v.y = y; v.ang = an; v.w = 0; return true; } }
    return false;
  }
  function sblocca(st, v, dt, thr, steer) {
    const A = v.sb || (v.sb = { t: 0, rev: 0, thr: 0, dir: 0, n: 0 }), spd = Math.hypot(v.vx || 0, v.vy || 0);
    if (A.rev > 0) {   // la manovra: almeno 0,6 s, finché il muso non ha girato di ~35° verso dove vuoi andare (al più 1,5 s)
      A.rev -= dt; const giro = Math.abs(angDiff(v.ang, A.a0));
      if (!A.sv && A.rev < 1.1 && dist(v.x, v.y, A.x0, A.y0) < .12) { A.sv = true; svincola(v, A.thr); }   // la manovra non si muove: di traverso fra due spigoli
      if ((Math.abs(thr) < .2 && A.rev < 1) || (A.rev < .9 && giro > .6) || thr * A.thr > .2) { A.rev = 0; A.px = undefined; return null; }   // finita, o il giocatore fa già la manovra da sé
      return { thr: A.thr, steer: A.dir, auto: true }; }
    // fermo davvero: in un secondo col gas giù si è mosso meno di mezzo metro (contro il muro la velocità trema: non basta guardare quella)
    if (Math.abs(thr) < .2 || spd > 1.5 || Math.sign(thr) !== A.sg) { A.t = 0; A.px = v.x; A.py = v.y; A.sg = Math.sign(thr); return null; }
    if (A.px === undefined) { A.px = v.x; A.py = v.y; }
    // il muso (o la coda, in retro) contro il muro: basta un terzo di secondo
    const K = VK[v.kind], ds = (thr > 0 ? 1 : -1) * (K.len / 2 + .45), pin0 = !(K.pocket ? walkM : driveM)(v.x + Math.cos(v.ang) * ds, v.y + Math.sin(v.ang) * ds);
    // [controlli] anche il muso contro un'auto (la mappa non la conosce): il contatto fresco con la normale contro il muso
    const C = SCIVOLA && v.cont && st.clock - v.cont.t < .2 ? v.cont : null, pin = pin0 || !!(C && (Math.cos(v.ang) * C.nx + Math.sin(v.ang) * C.ny) * Math.sign(thr) < -.5);
    A.t += dt; if (A.t < (pin ? .35 : 1)) return null;
    if (dist(v.x, v.y, A.px, A.py) > .5) { A.t = 0; A.px = v.x; A.py = v.y; return null; }
    A.px = undefined; A.t = 0; A.rev = 1.5; A.thr = thr > 0 ? -1 : 1; A.n++; A.a0 = v.ang; A.x0 = v.x; A.y0 = v.y; A.sv = false;
    // il muso va dalla parte dove sterzi; senza sterzo, dove c'è più spazio. In retro il muso va dalla parte opposta allo sterzo
    let side = steer > .25 ? 1 : steer < -.25 ? -1 : 0;
    if (!side) { const base = A.thr < 0 ? v.ang : v.ang + Math.PI, L = raggio(v, base + .7, 8) + raggio(v, base + 1.3, 8) * .5, R = raggio(v, base - .7, 8) + raggio(v, base - 1.3, 8) * .5; side = L >= R ? 1 : -1; }
    A.dir = A.thr < 0 ? -side : side;
    if (raggio(v, v.ang, 2) < .6 && raggio(v, v.ang + Math.PI, 2) < .6) { svincola(v, A.thr); A.sv = true; }   // incastrato davanti e dietro: subito lo scarto
    if (v.rider === 'player' && !st.sbDetto) { st.sbDetto = true; feed(st, 'Incastrato: il mezzo fa manovra da solo verso lo spazio libero.', 'info'); }
    return { thr: A.thr, steer: A.dir, auto: true };
  }
  // [guida2] LO SCANSO DEI MURI: andando avanti, due raggi dagli spigoli davanti guardano poco più in là (di più se vai forte); se uno solo
  // tocca un muro, lo sterzo spinge piano dall'altra parte (lo spigolo della casa diventa una strisciata, non un incastro). Muro dritto davanti:
  // verso il lato con più spazio. Mai più di metà sterzo: chi sterza davvero comanda
  function evita(v) {
    const K = VK[v.kind], spd = fwd(v); if (spd < .3) return 0;
    const L = clamp(spd * .55, 1.6, 6), c = Math.cos(v.ang), s = Math.sin(v.ang), hl = K.len / 2, hw = K.wid / 2 + .15, dn = novAt(v.x, v.y) === 1, pass = K.pocket ? walkM : GUIDA2 && v.rider === 'player' && !K.two ? (x, y) => driveM(x, y, dn) && !stretto(x, y) : (x, y) => driveM(x, y, dn);
    const ray = side => { const ox = v.x + c * hl - s * hw * side, oy = v.y + s * hl + c * hw * side; for (let d = .3; d <= L; d += .3) if (!pass(ox + c * d, oy + s * d)) return d; return L + 1; };
    const dl = ray(1), dr = ray(-1);
    if (dl > L && dr > L) return 0;
    if (dl <= L && dr <= L) { const a = raggio(v, v.ang + .7, 8) + raggio(v, v.ang + 1.2, 8) * .5, b = raggio(v, v.ang - .7, 8) + raggio(v, v.ang - 1.2, 8) * .5, sd = Math.abs(a - b) >= .6 ? Math.sign(a - b) : Math.abs(dl - dr) > .2 ? Math.sign(dl - dr) : (v.evS || 1); v.evS = sd; return sd * .6 * (1 - Math.min(dl, dr) / L) + sd * .15; }
    return dl <= L ? -.55 * (1 - dl / L) - .1 : .55 * (1 - dr / L) + .1;
  }
  // [guida2] IL PILOTA DEL CLIC IN AUTO: segue il percorso (w il punto dopo, nx quello ancora dopo), rallenta prima delle curve e della meta,
  // se la meta è dietro e vicina fa retromarcia. Restituisce i comandi come la tastiera (thr, steer, brake)
  function pilota(st, v, w, left, nx, dt) {
    const K = tuned(v), c = Math.cos(v.ang), s = Math.sin(v.ang), vf = v.vx * c + v.vy * s, spd = Math.abs(vf), A = v.pil || (v.pil = { m: 0, f: 1, t: 0 });
    const want = Math.atan2(w.y - v.y, w.x - v.x), d = angDiff(want, v.ang), dw = Math.hypot(w.x - v.x, w.y - v.y), sg = d >= 0 ? 1 : -1; dt = dt || 1 / 30;
    if (!A.m && Math.abs(d) > 1.5 && spd < 3.5 && raggio(v, v.ang + sg * .9, 8) < (K.rmin || 4) * 1.4) { const lw = raggio(v, v.ang + Math.PI / 2, 6) + raggio(v, v.ang - Math.PI / 2, 6) + K.len - K.wid; A.m = lw < (K.rmin || 4) * 1.6 ? 2 : 1; A.f = raggio(v, v.ang, 3) < 1.2 ? -1 : 1; A.t = 0; A.n = 0; A.d0 = Math.abs(d); }   // dietro e niente spazio (fra due muri vicini: dritto in retro) per girare: in tre tempi
    if (A.m && raggio(v, v.ang, 2) < 1 && raggio(v, v.ang + Math.PI, 2) < .8 && st.clock - (A.sv || -9) > .5) { A.sv = st.clock; svincola(v, A.m === 2 ? -1 : A.f); }   // di traverso fra due muri: lo scarto
    if (A.m === 2) {   // in retro lungo il percorso (un molo, un vicolo dove non si gira): finché il muso non torna verso la meta o la coda tocca
      const dr = angDiff(want, v.ang + Math.PI), lw = raggio(v, v.ang + Math.PI / 2, 6) + raggio(v, v.ang - Math.PI / 2, 6) + K.len - K.wid;
      if (Math.abs(d) < 1.2 || raggio(v, v.ang + Math.PI, 3) < .6 || (lw > (K.rmin || 4) * 2.6 && raggio(v, v.ang + sg * .9, 8) > 5 && raggio(v, v.ang + sg * 1.6, 8) > 4)) { A.m = Math.abs(d) < 1.2 ? 0 : 1; A.f = 1; A.t = 0; A.n = 0; A.d0 = Math.abs(d); }   // uscito dallo stretto: ora si gira
      else return { thr: vf > 1 ? 0 : -.8, steer: clamp(-dr * 1.8, -1, 1), brake: vf > 1 }; }
    if (A.m) {
      A.t += dt; if (Math.abs(d) < .8 || A.t > 12) { A.m = 0; A.n = 0; return { thr: 0, steer: 0, brake: true }; }
      if (A.n >= 3 && Math.abs(d) > A.d0 - .3) { A.m = 2; return { thr: 0, steer: 0, brake: true }; }   // tre manovre e non gira: non c'è spazio, si va in retro
      if (A.f > 0 && (raggio(v, v.ang, 3) < 1 || A.t > 2.5)) { A.f = -1; A.t = 0; A.n = (A.n || 0) + 1; } else if (A.f < 0 && (raggio(v, v.ang + Math.PI, 3) < .8 || A.t > 1.6)) { A.f = 1; A.t = 0; A.n = (A.n || 0) + 1; }
      if (A.f * vf < -.8) return { thr: 0, steer: 0, brake: true };   // prima si ferma, poi cambia verso
      return A.f > 0 ? { thr: .45, steer: sg, brake: false } : { thr: -.7, steer: -sg, brake: false }; }
    if (Math.abs(d) > 2.2 && left < 12 && spd < 5) { const dr = angDiff(want, v.ang + Math.PI); return { thr: vf > 1 ? 0 : -.8, steer: clamp(-dr * 1.8, -1, 1), brake: vf > 1 }; }   // la meta dietro e vicina: in retro
    let vT = Math.min(K.max * .8, Math.sqrt(2 * 4.5 * Math.max(0, left - 2.5)) + 1.2);   // si ferma in tempo sulla meta
    vT = Math.min(vT, Math.max(2.5, 10 - Math.abs(d) * 7));   // girato verso il punto: piano
    if (nx) { const t = Math.abs(angDiff(Math.atan2(nx.y - w.y, nx.x - w.x), want)); if (t > .4) vT = Math.min(vT, clamp(11 - t * 6, 3, 12) + dw * .7); }   // la curva che arriva
    const steer = clamp(d * 2.2 - (v.w || 0) * .3, -1, 1);
    return { thr: clamp(vT / K.max, .25, 1), steer, brake: spd > vT + 1.5 };
  }
  // [guida2] il raggio del mezzo per i percorsi (findPath clr): mezza larghezza più un margine
  const pathR = v => { const K = VK[v.kind]; return K.pocket ? 0 : Math.min(1.05, K.wid / 2 + .25); };
  // [guida2] I PEDONI SI BUTTANO: un mezzo a più di 4 m/s che li prenderebbe entro 1,5 s; un balzo di lato, un grido. Un colpo ogni 3 s a testa
  const GRIDI = ['Attento!', 'Ma sei matto?!', 'Mannaggia!', 'Ao, piano!', 'Madonna santa!', 'Ehi! Ehi!', 'Guarda dove vai!'];
  function scansano(st) {
    for (const v of st.vehicles) {
      if (v.hidden || v.wreck || v.traffic || VK[v.kind].boat) continue; const sp = Math.hypot(v.vx || 0, v.vy || 0); if (sp < 4) continue;
      if (v.rider && v.rider !== 'player') continue;   // il mezzo del giocatore e quelli lasciati andare (non chi guida: la volante, la celere)
      const ux = v.vx / sp, uy = v.vy / sp, K = VK[v.kind], R0 = sp * 1.5 + K.len;
      for (const n of st.npcs) {
        if (n.inside || n.dead || n.stun > 0 || n.jailedUntil > st.t || seated(n) /* [vita1] prima n.seated, che nessuno scriveva */ || Math.abs(n.x - v.x) > R0 || Math.abs(n.y - v.y) > R0) continue;
        if (st.clock - (n.diveT || -9) < 3) continue;
        const rx = n.x - v.x, ry = n.y - v.y, along = rx * ux + ry * uy - K.len / 2, lat = rx * -uy + ry * ux;
        if (along < 0 || along / sp > 1.5 || Math.abs(lat) > K.wid / 2 + .9) continue;
        const side = lat === 0 ? (st.rng() < .5 ? -1 : 1) : Math.sign(lat), k = 4.2 + st.rng() * 1.6;
        n.diveT = st.clock; n.kbx = -uy * side * k + ux * .8; n.kby = ux * side * k + uy * .8; n.airT = st.clock; n.airDur = .38; n.airH = .45; n.airSpin = 0; n.stun = .8;
        n.panic = Math.max(n.panic || 0, 3); n.fleeFrom = { x: v.x, y: v.y };
        if (st.rng() < .8) say(st, n, GRIDI[Math.floor(st.rng() * GRIDI.length)], 2.2);
        if (dist(n.x, n.y, st.player.x, st.player.y) < 30) st.sfx.push({ k: 'grido', x: n.x, y: n.y, f: n.female || n.donna ? 1 : 0 });
      }
    }
  }
  // [guida2] le auto del traffico rimaste di traverso o bruciate, senza nessuno: lontane dal giocatore (fuori vista) spariscono
  function sgombera(st, dt) {
    for (const v of st.vehicles) {
      if (v.hidden || v.rider || v.mine || v.stolen || v.police || !v.exTr || !(v.stalled || v.wreck) || v.burning > 0) continue;
      v.abT = (v.abT || 0) + dt; if (v.abT > 15 && dist(v.x, v.y, st.player.x, st.player.y) > 55) { v.hidden = true; v.abT = 0; }
    }
  }
  // [guida2] I TRICK DELLA BMX (portati da skate.js, fuori dal gioco): una linea di trick col moltiplicatore, chi guarda reagisce.
  // L'impennata (manual) si tiene in equilibrio con W/S; il bunny hop vale per l'altezza e per dove atterri (sul cordolo, sopra un oggetto);
  // in aria A/D fanno girare la bici: 180 e 360. Un atterraggio storto: cadi (niente danni), la linea è persa e qualcuno ride
  const WOW = ['Ammazza!', 'Ma l\'hai visto?', 'Bravo!', 'Uh, che volo.', 'Questo è matto.', 'Rifallo!'], OLD = ['Ragazzi d\'oggi...', 'Si romperà l\'osso del collo.', 'Ma guarda questo.'], RIDE = ['Ahahah!', 'Ahia.', 'Tutto a posto?', 'Si è stampato.'];
  const BT = st => st.bmxT || (st.bmxT = { line: null, total: 0, best: 0, last: null });
  function bmxTrick(st, name, pts) { const T0 = BT(st); if (!T0.line) T0.line = { tricks: [], pts: 0, t: st.clock }; T0.line.tricks.push(name); T0.line.pts += Math.round(pts); T0.line.t = st.clock; }
  const bmxWatch = (st, r) => st.npcs.filter(n => !n.dead && !n.inside && dist(n.x, n.y, st.player.x, st.player.y) < r && canSee(st, n, st.player.x, st.player.y));
  function bmxClose(st) {
    const T0 = BT(st), L = T0.line; if (!L) return; T0.line = null;
    const mult = Math.min(10, L.tricks.length), tot = L.pts * mult; T0.total += tot; T0.best = Math.max(T0.best, tot); T0.last = { tricks: L.tricks, tot, mult, t: st.clock, ok: true }; st.sfx.push({ k: 'pickup' });
    if (tot >= 150) { const w = bmxWatch(st, 16).sort(() => st.rng() - .5); w.slice(0, tot > 700 ? 2 : 1).forEach(n => { const old = (n.age || 30) > 55; say(st, n, (old ? OLD : WOW)[Math.floor(st.rng() * (old ? OLD : WOW).length)]); }); if (w.length) T0.last.visti = w.length; }
  }
  function bmxBail(st, v, why) {
    const T0 = BT(st), p = st.player; T0.last = { tricks: T0.line ? T0.line.tricks : [], tot: 0, mult: 0, t: st.clock, ok: false, why }; T0.line = null; v.man = null; v.wheelie = 0;
    scaleVel(v, .25); p.stun = .8; st.shake = Math.max(st.shake, .25); st.sfx.push({ k: 'thud' });
    const w = bmxWatch(st, 12); if (w.length && st.rng() < .75) say(st, w[Math.floor(st.rng() * w.length)], RIDE[Math.floor(st.rng() * RIDE.length)]);
  }
  // ogni passo in BMX: chiude la linea dopo 2,5 s senza trick (a terra, non in impennata), il piede fuori a velocità vale punti
  function bmxLine(st, v, dt) {
    const T0 = BT(st), p = st.player, sp = Math.hypot(v.vx || 0, v.vy || 0);
    if (Math.abs(v.peg || 0) > .8 && sp > 3 && !p.jz) v.pegT = (v.pegT || 0) + dt; else { if (v.pegT > .6) bmxTrick(st, 'Piede fuori', 40 * v.pegT); v.pegT = 0; }
    if (p.jz > 0) { v.airYaw = (v.airYaw || 0) + (v.w || 0) * dt; v.airMax = Math.max(v.airMax || 0, p.jz); }
    if (T0.line && !p.jz && !v.man && !(v.pegT > 0) && st.clock - T0.line.t > 2.5) bmxClose(st);
  }
  // l'atterraggio (da jumpStep): il muso rispetto a dove si va decide se è un trick o una caduta
  function bmxLand(st, v) {
    const p = st.player, sp = Math.hypot(v.vx || 0, v.vy || 0), yaw = v.airYaw || 0, h = v.airMax || 0; v.airYaw = 0; v.airMax = 0;
    const dirV = sp > 1.2 ? Math.atan2(v.vy, v.vx) : v.ang, off = Math.abs(angDiff(v.ang, dirV)), giri = Math.abs(yaw);
    if (off > .75 && off < Math.PI - .75) return bmxBail(st, v, 'Atterraggio storto!');
    if (off >= Math.PI - .75) { v.ang = dirV; v.vx = Math.cos(dirV) * sp * .8; v.vy = Math.sin(dirV) * sp * .8; v.speed = fwd(v); v._spd = v.speed; v.w = 0; bmxTrick(st, '180', 250); }   // arcade: dopo il 180 si riparte col muso avanti
    else if (giri > 5.4) bmxTrick(st, '360', 600);
    v.ang += angDiff(dirV, v.ang) * (sp > 1.2 ? 1 : 0); v.w = 0;
    if (h > .25) { bmxTrick(st, 'Bunny hop', 40 + h * 140); const q1 = quotaSuolo(v.x, v.y), q0 = v.hopQ; if (q1 !== null && q0 !== undefined && q0 !== null && q1 - q0 > .08) bmxTrick(st, 'Sul cordolo', 90); }
    if (v.sopra) { bmxTrick(st, 'Sopra ' + v.sopra, 150); v.sopra = null; }
  }
  // urto tra due mezzi: scatole orientate (SAT), impulso con rotazione, attrito
  function obbCorners(v) { const K = VK[v.kind], c = Math.cos(v.ang), s = Math.sin(v.ang), hl = K.len / 2, hw = K.wid / 2; return [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([a, b]) => [v.x + a * c - b * s, v.y + a * s + b * c]); }
  function insideObb(v, x, y, m) { const K = VK[v.kind], q = vLocal(v, x, y); return Math.abs(q.lx) <= K.len / 2 + (m || 0) && Math.abs(q.ly) <= K.wid / 2 + (m || 0); }
  function massOf(v) { return VK[v.kind].m * (v.wreck ? 1.4 : 1); }
  function collideVehicles(st, a, b) {
    const KA = VK[a.kind], KB = VK[b.kind];
    const guidati = a.rider !== 'player' && b.rider !== 'player' && (a.traffic || a.guida) && (b.traffic || b.guida);
    if (!MONDO_FIX && (a.guida || b.guida) && guidati) return;
    const kinG = o => o.gd && o.rider !== 'player' && (o.traffic || o.guida || o.gd.preso), kA = kinG(a), kB = kinG(b); if (!MONDO_FIX && kA && kB) return;
      // [vita2] due mezzi di Guida si sfiorano (frenano l'uno per l'altro), non si speronano   // [vievive] l'autobus e i motorini guidati da vievive.js si fanno largo fra i mezzi in corsa: si sfiorano, non si speronano
    if (Math.abs(a.x - b.x) > (KA.len + KB.len) / 2 || Math.abs(a.y - b.y) > (KA.len + KB.len) / 2) return;
    const axes = [[Math.cos(a.ang), Math.sin(a.ang)], [-Math.sin(a.ang), Math.cos(a.ang)], [Math.cos(b.ang), Math.sin(b.ang)], [-Math.sin(b.ang), Math.cos(b.ang)]];
    const ext = (K, ang, ax) => K.len / 2 * Math.abs(Math.cos(ang) * ax[0] + Math.sin(ang) * ax[1]) + K.wid / 2 * Math.abs(-Math.sin(ang) * ax[0] + Math.cos(ang) * ax[1]);
    let best = 1e9, nx = 0, ny = 0;
    for (const ax of axes) {
      const d = (b.x - a.x) * ax[0] + (b.y - a.y) * ax[1], ov = ext(KA, a.ang, ax) + ext(KB, b.ang, ax) - Math.abs(d);
      if (ov <= 0) return;
      if (ov < best) { best = ov; const sg = d < 0 ? -1 : 1; nx = ax[0] * sg; ny = ax[1] * sg; }
    }
    // [mondo_fix] due mezzi guidati dal computer che si toccano (prima si attraversavano senza niente: «una macchina e un furgone bianco uno
    // dentro l'altro»): niente urto (si sfiorano, come prima), ma non restano uno dentro l'altro. Il più leggero si scosta della
    // penetrazione (se c'è posto; se no il più pesante), e tutti e due sanno chi hanno addosso (v.__tocca): Guida.passo non va avanti
    // verso chi tocca (solo via da lui), così chi è entrato si ferma e chi è stato preso di fianco se ne va
    if (MONDO_FIX && ((kA || a.guida || a.traffic) && (kB || b.guida || b.traffic)) && a.rider !== 'player' && b.rider !== 'player') {
      const leg = massOf(a) <= massOf(b), d = best + .02; let mosso = false;
      for (const o of leg ? [a, b] : [b, a]) { const sg = o === b ? 1 : -1; if (vehicleFree(o, o.x + nx * d * sg, o.y + ny * d * sg, o.ang)) { o.x += nx * d * sg; o.y += ny * d * sg; mosso = true; break; } }
      if (!mosso) { a.__tocca = { t: st.clock, x: b.x, y: b.y }; b.__tocca = { t: st.clock, x: a.x, y: a.y }; } return; }
    // [vita2] un mezzo di Guida contro uno fermo che non è del giocatore (in sosta, in panne, un relitto): Guida tiene la sua strada (è
    // lei a frenare per chi c'è davanti) e l'altro si scosta; niente urto che lo butterebbe fuori strada (l'autobus spinto sul marciapiede
    // da un'auto in panne, il traffico che si pianta e fa la coda)
    if ((kA && b.rider !== 'player') || (kB && a.rider !== 'player')) { const o = kA ? b : a, sg = kA ? 1 : -1, d = best + .02;
      if (vehicleFree(o, o.x + nx * d * sg, o.y + ny * d * sg, o.ang)) { o.x += nx * d * sg; o.y += ny * d * sg; }
      else if (MONDO_FIX) { const m = kA ? a : b; m.__tocca = { t: st.clock, x: o.x, y: o.y }; }   // [mondo_fix] non si sposta (contro il muro, il cordolo): si ferma chi guida
      return; }
    // punto di contatto: lo spigolo più infilato nell'altro mezzo
    let cx = 0, cy = 0, cn = 0;
    obbCorners(b).forEach(([x, y]) => { if (insideObb(a, x, y, .05)) { cx += x; cy += y; cn++; } });
    if (!cn) obbCorners(a).forEach(([x, y]) => { if (insideObb(b, x, y, .05)) { cx += x; cy += y; cn++; } });
    if (cn) { cx /= cn; cy /= cn; } else { cx = (a.x + b.x) / 2; cy = (a.y + b.y) / 2; }
    ensureVel(a); ensureVel(b);
    // [controlli] il mezzo del giocatore: la normale del contatto (verso fuori dall'altro) e la velocità d'arrivo, per lo scivolare
    const PS = SCIVOLA && GUIDA2 ? (a.rider === 'player' && !KA.boat ? a : b.rider === 'player' && !KB.boat ? b : null) : null, psg = PS === a ? -1 : 1;
    if (PS) contatto(st, PS, nx * psg, ny * psg, Math.hypot(PS.vx, PS.vy), massOf(PS === a ? b : a));
    const ma = massOf(a), mb = massOf(b), ia = 1 / ma, ib = 1 / mb, Ia = ma * KA.I, Ib = mb * KB.I;
    // separa i due mezzi in proporzione al peso, senza infilarli nei muri
    const tot = ia + ib, sa = best * ia / tot + .01, sb = best * ib / tot + .01;
    const aOk = vehicleFree(a, a.x - nx * sa, a.y - ny * sa, a.ang), bOk = vehicleFree(b, b.x + nx * sb, b.y + ny * sb, b.ang);
    if (aOk && bOk) { a.x -= nx * sa; a.y -= ny * sa; b.x += nx * sb; b.y += ny * sb; }
    else if (aOk) { if (vehicleFree(a, a.x - nx * (best + .02), a.y - ny * (best + .02), a.ang)) { a.x -= nx * (best + .02); a.y -= ny * (best + .02); } }
    else if (bOk) { if (vehicleFree(b, b.x + nx * (best + .02), b.y + ny * (best + .02), b.ang)) { b.x += nx * (best + .02); b.y += ny * (best + .02); } }
    if (PS && vehicleFree(PS, PS.x + nx * psg * .03, PS.y + ny * psg * .03, PS.ang)) { PS.x += nx * psg * .03; PS.y += ny * psg * .03; }   // [controlli] tre centimetri in più: staccati, il fotogramma dopo non si riurta
    // impulso
    const rax = cx - a.x, ray = cy - a.y, rbx = cx - b.x, rby = cy - b.y;
    const vax = a.vx - a.w * ray, vay = a.vy + a.w * rax, vbx = b.vx - b.w * rby, vby = b.vy + b.w * rbx;
    const rvx = vbx - vax, rvy = vby - vay, vn = rvx * nx + rvy * ny;
    if (vn >= 0) return; // si stanno già allontanando
    const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx, e = PS ? .06 : .3;   // [controlli] il mezzo del giocatore non rimbalza: scivola
    const j = -(1 + e) * vn / (ia + ib + ran * ran / Ia + rbn * rbn / Ib);
    // attrito lungo la superficie di contatto
    const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
    const jt = clamp(-vt / (ia + ib + rat * rat / Ia + rbt * rbt / Ib), -j * (PS ? .08 : .4), j * (PS ? .08 : .4));   // [controlli] poco attrito lungo il fianco: il mezzo del giocatore ci scorre
    const Jx = nx * j + tx * jt, Jy = ny * j + ty * jt;
    a.vx -= Jx * ia; a.vy -= Jy * ia; a.w = clamp(a.w - (rax * Jy - ray * Jx) / Ia, -8, 8);
    b.vx += Jx * ib; b.vy += Jy * ib; b.w = clamp(b.w + (rbx * Jy - rby * Jx) / Ib, -8, 8);
    a.speed = fwd(a); a._spd = a.speed; b.speed = fwd(b); b._spd = b.speed;
    const hit = -vn;
    if (hit > 1.2) { loosen(st, a, 1 + hit * .25); loosen(st, b, 1 + hit * .25); }
    if (hit < 2.5 || st.clock - (a.crashT || -99) < .25 && st.clock - (b.crashT || -99) < .25) return;
    a.crashT = b.crashT = st.clock;
    const by = a.rider === 'player' || b.rider === 'player' ? 'player' : null;
    const fa = GUIDA2 && a.rider === 'player' ? 2.5 : 6, fb = GUIDA2 && b.rider === 'player' ? 2.5 : 6;   // [guida2] il mezzo del giocatore paga meno gli urti con gli altri
    if (hit > 5) { damageVehicle(st, a, (hit - 5) * fa * mb / (ma + mb), by, hit); damageVehicle(st, b, (hit - 5) * fb * ma / (ma + mb), by, hit); }   // [urti]
    if (a.traffic) a.panicT = st.clock; if (b.traffic) b.panicT = st.clock;
    st.fx.push({ k: 'carhit', x: cx, y: cy, v: hit, a: Math.atan2(ny, nx), ids: [a.id, b.id] });
    if (by || dist(cx, cy, st.player.x, st.player.y) < 30) st.sfx.push({ k: hit > 8 ? 'crash' : 'bump', x: cx, y: cy, v: hit });
    if (by) { st.shake = Math.max(st.shake, clamp(hit * .05, .15, .9)); if (hit > 12) st.hitstop = Math.max(st.hitstop || 0, .07); }
  }
  // un oggetto di scena travolto (lo segnala la grafica): il mezzo perde un po' di velocità
  function propHit(st, vid, mass) {
    const v = st.vehicles.find(k => k.id === vid); if (!v || v.hidden) return;
    ensureVel(v); const k = 1 - clamp(mass * 110 / VK[v.kind].m, .01, .45);
    v.vx *= k; v.vy *= k; v.speed = fwd(v); v._spd = v.speed; v.w += (st.rng() - .5) * mass * .4;
    if (v.rider === 'player') st.shake = Math.max(st.shake, clamp(mass * .2, .06, .35));
  }
  // investito: vola via nella direzione del mezzo, un po' di lato, e rotola a terra
  function launch(st, o, v) {
    const vx = v.vx !== undefined ? v.vx : Math.cos(v.ang) * v.speed, vy = v.vy !== undefined ? v.vy : Math.sin(v.ang) * v.speed, sp = Math.hypot(vx, vy);
    const q = vLocal(v, o.x, o.y), side = Math.sign(q.ly || (st.rng() - .5)), c = Math.cos(v.ang), s = Math.sin(v.ang);
    o.kbx = vx * (.75 + st.rng() * .3) - s * side * sp * .35; o.kby = vy * (.75 + st.rng() * .3) + c * side * sp * .35;
    o.airT = st.clock; o.airDur = clamp(.3 + sp * .04, .35, 1.1); o.airH = clamp(.3 + sp * .12, .4, 2.8); o.airSpin = (st.rng() < .5 ? -1 : 1) * (1 + st.rng());
  }
  // sbalzo: scivola finché l'attrito non lo ferma (poco in aria, molto a terra), rimbalza sui muri
  function knockback(st, o, dt) {
    if (!o.kbx && !o.kby) return;
    // [regia] lo spintone rispetta i muri di dove sei: dentro una casa i muri e i mobili, sotto terra le gallerie (prima guardava solo
    // la mappa di fuori: una spinta in casa o in galleria ti portava attraverso le pareti, e fuori dall'edificio)
    if (o === st.player) o.__st = st;
    const LVf = o.lv && typeof Livelli !== 'undefined' ? Livelli.freeFn(o, .3) : null, L = LVf ? null : indoorL(o);
    const ok = LVf || (L ? (x, y) => INT.walk(L, o.indoor.f, x, y, .3) : walkM);
    const nx = o.x + o.kbx * dt, ny = o.y + o.kby * dt;
    if (ok(nx, o.y)) o.x = nx; else o.kbx *= -.4;
    if (ok(o.x, ny)) o.y = ny; else o.kby *= -.4;
    const air = st.clock - (o.airT || -9) < (o.airDur || 0), l = Math.hypot(o.kbx, o.kby), f = Math.max(0, l - (air ? 1 : 14) * dt) / (l || 1);
    o.kbx *= f; o.kby *= f; if (l < .1) { o.kbx = 0; o.kby = 0; }
  }
  function runOver(st, v, by) {
    const K = VK[v.kind];
    if (K.pocket) return bikeBump(st, v);   // [bmx] una bici non è un'auto
    const A = st.npcs, NX = PFL.nX, NY = PFL.nY, RV = Math.hypot(K.len / 2 + .3, K.wid / 2 + .3) + 1, vx0 = v.x, vy0 = v.y;   // [fluido] le posizioni in fila
    for (let i = 0; i < A.length; i++) {
      const fast = PFL.nOn && PFL.nN === A.length; if (fast) { const ex = NX[i] - vx0, ey = NY[i] - vy0; if (ex > RV || ex < -RV || ey > RV || ey < -RV) continue; }
      const n = A[i];
      if (n.inside || n.dead || n.jailedUntil > st.t) continue;
      if (insideVehicle(v, n.x, n.y, .3)) { colpo: {
        if ((n.__ev || n.vigile) && by === 'traffic') { pushOutOfVehicles(st, n, .35); break colpo; }   // [eventi] il traffico di fondo non investe chi recita: lo scansa (frena prima, vedi updateTraffic). [logica] Né il vigile che lo dirige all'incrocio (vievive)
        const vsp = v.vx !== undefined ? Math.hypot(v.vx, v.vy) : Math.abs(v.speed);
        if (vsp > 5.5) {
          n.stun = 3; const a = v.vx !== undefined ? Math.atan2(v.vy, v.vx) : v.ang; launch(st, n, v);
          scaleVel(v, .82); if (by === 'player') st.shake = Math.max(st.shake, .3);
          st.sfx.push({ k: 'thud' });
          let dmg = 18 + vsp * 5;
          // [logica] il traffico di fondo (e la volante che non insegue nessuno) butta a terra e ferisce, ma non uccide: senza un colpevole
          // né un inseguimento, in tre ore di piazza morivano due passanti (sonda_serie, scena giorno) e nessuno se ne accorgeva
          if (by === 'traffic' || (by === 'police' && !st.chase)) dmg = Math.min(dmg, Math.max(0, n.hp - 8));
          if (by === 'player' && st.clock - (n.lastHitByCar || -99) > 3) {
            n.lastHitByCar = st.clock;
            if (n.hp - dmg > 0) { const ev = emit(st, 'investimento', { target: n.id }); addLog(st, `${clockStr(st.t)} · Hai investito ${n.name}.`, 'bad', ev.id); }
          }
          n.__causa = 'investito'; n.__causaT = st.clock;   // [logica] per la riga del registro, se muore
          damage(st, n, dmg, by === 'player' ? 'player' : 'env', a, 'lupara');
        } else pushOutOfVehicles(st, n, .35);
      } if (PFL.nOn && PFL.nN === A.length && A[i] === n) { NX[i] = n.x; NY[i] = n.y; } else PFL.nOn = false; }   // [fluido] spostato: la fila segue
    }
    if (by !== 'player' && !st.player.vehicle) {
      const p = st.player, d = dist(p.x, p.y, v.x, v.y);
      if (insideVehicle(v, p.x, p.y, .3) && Math.abs(v.speed) > 5.5 && st.clock - (p.carHitT || -99) > 2) { p.carHitT = st.clock; launch(st, p, v); damagePlayer(st, 15 + Math.abs(v.speed) * 3, v.ang, 'auto'); p.stun = 1.2; scaleVel(v, .6); }
    }
  }
  // [bmx] in BMX contro un pedone: niente volo né morti. Lui va giù stordito (pochi danni) e se lo ricorda; tu cadi e la bici
  // torna in tasca. Ma se sei in aria (bunny hop, più di 45 cm) gli passi sopra: il salto serve a scavalcare la gente.
  function bikeBump(st, v) {
    const p = st.player; if (p.jz > .45) return;
    const vsp = v.vx !== undefined ? Math.hypot(v.vx, v.vy) : Math.abs(v.speed);
    for (const n of st.npcs) {
      if (n.inside || n.dead || n.jailedUntil > st.t || !insideVehicle(v, n.x, n.y, .2)) continue;
      if (vsp < 3.5) { pushOutOfVehicles(st, n, .35); continue; }
      if (st.clock - (n.lastHitByCar || -99) < 2) continue;
      n.lastHitByCar = st.clock; st.sfx.push({ k: 'thud' });
      if (vsp < 6) { n.stun = .7; scaleVel(v, .45); pushOutOfVehicles(st, n, .35); feed(st, `Urti ${n.first} di striscio: barcolla e ti manda a quel paese.`, 'bad'); return; }   // pedalata leggera: resti in sella
      n.stun = 1.4;
      const ev = emit(st, 'investimento', { target: n.id }); addLog(st, `${clockStr(st.t)} · Sei finito in BMX addosso a ${n.name}.`, 'bad', ev.id);
      damage(st, n, 3 + vsp * .8, 'player', Math.atan2(n.y - v.y, n.x - v.x), 'pugni');
      if (p.vehicle === v.id) { exitVehicle(st); p.stun = .7; feed(st, `Prendi in pieno ${n.first} e finite tutti e due per terra. La BMX è di nuovo in tasca.`, 'bad'); }
      return;
    }
  }
  // ================= [vita2] C4 · IL GUIDATORE UNICO (AUDIT_VITA §7.0 C4, fasi F4-F6) =================
  // Un modo solo di guidare per i mezzi del computer senza fisica (il traffico, l'autobus, i motorini delle vie minori, l'abitante col suo
  // mezzo, chi prende un mezzo da fuori con Guida.prendi). Prima erano cinque guidatori cinematici senza sterzo: il centro rincorreva il
  // punto di corsia e l'angolo rincorreva la tangente, così in curva il mezzo scivolava di lato, agli incroci saltava di corsia e a fine via
  // girava su se stesso. Ora:
  //   - lo stato è { s, corsia, v }: s è il punto del percorso sotto l'asse posteriore, la corsia uno scostamento laterale raccordato
  //     (il sorpasso, l'accosto alla fermata), v la velocità con accelerazione e frenata;
  //   - il modello è la bicicletta cinematica: l'asse posteriore va dove punta il muso, l'angolo cambia di v·tan(sterzo)/passo, lo sterzo
  //     è limitato dal raggio minimo (VK.rmin: atan(passo / raggio)), da VK.turn (velocità angolare massima) e dall'aderenza, e gira a
  //     velocità finita (niente scatti);
  //   - lo sterzo viene dall'inseguimento puro di un punto del percorso a distanza proporzionale alla velocità; la velocità guarda avanti le
  //     curve (accelerazione laterale massima) e il punto dove fermarsi;
  //   - scrive v.steer (le ruote e il volante, render.js) e v.latA (il rollio della cassa);
  //   - i percorsi sono solo dati: i binari delle corsie (lo scostamento di corsia raccordato sulla tangente, non sulla normale del
  //     segmento), gli archi di svolta agli incroci, il giro dell'autobus, le vie minori, la strada di findPath per chi guida il suo mezzo;
  //   - niente inversioni sul posto: o la manovra a tre punti (avanti, indietro, avanti, finché non si è girati), o «svolta e sparisce»
  //     (lontano dal giocatore il mezzo ricompare su un'altra corsia, lontano anche quella).
  // API per chi guida da fuori (VITA2.md): Guida.prendi(v, { percorso | meta, chi, vmax, poi }, st), Guida.lascia(v), Guida.preso(v).
  const Guida = (function () {
    const PI = Math.PI, LIM = {};
    // il passo, l'asse posteriore (dal centro), il raggio minimo e lo sterzo massimo di un mezzo. strumenti/sonda_vita.js ha la stessa formula
    function limiti(v) {
      const k = v.kind; if (LIM[k]) return LIM[k];
      const K = VK[k] || { len: 4, wid: 1.6, turn: 2 }, two = !!(K.two || K.pocket);
      const wb = K.wb || (k === 'autobus' ? 5.6 : two || k === 'ape' ? K.len * .68 : K.len * .62);
      const ra = K.ra || (k === 'autobus' ? 2.6 : wb * .48);
      // il raggio minimo all'asse posteriore: VK.rmin (guida2); l'autobus 6,3 m (passo 5,6 m: il muso esterno gira su 11 m, come un autobus vero)
      const rmin = k === 'autobus' ? 6.3 : K.rmin || (K.pocket ? 1.6 : two ? 2.4 : clamp(K.len * 1.1, 3.6, 7.5));
      return (LIM[k] = { wb, ra, rmin, dmax: Math.atan(wb / rmin), turn: K.turn || 2, two, bus: k === 'autobus', len: K.len, wid: K.wid,
        alat: k === 'autobus' ? 1.2 : two ? 2.4 : 2.0,   // m/s²: l'accelerazione laterale in curva (si guida tranquilli)
        rate: k === 'autobus' ? 1.2 : two ? 2 : 1.1,   // rad/s: quanto svelto gira lo sterzo
        // il punto inseguito: ld0 + ldk·v metri avanti (l'autobus guarda più vicino: il suo giro è disegnato perché la cassa stia in carreggiata
        // con l'asse posteriore sopra, e un inseguimento lungo taglierebbe le svolte)
        ld0: k === 'autobus' ? 3 : wb * .7 + 1.4, ldk: k === 'autobus' ? .5 : .45 });
    }
    // ---------------- i percorsi: polilinee con la loro ascissa e la curvatura ----------------
    function percorso(pts, o) {
      const P = [];
      for (const p of pts) { const x = p.x !== undefined ? p.x : p[0], y = p.y !== undefined ? p.y : p[1]; if (!P.length || Math.hypot(x - P[P.length - 1][0], y - P[P.length - 1][1]) > .02 || (o && o.tutti)) P.push([x, y]); }
      if (P.length < 2) P.push([P[0][0] + .1, P[0][1]]);
      const n = P.length, cum = new Float64Array(n); for (let k = 1; k < n; k++) cum[k] = cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      const R = Object.assign({ pts: P, cum, L: cum[n - 1] || .1, closed: false }, o || {});
      R.kap = new Float32Array(n);
      for (let k = 0; k < n; k++) { const a = at(R, cum[k] - 1.5), b = at(R, cum[k] + 1.5), d = (R.closed ? 3 : Math.min(cum[k] + 1.5, R.L) - Math.max(cum[k] - 1.5, 0)) || 1; R.kap[k] = angDiff(b.ang, a.ang) / d; }
      return R;
    }
    function idx(P, s) { const C = P.cum; let lo = 0, hi = C.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (C[m] <= s) lo = m; else hi = m; } return lo; }
    function at(P, s) {
      const L = P.L; let ext = 0;
      if (P.closed) s = ((s % L) + L) % L; else if (s < 0) { ext = s; s = 0; } else if (s > L) { ext = s - L; s = L; }
      const lo = idx(P, s), hi = Math.min(lo + 1, P.pts.length - 1), a = P.pts[lo], b = P.pts[hi], seg = (P.cum[hi] - P.cum[lo]) || 1e-9, t = clamp((s - P.cum[lo]) / seg, 0, 1);
      const ang = hi > lo ? Math.atan2(b[1] - a[1], b[0] - a[0]) : (lo > 0 ? Math.atan2(a[1] - P.pts[lo - 1][1], a[0] - P.pts[lo - 1][0]) : 0);
      return { x: a[0] + (b[0] - a[0]) * t + Math.cos(ang) * ext, y: a[1] + (b[1] - a[1]) * t + Math.sin(ang) * ext, ang, i: lo };
    }
    const kapAt = (P, s) => { if (P.closed) s = ((s % P.L) + P.L) % P.L; else if (s < 0 || s > P.L) return 0; return P.kap[idx(P, s)]; };
    // il punto del percorso più vicino a (x, y) fra s0 - a e s0 + b (sui percorsi chiusi si gira attorno)
    function proietta(P, x, y, s0, a, b) {
      let best = 1e18, bs = s0; const n = P.pts.length, C = P.cum, L = P.L;
      let k0, k1;
      if (a === undefined) { k0 = 0; k1 = n - 2; } else { const lo = s0 - a, hi = s0 + b; if (P.closed) { k0 = Math.floor(idx(P, ((lo % L) + L) % L)); k1 = k0 + Math.ceil((a + b) / Math.max(.2, L / n)) + 2; } else { k0 = idx(P, clamp(lo, 0, L)); k1 = Math.min(n - 2, idx(P, clamp(hi, 0, L)) + 1); } }
      for (let kk = k0; kk <= k1; kk++) { const k = P.closed ? ((kk % (n - 1)) + (n - 1)) % (n - 1) : kk; if (k < 0 || k > n - 2) continue;
        const A = P.pts[k], B = P.pts[k + 1], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1e-12, t = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / l2, 0, 1), px = A[0] + dx * t, py = A[1] + dy * t, d = (px - x) * (px - x) + (py - y) * (py - y);
        if (d < best) { best = d; bs = C[k] + t * Math.sqrt(l2); } }
      if (!P.closed && a !== undefined) { // oltre i capi: si prolunga in linea retta
        const e = at(P, P.L), ux = Math.cos(e.ang), uy = Math.sin(e.ang), over = (x - e.x) * ux + (y - e.y) * uy; if (over > 0 && bs >= P.L - 1e-6) { bs = P.L + over; best = Math.pow((x - e.x) * -uy + (y - e.y) * ux, 2); } }
      return { s: bs, d: Math.sqrt(best) };
    }
    // ---------------- i binari delle corsie (game.js LANES): la corsia di destra, raccordata ----------------
    function binario(L, dir) {
      let B = L.__bin; if (!B || B.pts !== L.pts || B.w !== L.w) B = L.__bin = { pts: L.pts, w: L.w };
      if (B[dir]) return B[dir];
      const n = Math.max(2, Math.ceil(L.L / 1)), C = [];
      for (let k = 0; k <= (L.closed ? n - 1 : n); k++) { const s = L.L * k / n, p = laneAt(L, s); C.push([p.x, p.y, s]); }
      const m = C.length, off = L.w / 4, out = [], sc = [];
      for (let k = 0; k < m; k++) {
        const a = L.closed ? C[(k - 2 + m) % m] : C[Math.max(0, k - 2)], b = L.closed ? C[(k + 2) % m] : C[Math.min(m - 1, k + 2)];
        let h = Math.atan2(b[1] - a[1], b[0] - a[0]); if (dir < 0) h += PI;
        out.push([C[k][0] - Math.sin(h) * off, C[k][1] + Math.cos(h) * off]); sc.push(C[k][2]);
      }
      if (L.closed) { out.push(out[0].slice()); sc.push(L.L); }
      if (dir < 0) { out.reverse(); sc.reverse(); }
      const P = percorso(out, { closed: !!L.closed, tutti: true }); P.sc = sc; P.lane = L; P.dir = dir;
      return (B[dir] = P);
    }
    function centro(L) { const B = L.__bin && L.__bin.pts === L.pts ? L.__bin : null; if (B && B.c) return B.c; const c = percorso(L.pts.map(p => [p[0], p[1]]), { closed: !!L.closed }); if (B) B.c = c; return c; }
    // dall'ascissa della linea centrale a quella del binario e ritorno
    function sDaC(P, s) { const S = P.sc; if (!S) return s; let bk = 0, bd = 1e18; for (let k = 0; k < S.length; k++) { const d = Math.abs(S[k] - s); if (d < bd) { bd = d; bk = k; } } return P.cum[bk]; }
    function cDaS(P, s) { const S = P.sc; if (!S) return s; const k = idx(P, clamp(s, 0, P.L)), k2 = Math.min(k + 1, S.length - 1), t = clamp((s - P.cum[k]) / ((P.cum[k2] - P.cum[k]) || 1), 0, 1); return S[k] + (S[k2] - S[k]) * t; }
    // distanza di un punto dalla linea centrale di una corsia
    function dCentro(L, x, y) { let b = 1e9; const P = L.pts; for (let k = 0; k < P.length - 1; k++) { const ax = P[k][0], ay = P[k][1], dx = P[k + 1][0] - ax, dy = P[k + 1][1] - ay, l2 = dx * dx + dy * dy || 1e-9, t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (d < b) b = d; } return b; }
    // da p0 (col suo angolo) a p1: dritto, arco di cerchio, dritto (il raccordo più largo che ci sta fra le due tangenti); se le due
    // tangenti non si incontrano davanti (un cambio di corsia, un'inversione) una curva di Hermite morbida
    function curva(p0, p1) {
      const u0x = Math.cos(p0.ang), u0y = Math.sin(p0.ang), u1x = Math.cos(p1.ang), u1y = Math.sin(p1.ang), th = angDiff(p1.ang, p0.ang), den = u0x * u1y - u0y * u1x, pts = [];
      const dx = p1.x - p0.x, dy = p1.y - p0.y, ch = Math.hypot(dx, dy) || .5;
      if (Math.abs(den) > .08 && Math.abs(th) < 2.9) {
        const t = (dx * u1y - dy * u1x) / den, r = (dy * u0x - dx * u0y) / den;   // p0 + t·u0 = p1 - r·u1
        if (t > .05 && r > .05) {
          const X = [p0.x + u0x * t, p0.y + u0y * t], tg = Math.tan(Math.abs(th) / 2), T = Math.min(t, r), R = T / tg;
          const a0 = [X[0] - u0x * T, X[1] - u0y * T], sg = th > 0 ? 1 : -1, cx = a0[0] - u0y * R * sg, cy = a0[1] + u0x * R * sg;
          pts.push([p0.x, p0.y]); if (t - T > .05) pts.push(a0);
          const n = Math.max(3, Math.ceil(Math.abs(th) * R / .4)), b0 = Math.atan2(a0[1] - cy, a0[0] - cx);
          for (let i = 1; i <= n; i++) { const b = b0 + th * i / n; pts.push([cx + Math.cos(b) * R, cy + Math.sin(b) * R]); }
          if (r - T > .05) pts.push([p1.x, p1.y]);
          return percorso(pts);
        }
      }
      const m = ch * .8, N = Math.max(4, Math.ceil(ch * 1.3 / .4));
      for (let i = 0; i <= N; i++) { const t = i / N, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        pts.push([h00 * p0.x + h10 * u0x * m + h01 * p1.x + h11 * u1x * m, h00 * p0.y + h10 * u0y * m + h01 * p1.y + h11 * u1y * m]); }
      return percorso(pts);
    }
    // l'arco di svolta all'incrocio: da Pa (in sA, appena fuori dalla carreggiata di Lb) a Pb (in sB, appena fuori da quella di La), una
    // curva di Hermite tangente ai due binari; se è più stretta del raggio minimo si parte prima e si entra dopo
    function raccordo(Pa, La, Pb, Lb, sc, sNow, rmin) {
      const thrA = Lb.w / 2 + .8, thrB = La.w / 2 + .8;
      let sA = null; for (let s = Pa.L; s > Math.max(sNow + 1.5, Pa.L - 30); s -= .5) { const p = at(Pa, s); if (dCentro(Lb, p.x, p.y) >= thrA) { sA = s; break; } }
      if (sA === null) sA = Math.max(sNow + 1.5, Pa.L - 4);
      const b0 = sDaC(Pb, sc); let sB = null; for (let s = b0; s < Math.min(Pb.L - .5, b0 + 30); s += .5) { const p = at(Pb, s); if (dCentro(La, p.x, p.y) >= thrB) { sB = s; break; } }
      if (sB === null) sB = Math.min(Pb.L - .5, b0 + 4);
      let best = null;
      for (let tent = 0; tent < 6; tent++) {
        const P = curva(at(Pa, sA), at(Pb, sB)); let km = 0; for (let k = 0; k < P.kap.length; k++) km = Math.max(km, Math.abs(P.kap[k]));
        best = { P, sA, sB };
        if (km <= 1 / (rmin * 1.05) || sA - 1.5 < sNow + 1.5 || sB + 1.5 > Pb.L - .5) break;
        sA -= 1.5; sB += 1.5;
      }
      return best;
    }
    // ---------------- lo stato e il percorso composto (il corrente più quelli in coda) ----------------
    // g = { P, s, end, coda: [{ P, s0, end, meta }], dl (sterzo), v, off (corsia: scostamento a sinistra), ref, man }
    function atG(g, s) { let P = g.P, ss = s, end = g.end; for (const c of g.coda) { if (ss <= end) break; ss = ss - end + c.s0; P = c.P; end = c.end; } return { p: at(P, ss), P, s: ss }; }
    function kapG(g, s) { let P = g.P, ss = s, end = g.end; for (const c of g.coda) { if (ss <= end) break; ss = ss - end + c.s0; P = c.P; end = c.end; } return ss > end && !P.closed ? 0 : kapAt(P, ss); }
    function restoG(g) { let r = g.end - g.s; for (const c of g.coda) r += c.end - c.s0; return r; }
    function stato(o) { return Object.assign({ s: 0, end: 1e9, coda: [], dl: 0, v: 0, off: 0, ref: null, man: null }, o); }
    // l'asse posteriore avanza sul percorso: la proiezione vicino all'ultimo punto; finito il tratto, si passa al successivo
    // (la proiezione non corre più della strada fatta: il punto inseguito scorre, non salta, anche quando l'asse è fuori dal percorso)
    function avanza(st, v, g, xr, yr, dt) {
      let pr = proietta(g.P, xr, yr, g.s, 1.5, 3 + Math.abs(g.v) * .2);
      if (pr.d > 5) { const q = proietta(g.P, xr, yr, g.s); if (q.d < pr.d - 1) { pr = q; g.salto = true; } }
      let ns = pr.s; if (!g.salto) { const mx = Math.abs(g.v) * (dt || .05) * 1.3 + .15; if (g.P.closed) { const d = ns - g.s, dd = d - Math.round(d / g.P.L) * g.P.L; ns = g.s + clamp(dd, -mx, mx); } else ns = clamp(ns, g.s - mx, g.s + mx); }
      g.salto = false; g.s = ns; g.dP = pr.d;
      while (g.coda.length && g.s >= g.end - .01) {
        const c = g.coda[0], over = g.s - g.end;
        g.coda.shift(); g.P = c.P; g.s = c.s0 + Math.max(0, over); g.end = c.end; g.meta = c.meta || null;
        if (c.meta && c.meta.entra) c.meta.entra(st, v, g);
      }
    }
    function puntoG(g, s, offAt, nudo) { const q = atG(g, s), p = q.p, off = (g.off || 0) + (offAt ? offAt(s) : 0); let x = p.x, y = p.y; if (off) { x += Math.sin(p.ang) * off; y -= Math.cos(p.ang) * off; } if (g.r0 && !nudo) { x += g.r0[0]; y += g.r0[1]; } return { x, y, ang: p.ang }; }
    // ---------------- il passo: velocità, inseguimento puro, bicicletta ----------------
    function integra(v, g, L, xr, yr, ang, sp, dt) {
      const x0 = v.x, y0 = v.y, sp0 = g.v;
      xr += sp * Math.cos(ang) * dt; yr += sp * Math.sin(ang) * dt;
      const w = sp * Math.tan(g.dl) / L.wb; ang += w * dt; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      v.x = xr + Math.cos(ang) * L.ra; v.y = yr + Math.sin(ang) * L.ra; v.ang = ang;
      g.v = sp; v.speed = sp; v._spd = Math.abs(sp);
      const idt = 1 / Math.max(dt, 1e-3); v.vx = (v.x - x0) * idt; v.vy = (v.y - y0) * idt; v.w = w;
      v.steer = clamp(g.dl / .55, -1, 1); v.latA = w * sp; v.longA = (sp - sp0) * idt; v.skid = 0; v.slip = 0; v.sliding = false;
    }
    // o: { want: la velocità voluta (chi guida ci mette gli ostacoli), acc, frena, ferma: l'ascissa dove fermarsi, offAt(s): scostamento in s }
    function passo(st, v, dt, o) {
      const g = v.gd, L = limiti(v); let ang = v.ang;
      if (g.v !== (v.speed || 0)) g.v = v.speed || 0;   // chi ha scritto v.speed da fuori (ordine.js rallenta al posto di blocco) vale
      const xr = v.x - Math.cos(ang) * L.ra, yr = v.y - Math.sin(ang) * L.ra;
      avanza(st, v, g, xr, yr, dt);
      let sp = g.v, want = Math.max(0, o.want);
      if (MONDO_FIX && v.__tocca && st.clock - v.__tocca.t < .2 && (v.__tocca.x - v.x) * Math.cos(ang) + (v.__tocca.y - v.y) * Math.sin(ang) > 0) { want = 0; o = Object.assign({}, o, { duro: true, frena: Math.max(o.frena || 6, 8) }); }   // [mondo_fix] chi ho addosso davanti: fermo
      // guarda avanti: le curve (accelerazione laterale massima) e il punto dove fermarsi, con la frenata tranquilla
      // il punto seguito non salta: se il percorso cambia sotto il mezzo (fine di una manovra, corsia rimessa da fuori, cambio di tratto
      // con l'asse fuori dal percorso) lo scarto fra il punto di prima e quello nuovo diventa uno scostamento che si riassorbe a 1,2 m/s
      if (g.r0) { const l = Math.hypot(g.r0[0], g.r0[1]), k = l > 1e-3 ? Math.max(0, l - 1.2 * dt) / l : 0; if (k === 0) g.r0 = null; else { g.r0[0] *= k; g.r0[1] *= k; } }
      { const raw = puntoG(g, g.s, o.offAt, true); if (g.ref) { const rx = raw.x + (g.r0 ? g.r0[0] : 0), ry = raw.y + (g.r0 ? g.r0[1] : 0); if (Math.hypot(rx - g.ref.x, ry - g.ref.y) > Math.abs(g.v) * dt * 1.5 + .4) g.r0 = [g.ref.x - raw.x, g.ref.y - raw.y]; } }
      const dec = L.bus ? 1.3 : 2.4, scan = Math.max(sp, want) * Math.max(sp, want) / (2 * dec) + 4 + L.wb;
      for (let d = 0; d <= scan; d += 1) { const k = Math.abs(kapG(g, g.s + d)); if (k > 2e-3) { const vc = Math.max(1.4, Math.sqrt(L.alat / k)), va = Math.sqrt(vc * vc + 2 * dec * Math.max(0, d - 1)); if (va < want) want = va; } }
      if (g.dP > 2.5) want = Math.min(want, Math.max(1.5, 6 - g.dP));   // fuori dal percorso si va piano finché non si rientra
      if (o.ferma !== undefined) { const dS = o.ferma - g.s; want = Math.min(want, dS > 0 ? Math.sqrt(2 * (o.frenaF || 1.4) * dS) : 0); }
      const acc = o.acc || 2, fr = want < sp - 2.5 || (o.duro && want < sp) ? (o.frena || 6) : (L.bus ? 2 : 3.5);   // [mondo_fix] duro: c'è qualcuno davanti, si frena davvero (non la frenata tranquilla della curva)
      sp = sp < want ? Math.min(want, sp + acc * dt) : Math.max(want, sp - fr * dt);
      // lo sterzo: il punto da inseguire sta avanti sul percorso a una distanza che cresce con la velocità
      const Ld = clamp(L.ld0 + L.ldk * Math.abs(sp), 2, 14), T = puntoG(g, g.s + Ld, o.offAt);
      const dx = T.x - xr, dy = T.y - yr, ld = Math.hypot(dx, dy) || 1e-3, al = angDiff(Math.atan2(dy, dx), ang);
      let d = Math.abs(al) > PI / 2 ? Math.sign(al) * L.dmax : Math.atan(2 * L.wb * Math.sin(al) / ld);
      const va = Math.max(Math.abs(sp), .5), dm = Math.min(L.dmax, Math.atan(L.turn * L.wb / va), Math.atan(5 * L.wb / (va * va)));
      d = clamp(d, -dm, dm); g.dl += clamp(d - g.dl, -L.rate * dt, L.rate * dt);
      integra(v, g, L, xr, yr, ang, sp, dt);
      g.ref = puntoG(g, g.s, o.offAt);
    }
    // ---------------- la manovra a tre punti ----------------
    // avanti con lo sterzo tutto verso il lato nuovo finché il muso non arriva al bordo, indietro con lo sterzo opposto finché la coda non
    // arriva all'altro bordo, e così via finché il mezzo non è girato di 150°; poi fine(st, v) gli dà il percorso nuovo. fuori(x, y, faccia)
    // dice se un angolo della cassa uscirebbe (dalla carreggiata o dove non si guida)
    function manovra(st, v, dt) {
      const g = v.gd, m = g.man, L = limiti(v), ang = v.ang, c = Math.cos(ang), s = Math.sin(ang);
      const xr = v.x - c * L.ra, yr = v.y - s * L.ra, giro = Math.abs(angDiff(ang, m.a0));
      m.t += dt; m.tt += dt;
      let sp = g.v, dT;
      const vm = L.bus ? 1.1 : L.two ? 1.3 : 1.5;
      if (giro > 2.62 || m.n > 9 || m.tt > 40) { g.man = null; if (g.v < 0) { g.v = 0; v.speed = 0; } const r = g.ref; m.fine(st, v); if (v.gd && !v.gd.ref) v.gd.ref = r; return; }
      if (m.fase === 0) {   // fermo: le ruote girano verso il lato della prossima mossa
        dT = (m.next > 0 ? 1 : -1) * m.verso * L.dmax; sp = Math.max(0, Math.abs(sp) - 4 * dt) * Math.sign(sp);
        if (Math.abs(g.dl - dT) < .04 && Math.abs(sp) < .02 && m.t > .35) { m.fase = m.next; m.t = 0; }
      } else {
        const dir = m.fase; dT = dir * m.verso * L.dmax;
        sp += clamp(dir * vm - sp, -2 * dt, 2 * dt);
        // dove sarebbe fermandosi adesso: si guarda se un angolo della cassa (davanti andando avanti, dietro andando indietro) esce dal bordo
        const sd = sp * sp / 4 + .3, w = Math.tan(g.dl) / L.wb, da = w * sd * dir, a2 = ang + da, xr2 = xr + Math.cos(ang + da / 2) * sd * dir, yr2 = yr + Math.sin(ang + da / 2) * sd * dir;
        const cx = xr2 + Math.cos(a2) * L.ra, cy = yr2 + Math.sin(a2) * L.ra, c2 = Math.cos(a2), s2 = Math.sin(a2), lo = dir > 0 ? L.len / 2 : -L.len / 2;
        // (conta solo uscire di più: un angolo già sul cordolo all'inizio non blocca la mossa che lo fa rientrare)
        let esce = false; for (const q of [-L.wid / 2, L.wid / 2]) { const x = cx + c2 * lo - s2 * q, y = cy + s2 * lo + c2 * q, x0 = v.x + c * lo - s * q, y0 = v.y + s * lo + c * q, b1 = m.fuori(x, y), b0 = m.fuori(x0, y0); if (b1 > 0 && b1 > b0 + 1e-3) esce = true; }
        // [mondo_fix] e la cassa intera contro gli altri mezzi (prima solo i due angoli di testa: il fianco entrava nel muso di chi aspettava,
        // la retromarcia nella coda di chi era in fila): conta solo se adesso non si toccano (chi è già incastrato si stacca)
        if (MONDO_FIX && !esce && m.vic && m.vic.length && mezzoQui(st, cx, cy, a2, v.kind, .15, v, m.vic) && !mezzoQui(st, v.x, v.y, v.ang, v.kind, .15, v, m.vic)) esce = true;
        if ((esce && m.t > .3) || m.t > 9) { m.fase = 0; m.next = -dir; m.t = 0; m.n++; }
      }
      g.dl += clamp(dT - g.dl, -L.rate * 1.6 * dt, L.rate * 1.6 * dt);
      integra(v, g, L, xr, yr, ang, sp, dt);
      // in manovra il punto seguito è l'asse stesso (più lo scarto che c'era all'inizio, che si riassorbe: niente salto del bersaglio)
      const rx = v.x - Math.cos(v.ang) * L.ra, ry = v.y - Math.sin(v.ang) * L.ra;
      if (m.r0 === undefined) m.r0 = g.ref ? [g.ref.x - xr, g.ref.y - yr] : null;
      if (m.r0) { const l = Math.hypot(m.r0[0], m.r0[1]), k = l > 1e-3 ? Math.max(0, l - .9 * dt) / l : 0; m.r0[0] *= k; m.r0[1] *= k; if (k === 0) m.r0 = null; }
      g.ref = m.r0 ? { x: rx + m.r0[0], y: ry + m.r0[1] } : { x: rx, y: ry };
    }
    // la manovra dentro una carreggiata: C è la linea centrale, half la mezza larghezza utile; verso +1 gira a sinistra
    function kTurn(st, v, C, half, verso, fine) {
      const g = v.gd, L = limiti(v);
      let sC = proietta(C, v.x, v.y).s;
      const lat = (x, y) => { const q = proietta(C, x, y, sC, 12, 12), p = at(C, q.s); return (x - p.x) * -Math.sin(p.ang) + (y - p.y) * Math.cos(p.ang); };
      const vic = st.vehicles.filter(o => o !== v && !o.hidden && Math.abs(o.x - v.x) < 14 && Math.abs(o.y - v.y) < 14);   // gli altri mezzi: la manovra non li tocca
      const fuori = (x, y) => Math.max(0, Math.abs(lat(x, y)) - half) + (walkM(x, y) ? 0 : 1) + (vic.some(o => insideVehicle(o, x, y, .25)) ? 1 : 0);   // quanto esce (0: dentro)
      g.man = { a0: v.ang, verso, fase: 0, next: 1, t: 0, tt: 0, n: 0, fuori, fine, vic };
    }
    // fuori dalle carreggiate (per chi parte da un parcheggio con la strada alle spalle): niente case, acqua, muri
    function kLibera(st, v, verso, fine) { v.gd.man = { a0: v.ang, verso, fase: 0, next: -1, t: 0, tt: 0, n: 0, fuori: (x, y) => driveM(x, y, true) ? 0 : 1, fine }; }
    // ---------------- svolta e sparisce: il mezzo ricompare su un'altra corsia, lontano dal giocatore ----------------
    function riappari(st, v) {
      const p = st.player, pool = HOOKS.corsieGiro ? HOOKS.corsieGiro(st, v) : LANES.map((L, i) => i);
      for (let t = 0; t < 40 && pool.length; t++) {
        const i = pool[Math.floor(st.rng() * pool.length)], L = LANES[i]; if (!L || L.L < 30) continue;
        const dir = st.rng() < .5 ? 1 : -1, s = 10 + st.rng() * (L.L - 20), q = lanePos(L, s, dir);
        if (Math.hypot(q.x - p.x, q.y - p.y) < 90 || st.vehicles.some(o => o !== v && !o.hidden && Math.abs(o.x - q.x) < 9 && Math.abs(o.y - q.y) < 9)) continue;
        const Lm = limiti(v); v.lane = { i, s, dir }; v.x = q.x + Math.cos(q.ang) * 0; v.y = q.y; v.ang = q.ang; v.speed = Math.min(Math.abs(v.speed || 0), 4); v._spd = v.speed; v.vx = v.vy = v.w = 0; v.steer = 0; v.latA = 0;
        v.x = q.x + Math.cos(q.ang) * Lm.ra; v.y = q.y + Math.sin(q.ang) * Lm.ra;   // l'asse posteriore sul binario
        v.gd = null; v.pass = null; v.stuck = 0; v.__tp = (v.__tp || 0) + 1; return true;
      }
      return false;
    }
    const lontano = (st, v, r) => Math.hypot(v.x - st.player.x, v.y - st.player.y) > (r || 85);
    // ---------------- il traffico sulle corsie ----------------
    function initCorsia(st, v) {
      const L = LANES[v.lane.i], P = binario(L, v.lane.dir), Lm = limiti(v), xr = v.x - Math.cos(v.ang) * Lm.ra, yr = v.y - Math.sin(v.ang) * Lm.ra;
      let s = sDaC(P, v.lane.s); const pr = proietta(P, xr, yr, s, 12, 12); if (pr.d < 6) s = pr.s;
      const g0 = v.gd, g = v.gd = stato({ tipo: 'corsia', P, s, end: P.closed ? 1e12 : P.L, lane: v.lane, v: v.speed || 0 });
      // chi cambia la corsia da fuori (ordine.js rimette la volante sulla corsia più vicina): il punto seguito parte da dove era (passo)
      if (g0 && g0.ref && (v.__tp || 0) === (g0.tp || 0) && Math.hypot(g0.ref.x - v.x, g0.ref.y - v.y) < 8) g.ref = g0.ref;
      g.tp = v.__tp || 0; return g;
    }
    function entraCorsia(i, dir, sparisci) { return { entra(st, v, g) { const P = g.P; v.lane = { i, s: cDaS(P, g.s), dir }; g.lane = v.lane; g.sparisci = sparisci ? { s0: g.s } : null; } }; }
    // in fondo alla corsia: la svolta scelta (HOOKS.svolta, vievive per rango) con il suo arco, o l'inversione (manovra o sparisce)
    function pianifica(st, v, g) {
      const Lr = v.lane, Ln = LANES[Lr.i], e = Lr.dir > 0 ? 1 : 0, opts = Ln.conn[e];
      let o = null; if (opts && opts.length) o = (HOOKS.svolta && HOOKS.svolta(st, v, opts)) || opts[Math.floor(st.rng() * opts.length)];
      if (o && !(o.j === Lr.i && o.dir === -Lr.dir)) {
        const Lb = LANES[o.j], Pb = binario(Lb, o.dir), r = raccordo(g.P, Ln, Pb, Lb, o.s, g.s, limiti(v).rmin);
        if (r) { g.end = r.sA; g.coda.push({ P: r.P, s0: 0, end: r.P.L, meta: { arco: true } }, { P: Pb, s0: r.sB, end: Pb.closed ? 1e12 : Pb.L, meta: entraCorsia(o.j, o.dir, o.sparisci) }); return; }
      }
      g.inv = true;   // a fondo cieco, o la svolta sceglie di tornare indietro: ci si ferma in fondo e si gira con la manovra (o si sparisce)
    }
    function inverti(st, v, g) {
      g.inv = false; v.pass = null; v.stuck = 0;
      if (lontano(st, v) && riappari(st, v)) return;
      const Lr = v.lane, Ln = LANES[Lr.i];
      // la carreggiata vera (con la sosta) più un passo di marciapiede: dove non si cammina (case, acqua) la manovra non va comunque
      kTurn(st, v, centro(Ln), (Ln.w0 || Ln.w) / 2 + (g.kfail ? 6 : .9), 1, (st2, v2) => {
        const dir = -Lr.dir, P = binario(Ln, dir), Lm = limiti(v2), q = proietta(P, v2.x - Math.cos(v2.ang) * Lm.ra, v2.y - Math.sin(v2.ang) * Lm.ra);
        v2.lane = { i: Lr.i, s: cDaS(P, q.s), dir }; const g2 = v2.gd; g2.P = P; g2.s = q.s; g2.end = P.closed ? 1e12 : P.L; g2.coda = []; g2.lane = v2.lane; g2.inv = false;
      });
    }
    // il passo del traffico: want è la velocità voluta (game.js updateTraffic ci ha messo gli ostacoli e il sorpasso)
    function traffico(st, v, dt, want, Ln, opt) {
      let g = v.gd;
      if (!g || g.tipo !== 'corsia' || g.lane !== v.lane) g = initCorsia(st, v);
      if (g.man) { v.stuck = 0; manovra(st, v, dt); return; }
      if (opt && opt.inverti) { inverti(st, v, g); if (v.gd && v.gd.man) { manovra(st, v, dt); } return; }
      if (!g.inv && !g.coda.length && !g.P.closed && g.end - g.s < Math.max(14, g.v * g.v / 3 + 10)) pianifica(st, v, g);
      if (g.inv && g.end - g.s < 2.2 && Math.abs(g.v) < .4) { inverti(st, v, g); if (v.gd && v.gd.man) manovra(st, v, dt); return; }
      if (g.sparisci && (g.s - g.sparisci.s0 > 18 || lontano(st, v, 70)) && lontano(st, v, 60)) { if (riappari(st, v)) return; }
      // girato al contrario rispetto alla corsia (una manovra finita male, un urto): un'altra manovra, non un giro tondo in mezzo alle case
      { const p = at(g.P, g.s); if (Math.abs(angDiff(p.ang, v.ang)) > 1.9 && Math.abs(g.v) < 3) { g.kfail = (g.kfail || 0) + 1; if (g.kfail > 2 && lontano(st, v, 40) && riappari(st, v)) return;
        const P0 = g.P; kTurn(st, v, centro(Ln), (Ln.w0 || Ln.w) / 2 + (g.kfail > 1 ? 6 : .9), angDiff(p.ang, v.ang) > 0 ? 1 : -1, (st2, v2) => { const Lm = limiti(v2); v2.gd.s = proietta(P0, v2.x - Math.cos(v2.ang) * Lm.ra, v2.y - Math.sin(v2.ang) * Lm.ra).s; });
        manovra(st, v, dt); return; } else if (Math.abs(angDiff(p.ang, v.ang)) < .5) g.kfail = 0; }
      g.off = v.pass ? Math.min(1, v.pass.k) * Ln.w / 2 : 0;
      passo(st, v, dt, { want, acc: (VK[v.kind].accel || 6) * .6, frena: MONDO_FIX ? 7 : 14, duro: MONDO_FIX && v.__blocco < 7, ferma: g.inv ? g.end - 1.2 : undefined });
      if (v.gd === g && g.P.sc && !g.meta) v.lane.s = cDaS(g.P, Math.min(g.s, g.end));
      else if (v.gd === g && g.P.sc && g.meta && g.meta.entra) v.lane.s = cDaS(g.P, g.s);
    }
    // ---------------- chi va avanti e indietro per una via (le vie minori di vievive) ----------------
    // P: il binario (nel verso di marcia), C: la linea centrale, half: la mezza carreggiata; in fondo la manovra (o, lontano, ricompare
    // all'altro capo con fine.riappari)
    // ---------------- da fuori: Guida.prendi / Guida.lascia ----------------
    // percorso da findPath (centri delle caselle, a zig-zag): si tolgono i punti allineati e si arrotonda
    function liscio(pts) {
      if (pts.length < 3) return pts.map(p => [p.x !== undefined ? p.x : p[0], p.y !== undefined ? p.y : p[1]]);
      let P = pts.map(p => [p.x !== undefined ? p.x : p[0], p.y !== undefined ? p.y : p[1]]);
      const Q = [P[0]]; for (let k = 1; k < P.length - 1; k++) { const a = Q[Q.length - 1], b = P[k], c = P[k + 1]; const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]); if (Math.abs(angDiff(a2, a1)) > .05 || Math.hypot(b[0] - a[0], b[1] - a[1]) > 12) Q.push(b); } Q.push(P[P.length - 1]); P = Q;
      for (let it = 0; it < 3; it++) { const R = [P[0]]; for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1]; R.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } R.push(P[P.length - 1]); P = R; }
      return P;
    }
    // davanti è libero? la distanza (dal paraurti) del primo ostacolo nel corridoio largo half, entro look metri
    function libero(st, v, look, half) {
      const fx = Math.cos(v.ang), fy = Math.sin(v.ang), K = VK[v.kind]; let best = look;
      const chk = (x, y, r) => { const dx = x - v.x, dy = y - v.y, al = dx * fx + dy * fy, la = Math.abs(-dx * fy + dy * fx); if (al > K.len / 2 - .2 && al < K.len / 2 + look + r && la < half + r) best = Math.min(best, al - K.len / 2 - r); };
      const p = st.player; if (!p.indoor && !p.vehicle) chk(p.x, p.y, .35);
      for (const n of st.npcs) { if (n.inside || n.dead || Math.abs(n.x - v.x) > look + 6 || Math.abs(n.y - v.y) > look + 6) continue; chk(n.x, n.y, .3); }
      for (const o of st.vehicles) { if (o === v || o.hidden || Math.abs(o.x - v.x) > look + 8 || Math.abs(o.y - v.y) > look + 8) continue; const KO = VK[o.kind] || { len: 3, wid: 1.6 }, cc = Math.abs(Math.cos(angDiff(o.ang || 0, v.ang))), sn = Math.sqrt(Math.max(0, 1 - cc * cc));
        if ((o.traffic || o.guida || o.gd) && Math.cos(angDiff(o.ang, v.ang)) < -.3) { const dx = o.x - v.x, dy = o.y - v.y; if (Math.abs(-dx * fy + dy * fx) > half + .4) continue; }
        chk(o.x, o.y, cc * KO.len / 2 + sn * KO.wid / 2); }
      return best;
    }
    // prende un mezzo: o.percorso ([[x, y]...] o [{x, y}...]) o o.meta ({x, y}: la strada la trova findPath, per le strade), o.chi (chi
    // guida, per chi controlla), o.vmax (m/s, 8 se non detto), o.poi ('ferma': resta preso e fermo all'arrivo, Guida.fatto(v) dice true;
    // 'lascia': all'arrivo il mezzo torna libero), o.rider (se dato, il mezzo si lascia da solo quando v.rider cambia: chi guida è sceso).
    // Torna false se non c'è strada. Il passo lo fa game.js (G.step) finché il mezzo è preso; il giocatore che ci sale lo libera.
    function prendi(v, o, st) {
      o = o || {}; let pts = o.percorso;
      if (!pts && o.meta) { const fp = findPath(v.x, v.y, o.meta.x, o.meta.y, o.costo !== undefined ? o.costo : .5, true) || []; if (!fp.length) return false; pts = [{ x: v.x, y: v.y }].concat(fp); if (Math.hypot(fp[fp.length - 1].x - o.meta.x, fp[fp.length - 1].y - o.meta.y) > .5) pts.push({ x: o.meta.x, y: o.meta.y }); pts = liscio(pts); }
      if (!pts || pts.length < 2) return false;
      const P = percorso(pts), Lm = limiti(v), q = proietta(P, v.x - Math.cos(v.ang) * Lm.ra, v.y - Math.sin(v.ang) * Lm.ra);
      v.gd = stato({ tipo: 'preso', preso: true, chi: o.chi || '?', P, s: Math.min(q.s, P.L), end: P.L, v: Math.abs(v.speed || 0) < 30 ? (v.speed || 0) : 0, vmax: o.vmax || 8, poi: o.poi || 'ferma', fatto: false, meta0: o.meta || null, rider: o.rider });
      v.vx = v.vy = 0;
      // se la strada parte alle spalle (il mezzo parcheggiato al contrario), prima si gira con la manovra
      const a = at(P, Math.min(P.L, v.gd.s + 4)), al = angDiff(Math.atan2(a.y - v.y, a.x - v.x), v.ang);
      if (Math.abs(al) > 1.9 && P.L > 8) kLibera(st, v, al > 0 ? 1 : -1, (st2, v2) => { v2.gd.s = proietta(P, v2.x - Math.cos(v2.ang) * Lm.ra, v2.y - Math.sin(v2.ang) * Lm.ra).s; });
      return true;
    }
    function lascia(v) { if (!v) return; v.gd = null; v.steer = 0; v.latA = 0; v.w = 0; if (Math.abs(v.speed || 0) < .3) { v.speed = 0; v._spd = 0; v.vx = v.vy = 0; } }
    const preso = v => !!(v && v.gd && v.gd.preso), fatto = v => !!(v && v.gd && v.gd.fatto);
    function passoPreso(st, v, dt) {
      const g = v.gd; if (g.rider !== undefined && v.rider !== g.rider) { lascia(v); return; }   // chi guidava è sceso (o il mezzo l'ha preso un altro)
      if (g.man) { manovra(st, v, dt); return; }
      if (g.fatto) { g.v = 0; v.speed = 0; v._spd = 0; v.vx = v.vy = 0; v.w = 0; v.latA = 0; return; }
      const free = libero(st, v, 9, (VK[v.kind].wid || 1.6) / 2 + .2), K = VK[v.kind];
      const want = Math.min(g.vmax, free < 8 ? Math.max(0, (free - 1.4) * 1.5) : 99);
      passo(st, v, dt, { want, acc: (K.accel || 6) * .5, frena: 8, ferma: g.end - .3 });
      if (g.end - g.s < .8 && Math.abs(g.v) < .4) { g.fatto = true; g.v = 0; v.speed = 0; v._spd = 0; v.vx = v.vy = 0; if (g.poi === 'lascia') lascia(v); }
    }
    return { limiti, percorso, at, proietta, binario, centro, raccordo, stato, passo, manovra, kTurn, kLibera, riappari, traffico, prendi, lascia, preso, fatto, passoPreso, libero, liscio, restoG, sDaC, cDaS };
  })();
  if (typeof window !== 'undefined' && typeof window.Guida === 'undefined') window.Guida = Guida;
  // [mondo_fix] la cassa di o davanti al muso di a: la distanza libera (dal muso al lato più vicino di o) se la scatola di o, proiettata
  // sulla direzione di a, entra nel corridoio largo quanto a (+35 cm per lato) entro look; se no null. Prima il traffico guardava solo il
  // CENTRO dell'altro mezzo entro 1,8 m dall'asse: l'autobus di 10,8 m che gira all'incrocio, l'auto che sbuca di traverso, il furgone
  // di sbieco avevano il centro fuori e la cassa dentro la corsia, e i mezzi guidati dal computer si attraversano (collideVehicles):
  // si vedevano uno dentro l'altro (strumenti/sonda_mezzi_sovrapposti.js)
  // Con t: dove sarà o fra t secondi (la sua velocità): chi sbuca di traverso a 7 m/s si vede prima che sia davanti
  function ingombroDavanti(a, o, look, t) {
    const Ka = VK[a.kind], Ko = VK[o.kind]; if (!Ka || !Ko) return null; const ox = o.x + (t ? (o.vx || 0) * t : 0), oy = o.y + (t ? (o.vy || 0) * t : 0), fx = Math.cos(a.ang), fy = Math.sin(a.ang), dx = ox - a.x, dy = oy - a.y, along = dx * fx + dy * fy, lat = Math.abs(-dx * fy + dy * fx);
    const c = Math.abs(Math.cos(angDiff(o.ang || 0, a.ang))), sn = Math.sqrt(Math.max(0, 1 - c * c)), rA = c * Ko.len / 2 + sn * Ko.wid / 2, rL = sn * Ko.len / 2 + c * Ko.wid / 2;
    if (along <= 0 || lat - rL > Ka.wid / 2 + .35) return null; const gap = along - rA - Ka.len / 2; return gap < (look || 9) ? gap : null;
  }
  // traffico: corsie della Via al Mare, si ferma davanti agli ostacoli
  function updateTraffic(st, v, dt) {
    ensureVel(v);
    if (v.looseUntil > st.clock || v.stalled) { freeRoll(st, v, dt, v.stalled); runOver(st, v, 'traffic'); return; }
    if (v.looseUntil) {
      // si riprende dall'urto: se è girato di traverso o troppo malconcio il guidatore scende e scappa
      v.looseUntil = 0;
      const q0 = lanePos(LANES[v.lane.i], v.lane.s, v.lane.dir);
      if (Math.abs(angDiff(q0.ang, v.ang)) > .9 || v.hp < VK[v.kind].hp * .45 || dist(q0.x, q0.y, v.x, v.y) > 3) { v.stalled = true; v.exTr = true; v.traffic = false; v.rider = null; v.speed = 0; v._spd = 0; v.vx = v.vy = v.w = 0; st.sfx.push({ k: 'honk', x: v.x, y: v.y }); panicAround(st, v.x, v.y, 10, 4); return; }
    }
    const panic = st.clock - (v.panicT || -99) < 8 || st.clock - st.panicAt < 3 && dist(v.x, v.y, st.player.x, st.player.y) < 30;
    const Ln = LANES[v.lane.i], target = (panic ? 13 : 0) || (Ln.id === 'litoranea' ? 10 : 7.5);
    let block = 99, blocker = null;
    const fx = Math.cos(v.ang), fy = Math.sin(v.ang);
    const check = (x, y, r, lat0, look, o) => { const dx = x - v.x, dy = y - v.y, along = dx * fx + dy * fy, lat = Math.abs(-dx * fy + dy * fx); if (along > 0 && along < (look || 9) && lat < (lat0 || 1.3) + Math.min(r, .5) && along - r < block) { block = along - r; blocker = o || null; } };
    // [vita2] chi sta fermo in mezzo alla corsia (il giocatore, uno che chiacchiera, un morto) si scansa come un mezzo fermo: dopo 3 s il
    // sorpasso sull'altra corsia se è libera (prima si restava 15 s e poi si girava sul posto). Chi è già stato superato non blocca più
    const pp = v.pass && v.pass.persona ? v.pass : null, giaPassato = (x, y) => pp && Math.hypot(x - pp.x, y - pp.y) < 1.5;
    if (!st.player.vehicle && !giaPassato(st.player.x, st.player.y)) check(st.player.x, st.player.y, .4, 0, 0, { persona: true, x: st.player.x, y: st.player.y, ferma: Math.abs(st.player.speed || 0) < .4 });
    // [eventi] chi recita una scena non guarda la strada (la scena lo porta dritto dove deve andare): l'auto lo vede prima e più largo
    const pfOk = PFL.nOn && PFL.nN === st.npcs.length, pvx = v.x, pvy = v.y;   // [fluido] le posizioni in fila: chi è oltre 14 m non si guarda
    for (let i = 0; i < st.npcs.length; i++) { if (pfOk) { const ex = PFL.nX[i] - pvx, ey = PFL.nY[i] - pvy; if (ex > 14 || ex < -14 || ey > 14 || ey < -14) continue; } const n = st.npcs[i]; if (n.inside || n.vigile || Math.abs(n.x - v.x) > 13 || Math.abs(n.y - v.y) > 13 || giaPassato(n.x, n.y)) continue; const o = { persona: true, x: n.x, y: n.y, ferma: Math.abs(n.speedNow || 0) < .3 && !n.__ev }; if (n.__ev) check(n.x, n.y, .4, 2.4, 12, o); else check(n.x, n.y, n.dead ? .3 : .4, 0, 0, o); }   // [fluido] solo chi è a portata   // [vievive] il vigile in mezzo all'incrocio non ferma le auto: le dirige
    // [inverno] chi viene in senso opposto sulla sua corsia non blocca (prima due file contrarie si fermavano a vicenda)
    st.vehicles.forEach(o => { if (o === v || o.hidden || Math.abs(o.x - v.x) > 16 || Math.abs(o.y - v.y) > 16) return; if (o.bus && o.bus.sosta > 0 && o.bus.f && o.bus.f.piazzola) return;   /* [squadra/mappa] l'autobus fermo nella piazzola è fuori dalla corsia (vievive.js) */ if (VK[o.kind] && VK[o.kind].boat) return;   /* [squadra/mappa] una barca all'ormeggio non sta in carreggiata: il motoscafo accanto alla Via della Marina fermava le auto per sempre (sonda del traffico: un quarto dei fermi oltre 20 s) */ if (o.traffic && Math.cos(angDiff(o.ang, v.ang)) < (MONDO_FIX ? -.8 : -.3)) {   /* [mondo_fix] incontro è chi viene davvero contro (entro 37°): a -0,3 (107°) l'auto che sbuca di traverso all'incrocio contava come «nell'altra corsia» e non si vedeva */ const dx = o.x - v.x, dy = o.y - v.y; if (Math.abs(-dx * fy + dy * fx) > .9) return; }
      // [mondo_fix] la cassa dell'altro, non il suo centro (ingombroDavanti); block resta nella misura di prima (distanza libera + 1 m)
      if (MONDO_FIX) { if (VK[o.kind].boat) return; const g0 = ingombroDavanti(v, o, 9), g1 = Math.hypot(o.vx || 0, o.vy || 0) > 1 ? ingombroDavanti(v, o, 9, .9) : null, g = g0 === null ? g1 : g1 === null ? g0 : Math.min(g0, g1); if (g === null) return;
        // all'incrocio, due mezzi guidati che si hanno davanti a vicenda (di traverso): passa chi è più vicino, l'altro aspetta (se no
        // fermi tutti e due, o tutti e due avanti uno dentro l'altro)
        // (solo fra due auto del traffico, che decidono con la stessa regola; all'autobus e a chi è guidato da fuori si dà sempre strada)
        const mv = Math.hypot(o.vx || 0, o.vy || 0) > .5 && o.rider !== 'player' && o.traffic;
        if (mv && g0 !== null && Math.abs(Math.cos(angDiff(o.ang, v.ang))) < .8) { const g2 = ingombroDavanti(o, v, 9); if (g2 !== null && (g0 < g2 - .05 || (Math.abs(g0 - g2) <= .05 && String(v.id) < String(o.id)))) return; }
        if (g + 1 < block) { block = g + 1; blocker = o; } return; }
      check(o.x, o.y, VK[o.kind].len / 2 + VK[v.kind].len / 2 - 1, 0, 0, o); });
    const K = VK[v.kind];
    let want = target;
    if (HOOKS.corsa) want = HOOKS.corsa(st, v, want);   // [vievive] la velocità per rango di strada
    v.__blocco = block;   // [mondo_fix] per la frenata (Guida.traffico: duro)
    if (block < 7) want = Math.max(0, (block - 2.2) * 1.6);   // [vita2] la velocità la porta Guida.passo (accelerazione e frenata)
    if (block < 3 && v.speed < .5) { v.stuck += dt; if (v.stuck > 2.5 && st.clock > v.honk) { v.honk = st.clock + 3; st.sfx.push({ k: 'honk', x: v.x, y: v.y }); } } else v.stuck = 0;
    const Lr = v.lane;
    // [traffico] dietro un mezzo fermo che non ripartirà (in panne, abbandonato, un relitto, parcheggiato in mezzo) non si resta per
    // sempre (prima 6 auto ferme 18 minuti dietro un furgone in panne): dopo 3 s si sorpassa sull'altra corsia, se è libera per 30 m;
    // chi resta fermo 15 s (corsia opposta sempre occupata, coda dietro a chi aspetta) fa inversione e prende l'altro senso
    const fermo = o => o && (o.persona ? o.ferma : !o.traffic && o.rider !== 'player' && Math.hypot(o.vx || 0, o.vy || 0) < .3);
    // [mondo_fix] si sorpassa chi sta fermo NELLA corsia (in sosta, in panne: per il lungo); non chi è di traverso all'incrocio (l'autobus
    // che aspetta di girare): il sorpasso lo toglieva dagli ostacoli (block = 99) e l'auto gli entrava nel fianco
    const sorpassabile = o => o && (o.persona || !MONDO_FIX || Math.abs(Math.cos(angDiff(o.ang || 0, v.ang))) > .8);
    if (!v.pass && v.stuck > 3 && fermo(blocker) && sorpassabile(blocker) && Ln.w >= 5) {
      let libera = true; const lx = Math.sin(v.ang) * Ln.w / 2, ly = -Math.cos(v.ang) * Ln.w / 2;   // il centro della corsia di sinistra
      for (const o of st.vehicles) { if (o === v || o === blocker || o.hidden) continue; const dx = o.x - (v.x + lx), dy = o.y - (v.y + ly), al = dx * fx + dy * fy, la = Math.abs(-dx * fy + dy * fx); if (al > -4 && al < 30 && la < 2.2) { libera = false; break; } }
      if (libera) v.pass = blocker.persona ? { persona: true, x: blocker.x, y: blocker.y, k: 0, until: st.clock + 12 } : { by: blocker.id, k: 0, until: st.clock + 12 };
    }
    if (v.pass) {   // in sorpasso: la corsia di sinistra finché l'ostacolo non è 6 m dietro, poi si rientra
      const o = v.pass.persona ? { x: v.pass.x, y: v.pass.y, kind: null } : st.vehicles.find(z => z.id === v.pass.by), dx = o ? o.x - v.x : -99, dy = o ? o.y - v.y : 0, dietro = !o || o.hidden || dx * fx + dy * fy < -((o.kind ? VK[o.kind].len / 2 : 0) + 6);
      if (dietro || st.clock > v.pass.until) { v.pass.k -= dt * .8; if (v.pass.k <= 0) v.pass = null; } else v.pass.k = Math.min(1, v.pass.k + dt * .8);
      if (v.pass && o && v.pass.k > .5 && blocker === o) { block = 99; want = target * .6; v.stuck = 0; }   // spostati di lato non è più davanti
    }
    // [vita2] C4: la corsia, la svolta all'incrocio (con l'arco), l'inversione (manovra a tre punti, o sparisce lontano) e la bicicletta
    // sono di Guida.traffico. Qui restano la velocità voluta (ostacoli, coda, sorpasso) e chi resta fermo 15 s: si gira con la manovra
    if (v.stuck > 15) { v.stuck = 0; v.pass = null; Guida.traffico(st, v, dt, 0, Ln, { inverti: true }); runOver(st, v, 'traffic'); return; }
    // [squadra/mappa] LA VALVOLA DEGLI INGORGHI (come Cities: Skylines): chi resta fermo (sotto 0,3 m/s) più di 30 s di fila, qualunque sia il
    // motivo (la coda dietro chi aspetta, l'inversione che non riesce), e sta lontano dal giocatore (oltre 70 m), ricompare su un'altra corsia
    // lontano: la coda non cresce a catena e chi guarda non vede niente sparire
    if (Math.abs(v.speed || 0) < .3) v.fermoT = (v.fermoT || 0) + dt; else v.fermoT = 0;
    if (v.fermoT > 30 && Math.hypot(v.x - st.player.x, v.y - st.player.y) > 70 && Guida.riappari(st, v)) { v.fermoT = 0; return; }
    Guida.traffico(st, v, dt, want, Ln);
    runOver(st, v, 'traffic');
  }
  // auto della polizia guidata dal computer
  function updatePoliceCar(st, v, dt) {
    const p = st.player;
    if (v.leaving) {
      v.siren = false;
      const hm = v.home || { x: 0, y: 0 }; if (!v.path || !v.path.length) v.path = findPath(v.x, v.y, hm.x, hm.y, 1, true);
      const w = v.path[0]; if (w && dist(v.x, v.y, w.x, w.y) < 2.5) v.path.shift();
      vehicleMotion(st, v, dt, w ? Math.atan2(w.y - v.y, w.x - v.x) : v.ang, 1, false, false, false);
      if (dist(v.x, v.y, st.player.x, st.player.y) > 110 || !w || v.stuck > 4) v.hidden = true;
      if (dist(v.x, v.y, v.x - Math.cos(v.ang) * v.speed * dt, v.y) < .005) v.stuck += dt;
      return;
    }
    if (v.arrived || v.looseUntil > st.clock) { freeRoll(st, v, dt, v.arrived); return; }
    if (!v.path || !v.path.length || st.clock - (v.pathT || 0) > 3) { const tgt = st.lastSeen || p; v.path = findPath(v.x, v.y, tgt.x, tgt.y, 1, true); v.pathT = st.clock; }
    const w = v.path[0];
    const tgt = st.lastSeen || p;
    if (!w || dist(v.x, v.y, tgt.x, tgt.y) < 9 || v.stuck > 5) { v.arrived = true; spawnCrew(st, v); return; }
    if (dist(v.x, v.y, w.x, w.y) < 2.2) { v.path.shift(); return; }
    const want = Math.atan2(w.y - v.y, w.x - v.x);
    const off = Math.abs(angDiff(want, v.ang));
    const x0 = v.x, y0 = v.y;
    vehicleMotion(st, v, dt, want, off > 1.4 && v.speed > 5 ? 0 : 1, off > 1.4 && v.speed > 5, false, false);
    if (dist(x0, y0, v.x, v.y) < .02) v.stuck += dt; else v.stuck = Math.max(0, v.stuck - dt);
    runOver(st, v, 'police');
  }
  function spawnCrew(st, v) {
    const looks = [
      { skin: '#dcae88', top: '#23355e', bottom: '#1b2440', hair: '#2a1a12', hat: 'police', build: 1.1, extra: 'belt' },
      { skin: '#c99a76', top: '#23355e', bottom: '#1b2440', hair: '#111', hat: 'police', build: 1.0, extra: 'belt,moustache' },
    ];
    const names = [['Agente Morra', 'rinf1'], ['Agente Pini', 'rinf2']];
    names.forEach(([name, id], i) => {
      if (st.npcs.find(n => n.id === id && !n.dead)) return;
      st.npcs = st.npcs.filter(n => n.id !== id);
      const n = makeNpc(st, { id, name, role: 'Rinforzi della Polizia', home: 'commissariato', hp: 100, weapon: i ? 'pistola' : 'mitra', tr: { cor: .8, loq: .3, avid: .2, legge: 1 }, sched: [[0, 'commissariato']], cop: true, reinforcement: true, look: looks[i] });
      const side = i ? 1 : -1;
      n.x = v.x + Math.cos(v.ang + side * Math.PI / 2) * 1.8; n.y = v.y + Math.sin(v.ang + side * Math.PI / 2) * 1.8;
      if (!walkM(n.x, n.y)) { n.x = v.x - Math.cos(v.ang) * 2.5; n.y = v.y - Math.sin(v.ang) * 2.5; }
      n.car = v.id; n.inside = false; n.action.name = 'pattuglia';
      // i rinforzi sanno quello che sa la centrale
      const carla = st.npcs.filter(c => c.cop && !c.reinforcement).sort((a, b) => b.alert - a.alert)[0];
      if (carla) n.mem = carla.mem.map(m => Object.assign({}, m, { id: st.nextId++, source: 'radio', via: (m.via || []).concat([carla.first]) }));
      st.npcs.push(n);
    });
    say(st, st.npcs.find(n => n.id === 'rinf1'), 'Rinforzi sul posto! Dov\'è?', 2.5);
  }
  function updateReinforcements(st) {
    const lv = wantedLevel(st);
    st.npcs = st.npcs.filter(n => !n.gone);
    if (lv >= 3 && !st.reinf && st.clock > st.reinfCd) {
      if (!st.lastSeen) st.lastSeen = { x: st.player.x, y: st.player.y, clock: st.clock };
      const ln = nearestLane(st.player.x, st.player.y, 70, 130) || nearestLane(st.player.x, st.player.y, 20, 400) || { i: 0, s: 0 };
      const q = lanePos(LANES[ln.i], ln.s, 1);
      const v = makeVehicle(st, { id: 'police' + st.nextId++, kind: 'polizia', x: q.x, y: q.y, ang: q.ang, color: '#8fb4d8', police: true, rider: 'npc', siren: true, speed: 10, home: { x: q.x, y: q.y } });
      st.vehicles.push(v); st.reinf = { car: v.id, t: st.clock }; st.reinfCd = st.clock + 50;
      feed(st, 'Sirene. Arrivano i rinforzi.', 'bad'); addLog(st, `${clockStr(st.t)} · La centrale manda i rinforzi.`, 'bad');
    }
    if (st.reinf) {
      const car = st.vehicles.find(v => v.id === st.reinf.car);
      const crewAlive = st.npcs.some(n => n.reinforcement && !n.dead);
      if (!car || car.wreck) { if (!crewAlive) st.reinf = null; }
      else if (lv === 0 && car.arrived && !crewAlive) { car.leaving = true; car.arrived = false; car.rider = 'npc'; st.reinf = null; }
      else car.siren = lv >= 2 || !car.arrived;
    }
    st.vehicles = st.vehicles.filter(v => !(v.police && v.hidden));
  }

  // ---------------- DISTRUZIONE ----------------
  // I muraglioni si sfondano: 3 botte in Vespa, 2 con un'auto (una botta conta sopra i 3 m/s).
  // La casella diventa macerie percorribili, con una rampa visiva tra le quote dei due lati.
  // Le facciate degli edifici si crepano e poi si bucano: solo grafica, l'edificio resta pieno.
  const BREAK_NEED = kind => kind === 'vespa' ? 3 : 2;
  function cellH(tx, ty) {
    const i = ty * GW + tx, r = rampOf[i];
    if (r < 0) return elev[i];
    const R = RAMPS[r], k = R.axis === 'x' ? (tx + .5 - R.x) / R.w : (ty + .5 - R.y) / R.h;
    return R.h0 + (R.h1 - R.h0) * clamp(k, 0, 1);
  }
  function breakWallCell(tx, ty, mx, my) {
    const i = ty * GW + tx; if (!wallAt[i]) return false;
    // quota del primo terreno libero dietro e davanti, lungo la direzione dell'urto
    const side = s => { for (let k = 1; k <= 3; k++) { const x = tx + mx * s * k, y = ty + my * s * k; if (x < 0 || y < 0 || x >= GW || y >= GH) return null; const v = grid[y * GW + x]; if (v === T.WATER) return null; if (v !== T.BLD) return cellH(x, y); if (!wallAt[y * GW + x]) return null; } return null; };
    let hb = side(-1), hf = side(1); if (hb === null) hb = hf; if (hf === null) hf = hb; if (hb === null) hb = hf = elev[i];
    const axis = mx ? 'x' : 'y', dir = mx || my;
    RAMPS.push({ x: tx, y: ty, w: 1, h: 1, axis, h0: dir > 0 ? hb : hf, h1: dir > 0 ? hf : hb, stairs: false, rubble: true });
    rampOf[i] = RAMPS.length - 1; elev[i] = (hb + hf) / 2; wallAt[i] = 0; grid[i] = T.ROCK;
    return true;
  }
  function breakWall(st, tx, ty, ang, x, y) {
    const c = Math.cos(ang), s = Math.sin(ang), alongX = Math.abs(c) >= Math.abs(s);
    const mx = alongX ? Math.sign(c) : 0, my = alongX ? 0 : Math.sign(s);
    const cells = [];
    // la breccia è larga tre caselle: la centrale e le due di fianco, se sono muro
    [0, -1, 1].forEach(o => { const cx = tx + (alongX ? 0 : o), cy = ty + (alongX ? o : 0); if (cx >= 0 && cy >= 0 && cx < GW && cy < GH && breakWallCell(cx, cy, mx, my)) cells.push([cx, cy]); });
    if (!cells.length) return;
    st.breaches++;
    st.fx.push({ k: 'wallbreak', cells, a: ang, x, y }); st.sfx.push({ k: 'crollo', x, y });
    st.shake = Math.max(st.shake, dist(x, y, st.player.x, st.player.y) < 16 ? .6 : .2);
    panicAround(st, x, y, 16, 5);
  }
  // un veicolo sbatte contro qualcosa di solido: trova la casella colpita dal muso (o dalla coda, in retromarcia)
  function vehicleBump(st, v, speed, cp, hitAng) {
    if (speed < 3 || st.clock - (v.bumpT || -9) < .35) return;
    const K = VK[v.kind], dir = Math.sign(v.speed || 1);
    const ang = hitAng !== undefined ? hitAng : dir > 0 ? v.ang : v.ang + Math.PI;
    const c = Math.cos(v.ang), s = Math.sin(v.ang), fw = K.len / 2 + .3;
    const probes = cp ? [[cp.x + Math.cos(ang) * .3, cp.y + Math.sin(ang) * .3], [cp.x + Math.cos(ang) * .8, cp.y + Math.sin(ang) * .8]]
      : [0, K.wid / 2 - .1, -(K.wid / 2 - .1)].map(lat => [v.x + c * fw * dir - s * lat, v.y + s * fw * dir + c * lat]);
    for (const [x, y] of probes) {
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
      if (tx < 0 || ty < 0 || tx >= GW || ty >= GH || grid[ty * GW + tx] !== T.BLD) continue;
      v.bumpT = st.clock;
      const i = ty * GW + tx, need = BREAK_NEED(v.kind);
      if (wallAt[i]) {
        const n = st.wallHits[i] = (st.wallHits[i] || 0) + 1;
        st.fx.push({ k: 'wallhit', x, y, a: ang, n, need, tx, ty, speed });
        if (n >= need) breakWall(st, tx, ty, ang, x, y);
      } else if (bIndex[i] >= 0 && false) {
        // la botta si sente anche sulle caselle di fianco: il muro è uno solo
        const alongX = Math.abs(Math.cos(ang)) >= Math.abs(Math.sin(ang));
        [-1, 1].forEach(o => { const j = alongX ? i + o * GW : i + o; if (j >= 0 && j < GW * GH && bIndex[j] === bIndex[i]) st.facadeHits[j] = (st.facadeHits[j] || 0) + 1; });
        const n = st.facadeHits[i] = (st.facadeHits[i] || 0) + 1;
        const glassy = glassFront(BUILDINGS[bIndex[i]], ang), needF = glassy ? 1 : need;
        st.fx.push({ k: 'facadehit', x, y, a: ang, n, need: needF, b: bIndex[i], tx, ty, speed, glass: glassy });
        if (n === needF) { st.sfx.push({ k: 'crollo', x, y }); panicAround(st, x, y, 12, 4); openFacade(st, tx, ty, ang, x, y); }
      }
      return;
    }
  }
  // vetrine: le facciate déco hanno vetrate su tutto il piano terra, negozi e locali solo sul davanti
  // [trame] lanciare: chiunque può tirare un sasso (o altro) verso un punto; vola davvero e quando cade fa quello che fa
  function npcThrow(st, n, tx, ty, kind) {
    // se il bersaglio è davanti a un edificio (la porta sta sulla strada) si mira alla facciata più vicina
    const isB = (x, y) => grid[Math.floor(y / TS) * GW + Math.floor(x / TS)] === T.BLD;
    if (!isB(tx, ty)) { let best = null, bd = 9; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) for (const r of [1.2, 2.2]) { const x = tx + ox * r, y = ty + oy * r; if (isB(x, y)) { const dd = dist(x, y, n.x, n.y); if (dd < bd) { bd = dd; best = { x, y }; } } } if (best) { tx = best.x; ty = best.y; } }
    const d = Math.max(1, dist(n.x, n.y, tx, ty)), Tf = clamp(d / 11, .35, 1.3), g = 9.8;
    n.face = Math.atan2(ty - n.y, tx - n.x); n.gesture = .4;
    st.proj.push({ x: n.x, y: n.y, z: 1.6, vx: (tx - n.x) / Tf, vy: (ty - n.y) / Tf, vz: (-1.6 + .5 * g * Tf * Tf) / Tf, g, kind: kind || 'sasso', owner: n.id });
  }
  function stoneLand(st, pr) {
    const ang = Math.atan2(pr.vy, pr.vx), tx = Math.floor(pr.x / TS), ty = Math.floor(pr.y / TS), i = ty * GW + tx, by = pr.owner === 'player' ? 'player' : byId(st, pr.owner);
    if (pr.hit) {
      const k = pr.hit; st.sfx.push({ k: 'hurt', x: pr.x, y: pr.y });
      if (k === st.player) damagePlayer(st, 6, ang, pr.owner); else { k.stun = Math.max(k.stun || 0, .6); damage(st, k, 7, by && by !== 'player' ? by : 'env', ang, 'sasso'); }
    } else if (grid[i] === T.BLD && bIndex[i] >= 0) {
      const b = BUILDINGS[bIndex[i]], glassy = glassFront(b, ang);
      st.fx.push({ k: 'facadehit', x: pr.x, y: pr.y, a: ang, n: 1, need: 99, b: bIndex[i], tx, ty, speed: 9, glass: glassy });
      st.sfx.push({ k: glassy ? 'glass' : 'wallhit', x: pr.x, y: pr.y });
      if (glassy) emit(st, 'vandalismo', { x: pr.x, y: pr.y, actor: by && by !== 'player' ? by.id : 'player', npcCrime: by !== 'player' });   // chi vede sa chi è stato
    } else st.sfx.push({ k: 'wallhit', x: pr.x, y: pr.y });
    panicAround(st, pr.x, pr.y, 9, 3);
  }
  function glassFront(b, ang) {
    if (!b || b.church || b.warehouse || b.lighthouse) return false;
    if (b.deco) return true;
    if (!(b.shop || b.sign) || !b.door) return false;
    const c = Math.cos(ang), s = Math.sin(ang), alongX = Math.abs(c) >= Math.abs(s), mx = alongX ? Math.sign(c) : 0, my = alongX ? 0 : Math.sign(s);
    return (my < 0 && b.door[1] >= b.y + b.h) || (my > 0 && b.door[1] < b.y) || (mx < 0 && b.door[0] >= b.x + b.w) || (mx > 0 && b.door[0] < b.x);
  }
  // facciata sfondata: il piano terra dietro al buco diventa percorribile (tre caselle di fronte, fino a due di profondità).
  // La grafica ci costruisce dentro una stanza arredata e abitata.
  function openFacade(st, tx, ty, ang, x, y) {
    const b = bIndex[ty * GW + tx]; if (b < 0) return;
    const c = Math.cos(ang), s = Math.sin(ang), alongX = Math.abs(c) >= Math.abs(s);
    const mx = alongX ? Math.sign(c) : 0, my = alongX ? 0 : Math.sign(s);
    const inB = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && bIndex[j * GW + i] === b;
    const cells = [];
    [0, -1, 1].forEach(o => {
      const cx = tx + (alongX ? 0 : o), cy = ty + (alongX ? o : 0);
      // solo caselle sul bordo dell'edificio, dal lato dell'urto
      if (!inB(cx, cy) || inB(cx - mx, cy - my) || grid[cy * GW + cx] !== T.BLD) return;
      cells.push([cx, cy, 0]);
      if (inB(cx + mx, cy + my) && inB(cx + 2 * mx, cy + 2 * my)) cells.push([cx + mx, cy + my, 1]);
    });
    if (!cells.length) return;
    cells.forEach(([cx, cy]) => { grid[cy * GW + cx] = T.COB; });
    st.rooms.push({ b, cells, mx, my });
    st.fx.push({ k: 'breach', b, cells, mx, my, x, y });
  }
  // l'esplosione sfonda i muraglioni e buca le facciate nel raggio
  function blastMap(st, x, y, r) {
    const t0x = Math.floor((x - r) / TS), t1x = Math.floor((x + r) / TS), t0y = Math.floor((y - r) / TS), t1y = Math.floor((y + r) / TS);
    for (let ty = Math.max(0, t0y); ty <= Math.min(GH - 1, t1y); ty++) for (let tx = Math.max(0, t0x); tx <= Math.min(GW - 1, t1x); tx++) {
      const cx = tx * TS + 1, cy = ty * TS + 1, d = dist(x, y, cx, cy), i = ty * GW + tx; if (d > r + 1) continue;
      const a = Math.atan2(cy - y, cx - x);
      if (wallAt[i]) breakWall(st, tx, ty, a, cx, cy);
      else if (bIndex[i] >= 0 && grid[i] === T.BLD) {
        // punto della facciata più vicino all'esplosione
        const px = clamp(x, tx * TS, tx * TS + TS), py = clamp(y, ty * TS, ty * TS + TS);
        const was = st.facadeHits[i] || 0; st.facadeHits[i] = Math.max(was, 2);
        st.fx.push({ k: 'facadehit', x: px, y: py, a, n: 2, need: 2, b: bIndex[i], tx, ty, speed: 20, blast: true });
        if (was < 2 && d < r * .75) openFacade(st, tx, ty, a, px, py);
      }
    }
  }



  // ---------------- ARREDO ORDINATO (mercato, cimitero, piazzale container, binario del porto) ----------------
  // La disposizione la decide la logica, sulle caselle: i pezzi grandi occupano caselle intere e le rendono
  // non percorribili (si gira intorno ai banchi, ci si ripara dietro i container). La grafica legge LAYOUT e disegna.
  let LAYOUT = null;
  function layout() {
    if (LAYOUT) return LAYOUT;
    const L = { items: [], block: [] }, T0 = MAP0.grid, tile0 = (tx, ty) => (tx < 0 || ty < 0 || tx >= GW || ty >= GH) ? T.WATER : T0[ty * GW + tx];
    const used = new Set(), key = (tx, ty) => ty * GW + tx;
    const okT = (tx, ty, kinds) => !used.has(key(tx, ty)) && kinds.includes(tile0(tx, ty)) && bIndex[key(tx, ty)] < 0 && !DOOR_OF.has(key(tx, ty));
    // rettangolo libero di w×h caselle tutte del tipo voluto, il più vicino a (x, y)
    const rectNear = (x, y, w, h, kinds, maxR, margin) => {
      const m = margin || 0, cx = Math.floor(x / TS), cy = Math.floor(y / TS); let best = null, bd = 1e9;
      for (let ty = cy - maxR; ty <= cy + maxR; ty++) for (let tx = cx - maxR; tx <= cx + maxR; tx++) {
        let ok = true; for (let j = -m; j < h + m && ok; j++) for (let i = -m; i < w + m && ok; i++) if (!okT(tx + i, ty + j, kinds)) ok = false;
        if (!ok) continue; const d = Math.hypot(tx + w / 2 - cx, ty + h / 2 - cy); if (d < bd) { bd = d; best = [tx, ty]; }
      }
      return best;
    };
    const take = (tx, ty, w, h, block) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { used.add(key(tx + i, ty + j)); if (block) L.block.push([tx + i, ty + j]); } };
    // --- mercato di Piazza San Rocco: quattro banchi in fila, 2 caselle ciascuno, una casella di passaggio fra l'uno e l'altro ---
    if (PLACES.piazza) {
      // [inverno] la piazza ora ha i viali che la attraversano: niente margine, e due file di banchi
      [[-10, ['frutta', 'verdura', 'pesce', 'forno']], [4, ['verdura', 'frutta', 'forno', 'pesce']]].forEach(([ox, goodsRow]) => {
        const q = (C8.on && MAP.world && MAP.world.WALL ? rectNear(PLACES.piazza.x + ox, PLACES.piazza.y + (ox > 0 ? 3 : -2), 2, 1, [T.PIAZZA], 16, 1) : null)   // [controlli8] il banco solo (città nuova) con una casella di piazza libera attorno: non chiude un vicolo
          || rectNear(PLACES.piazza.x + ox, PLACES.piazza.y + (ox > 0 ? 3 : -2), 11, 2, [T.PIAZZA], 16, 0) || rectNear(PLACES.piazza.x + ox, PLACES.piazza.y, 11, 2, [T.PIAZZA, T.WALK, T.COB], 20, 0);
        if (q) goodsRow.forEach((goods, k) => { if (k && MAP.world && MAP.world.WALL) return;   /* [sporcherie] nella città nuova due banchi soli, uno per fila, contro la facciata ovest del sagrato */ const tx = q[0] + k * 3; take(tx, q[1], 2, 1, true); take(tx, q[1] + 1, 2, 1, false); L.items.push({ kind: 'banco', goods, x: (tx + 1) * TS, y: q[1] * TS + 1, rot: 0, tiles: [tx, q[1], 2, 1] }); });
      });
    }
    // --- piazzale dei container al porto: due file da tre, impilati a scacchiera, corridoio di una casella ---
    const quay = [T.QUAY, T.COB, T.WALK];
    const port = PLACES.cantiere || PLACES.magazzino;
    if (port) {
      // un container (6 × 3 m) occupa 3 × 2 caselle; fra le due file un corridoio di una casella
      const q = rectNear(port.x + 4, port.y + 14, 9, 5, [T.QUAY, T.COB, T.DIRT, T.GRASS], 22, 1);
      if (q) for (let row = 0; row < 2; row++) for (let k = 0; k < 3; k++) { const tx = q[0] + k * 3, ty = q[1] + row * 3; take(tx, ty, 3, 2, true); L.items.push({ kind: 'container', x: tx * TS + 3, y: ty * TS + 2, rot: Math.PI / 2, up: (k + row) % 2 === 0, col: (k * 2 + row) % 3, tiles: [tx, ty, 3, 2] }); }
    }
    // --- binario di raccordo dietro il Magazzino Neri: 4 tratte di rotaia, due carri fermi ---
    // il binario serve il piazzale dei container dietro il cantiere: zona industriale, lontano dalle case
    if (port) {
      const q = rectNear(port.x + 4, port.y + 24, 10, 2, quay.concat([T.DIRT, T.GRASS, T.SAND]), 30, 1);
      if (q) { take(q[0], q[1], 12, 2, false); L.items.push({ kind: 'binario', x: q[0] * TS, y: (q[1] + 1) * TS, len: 20, rot: 0 });
        [[0, 'train-carriage-box'], [4, 'train-carriage-tank']].forEach(([o, m]) => { L.items.push({ kind: 'carro', model: m, x: (q[0] + o + 1.7) * TS, y: (q[1] + 1) * TS, rot: Math.PI / 2 }); for (let i = 0; i < 3; i++) L.block.push([q[0] + o + i, q[1]], [q[0] + o + i, q[1] + 1]); }); }
    }
    // --- cimitero di San Giacomo: recinto in ferro, cappella in fondo, tombe in file regolari ---
    const sg = PLACES.chiesa_sg || PLACES.sangiacomo;
    if (sg) {
      const W = 9, H = 9, q = rectNear(sg.x + 14, sg.y, W, H, [T.GRASS, T.COB, T.DIRT], 26, 1) || rectNear(sg.x + 14, sg.y, W, H, [T.GRASS, T.COB, T.DIRT, T.FIELD, T.SHRUB], 26, 1);
      if (q) {
        take(q[0], q[1], W, H, false);
        // dentro il recinto: ghiaia, niente colture né alberi del campo
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = key(q[0] + i, q[1] + j); MAP0.grid[k] = T.COB; grid[k] = T.COB; }
        for (let i = 0; i < W; i++) for (const j of [0, H - 1]) { if (j === H - 1 && i === Math.floor(W / 2)) { L.items.push({ kind: 'cancello', x: (q[0] + i) * TS + 1, y: (q[1] + j) * TS + 2, rot: 0 }); continue; } L.block.push([q[0] + i, q[1] + j]); L.items.push({ kind: 'recinto', x: (q[0] + i) * TS + 1, y: (q[1] + j) * TS + (j ? 2 : 0), rot: 0 }); }
        for (let j = 1; j < H - 1; j++) for (const i of [0, W - 1]) { L.block.push([q[0] + i, q[1] + j]); L.items.push({ kind: 'recinto', x: (q[0] + i) * TS + (i ? 2 : 0), y: (q[1] + j) * TS + 1, rot: Math.PI / 2 }); }
        L.items.push({ kind: 'cappella', x: (q[0] + W / 2) * TS, y: (q[1] + 1) * TS + 1.4, rot: 0 }); for (let i = 3; i <= 5; i++) L.block.push([q[0] + i, q[1] + 1]);
        let n = 0; for (let j = 3; j <= H - 2; j += 2) for (let i = 1; i < W - 1; i++) { if (i === Math.floor(W / 2) || (j === H - 2 && (i === 1 || i === W - 2))) continue; L.items.push({ kind: 'tomba', n: n++, x: (q[0] + i) * TS + 1, y: (q[1] + j) * TS + 1, rot: 0 }); }
        [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]].forEach(([i, j]) => L.items.push({ kind: 'cipresso', x: (q[0] + i) * TS + 1, y: (q[1] + j) * TS + 1 }));
        L.cemetery = { tx: q[0], ty: q[1], w: W, h: H };
      }
    }
    // --- distributori di bibite accanto alle porte di bar, sala giochi, videoteca, gelateria e benzinaio ---
    ['bar', 'flipper', 'video', 'gelateria', 'benzina', 'sirena'].forEach(id => {
      const b = BUILDINGS.find(o => o.id === id); if (!b || !b.door) return;
      const [dx, dy] = b.door, side = dy === b.y + b.h || dy === b.y - 1;
      for (const o of [1, -1, 2, -2]) { const tx = side ? dx + o : dx, ty = side ? dy : dy + o; if (!okT(tx, ty, [T.WALK, T.COB, T.PIAZZA, T.QUAY])) continue; used.add(key(tx, ty));
        const face = dy === b.y + b.h ? 0 : dy === b.y - 1 ? Math.PI : dx === b.x + b.w ? Math.PI / 2 : -Math.PI / 2;
        L.items.push({ kind: 'bibite', x: tx * TS + 1 + (side ? 0 : (dx === b.x + b.w ? -.55 : .55)), y: ty * TS + 1 + (side ? (dy === b.y + b.h ? -.55 : .55) : 0), rot: face }); break; }
    });
    railLine(L, T0);   // [writer]
    return (LAYOUT = L);
  }
  const LBLOCK = new Set();
  // [writer] LA FERROVIA DELLA MINIERA. Dalla Stazione di estrazione Nord corre lungo la costa nord: nel bosco, a monte della
  // Costiera Nord, tra il monte e il mare; nella città nuova entra sul rilevato fra le baracche e la città (MAP.world.railCity) fino al
  // tronchino; nell'isola di prima scavalcava la strada e passava sul mare fino alla banchina del porto militare della Base.
  // L.rail = { pts: [[x, y, h, mare, campagna]] ogni metro, len }: h è il piano del ferro; campagna: 1 sulla massicciata, 2 sul ponte (la
  // quota e i ponti li ha decisi il mondo: world_cittanuova.js railCampagna), 0 altrove (la quota la dà railProfile, come in writing.js).
  // Le caselle sotto il binario diventano massicciata (GRAVEL): niente alberi né sassi in mezzo ai binari.
  // [campagna] Con la città nuova la traccia della campagna viene dai dati del mondo (la miniera, la costiera per ascissa curvilinea, le
  // curve di raggio minimo, gli edifici lontani): niente più punti fissi della mappa di prima (che dopo la compressione stavano in mare).
  function railLine(L, T0) {
    const nord = MAP.roads.find(r => r.id === 'nord'); if (!nord) return;
    const RCm = MAP.world && MAP.world.railCampagna, RCity = MAP.world && MAP.world.railCity, nuova = !!(RCm && RCity);
    const tile0 = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= GW || ty >= GH ? T.WATER : T0[ty * GW + tx]; };
    let cp;
    if (nuova) { cp = RCm.cp.map(q => q.slice()); RCity.forEach((q, k) => { if (k % 2 === 0 || k === RCity.length - 1) cp.push(q.slice()); }); }
    else {   // l'isola di prima (world.js): i suoi punti
      const RP = nord.pts.filter(q => q[0] > 520 && q[0] < 1495);
      const roadAt = x => { let k = 0, bd = 1e9; RP.forEach((q, i) => { const d = Math.abs(q[0] - x); if (d < bd) { bd = d; k = i; } }); const a = RP[Math.max(0, k - 2)], b = RP[Math.min(RP.length - 1, k + 2)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; let nx = -ty, ny = tx; if (ny < 0) { nx = -nx; ny = -ny; } return { x: RP[k][0], y: RP[k][1], nx, ny }; };
      const coastY = (x, y0) => { for (let y = y0; y > y0 - 60; y -= 1) if (tile0(x, y) === T.WATER) return y; return y0 - 14; };
      cp = [[542, 279], [556, 279]];
      for (let x = 572; x <= 1070; x += 14) { const r = roadAt(x); if (r) cp.push([r.x + r.nx * 15, r.y + r.ny * 15]); }   // nel bosco, a monte della strada
      if (RCity) { while (cp.length > 2 && cp[cp.length - 1][0] > RCity[0][0] - 8) cp.pop(); RCity.forEach((q, k) => { if (k % 2 === 0 || k === RCity.length - 1) cp.push(q.slice()); }); }
      else { for (let x = 1112; x <= 1500; x += 14) { const r = roadAt(x); cp.push([x, coastY(x, r.y) - 10]); } cp.push([1514, 250], [1524, 262], [1527, 280], [1530, 296], [1538, 306], [1552, 310], [1568, 310], [1578, 310]); }   // sul mare, davanti alla città; oltre il Muro, giù lungo il pontile, sulla banchina
    }
    // arrotondata (Chaikin) e campionata ogni metro (world_cittanuova.js fa gli stessi conti per la sua parte)
    let P = cp; for (let it = 0; it < 4; it++) { const Q = [P[0]]; for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1]; Q.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]); } Q.push(P[P.length - 1]); P = Q; }
    const pts = [[P[0][0], P[0][1]]]; let acc = 0;
    for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = 1 - acc; while (t <= l) { pts.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]); t += 1; } acc = l - (t - 1); }
    // la quota: quella del mondo in campagna (piano di posa e ponti), altrove railProfile (la stessa funzione che usa writing.js per disegnare)
    const nC = nuova ? Math.min(RCm.n, pts.length) : 0;
    const sea = pts.map(([x, y], i) => i >= nC && (tile0(x, y) === T.WATER || tile0(x, y) === T.PIER));
    const PR = pts.map((q, i) => [q[0], q[1], i < nC ? RCm.h[i] : 0, sea[i] ? 1 : 0, i < nC ? RCm.code[i] : 0]);
    railProfile(PR, groundV, { xMerge: MAP.world && MAP.world.cityW0 });
    const xCity = (MAP.world && MAP.world.cityW0) || 1e9; let sCity = PR.length - 1; for (let i = 0; i < PR.length; i++) if (PR[i][0] >= xCity - 8) { sCity = i; break; }
    L.rail = { pts: PR, len: pts.length - 1, conflicts: 0, nC, sCity };
    // la massicciata: le caselle del binario (2,5 m per parte) diventano ghiaia; strade, banchine e acqua restano come sono
    const SOFT = [T.TREE, T.SHRUB, T.GRASS, T.ROCK, T.DIRT, T.FIELD, T.SAND, T.CLIFF, T.DESERT];
    const done = new Set();
    pts.forEach(([x, y], i) => { if (sea[i]) return; for (let a = -2.5; a <= 2.5; a += 1) for (let b = -2.5; b <= 2.5; b += 1) { const tx = Math.floor((x + a) / TS), ty = Math.floor((y + b) / TS); if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) continue; const k = ty * GW + tx; if (done.has(k)) continue; done.add(k); const v = T0[k];
      if (bIndex[k] >= 0 || v === T.BLD) { if (Math.hypot(a, b) < 1.6) L.rail.conflicts++; continue; }
      if (SOFT.includes(v)) { T0[k] = T.GRAVEL; grid[k] = T.GRAVEL; } } });
    // [ferrovia] gli scali: binari secondari a 4,6 m dalla linea (il deposito della miniera, lo scalo del bosco), coi deviatoi
    // di 18 m alle due punte; la massicciata si allarga e il bosco si taglia; dal lato dove non ci sono case, strade o acqua
    const yards = [], landN = Math.min(sea.indexOf(true) < 0 ? pts.length : sea.indexOf(true), nuova ? nC : 1e9), YL = 110, OFF = 4.6;
    // una fascia libera per il binario secondario lungo YL da s0 dal lato side (le caselle da sgombrare, o null)
    const fit = (s0, YLk, side) => { const cells = []; const r2 = u => { const sm = t => t * t * (3 - 2 * t); return sm(Math.min(1, Math.max(0, u / 18))) * sm(Math.min(1, Math.max(0, (YLk - u) / 18))); };
      for (let u = 0; u <= YLk; u += 1) { if (s0 + u >= pts.length || PR[s0 + u][4] === 2) return null; const q = pts[s0 + u], a = pts[Math.max(0, s0 + u - 2)], b = pts[Math.min(pts.length - 1, s0 + u + 2)], an = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(an) * side, ny = Math.cos(an) * side;
        for (let o = Math.max(2.5, OFF * r2(u) - 1.6); o <= OFF * r2(u) + 1.6; o += .8) { const tx = Math.floor((q[0] + nx * o) / TS), ty = Math.floor((q[1] + ny * o) / TS); if (tx < 1 || ty < 1 || tx >= GW - 1 || ty >= GH - 1) return null; const k = ty * GW + tx, v = T0[k]; if (bIndex[k] >= 0 || v === T.BLD || v === T.WATER || v === T.VIA || v === T.PIER || v === T.QUAY || v === T.STAIRS) return null; cells.push(k); } }
      return cells; };
    const take = (name, s0, YLk, side, cells) => { (cells || []).forEach(k => { if (SOFT.includes(T0[k])) { T0[k] = T.GRAVEL; grid[k] = T.GRAVEL; } }); yards.push({ name, s0, len: YLk, side, off: OFF }); };
    if (nuova && RCm.yards) RCm.yards.forEach(Y => take(Y.name, Y.s0, Y.len, Y.side, fit(Y.s0, Y.len, Y.side)));   // il deposito della miniera: lo prepara il piazzale
    else { for (const side of [1, -1]) { const c = s0ok(118) && fit(118, YL, side); if (c) { take('deposito della miniera', 118, YL, side, c); break; } } }
    function s0ok(s0) { return s0 + YL < landN - 60; }
    // lo scalo del bosco nel tratto libero più lungo (le case del paese stanno a ridosso della linea; mai sul ponte)
    const sA = yards.length ? yards[yards.length - 1].s0 + yards[yards.length - 1].len + 30 : 235, sB = nuova ? landN - 40 : Math.min(landN - 60, 470);
    let bestY = null; for (let s0 = sA; s0 + 64 < sB; s0 += 3) for (const side of [1, -1]) for (let YLk = 100; YLk >= 64; YLk -= 6) { if (s0 + YLk > sB || yards.some(y => s0 < y.s0 + y.len + 20 && s0 + YLk > y.s0 - 20)) continue; if (bestY && YLk <= bestY.YLk) break; const c = fit(s0, YLk, side); if (c) { bestY = { s0, YLk, side, c }; break; } }
    if (bestY && !nuova) take('scalo del bosco', bestY.s0, bestY.YLk, bestY.side, bestY.c);   // [campagna] la linea della città nuova è corta: fra i due ponti sta la stazione abbandonata, non un secondo scalo
    L.rail.yards = yards;
  }
  // la quota del terreno per la ferrovia: fra i quattro vertici della casella (MAP.vh, come render.js groundH), o la casella se non ci sono
  function groundV(x, z) {
    const fx = x / TS, fz = z / TS; if (fx < 0 || fz < 0 || fx >= GW || fz >= GH) return -2;
    if (!MAP.vh) return elev[Math.floor(fz) * GW + Math.floor(fx)];
    const VW = MAP.VW, VH = (i, j) => MAP.vh[Math.max(0, Math.min(GH, j)) * VW + Math.max(0, Math.min(GW, i))], i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return VH(i, j) * (1 - u) * (1 - v) + VH(i + 1, j) * u * (1 - v) + VH(i, j + 1) * (1 - u) * v + VH(i + 1, j + 1) * u * v;
  }
  // [campagna] LA QUOTA DEL FERRO, una funzione sola per game.js (la logica) e writing.js railFit (il disegno): sulla terra una massicciata
  // bassa che segue il terreno (pendenza al massimo 3 %), sul ponte in terra a 4,6 m sopra la valle, sul mare il viadotto, sopra le strade il
  // ferro a 5,4 m dalla carreggiata (3,6 sui sentieri); dove il mondo ha già deciso (P[i][4]: 1 massicciata, 2 ponte) la quota resta la sua.
  // P: [[x, y, h, mare, campagna]] ogni metro (scrive h); gH: la quota del terreno; o: { bridge: [s0, s1], cross: [{ x, y, s, hw, foot, pl }] }.
  // Torna { el: 1 dove il binario sta su piloni, g: il terreno sotto }.
  function railProfile(P, gH, o) {
    o = o || {}; const n = P.length, fix = i => P[i][4] > 0, g = P.map(q => q[3] ? -3 : gH(q[0], q[1]));
    const side = (i, d) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)], an = Math.atan2(b[1] - a[1], b[0] - a[0]); return [gH(P[i][0] - Math.sin(an) * d, P[i][1] + Math.cos(an) * d), gH(P[i][0] + Math.sin(an) * d, P[i][1] - Math.cos(an) * d)]; };
    // il terreno sotto la massicciata: il centro e i due bordi (la media: in costa la massicciata taglia un poco il pendio)
    const ter = P.map((q, i) => { if (fix(i)) return q[2]; if (q[3]) return 2.6; const [l, r] = side(i, 1.8); return Math.max(g[i], (g[i] * 2 + l + r) / 4) + .42; });
    const t = ter.slice();
    if (o.bridge) { const [b0, b1] = o.bridge; if (b1 > b0 && b1 < n) { const top = Math.max(g[b0], g[b1]) + 1.2; for (let i = b0; i <= b1; i++) if (!fix(i)) t[i] = Math.max(t[i], top, g[i] + 4.6); } }
    (o.cross || []).forEach(c => { if (c.pl) return; const rh = gH(c.x, c.y) + (c.foot ? 3.6 : 5.4); for (let i = Math.max(0, Math.floor(c.s - c.hw - 2)); i <= Math.min(n - 1, Math.ceil(c.s + c.hw + 2)); i++) if (!fix(i)) t[i] = Math.max(t[i], rh); });
    const h = t.slice(), G2 = .03;
    for (let it = 0; it < 3; it++) { for (let i = 1; i < n; i++) if (!fix(i)) h[i] = Math.max(h[i], h[i - 1] - G2); for (let i = n - 2; i >= 0; i--) if (!fix(i)) h[i] = Math.max(h[i], h[i + 1] - G2); }
    for (let it = 0; it < 4; it++) { const q = h.slice(); for (let i = 2; i < n - 2; i++) if (!fix(i)) h[i] = Math.max(t[i], (q[i - 2] + q[i - 1] + q[i] + q[i + 1] + q[i + 2]) / 5); }
    const b0 = o.bridge ? o.bridge[0] : -1e9, b1 = o.bridge ? o.bridge[1] : -1e9, inX = i => (o.cross || []).some(c => !c.pl && Math.abs(i - c.s) < c.hw + 1);
    const el = P.map((q, i) => fix(i) ? (q[4] === 2 ? 1 : 0) : !q[3] && ((i >= b0 - 3 && i <= b1 + 3 && h[i] - g[i] > 1.5) || h[i] - g[i] > 3.4 || inX(i)) ? 1 : 0);   // i piloni sul ponte, sopra le strade e dove il rilevato sarebbe una montagna (oltre 3,4 m: viadotto); altrove la massicciata
    for (let it = 0; it < 2; it++) for (let i = 1; i < n - 1; i++) if (!fix(i) && !el[i] && el[i - 1] && el[i + 1]) el[i] = 1;   // niente buchi di un metro fra due tratti su piloni
    // [campagna] dove la linea entra in città (prima di o.xMerge): niente piloni e rilevato a spezzoni di 10-20 m; due viadotti a meno di
    // 40 m diventano uno solo, un viadotto più corto di 24 m torna rilevato (il ponte vero lo ha deciso il mondo)
    if (o.xMerge) { let iX = n; for (let i = 0; i < n; i++) if (P[i][0] >= o.xMerge) { iX = i; break; }
      const runs = v => { const R = []; let a = -1; for (let i = 0; i <= iX; i++) { const on = i < iX && !fix(i) && el[i] === v; if (on && a < 0) a = i; if (!on && a >= 0) { R.push([a, i - 1]); a = -1; } } return R; };
      runs(0).forEach(([a, b]) => { if (a > 0 && el[a - 1] && b + 1 < n && el[b + 1] && b - a + 1 < 40) for (let i = a; i <= b; i++) el[i] = 1; });
      runs(1).forEach(([a, b]) => { if (b - a + 1 < 24 && !(b + 1 < n && el[b + 1] && b + 1 >= iX)) for (let i = a; i <= b; i++) el[i] = 0; }); }
    P.forEach((q, i) => { q[2] = h[i]; });
    return { el, g };
  }
  function applyLayout() { layout().block.forEach(([tx, ty]) => { setT(tx, ty, T.BLD); LBLOCK.add(ty * GW + tx); }); }
  function baseTile(tx, ty) { const i = ty * GW + tx; return LBLOCK.has(i) ? MAP0.grid[i] : tileAt(tx, ty); }

  // ---------------- BARILI E BOMBOLE ----------------
  // Fusti di carburante e bombole del gas dove ha senso trovarli (distributore, cantiere, porto, discarica, poligono, cava).
  // Si colpiscono coi proiettili, col fuoco e con l'auto: prendono fuoco, poi saltano. Ogni scoppio è un evento che la città ricorda.
  const HZ = { barile: { hp: 22, r: 4.2, dmg: 95, fuse: 1.6 }, gas: { hp: 30, r: 5.2, dmg: 120, fuse: 1.1 }, bombola: { hp: 16, r: 3.4, dmg: 70, fuse: .9 } };
  const HZ_SPOTS = [['benzina', ['barile', 'barile', 'gas']], ['cantiere', ['barile', 'barile', 'barile', 'gas']], ['magazzino', ['barile', 'gas']], ['calata', ['barile', 'barile']],
    ['discarica', ['barile', 'barile', 'gas']], ['poligono', ['barile', 'barile', 'gas', 'gas']], ['cava', ['barile', 'gas']], ['officina', ['bombola', 'barile']], ['osteria', ['bombola']], ['masseria', ['bombola']]];
  function placeHazards(st) {
    st.hazards = [];
    HZ_SPOTS.forEach(([place, kinds], pi) => {
      const pl = PLACES[place]; if (!pl) return;
      // un gruppo ordinato contro un muro o in un angolo libero: prima casella buona vicino al luogo, poi in fila a passo di 1 m
      let anchor = null;
      for (let r = 3; r <= 10 && !anchor; r += 1) for (let a = 0; a < 12 && !anchor; a++) {
        const x = pl.x + Math.cos(a / 12 * 6.283 + pi) * r, y = pl.y + Math.sin(a / 12 * 6.283 + pi) * r;
        const tx = Math.floor(x / TS), ty = Math.floor(y / TS), v = tileAt(tx, ty);
        if (!walkT(tx, ty) || v === T.VIA || v === T.STAIRS || v === T.PIER) continue;
        let ok = true; for (let k = 0; k < kinds.length; k++) { const q = tileAt(Math.floor((x + k) / TS), ty); if (!walkT(Math.floor((x + k) / TS), ty) || q === T.VIA) ok = false; }
        if (ok) anchor = [tx * TS + .6, ty * TS + 1];
      }
      if (!anchor) return;
      kinds.forEach((kind, k) => st.hazards.push({ id: 'hz' + st.hazards.length, kind, place, x: anchor[0] + k * (kind === 'gas' ? 1.25 : 1), y: anchor[1] + (k % 2 ? .25 : -.1), hp: HZ[kind].hp, fuse: 0, gone: false, by: null }));
    });
  }
  function hazardAt(st, x, y, r) { for (const h of st.hazards) if (!h.gone && Math.abs(h.x - x) < r && Math.abs(h.y - y) < r && dist(h.x, h.y, x, y) < r) return h; return null; }
  function hurtHazard(st, h, dmg, by) {
    if (h.gone) return; h.hp -= dmg; if (by) h.by = by;
    if (h.hp <= 0 && !h.fuse) { h.fuse = HZ[h.kind].fuse; st.sfx.push({ k: 'ignite', x: h.x, y: h.y }); }
  }
  function hazardBoom(st, h) {
    const H = HZ[h.kind]; h.gone = true; h.fuse = 0;
    st.fx.push({ k: 'explosion', x: h.x, y: h.y, small: h.kind === 'bombola' }); st.sfx.push({ k: 'explosion', x: h.x, y: h.y });
    blastMap(st, h.x, h.y, H.r * .7);
    st.shake = Math.max(st.shake, dist(h.x, h.y, st.player.x, st.player.y) < 20 ? .55 : .2);
    st.fires.push({ x: h.x, y: h.y, r: h.kind === 'bombola' ? 1.2 : 2, until: st.clock + 7, owner: h.by });
    const byPlayer = h.by === 'player';
    st.npcs.forEach(n => { if (n.dead || n.inside) return; const d = dist(n.x, n.y, h.x, h.y); if (d < H.r) { const a = Math.atan2(n.y - h.y, n.x - h.x); n.stun = 1.2; damage(st, n, H.dmg * (1 - d / H.r), byPlayer ? 'player' : 'env', a, 'lupara'); } });
    const p = st.player; if (!p.vehicle && dist(p.x, p.y, h.x, h.y) < H.r) damagePlayer(st, H.dmg * .6 * (1 - dist(p.x, p.y, h.x, h.y) / H.r), 0, 'esplosione');
    st.vehicles.forEach(v => { if (!v.hidden && !v.wreck && dist(v.x, v.y, h.x, h.y) < H.r + 1) damageVehicle(st, v, H.dmg * .7, h.by); });
    // la catena: i fusti vicini prendono fuoco
    st.hazards.forEach(o => { if (o !== h && !o.gone && dist(o.x, o.y, h.x, h.y) < H.r * .8) hurtHazard(st, o, 99, h.by); });
    panicAround(st, h.x, h.y, 36, 9);
    if (byPlayer) { const ev = emit(st, 'esplosione', { x: h.x, y: h.y }); addLog(st, `${clockStr(st.t)} · Hai fatto saltare ${h.kind === 'barile' ? 'un fusto di benzina' : 'una bombola del gas'} a ${ev.place}.`, 'bad', ev.id); }
  }
  function updateHazards(st, dt) {
    for (const h of st.hazards) {
      if (h.gone) continue;
      if (h.fuse > 0) { h.fuse -= dt; if (h.fuse <= 0) { h.fuse = 0; hazardBoom(st, h); } continue; }
      for (const f of st.fires) if (dist(f.x, f.y, h.x, h.y) < f.r + .4) hurtHazard(st, h, 40 * dt, f.owner);
      for (const v of st.vehicles) if (!v.hidden && Math.abs(v.speed || 0) > 7 && insideVehicle(v, h.x, h.y, .35)) hurtHazard(st, h, 99, v.rider === 'player' ? 'player' : null);
    }
  }
  // ---------------- PROIETTILI E FUOCO ----------------
  function updateProjectiles(st, dt) {
    st.proj = st.proj.filter(pr => {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt; pr.vz -= pr.g * dt;
      if (solidM(pr.x, pr.y) && pr.z < 8) { pr.z = 0; }
      if (pr.kind === 'sasso' && pr.z > 0 && pr.z < 2.2) {   // [trame] un sasso prende chi incontra per strada
        const who = st.npcs.find(k => !k.dead && !k.inside && k.id !== pr.owner && Math.hypot(k.x - pr.x, k.y - pr.y) < .55) || (Math.hypot(st.player.x - pr.x, st.player.y - pr.y) < .55 && pr.owner !== 'player' ? st.player : null);
        if (who) { pr.z = 0; pr.hit = who; }
      }
      if (pr.z > 0) return true;
      if (pr.kind === 'sasso') { stoneLand(st, pr); return false; }
      st.fires.push({ x: pr.x, y: pr.y, r: 2.4, until: st.clock + 6, owner: pr.owner });
      st.fx.push({ k: 'molotov', x: pr.x, y: pr.y }); st.sfx.push({ k: 'glass', x: pr.x, y: pr.y });
      if (pr.owner === 'player') { const ev = emit(st, 'molotov', { x: pr.x, y: pr.y }); addLog(st, `${clockStr(st.t)} · Hai lanciato una molotov a ${ev.place}.`, 'bad', ev.id); }
      panicAround(st, pr.x, pr.y, 20, 7);
      return false;
    });
    st.fires = st.fires.filter(f => {
      if (st.clock > f.until) return false;
      if (f.calmo) return true;   // [vita2] il bidone acceso fra le baracche: ci si scalda, non brucia nessuno (le fiamme stanno nel bidone)
      st.npcs.forEach(n => { if (!n.dead && !n.inside && dist(n.x, n.y, f.x, f.y) < f.r) { n.burn = 2; n.burnBy = f.owner || 'env'; } });   // [eventi] chi brucia sa chi ha acceso il fuoco
      const p = st.player; if (!p.vehicle && dist(p.x, p.y, f.x, f.y) < f.r && st.clock - (p.fireT || -99) > .5) { p.fireT = st.clock; damagePlayer(st, 9, 0, 'fuoco'); }
      st.vehicles.forEach(v => { if (!v.wreck && !v.hidden && dist(v.x, v.y, f.x, f.y) < f.r + VK[v.kind].r) damageVehicle(st, v, 30 * dt, f.owner); });
      return true;
    });
    st.npcs.forEach(n => {
      if (n.burn > 0 && !n.dead) {
        n.burn -= dt; if (st.clock - (n.burnT || -99) > .5) { n.burnT = st.clock; damage(st, n, 10, n.burnBy || 'env', n.face + Math.PI, 'pugni'); }   // [eventi] la colpa è di chi ha acceso il fuoco (prima sempre del giocatore: una bombola urtata da un'auto del traffico vicino all'osteria metteva mezzo quartiere e i Marsigliesi contro di te)
        if (!n.faction && !n.cop) { n.panic = 3; n.fleeFrom = { x: n.x - Math.cos(n.face), y: n.y - Math.sin(n.face) }; }
      }
    });
  }

  // ---------------- CICLO ----------------
  // [fluido] la bolla: centro un po' avanti nella direzione di marcia, raggio che cresce con la velocità
  function bubble(st) {
    const p = st.player, v = p.vehicle ? st.vehicles.find(k => k.id === p.vehicle) : null;
    const vx = v ? (v.vx || 0) : Math.cos(p.face || 0) * (p.speed || 0), vy = v ? (v.vy || 0) : Math.sin(p.face || 0) * (p.speed || 0), sp = Math.hypot(vx, vy);
    return (st.bubble = { x: p.x + vx * 1.5, y: p.y + vy * 1.5, r: Math.max(60 + sp * 2.5, (st.viewR || 0) + sp * 1.5) });   // st.viewR (main.js): quanto si vede attorno al giocatore, così la bolla copre sempre tutto lo schermo anche a zoom largo
  }
  const inBubble = (B, x, y) => Math.abs(x - B.x) < B.r && Math.abs(y - B.y) < B.r;
  // chi sta combattendo, inseguendo, scappando o soffrendo resta sempre a dettaglio pieno, anche lontano
  const BUSY = { combatte: 1, insegue: 1, affronta: 1, fugge: 1, arresta: 1, rientra: 1 };
  const calmNpc = n => !BUSY[n.action.name] && !n.aggro && !(n.burn > 0) && !(n.stun > 0) && !n.alarm && !(n.panic > 0) && !n.kbx && !n.kby;
  const SEPC = new Map(), SEPP = [];
  // [fluido] L'ANELLO DEL TELEFONO (v7/FLUIDO.md): la bolla del dettaglio resta quella (chi lotta, scappa, insegue o soffre sempre a ogni
  // passo), ma chi fa la sua giornata a più di 30 m (in |dx|+|dy|) dal giocatore si muove a giri alterni, oltre 48 m uno su tre: 15 o 10
  // volte al secondo a 30 fps, un passo di 5-9 cm, meno di un pixel CSS a quella distanza sullo schermo del telefono (la grafica anima già
  // così le persone lontane). Solo col profilo leggero (window.PV_TELEFONO); ?noanello lo spegne, window.__anello = false dal vivo
  const ANELLO = { no: typeof location !== 'undefined' && /[?&]noanello\b/.test(location.search), on: false, giro: 0, k: 0, d2: 30, d3: 48 };
  if (typeof window !== 'undefined') window.__ANELLO = ANELLO;
  function step(st, dtReal, inp) {
    if (st.over) return;
    if (st.hitstop > 0) { st.hitstop -= dtReal; return; }
    let dt = dtReal;
    if (st.slowmo > 0) { st.slowmo -= dtReal; dt = dtReal * .35; }
    ST_ = st; for (const n of st.npcs) if (!DOVE_N.has(n)) doveInstalla(n);   // [vita1] C2: anche chi nasce fuori da makeNpc (o da un salvataggio)
    st.clock += dt; if (!(inp && inp.freeze)) st.t += dt * MIN_PER_SEC * (st.timeK || 1);   // [azioni] timeK: il tempo di scena rallenta l'orologio
    if (st.shake > 0) st.shake = Math.max(0, st.shake - dtReal * 1.6);
    movePlayer(st, dt, inp || { x: 0, y: 0 });
    if (GUIDA2) { scansano(st); sgombera(st, dt); }   // [guida2] i pedoni si scansano; i relitti del traffico lontani spariscono
    st.timers = st.timers.filter(tm => {
      if (tm.kind === 'glance' && st.clock >= tm.atClock) {
        const n = byId(st, tm.npc), ev = st.events.find(e => e.id === tm.ev);
        if (n && ev && seesPlayer(st, n) && dist(st.player.x, st.player.y, ev.x, ev.y) < 7) addMemory(st, n, { eventId: ev.id, type: ev.type, target: ev.target, owner: ev.owner, shop: ev.shop, place: ev.place, t: ev.t, actor: 'player', conf: .7, source: 'visto' });
        return false;
      }
      if (tm.kind === 'discover' && st.t >= tm.at) {
        const n = byId(st, tm.npc), ev = st.events.find(e => e.id === tm.ev);
        if (n && !n.dead && ev && !n.mem.find(m => m.eventId === ev.id)) { addMemory(st, n, { eventId: ev.id, type: 'scippo', target: n.id, place: ev.place, t: ev.t, actor: 'ignoto', conf: .9, source: 'scoperto' }); if (!n.inside) say(st, n, 'Il portafoglio! Chi è stato?'); addLog(st, `${clockStr(st.t)} · ${n.name} si accorge dello scippo. Non sa chi è stato.`, 'info', ev.id); }
        return false;
      }
      if (tm.kind === 'discoverVehicle' && st.t >= tm.at) {
        const n = byId(st, tm.npc), ev = st.events.find(e => e.id === tm.ev);
        if (n && !n.dead && ev && !n.mem.find(m => m.eventId === ev.id)) { addMemory(st, n, { eventId: ev.id, type: ev.type, owner: n.id, place: ev.place, t: ev.t, actor: 'ignoto', conf: .95, source: 'scoperto' }); addLog(st, `${clockStr(st.t)} · ${n.name} non trova più ${tm.kindV === 'vespa' ? 'la sua Vespa' : 'la sua macchina'}.`, 'info', ev.id); }
        return false;
      }
      return true;
    });
    // [fluido] la bolla del dettaglio: attorno al giocatore (spostata in avanti e più larga quando va forte) tutto si calcola
    // a ogni fotogramma; fuori, chi fa la sua giornata pensa e cammina a passi radi (4 volte al secondo, col tempo accumulato):
    // arriva negli stessi posti alle stesse ore, solo senza le finezze che tanto nessuno vede
    const B = bubble(st), px0 = st.player.x, py0 = st.player.y;
    ANELLO.on = !ANELLO.no && (globalThis.__anello === true || (!!globalThis.PV_TELEFONO && globalThis.__anello !== false)); ANELLO.giro++;   // __anello = true: anche fuori dal telefono (le sonde)
    if (PFL.on) pfMezzi(st);   // [fluido] le posizioni dei mezzi in fila, per il giro delle persone
    for (const n of st.npcs) {
      if (n.dead) continue;
      let ndt = dt;
      if (!inBubble(B, n.x, n.y) && calmNpc(n)) { n.__far = (n.__far || 0) + dt; if (n.__far < .25) continue; ndt = n.__far; }
      else if (ANELLO.on && calmNpc(n)) {   // [fluido] il telefono: dentro la bolla, chi è lontano dal giocatore fa il passo a giri alterni (oltre 30 m) o uno su tre (oltre 48 m), col tempo accumulato
        const dd = Math.abs(n.x - px0) + Math.abs(n.y - py0), every = dd > ANELLO.d3 ? 3 : dd > ANELLO.d2 ? 2 : 1;
        if (every > 1) { n.__far = (n.__far || 0) + dt; if ((ANELLO.giro + (n.__ring || (n.__ring = 1 + (ANELLO.k++ % 6)))) % every) continue; ndt = n.__far; } }
      n.__far = 0;
      n.thinkAt -= ndt;
      if (n.thinkAt <= 0) { n.thinkAt = n.action.name === 'combatte' ? .25 : .35; think(st, n); }
      moveNpc(st, n, ndt);
      if (!n.inside && !seated(n)) pushOutFast(st, n, .35);   // [seduti] l'auto che sfiora la panchina non sposta chi ci è seduto
    }
    PFL.vOn = false;
    separate(st);   // [passo]
    if (PFL.on) pfPersone(st);   // [fluido] le posizioni delle persone in fila, per il giro dei mezzi (investimenti, chi blocca la corsia)
    for (const v of st.vehicles) {
      if (v.hidden) continue;
      if (v.burning > 0) { v.burning -= dt; if (GUIDA2 && v.rider === 'player' && v.burning < .7 && st.player.vehicle === v.id) ejectBurning(st, v); if (v.burning <= 0) explode(st, v); }
      if (!v.traffic && !v.rider && !v.burning && !inBubble(B, v.x, v.y) && Math.abs(v.vx || 0) + Math.abs(v.vy || 0) + Math.abs(v.w || 0) < .05) continue;   // fermo e lontano: niente da calcolare
      if (v.wreck) { freeRoll(st, v, dt, true); continue; }
      if (v.gd && !v.traffic && !v.guida && !v.gd.preso) v.gd = null;   // [vita2] uscito dal traffico (le volanti di ordine.js): lo stato della guida non vale più
      if (v.gd && v.gd.preso && v.rider === 'player') Guida.lascia(v);
      if (v.gd && v.gd.preso && !v.traffic) { if (v.looseUntil > st.clock) freeRoll(st, v, dt, false); else Guida.passoPreso(st, v, dt); continue; }   // [vita2] preso da Guida.prendi (abitanti col loro mezzo, chi guida da fuori)
      if (v.driveTo && v.rider === 'npc' && !v.traffic) continue;   // [ordine] lo guida ordine.js (volanti, Campagnola, camion della nave)
      if (v.guida && v.rider === 'npc' && !v.traffic) continue;   // [vievive] lo guida vievive.js (l'autobus della linea, i motorini delle vie minori)
      if (v.dpath && !v.traffic && typeof v.rider === 'string' && v.rider.startsWith('npc:')) continue;   // [eventi] lo guida azioni.js (driveStep: lo porta lui lungo la strada, a 35-40 km/h); prima rotolava anche da solo con quella velocità e falciava i pedoni ('env', senza colpa di nessuno). Chi gli è davanti lo scansa (pushOutOfVehicles)
      if (v.traffic) updateTraffic(st, v, dt);
      else if (v.police && v.rider === 'npc') updatePoliceCar(st, v, dt);
      else if (v.rider !== 'player') { freeRoll(st, v, dt, !v.rider); if (Math.hypot(v.vx, v.vy) > 5.5) runOver(st, v, v.lastHitBy === 'player' ? 'player' : 'loose'); }
    }
    PFL.nOn = false;
    // urti tra veicoli
    if (PFL.on) pfMezzi(st);   // [fluido] le posizioni in fila: la prova grossolana delle coppie (con 2 m di margine) sugli array, la vera sui mezzi
    const VX = PFL.vX, VY = PFL.vY, pfv = PFL.on && PFL.vN === st.vehicles.length;
    for (let i = 0; i < st.vehicles.length; i++) for (let j = i + 1; j < st.vehicles.length; j++) {
      if (pfv) { const ex = VX[i] - VX[j], ey = VY[i] - VY[j]; if (ex > 14 || ex < -14 || ey > 14 || ey < -14) continue; }
      const a = st.vehicles[i], b = st.vehicles[j]; if (a.hidden || b.hidden || Math.abs(a.x - b.x) > 12 || Math.abs(a.y - b.y) > 12) continue;   // [fluido] lontani non si toccano
      collideVehicles(st, a, b);
    }
    PFL.vOn = false;
    if (st.player.vehicle && st.player.x !== undefined) { const v = st.vehicles.find(k => k.id === st.player.vehicle); if (v) { st.player.x = v.x; st.player.y = v.y; } }
    for (const n of st.npcs) { if (n.dove !== 'mezzo' || n.dead) continue; const v = vehOf(st, n.dentro && n.dentro.id); if (!v) { esci(n, null, st); continue; } n.x = v.x; n.y = v.y; n.speedNow = 0; }   // [vita1] C2: chi è a bordo va col mezzo
    updateProjectiles(st, dt);
    updateHazards(st, dt);
    updatePickups(st);
    // [fluido] chi si pesta i piedi si scosta: si confrontano solo i vicini di casella (una griglia), non tutte le coppie dell'isola
    const cell = SEPC; cell.clear(); let pi = 0;   // [fluido] la griglia e le sue caselle si riusano da un passo all'altro (stesso ordine: niente spazzatura)
    for (const n of st.npcs) { if (n.inside || n.dead) continue; const k = Math.floor(n.x / .6) * 4096 + Math.floor(n.y / .6); let C = cell.get(k); if (C) C.push(n); else { C = SEPP[pi] || (SEPP[pi] = []); pi++; C.length = 0; C.push(n); cell.set(k, C); } }
    for (let q = pi; q < SEPP.length && SEPP[q].length; q++) SEPP[q].length = 0;
    for (const [k, C] of cell) {
      const cx = Math.floor(k / 4096), cy = k - cx * 4096;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const D = ox || oy ? cell.get((cx + ox) * 4096 + cy + oy) : C; if (!D) continue;
        for (const a of C) for (const b of D) {
          if (a === b || (D === C ? C.indexOf(b) < C.indexOf(a) : (ox * 3 + oy) < 0)) continue;
          const d = dist(a.x, a.y, b.x, b.y);
          if (d < .55 && d > .001) { const sa = seated(a), sb = seated(b); if (sa && sb) continue; const push = (.55 - d) / 2 * (sa || sb ? 2 : 1), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; if (!sa && walkM(a.x - ux * push, a.y - uy * push)) { a.x -= ux * push; a.y -= uy * push; } if (!sb && walkM(b.x + ux * push, b.y + uy * push)) { b.x += ux * push; b.y += uy * push; } }   // [seduti]
        }
      }
    }
    st.gossipAt = (st.gossipAt || 0) - dt;
    if (st.gossipAt <= 0) { st.gossipAt = .5; gossip(st); }
    st.links = st.links.filter(l => l.until > st.clock);
    st.moments = st.moments.filter(m => m.until > st.clock);
    st.feed = st.feed.filter(f => f.until > st.clock);
    if (st.lastSeen && st.clock - st.lastSeen.clock > 30) { st.lastSeen = null; feed(st, 'La polizia ti ha perso di vista.', 'good'); }
    st.chase = st.npcs.some(n => n.cop && !n.dead && (n.action.name === 'insegue' || n.action.name === 'combatte'));
    updateReinforcements(st);
    updateJob(st);
    if (HOOKS.step) HOOKS.step(st, dt);
    if (st.pendingEnd && st.clock > st.pendingEnd.at) st.over = { win: st.pendingEnd.win, reason: st.pendingEnd.reason };
    if (st.t >= st.deadline && !st.over) st.over = { win: false, reason: 'È l\'alba di giovedì. Lo Squalo è venuto a prendersi quello che gli devi.' };
  }

  function knowers(st, evId) { const out = []; for (const n of st.npcs) { const m = n.mem.find(k => k.eventId === evId); if (m) out.push({ npc: n, mem: m }); } return out; }
  function reputation(st) {
    let known = 0, tr = 0, gr = 0, fe = 0; const liv = st.npcs.filter(n => !n.dead && !n.reinforcement && !n.driver);
    for (const n of liv) { opinions(st, n); if (n.mem.some(m => m.actor === 'player')) known++; tr += n.op.trust; gr += n.op.grudge; fe += n.op.fear; }
    const k = liv.length || 1; return { known, total: liv.length, trust: tr / k, grudge: gr / k, fear: fe / k };
  }
  function attitude(st, n) {
    const o = n.op;
    if (n.dead) return { label: 'Morto', tone: 'dead' };
    if (hostile(st, n)) return { label: n.cop ? 'Ti spara' : 'Ti vuole morto', tone: 'bad' };
    if (n.framedAngry) return { label: 'Vuole vendetta', tone: 'bad' };
    if (o.fear > .5) return { label: 'Terrorizzato', tone: 'bad' };
    if (o.grudge > .45) return { label: 'Ostile', tone: 'bad' };
    if (o.grudge > .2 || o.fear > .25) return { label: 'Diffidente', tone: 'warn' };
    if (o.trust > .45) return { label: 'Amico', tone: 'good' };
    if (o.trust > .15) return { label: 'Ben disposto', tone: 'good' };
    return { label: n.mem.some(m => m.actor === 'player') ? 'Neutrale' : 'Non ti conosce', tone: 'none' };
  }

  return {
    TS, GW, GH, WW, WH, T, OX, MAP, BUILDINGS, propHit, glassFront, npcThrow, PLACES, LABEL, NEG, SEV, JOBS, WEAPONS, VK, PICKUP_LABEL, DEBT, START_T, END_T, PLAYER_NAME,
    PORTA_CAMMINO, tileAt, walkT, walkM, driveM, novAt, NOV, taglia, muroM, barriera, tronchi, quotaScala, quotaSuolo, SUP, FIX_SUOLO2, BLK, LINK, tryMove, seaM, boatM, bIndex, create, step, act, bmx, jumpHold, fire, reload, switchWeapon, context, talk, talkChoice, jobTarget, knowers, reputation, opinions, hostile, pickupVisible,
    attitude, opSpingi, cervello, CATENA, RANGHI, CERVELLI, enterBuilding, exitBuilding, DOOR_OF, DOORS_AT, doorFront, actionKey, SHOP_T, INT, wanted: wantedLevel, wantedLevel, priceFor, clockStr, hour, day, dayName, isNight, nameOf, byId, fresh, weight, visionRange, canSee, nearestNpc, nearestVehicle,
    verbPast, youVerb, rumorText, tono, worstAboutPlayer, hoursLeft, findPath, vehicleName,
    GUIDA2, SCIVOLA, pilota, pathR, isTheft, bmxTrick, BT, sblocca, vehicleFree,   // [guida2]
    C8, MOV7, posto8,   // [controlli8]
    shoot, damage, kill, emit,   // [azioni]
    LANES, laneAt, lanePos, vehicleMotion, runOver, damagePlayer, arrestPlayer: arrest, parkSpot, mezzoQui, ingombroDavanti, MONDO_FIX, seesPlayer,   // [ordine] volanti, posti di blocco, cariche
    railProfile, groundV,   // [campagna] la quota del ferro, la stessa per la logica e per il disegno
    entra, esci, doveInstalla, inMezzo, portaLibera, DOVE, AUTISTA,   // [vita1] C2 · dove sta una persona
    Guida,   // [vita2] C4 · il guidatore unico dei mezzi del computer
    HOOKS, NOISE, MIN_PER_SEC, layout, baseTile, HZ, hazardAt, hurtHazard, setTile: setT, makeVehicle, explode, damageVehicle, blastMap, goTo, stepAlong, say, addLog, feed, emit, addMemory, placeFor, nearestPlace, wanderSpot, makeNpc, walkM, los, panicAround, exitVehicle, giveWeapon, CAST,
  };
})();
if (typeof module !== 'undefined') module.exports = Game;
