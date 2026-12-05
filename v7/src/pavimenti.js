/* Porto Vecchio — [pavimenti] Le superfici a terra della città nuova.
   Prima: il suolo era una tela a 8 px per metro (un texel = 12,5 cm), coi motivi che si ripetevano ogni 16 m; da vicino sfocato e a
   scalini, i giunti dei basoli larghi come un dito. Qui la tela resta per il COLORE (la tinta di fondo, le macchie larghe, i segni
   dipinti: tombini, gesso, olio), ma i suoi motivi si sfumano (piatto) e il disegno delle pietre lo fa lo shader del suolo, al pixel
   vero e a scala mondo:
   1. una MAPPA per blocco (64 m), a mezzo metro: che materiale c'è (della via e del suolo sotto), e per le vie le coordinate lungo e
      attraverso la via (s, v), la direzione e la mezza larghezza. Nel frammento il punto si ricava dal texel più vicino più lo
      spostamento ruotato: le file dei basoli seguono la via anche in curva, senza cuciture;
   2. una seconda mappa a 25 cm, filtrata: quanto il punto è vicino a un muro (sporco, muschio nei giunti), l'umido della riva e
      l'OMBRA DI CONTATTO degli oggetti posati (panchine, banchi, fioriere, casse: la macchia morbida sotto, fusa nel suolo);
   3. i materiali: basoli del borgo, travertino, porfido, asfalto, banchina, terra battuta, sabbia, lastre del marciapiede col cordolo
      di granito. Stessa scala di dettaglio (giunto 1-1,5 cm, smusso 4-6 cm), la stessa tavolozza calda; i giunti e gli smussi piegano
      la normale (la luce radente li fa leggere), da lontano il disegno sfuma nel suo valore medio (niente sfarfallio).
   Nessuna mesh in più: cambia solo il materiale del suolo e dei marciapiedi (stesse draw call). ?nopavimenti: com'era. */
var Pavimenti = (function () {
  'use strict';
  const ON = !/[?&]nopavimenti\b/.test(typeof location !== 'undefined' ? location.search : '');
  const SPIGOLI = /[?&]spigoli\b/.test(typeof location !== 'undefined' ? location.search : '');   // ?spigoli: gli incroci com'erano (l'unione secca), per confrontare
  const STRADE = ON && !/[?&]vecchiastrada\b/.test(typeof location !== 'undefined' ? location.search : '');
  // [strade2] ?strade2: l'asfalto e il selciato meno piatti (in prova). Lo stesso programma, una uniform: il disegno della pietra e
  // dell'asfalto tiene un terzo di contrasto in più, le corsie si leggono (le ruote lucidano, l'olio in mezzo, l'usura a strisce lunghe
  // lungo la via), e il «suolo calmo» stringe meno i valori sulle vie. Nessuna lettura di tessitura in più, due rumori: va sull'Iris Xe e sui telefoni
  const S2 = { value: typeof location !== 'undefined' && /[?&]strade2\b/.test(location.search) ? 1 : 0 };   // [strade] l'asfalto vissuto, le finiture, la vernice; ?vecchiastrada per confrontare
  // i materiali (numero nella mappa); 0 = nessun disegno (prato, roccia, acqua: restano come sono)
  const FAM = { basoli: 1, travertino: 2, porfido: 3, asfalto: 4, banchina: 5, terra: 6, sabbia: 7, spianata: 8, lastre: 9, piazza: 2 };
  let A = null;                               // le funzioni di render.js (init)
  const RID = 4, RMK = 8;                     // texel per casella (2 m): mappa dei materiali a 50 cm, maschere a 25 cm
  const BLK = new Map();                      // blocco 'ci,cj' -> { id, mk, box, res }
  const OMB = new Map();                      // ombre di contatto per blocco: [x, z, rx, rz, forza]
  const MIS = [];                             // la misura dei piedi: [nome, x, z, piede - suolo]
  let dirtyT = null; const DIRTY = new Set();

  function init(api) { A = api; if (api.phone && !/[?&]pavalta\b/.test(typeof location !== 'undefined' ? location.search : '')) QUAL.v = 'leggera'; }   // sul telefono parte leggera
  const attivo = () => ON && !!A && A.cn1();
  const strade = () => STRADE && attivo();

  // ---------------- 1. LA TELA SFUMATA: il motivo dipinto diventa tinta (resta il colore, le macchie larghe) ----------------
  // sfocatura a scatola, tre passate, periodica sul lato della tela (le tele sono motivi che si ripetono)
  const PIA = new Map();
  const ASF = { value: new THREE.Vector3(.17, .165, .16) };   // la tinta comune dell'asfalto (la media della sua tela): tutte le vie la stessa
  function piatto(c, ppm, metri, kind) {
    if (!ON) return c; const k = c; if (PIA.has(k)) return PIA.get(k);
    const W = c.width, H = c.height, x = c.getContext('2d'), id = x.getImageData(0, 0, W, H), d = id.data, r = Math.max(1, Math.round((metri || .5) * ppm));
    const a = new Float32Array(W * H * 3); for (let i = 0; i < W * H; i++) { a[i * 3] = d[i * 4]; a[i * 3 + 1] = d[i * 4 + 1]; a[i * 3 + 2] = d[i * 4 + 2]; }
    const b = new Float32Array(a.length), n = 2 * r + 1;
    const pass = (src, dst, horiz) => { const L = horiz ? W : H, M = horiz ? H : W;
      for (let m = 0; m < M; m++) for (let ch = 0; ch < 3; ch++) { const at = l => ((horiz ? m * W + ((l % W) + W) % W : (((l % H) + H) % H) * W + m) * 3 + ch); let s = 0; for (let l = -r; l <= r; l++) s += src[at(l)];
        for (let l = 0; l < L; l++) { dst[at(l)] = s / n; s += src[at(l + r + 1)] - src[at(l - r)]; } } };
    for (let it = 0; it < 3; it++) { pass(a, b, true); pass(b, a, false); }
    // le macchie larghe della tela (sporco, olio, pozze asciutte) a metà forza: la variazione la danno i rumori lenti dello shader
    const mu = [0, 0, 0]; for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) mu[c] += a[i * 3 + c] / (W * H);
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) a[i * 3 + c] = mu[c] + (a[i * 3 + c] - mu[c]) * .5;
    if (kind === 'asfalto') ASF.value.set(mu[0] / 255, mu[1] / 255, mu[2] / 255);
    const o = document.createElement('canvas'); o.width = W; o.height = H; const ox = o.getContext('2d'), od = ox.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { od.data[i * 4] = a[i * 3]; od.data[i * 4 + 1] = a[i * 3 + 1]; od.data[i * 4 + 2] = a[i * 3 + 2]; od.data[i * 4 + 3] = 255; }
    ox.putImageData(od, 0, 0); PIA.set(k, o); return o;
  }

  // ---------------- 2. LE MAPPE DEL BLOCCO ----------------
  function famSuolo(tx, ty, px, pz) {
    const G = A.G, T = G.T, v = A.gT(tx, ty), z = A.zoneT(tx, ty);
    if (px !== undefined && A.mista && z === A.ZN.CITTA && (v === T.QUAY || v === T.COB || v === T.PIAZZA || v === T.VIA || v === T.WALK || v === T.DIRT) && A.mista(tx, ty)) {   // la banchina col confine smussato (come la tela)
      if (A.banchinaSm(px, pz)) return FAM.banchina; if (v === T.QUAY) { const k = A.suoloW(px, pz); return k ? FAM[k] || FAM.asfalto : FAM.asfalto; } }
    if (z === A.ZN.CITTA && v === T.COB && vicinoSabbia(tx, ty)) return FAM.lastre;   // il terrapieno davanti alle case sulla spiaggia (costa): il lungomare di lastre
    if (z === A.ZN.CITTA && (v === T.COB || v === T.PIAZZA || v === T.FOUNT || v === T.DIRT || v === T.VIA || v === T.WALK)) { const k = (px !== undefined && A.suoloW && A.suoloK(tx, ty) ? A.suoloW(px, pz) : null) || A.suoloK(tx, ty); if (k) return FAM[k] || 0; }   // il punto, col confine organico come sulla tela
    if (v === T.QUAY) return FAM.banchina; if (v === T.SAND) return FAM.sabbia; if (v === T.PIAZZA || v === T.FOUNT) return z === A.ZN.CITTA ? FAM.piazza : piazzolaPiccola(tx, ty) ? FAM.terra : FAM.basoli;   /* [verifica] fuori città: i frammenti di piazza (1-12 caselle, avanzi sparsi attorno ai casali) sono il cortile di terra battuta, come la terra accanto; l'aia vera è di basoli */   /* [verifica] fuori città l'aia è di pietra a spacco, non di travertino */   // [suolo2] sotto la vasca il lastricato
    if (v === T.DIRT || v === T.GRAVEL) return FAM.terra; if (v === T.VIA || v === T.COB) return FAM.asfalto;
    return 0;
  }
  // [verifica] la grandezza del pezzo di piazza fuori città a cui appartiene la casella (in memoria per pezzo)
  const PZP = new Map();
  function piazzolaPiccola(tx, ty) { const G = A.G, T = G.T, k0 = tx * 8192 + ty; if (PZP.has(k0)) return PZP.get(k0);
    const st = [[tx, ty]], vis = [k0], seen = new Set([k0]); while (st.length && vis.length <= 12) { const [x, y] = st.pop();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = X * 8192 + Y; if (seen.has(k)) continue; seen.add(k); const v = A.gT(X, Y); if ((v === T.PIAZZA || v === T.FOUNT) && A.zoneT(X, Y) !== A.ZN.CITTA) { st.push([X, Y]); vis.push(k); } } }
    const r = vis.length <= 12; vis.forEach(k => PZP.set(k, r)); return r; }
  // una casella di città entro tre caselle dalla sabbia (in memoria per casella)
  const VS = new Map();
  function vicinoSabbia(tx, ty) { const k = tx * 8192 + ty; if (VS.has(k)) return VS.get(k); const T = A.G.T; let r = false; for (let b = -3; b <= 3 && !r; b++) for (let a = -3; a <= 3; a++) if (A.gT(tx + a, ty + b) === T.SAND) { r = true; break; } VS.set(k, r); return r; }
  // [pavimenti] le vie che si interrompono: due capi di via di città vicini (entro 30 m), quasi allineati, con fra loro solo suolo
  // fatto (selciato, banchina, strada: niente case né acqua), si cuciono con un tratto finto, solo per il disegno del suolo
  let VIE = null; const CUCITE = [];
  function vieTutte(B) {   // B: { roads, gT, TS, T, geo1 } quando la chiede render.js prima di init (i marciapiedi)
    if (VIE) return VIE; B = B || { roads: A.M.roads, gT: A.gT, TS: A.TS, T: A.G.T, geo1: A.geo1 };
    const R = (B.roads || []).filter(rd => rd.pts && rd.pts.length > 1), T = B.T, TS = B.TS, out = R.slice(), gT = B.gT;
    const capi = []; R.forEach(rd => { if (rd.kind === 'vicolo' || rd.kind === 'sterrato') return; const P = rd.pts, n = P.length;
      [[0, 1], [n - 1, n - 2]].forEach(([a, b]) => { const dx = P[a][0] - P[b][0], dz = P[a][1] - P[b][1], L = Math.hypot(dx, dz) || 1; capi.push({ rd, x: P[a][0], z: P[a][1], ux: dx / L, uz: dz / L, fine: a > 0 }); }); });
    const toccata = c => R.some(o => o !== c.rd && o.pts.some(q => Math.hypot(q[0] - c.x, q[1] - c.z) < o.w / 2 + 1));   // il capo entra già in un'altra via
    const usati = new Set();
    capi.forEach(a => { if (usati.has(a) || toccata(a)) return; let best = null, bd = 30;
      capi.forEach(b => { if (b === a || b.rd === a.rd || usati.has(b)) return;   /* l'altro capo può stare in un incrocio */ const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 2 || d >= bd) return;
        if ((dx * a.ux + dz * a.uz) / d < .85 || (-dx * b.ux - dz * b.uz) / d < .85) return;   // l'uno davanti all'altro
        for (let t = .5; t < d; t += .5) { const v = gT(Math.floor((a.x + dx * t / d) / TS), Math.floor((a.z + dz * t / d) / TS)); if (v === T.BLD || v === T.WATER) return; }
        best = b; bd = d; });
      if (!best) return; usati.add(a); usati.add(best);
      const g0 = B.geo1(a.rd), s0 = a.fine ? g0.s[g0.n - 1] : -bd, w = Math.min(a.rd.w, best.rd.w), pts = a.fine ? [[a.x, a.z], [best.x, best.z]] : [[best.x, best.z], [a.x, a.z]];
      const cu = { id: 'cucita_' + a.rd.id + '_' + best.rd.id, kind: a.rd.kind, era: a.rd.era, w, pts, __g: { s: [s0, s0 + bd], n: 2 } }; out.push(cu); CUCITE.push([cu.id, Math.round(bd), pts.map(q => q.map(Math.round))]); });
    return (VIE = out);
  }
  let FIN = null; const finit = () => FIN || (FIN = A.finiture());   // la lista delle finiture (render.js segniList1), una volta sola
  const famVia = rd => rd.kind === 'vicolo' ? FAM.basoli : rd.kind === 'sterrato' ? FAM.terra : rd.era === 'E3' ? FAM.porfido : rd.era === 'E4' ? FAM.travertino : FAM.asfalto;
  // [fluido] a pezzi: mappeG cede il passo quando cede() lo dice (render.js buildChunkGen, oltre 4 ms); mappe fa tutto subito. Stessi conti, stesso ordine
  // [calcolo] le vie e le finiture impacchettate per il lavoratore, una volta (vieTutte e finit non cambiano)
  // [suolo] la gerarchia dei suoli (suolo.js): la via si ferma dove sotto c'è un suolo più alto (la piazza pedonale, le opere).
  // Il lavoratore non vede il mondo: per ogni via i tagli lungo s e il suo rango (vieKey), per ogni blocco i ranghi delle caselle (mappeG)
  const suoloDi = () => typeof Suolo !== 'undefined' && !Suolo.off && A.M && A.M.world ? Suolo.di(A.M.world) : null;
  const PKV = { v: null, k: null, f: null, kf: null, n: 0, su: null };
  function vieKey() {
    const VT = vieTutte(), SU = suoloDi(); if (PKV.v === VT && PKV.su === SU) return PKV.k;
    const PR = { 4: 5, 2: 4, 3: 3, 1: 2, 6: 1 }, P = [];
    // per via: np, hw, ext, f, pr, lat (rango della via + 1 se si ferma anche di lato, se no 0), nt (quanti tagli), poi np × (x, z), np − 1 s, nt × (s0, s1)
    for (let ri = 0; ri < VT.length; ri++) { const rd = VT[ri], Pt = rd.pts; if (!Pt || Pt.length < 2) { P.push(0, 0, 0, 0, 0, 0, 0); continue; }
      const hw = rd.w / 2, ext = hw + 2.8, g = rd.__g || A.geo1(rd), f = famVia(rd), pr = PR[f] || 1, rv = SU ? SU.rangoVia(rd) : 0, TG = SU ? SU.tagli(rd) : [];
      P.push(Pt.length, hw, ext, f, pr, SU && rv < SU.R.carreggiata ? rv + 1 : 0, TG.length);
      for (let k = 0; k < Pt.length; k++) P.push(Pt[k][0], Pt[k][1]); for (let k = 0; k < Pt.length - 1; k++) P.push(g.s[k]); TG.forEach(c => P.push(c[0], c[1])); }
    PKV.v = VT; PKV.su = SU; PKV.k = 'vie' + (++PKV.n); Calcolo.metti(PKV.k, new Float64Array(P)); return PKV.k;
  }
  // [suolo] i ranghi delle caselle del blocco, con un bordo di una casella (Suolo.rango al centro della casella)
  function suoloBlocco(SU, tx0, ty0, n, m) {
    if (!SU) return null; const w = n + 2, h = m + 2, M = new Uint8Array(w * h), TS = A.TS;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) M[b * w + a] = SU.rango((tx0 - 1 + a + .5) * TS, (ty0 - 1 + b + .5) * TS);
    return M;
  }
  function finKey() {
    const FL = finit(); if (PKV.f === FL) return PKV.kf;
    const P = new Float64Array(FL.length * 7); FL.forEach((e, i) => { for (let c = 0; c < 7; c++) P[i * 7 + c] = e[c] === undefined ? NaN : e[c]; });
    PKV.f = FL; PKV.kf = 'fin' + (++PKV.n); Calcolo.metti(PKV.kf, P); return PKV.kf;
  }
  function mappe(tx0, ty0, n, m) { return Calcolo.tutto(() => { const it = mappeG(tx0, ty0, n, m, null); let r; do r = it.next(); while (!r.done); return r.value; }); }   // [calcolo] tutto qui
  function* mappeG(tx0, ty0, n, m, cede) {
    const TS = A.TS, X0 = tx0 * TS, Z0 = ty0 * TS, NI = n * RID, MJ = m * RID, q = TS / RID, G = A.G, T = G.T;
    // [calcolo] le vie e le finiture (solo i loro dati: i conti di prima, nello stesso ordine) nel lavoratore (calcolo_lavoratore.js vie);
    // qui la parte che legge il mondo (famiglia del suolo, sabbia) e le tessiture
    const { I, I2, R1, R2, S2, FI } = yield* Calcolo.G('vie', { X0, Z0, n, m, TS, NI, MJ, q, kv: vieKey(), su: suoloBlocco(suoloDi(), tx0, ty0, n, m), sx0: tx0 - 1, sy0: ty0 - 1, kf: strade() && A.finiture ? finKey() : null, fin: !!(strade() && A.finiture) });
    const sab = (px, pz) => { const tx = Math.floor(px / TS), ty = Math.floor(pz / TS); if (A.zoneT(tx, ty) !== A.ZN.CITTA) return 0; let d = 9;   // fuori città le lingue di sabbia sulle costiere le fa la costa (riva.js)
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (A.gT(tx + a, ty + b) !== T.SAND) continue; const x0 = (tx + a) * TS, z0 = (ty + b) * TS; d = Math.min(d, Math.hypot(Math.max(x0 - px, 0, px - x0 - TS), Math.max(z0 - pz, 0, pz - z0 - TS))); } return d >= 4 ? 0 : Math.round(15 * (1 - d / 4)); };
    for (let j = 0; j < MJ; j++) { if (cede && cede()) yield; for (let i = 0; i < NI; i++) { const kk = j * NI + i, tx = tx0 + Math.floor(i / RID), ty = ty0 + Math.floor(j / RID), two = R2[kk] >= 0 && S2[kk] < .9;
      if (R1[kk] < 0) I[kk * 4 + 3] = 0; if (!two) I2.fill(0, kk * 4, kk * 4 + 4);
      I[kk * 4 + 3] += 16 * famSuolo(tx, ty, X0 + (i + .5) * q, Z0 + (j + .5) * q) + (two ? 32768 : 0) + 65536 * sab(X0 + (i + .5) * q, Z0 + (j + .5) * q); } }
    const tex = A4 => { const t = new THREE.DataTexture(A4, NI, MJ, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return libera(t); };
    const id = tex(I), id2 = tex(I2);
    const fi = tex(FI);
    // le maschere: R muro vicino, G umido della riva, B ombra di contatto, A il raccordo al piede del muro
    const NI2 = n * RMK, MJ2 = m * RMK, q2 = TS / RMK, K = new Uint8Array(NI2 * MJ2 * 4), BLD = (tx, ty) => tx >= 0 && ty >= 0 && tx < G.GW && ty < G.GH && A.gT(tx, ty) === T.BLD;
    const NB = n + 4, near = new Uint8Array(NB * (m + 4)); for (let ty = -2; ty <= m + 1; ty++) for (let tx = -2; tx <= n + 1; tx++) near[(ty + 2) * NB + tx + 2] = BLD(tx0 + tx, ty0 + ty) ? 1 : 0;
    const wetT = new Float32Array(n * 2 * m * 2);   // l'umido a 1 m: la distanza dalla riva costa
    for (let j = 0; j < m * 2; j++) for (let i = 0; i < n * 2; i++) { const tx = tx0 + (i >> 1), ty = ty0 + (j >> 1), v = A.gT(tx, ty); wetT[j * n * 2 + i] = v === T.SAND || v === T.QUAY || v === T.PIER || v === T.ROCK ? A.coastIn(X0 + i + .5, Z0 + j + .5) : 99; }
    for (let j = 0; j < MJ2; j++) { if (cede && (j & 7) === 7 && cede()) yield; for (let i = 0; i < NI2; i++) { const px = X0 + (i + .5) * q2, pz = Z0 + (j + .5) * q2, lx = Math.floor(i / RMK), ly = Math.floor(j / RMK), o = (j * NI2 + i) * 4;
      let dw = 9; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (!near[(ly + b + 2) * NB + lx + a + 2]) continue; const x0 = (tx0 + lx + a) * TS, z0 = (ty0 + ly + b) * TS, ddx = Math.max(x0 - px, 0, px - x0 - TS), ddz = Math.max(z0 - pz, 0, pz - z0 - TS); dw = Math.min(dw, Math.hypot(ddx, ddz)); }
      const w2 = Math.max(0, 1 - dw / .32); K[o] = Math.round(255 * Math.max(0, 1 - dw / 3.5));   // R: la distanza dal muro (0-3,5 m) K[o + 3] = Math.round(255 * w2 * w2);   // A: il raccordo, la riga scura proprio al piede
      const ci = wetT[(j >> 2) * n * 2 + (i >> 2)], wr = A.gT(tx0 + lx, ty0 + ly) === T.SAND ? 4 : 1.3; K[o + 1] = ci < wr ? Math.round(255 * Math.max(0, Math.min(1, 1 - ci / wr))) : 0; } }   // la sabbia bagnata larga, la banchina solo sul ciglio
    (OMB.get(tx0 / 32 + ',' + ty0 / 32) || []).forEach(([cx, cz, rx, rz, f]) => {   // le ombre di contatto: un ovale sfumato più largo dell'impronta
      const ex = rx * 1.18 + .16, ez = rz * 1.18 + .16, i0 = Math.max(0, Math.floor((cx - ex - X0) / q2)), i1 = Math.min(NI2 - 1, Math.ceil((cx + ex - X0) / q2)), j0 = Math.max(0, Math.floor((cz - ez - Z0) / q2)), j1 = Math.min(MJ2 - 1, Math.ceil((cz + ez - Z0) / q2));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (X0 + (i + .5) * q2 - cx) / ex, dz = (Z0 + (j + .5) * q2 - cz) / ez, r = Math.hypot(dx, dz); if (r >= 1) continue;
        const o = (j * NI2 + i) * 4 + 2, t = 1 - r, v = Math.round(255 * f * t * t * (3 - 2 * t)); if (v > K[o]) K[o] = v; } });
    const mk = new THREE.DataTexture(K, NI2, MJ2, THREE.RGBAFormat, THREE.UnsignedByteType); mk.magFilter = mk.minFilter = THREE.LinearFilter; mk.generateMipmaps = false; mk.needsUpdate = true; libera(mk);
    return { id, id2, fi, mk, box: new THREE.Vector4(X0, Z0, n * TS, m * TS), res: new THREE.Vector2(NI, MJ) };
  }

  // ---------------- 3. LO SHADER ----------------
  const GLSL_FN = `
    uniform sampler2D pvNz;
    float pvH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    vec2 pvH2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
    float pvN(vec2 p){ return texture2D(pvNz, p * (1. / 256.)).r; }   // il rumore di valore da una lettura (256 celle a caso, filtrate, ripetute ogni 256): non quattro hash
    float pvLum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
    float pvG(float x){ return exp(-x * x); }
    // file di pietre: q.x lungo la fila, q.y attraverso; rw la fila, l0-l1 la lunghezza (per fila), i giunti sfalsati a caso.
    // x: distanza dal giunto più vicino, y: la pietra (0-1), zw: verso il giunto più vicino (spazio q)
    float pvJ(float c, float row, float L, float sd){ return c * L + (pvH(vec2(c, row * 1.37 + sd)) - .5) * L * .6; }
    vec4 pvLoc;   // [texture] la pietra dell'ultima pvFile: xy il punto dentro la pietra (dal suo angolo), zw la sua lunghezza e la larghezza della fila
    vec4 pvFile(vec2 q, float rw, float l0, float l1, float sd){
      float row = floor(q.y / rw), fy = q.y - row * rw, L = mix(l0, l1, pvH(vec2(row, sd)));
      float u = q.x + pvH(vec2(row, sd + 7.)) * L * 3., c = floor(u / L), a = pvJ(c, row, L, sd), b = pvJ(c + 1., row, L, sd);
      if (u < a) { b = a; c -= 1.; a = pvJ(c, row, L, sd); } else if (u > b) { a = b; c += 1.; b = pvJ(c + 1., row, L, sd); }
      float ex = min(u - a, b - u), ey = min(fy, rw - fy); pvLoc = vec4(u - a, fy, b - a, rw);
      vec2 dir = ex < ey ? vec2(u - a < b - u ? -1. : 1., 0.) : vec2(0., fy < rw - fy ? -1. : 1.);
      return vec4(min(ex, ey), pvH(vec2(c, row) + sd * 3.1), dir);
    }
    // sassi (porfido, ciottoli, ghiaia): x = distanza dal giunto (circa, in celle), y = il sasso, zw = dal centro del sasso
    vec4 pvSassi(vec2 p, float jit){
      vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.; vec2 c1 = vec2(0.), id = vec2(0.);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = g + .5 + (pvH2(i + g) - .5) * jit, r = o - f; float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; c1 = r; id = i + g; } else if (d < d2) d2 = d; }
      return vec4((sqrt(d2) - sqrt(d1)) * .5, pvH(id), -c1);
    }
    vec2 pvRot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
    // [strade] le crepe a ragnatela (pelle di coccodrillo): i bordi di celle da 22 cm, sottili; a scala mondo (la vernice le legge uguali)
    float pvRagno(vec2 p, float mpp){ vec4 S = pvSassi(p / .22, .9); return 1. - smoothstep(.0035, .0035 + mpp * 1.1, S.x * .22); }
`;
  const GLSL = GLSL_FN + `
    uniform sampler2D pvId; uniform sampler2D pvId2; uniform sampler2D pvFi; uniform float pvStr; uniform float pvDbg; uniform float pvSmo; uniform sampler2D pvMk; uniform vec4 pvBox; uniform vec2 pvRes; uniform float pvHas; uniform float pvForza; uniform float pvForce; uniform vec3 pvAsf; uniform float pvS2; uniform vec3 pvCl; uniform float pvTx; uniform float pvFd;
    /* [verifica] la famiglia del suolo in un punto (il texel più vicino della mappa): per sapere se una pietra intera sta nel suo lastricato */
    float pvFamAt(vec2 pt){ vec2 u = (pt - pvBox.xy) / pvBox.zw, t = (clamp(floor(u * pvRes), vec2(0.), pvRes - 1.) + .5) / pvRes; return mod(floor(texture2D(pvId, t).a / 16.), 16.); }
    varying vec3 vPw;
    #ifdef PV_LITE
    #define PV_K 1
    #else
    #define PV_K 8
    #endif
    // [coerenza] il look nuovo (TONE_MAPPING c'è solo lì): il suolo a unità grandi e ad ampiezza bassa (STILE.md, regola 2). Le pietre
    // si leggono a 6-10 px allo zoom del gioco (≥ 25 cm), i giunti a un terzo di forza, niente grana sotto i 10 cm; il valore medio resta
    #ifdef TONE_MAPPING
    #define PV_CALMO
    #define PV_JT .32   /* [calma] era .22: le pietre si leggono (il committente: «mancano le texture») */
    #define PV_BV .15   /* era .11 */
    #else
    #define PV_JT .34
    #define PV_BV .16
    #endif
    vec2 pvTilt; float pvWet; float pvPol; float pvSab;
    // il disegno: rende il colore, riempie pvTilt (la normale piegata, nel piano xz del mondo), pvWet, pvPol
    vec3 pvCalmo(vec3 c){   // [sguardo] i suoli senza disegno (o da lontano): i chiari scendono verso i medi, il suolo non abbaglia più dei muri
      #ifdef TONE_MAPPING
      float L = pvLum(c); return c * mix(1., .55 / max(L, .05), .35 * smoothstep(.5, .8, L));
      #else
      return c;
      #endif
    }
    // [strade2] l'usura dell'asfalto alla scala dei metri: le ruote lucidano le corsie, l'olio scurisce il mezzo della corsia, strisce lunghe
    // lungo la via e chiazze larghe; non dipende dal dettaglio (lod): si legge anche col profilo leggero e da lontano, dove la grana sparisce
    float pvS2Asf(float s, float v, float hw, vec2 p){ float av = abs(v), ln = abs(av - hw * .5), tr = pvG((ln - .8) / .32), oil = pvG(ln / .38) * step(2.6, hw);
      return .9 * (1. + tr * .09 - oil * .11 + (pvN(vec2(s * .045, v * .55) + 13.) - .5) * .17 + (pvN(vec2(s * .3, v * 2.2) + 5.) - .5) * .06 + (pvN(p * .23 + 9.) - .5) * .1); }
    // [texture] una riga di wpx pixel a dpx pixel dal suo centro (bordo di un pixel): l'inchiostro del suolo a spessore costante sullo schermo
    float txRiga(float dpx, float wpx){ return 1. - smoothstep(wpx * .5 - .5, wpx * .5 + .5, dpx); }
    vec3 pvDett(vec3 base, vec2 p, vec3 blur){
      pvTilt = vec2(0.); pvWet = 0.; pvPol = 0.; pvSab = 0.; float pvKerb = 0.;
      float rsI = 0., rsSb = 0., rsLst = 0.;   // [rifinitura suolo] l'inchiostro delle righe (steso dopo le correzioni di tono), la sabbia disegnata, il lungomare di lastre
      vec2 fw = fwidth(p); float mpp = max(max(fw.x, fw.y), 1e-4);                   // metri per pixel
      #ifdef PV_LITE
      float lod = 1. - smoothstep(.04, .12, mpp), fin = 0., aa = mpp * 1.2;   /* [fluido2] torna com'era: i pavimenti «piatti» erano i blocchi in ritardo ([arrivo]), non questa soglia; aperta costava 30-40 ms di scheda video sulle piazze dell'Iris Xe */   // leggera: niente grana fine. [diorama] la soglia era .04-.12: a mezza risoluzione (il profilo leggero) un pixel è ~10 cm e il lastricato si spegneva proprio alla camera di gioco (i «pavimenti che non si caricano»)
      #else
      float lod = 1. - smoothstep(.07, .2, mpp), fin = 1. - smoothstep(.01, .035, mpp),   // pieno fino allo zoom del gioco (5-6 cm a pixel), sfuma solo dalla città intera in su
            aa = mpp * 1.2;
      #endif   // giunti morbidi: il quadro non ha antialiasing e il post affila
      #ifdef PV_CALMO
      fin *= .4;   // [coerenza] la grana fine (pori, inerti, ciottolini) resta, a meno della metà: c'è ma non frigge
      #endif
      // [texture] IL SUOLO CON GRINTA (squadra/texture/ANALISI.md): quello che si stende DOPO la calma del suolo (che toglie metà del contrasto
      // al disegno): il valore pietra per pietra (txV), l'inchiostro di giunti, crepe, buche e scheggiature (txI, una riga di 1 px), le erbacce
      // dipinte nelle fughe (txG), le macchie larghe nel mondo (umido, sporco, consumo: txMv/txMc). pvTx 0 = il suolo di prima, 1 = questo
      float pxm = 1. / mpp, txI = 0., txV = 1., txJ = 9., txS = 0., txG = 0., txM = .5, txMv = 1., txWet = 0.; vec3 txMc = vec3(1.), txT = vec3(1.);
      #ifdef PV_LITE
      float txK = 1. - smoothstep(.09, .12, mpp);   // si spegne prima del ritorno anticipato (niente taglio netto a .12)
      #else
      float txK = 1. - smoothstep(.15, .2, mpp);
      #endif
      if (pvTx > 0.) {   // la macro nel mondo: chiazze di 5-20 m a due toni col bordo netto ma non duro (umido freddo e scuro, consumo chiaro e caldo)
        txM = pvN(p * .055 + 71.) * .7 + pvN(p * .23 + 13.) * .3; float fm = max(fwidth(txM), 1e-4) * 1.5 + .014;
        float damp = 1. - smoothstep(.34 - fm, .34 + fm, txM), sole = smoothstep(.67 - fm, .67 + fm, txM);
        txMv = 1. - damp * .15 + sole * .07; txMc = mix(vec3(1.), vec3(.96, .985, 1.04), damp) * mix(vec3(1.), vec3(1.03, 1.01, .965), sole); txWet = damp * .3; }
      vec3 c0 = vec3(0.); float pvLt = 1. - smoothstep(0., .45, lod);   /* [verifica] il lontano si calcola anche nella fascia di passaggio e ci si sfuma: prima il dettaglio finiva di colpo (una riga orizzontale a gradini sullo schermo, misurata a quadretti di 2 × 2 px) */
      if (pvLt > 0.) { c0 = base * (.95 + pvN(p * .045) * .08);
        if (pvS2 > .5 && pvHas > .5) {   // [strade2] anche senza dettaglio: il texel più vicino della mappa dice se è asfalto, e l'usura larga si stende
          vec2 u0 = (p - pvBox.xy) / pvBox.zw, t0 = (clamp(floor(u0 * pvRes - .5) + step(.5, fract(u0 * pvRes - .5)), vec2(0.), pvRes - 1.) + .5) / pvRes; vec4 J0 = texture2D(pvId, t0); float r0 = mod(J0.a, 16.);
          if (r0 > 3.5 && r0 < 4.5) { float h0 = mod(floor(J0.a / 256.), 128.) / 8.; vec2 d0 = p - (pvBox.xy + t0 * pvBox.zw), e0 = vec2(cos(J0.b), sin(J0.b)); float v0 = J0.g + (e0.x * d0.y - e0.y * d0.x);
            if (abs(v0) < h0) c0 *= pvS2Asf(J0.r + dot(d0, e0), v0, h0, p); } }
        c0 = pvCalmo(c0); if (pvTx > 0.) c0 *= txMv * txMc;   // [texture] lontano restano le macchie larghe: niente tela sfocata uniforme
        if (lod <= 0.) { if (pvTx > 0.) pvWet = txWet; return c0; } }
      vec2 uv = (p - pvBox.xy) / pvBox.zw; vec4 I = vec4(0.), K = vec4(0.);
      float rf = 0., hw = 0., s = 0., v = 0., best = 1e9, scA = 9., sec = 9., e1 = 9., e2 = 9., gW = 0., gfN = 0., gB = 0.; vec2 du = vec2(1., 0.);   // sec: quanto si è fuori dall'altra via (incroci); gW: il suolo del texel vicino, interpolato
      if (pvHas > .5) { I = texture2D(pvId, uv); K = texture2D(pvMk, uv); gfN = mod(floor(I.a / 16.), 16.); gB = gfN;
        // la via: fra i quattro texel attorno, misurata nel punto (confine liscio, non a gradini). Se il punto sta dentro più vie vince
        // quella che sulla tela è dipinta sopra (l'asfalto sul travertino sul porfido sui basoli dei vicoli, come strade1Era), fuori la più vicina
        #ifdef PV_LITE
        vec2 tb = floor(uv * pvRes - .5) + step(.5, fract(uv * pvRes - .5)), fb = vec2(0.); bool due = false;   // leggera: il texel più vicino, una lettura sola
        #else
        vec2 tb = floor(uv * pvRes - .5), fb = fract(uv * pvRes - .5); bool due = false;
        #endif
        for (int k = 0; k < PV_K; k++) { if (k == 4 && !due) break;   // leggera: solo la prima via di ogni texel
          vec2 tc = (clamp(tb + vec2(float(k - (k / 2) * 2 - (k / 4) * 2), float(k / 2 - (k / 4) * 2)), vec2(0.), pvRes - 1.) + .5) / pvRes;   // [strade3] al bordo del blocco il texel vero (prima il centro di un texel fuori dalla mappa con i dati del primo dentro: le file delle pietre e l'usura saltavano di 25-50 cm sulla linea dei 64 m)
          vec4 J = k < 4 ? texture2D(pvId, tc) : texture2D(pvId2, tc); if (k < 4 && mod(floor(J.a / 32768.), 2.) > .5) due = true;
          if (k < 4) pvSab += floor(J.a / 65536.) / 15. * (k - (k / 2) * 2 == 1 ? fb.x : 1. - fb.x) * (k / 2 == 1 ? fb.y : 1. - fb.y);   /* la sabbia vicina, interpolata */
          if (k < 4) { float g0 = mod(floor(J.a / 16.), 16.), wk = PV_K == 1 ? 1. : (k - (k / 2) * 2 == 1 ? fb.x : 1. - fb.x) * (k / 2 == 1 ? fb.y : 1. - fb.y); if (abs(g0 - gfN) < .5) gW += wk; else gB = g0; }
          float r0 = mod(J.a, 16.); if (r0 < .5) continue;
          float h0 = mod(floor(J.a / 256.), 128.) / 8.; vec2 dd = p - (pvBox.xy + tc * pvBox.zw), u0 = vec2(cos(J.b), sin(J.b)); float v0 = J.g + (u0.x * dd.y - u0.y * dd.x), sc = abs(v0) - h0;
          float pr = r0 > 3.5 && r0 < 4.5 ? 5. : r0 > 1.5 && r0 < 2.5 ? 4. : r0 > 2.5 && r0 < 3.5 ? 3. : r0 < 1.5 ? 2. : 1.; sc = sc < 0. ? sc - pr * 100. : sc;
          if (k >= 4) sec = min(sec, abs(v0) - h0);   // l'altra via: dentro (negativo) o quanto fuori
          if (k < 4) e1 = min(e1, abs(v0) - h0); else e2 = min(e2, abs(v0) - h0);   // [pavimenti] per l'unione morbida delle due vie
          if (r0 > 3.5 && r0 < 4.5) scA = min(scA, abs(v0) - h0);   // [strade] quanto si è fuori dall'asfalto più vicino
          if (sc < best) { best = sc; s = J.r + dot(dd, u0); v = v0; du = u0; rf = r0; hw = h0; } }
        #ifdef PV_LITE
        if (due) { vec2 tc = (clamp(tb, vec2(0.), pvRes - 1.) + .5) / pvRes; vec4 J = texture2D(pvId2, tc); float h0 = mod(floor(J.a / 256.), 128.) / 8.; vec2 dd = p - (pvBox.xy + tc * pvBox.zw), u0 = vec2(cos(J.b), sin(J.b)); float v0 = J.g + (u0.x * dd.y - u0.y * dd.x); if (mod(J.a, 16.) > .5) { e2 = abs(v0) - h0; sec = e2; } }   // leggera: anche la seconda via del texel, per il raccordo
        #endif
      }
      // il suolo sotto: cambia dove la vicinanza interpolata passa la metà (la linea, non il texel) e lì corre una fila di cubetti scuri
      float gf = gW >= .5 || pvHas < .5 ? gfN : gB, av = abs(v), bord = abs(gB - gfN) > .5 && gfN > .5 && gB > .5 ? 1. - smoothstep(.24, .32 + aa * 2., abs(gW - .5)) : 0.;
      float jf = smoothstep(-.3, 1.2, sec);   // agli incroci le corsie, l'olio e la canaletta sfumano invece di tagliarsi
      float eU = pvSmo < .5 ? 9. : e2 < 8. ? min(e1, e2) - pow(max(3.8 - abs(e1 - e2), 0.) / 3.8, 2.) * 3.8 / 4. : e1;   // l'unione morbida: agli incroci l'asfalto gira l'angolo con la curva (come il cordolo)
      bool via = rf > 0. && (av < hw || eU < 0.);
      float fam = pvForce > 0. ? pvForce : via ? rf : gf;
      if (fam < .5) {   /* [verifica] il prato e la terra senza disegno (fuori dalle vie e dai lastricati): prima restava il colore di fondo quasi uniforme,
                           nell'ombra una tinta piatta. Ora la pelle del suolo: macchie larghe (umido, secco), zolle di mezzo metro, chiazze di 20 cm,
                           sul verde un filo di variazione di tinta; tutto fermo nel mondo e sfumato con la distanza */
        vec3 b0 = pvCalmo(base); float gv = smoothstep(.0, .06, base.g - max(base.r, base.b) * .92), m1 = pvN(p * .35 + 3.), m2 = pvN(p * 1.7 + 11.);
        float m3 = pvN(p * 5.3 + 21.);
        float t = .94 + (m1 - .5) * .18 + (m2 - .5) * .14 * lod + (m3 - .5) * .08 * lod;   /* solo variazioni morbide: niente puntini (sgranavano) */
        return b0 * t * mix(vec3(1.), vec3(.96, 1.03, .94) + vec3(.06, -.03, .05) * m1, gv * .8); }
      // coordinate del disegno: lungo e attraverso la via, o il mondo ruotato
      bool lungo = rf > 0. && (av < hw || eU < 0. || (pvForce > 0. && av < hw + 3.));   // le coordinate della via solo sulla carreggiata (e sul marciapiede): fuori il mondo, niente cuciture a 3 m
      vec2 q = lungo ? vec2(s, v + hw) : p, ux = lungo ? du : vec2(1., 0.), uy = vec2(-ux.y, ux.x);   // [strade] fuori dalla via le file seguono gli assi della piazza e delle case (prima: ruotate di 55-100 gradi, di sbieco)
      vec3 col = base; float jt = 0., bv = 0., jw = .012; vec2 tq = vec2(0.); float tone = 1., mean = 1.;
      if (fam < 1.5 || (fam > 1.5 && fam < 2.5) || (fam > 4.5 && fam < 5.5) || fam > 8.5) {   // pietre a file: basoli, travertino, banchina, lastre
        float rw = fam < 1.5 ? .52 : fam < 2.5 ? .62 : fam < 5.5 ? .58 : .5, l0 = fam < 1.5 ? .6 : fam < 2.5 ? .75 : fam < 5.5 ? .85 : .45, l1 = fam < 1.5 ? 1.05 : fam < 2.5 ? 1.25 : fam < 5.5 ? 1.45 : .8;   // [verifica] travertino e banchina alla misura delle pietre vere (conci di porto da 60 × 85–145 cm, lastre da 62 × 75–125): erano 1,2 × 1,6–2,6 m (col calmo fino a 3,1 m), piastrelloni da capannone
        float bev = fam < 1.5 ? .06 : fam < 2.5 ? .03 : fam < 5.5 ? .045 : .025, wob = fam < 1.5 ? .05 : .012;
        #ifdef PV_CALMO
        rw *= 1.25; l0 *= 1.2; l1 *= 1.2; bev *= 1.15; wob *= .8;   // [coerenza] la stessa pietra un quarto più grande (basoli da 65 cm, travertino da 1,1 m): meno righe, stesso carattere
        #endif
        vec2 qq = q; bool cord = fam > 8.5 && lungo && pvForce > 0. && eU > -.02 && eU < .3;   // sul ciglio vero (l'unione morbida delle vie: il cordolo gira l'angolo)   // il cordolo di granito sul ciglio del marciapiede
        if (cord) { rw = .3; l0 = .8; l1 = 1.4; bev = .03; qq.y = clamp(eU, .001, .299); pvKerb = 1.; }
        else if (fam > 8.5 && lungo) qq.y = eU - .3;
        #ifndef PV_LITE
        qq += (vec2(pvN(q * 2.3), pvN(q * 2.3 + 9.)) - .5) * wob;
        #endif
        vec4 F = pvFile(qq, rw, l0, l1, fam * 11. + (cord ? 5. : 0.));
        if (!lungo && !via && !cord && pvHas > .5 && pvForce < .5 && (fam < 2.5 || fam > 8.5)) {   /* [verifica] IL LASTRICATO FINISCE A PIETRE INTERE. Il confine
            del suolo è a mezzo metro (e sul telefono al texel): la pietra a cavallo veniva tagliata dritta, un riquadro incollato sul prato.
            Ora una pietra c'è solo se i suoi due angoli opposti cadono nel suo lastricato; dove manca resta la terra di riporto, scura e
            pestata, contro il giunto dell'ultima pietra: il bordo segue le file */
          vec2 s0 = qq - pvLoc.xy, s1 = s0 + pvLoc.zw;
          float f0 = pvFamAt(s0 + .05), f1 = pvFamAt(s1 - .05);
          if ((abs(f0 - fam) > .5 && (f0 < .5 || (f0 > 5.5 && f0 < 8.5))) || (abs(f1 - fam) > .5 && (f1 < .5 || (f1 > 5.5 && f1 < 8.5)))) {   /* solo verso il suolo morbido (prato, terra, sabbia): contro le vie e gli altri lastricati il bordo di prima */
            vec3 er = pvCalmo(base) * vec3(.9, .86, .8) * (.86 + .1 * pvN(p * 2.3 + 5.) + .06 * pvN(p * 9.1));
            float ej = min(min(pvLoc.x, pvLoc.z - pvLoc.x), min(pvLoc.y, pvLoc.w - pvLoc.y)); er *= 1. - (1. - smoothstep(.0, .09, ej)) * .12;   /* la terra si annida contro le pietre */
            pvTilt = vec2(0.); return mix(base, er, pvForza); } }
        jw = fam > 4.5 && fam < 5.5 ? .016 : fam > 8.5 ? .008 : .012;
        float jwE = max(jw, mpp * .5); jt = (1. - smoothstep(jwE - aa, jwE + aa, F.x)) * sqrt(jw / jwE); bv = 1. - smoothstep(jw, jw + bev, F.x); tq = F.zw * bv;
        float h = F.y;
        if (pvStr > .5 && fam < 1.5 && lungo && rf < 1.5 && av < .2) {   // [strade] la cunetta di pietra in mezzo al vicolo: due file di pietre più scure e lisce, l'acqua che ci corre
          vec4 Fc = pvFile(vec2(s, v + .2), .2, .25, .45, 61.); F = Fc; bv = 1. - smoothstep(jw, jw + .02, F.x); tq = F.zw * bv * .5; jt = 1. - smoothstep(jw - aa, jw + aa, F.x); h = F.y * .5;
          pvWet = max(pvWet, .35 * (1. - smoothstep(.0, .2, av))); col *= .86; }
        if (fam < 1.5) { float lava = step(.94, h); tone = mix(.86 + h * .26, .7, lava); col *= mix(vec3(1.03, 1., .95), vec3(.9, .86, .84), lava); }   // calcare caldo, qualche basolo di lava
        else if (fam < 2.5) { tone = .9 + h * .19;
          #ifndef PV_LITE
          float pore = smoothstep(.78, .86, pvN(p * vec2(34., 9.) + h * 40.)) * fin; tone -= pore * .18;
          #endif
          if (!lungo) {   // le piazze di travertino: le fasce di pietra scura ogni 6 m, il disegno del regime (allineate alle file)
            vec2 g6 = abs(fract(q / 6. + .5) - .5) * 6.; float fa = 1. - smoothstep(.3 - aa, .3 + aa, min(g6.x, g6.y));
            tone = mix(tone, .7 + h * .08, fa); col = mix(col, col * vec3(.94, .95, 1.), fa);
            float fj = 1. - smoothstep(.012 - aa, .012 + aa, abs(min(g6.x, g6.y) - .3)); jt = max(jt, fj); if (pvTx > 0.) txI = max(txI, fj * .55 * txK); } }
        else if (fam < 5.5) { tone = .86 + h * .2; tone += (pvH(floor(p * 70.)) - .5) * .16 * fin; }
        else { tone = cord ? 1.16 + h * .08 : .93 + h * .1; if (cord) col *= vec3(.97, .99, 1.03); }
        tone += (pvN(p * 7.) - .5) * .08;
        #ifndef PV_LITE
        tone += (pvN(p * 23.) - .5) * .06 * fin * (1. - rsK);
        #endif
        if (rsK > 0.) {   // [rifinitura suolo] la pietra a tre toni (non una grana): da pietra a pietra un gradino; qualche pietra rifatta (cemento, più
          // fredda e scura) e qualche pietra consumata (più chiara, lucida); i giunti come righe d'inchiostro nette; la grana fine via
          float h3 = floor(h * 3.) * .5, hh = fract(h * 17.31), tE = (cord ? 1.2 : fam < 1.5 ? .86 : .9) + h3 * (cord ? .05 : .13);
          if (!cord && hh > .955) { tE = .78; col = mix(col, col * vec3(.94, .97, 1.03), rsK); jt = max(jt, (1. - smoothstep(jw + .006 - aa, jw + .006 + aa, F.x)) * .8); }
          else if (!cord && hh < .045) { tE = 1.07; pvPol = max(pvPol, .5 * rsK); }
          tone = mix(tone, tE, rsK); rsI = max(rsI, jt * .55);
          if (cord) rsI = max(rsI, rsRiga(abs(eU - .015) / mpp, 1.6) * .8);   // il filo del ciglio verso la strada
        }
        if (pvTx > 0.) {   // [texture] la pietra a fumetto: tre valori da pietra a pietra, il giunto come riga d'inchiostro di un pixel, e pietra per pietra
          // il suo caso: scheggiata (l'angolo tagliato col filo), crepata (la crepa disegnata che si ferma al giunto), mancante (la buca di terra
          // col bordo, a volte l'erba dentro), affondata e sporca, consumata e lucida. Tutto si spegne quando la pietra scende sotto i 3-6 px
          float sp = min(pvLoc.z, pvLoc.w) * pxm, vis = smoothstep(3., 6., sp) * txK, jwI = max(jw, mpp * .45), jl = 1. - smoothstep(jwI, jwI + mpp * 1.1, F.x);
          txJ = F.x; txS = vis; txV *= 1. + (floor(h * 3.) - 1.) * (cord ? .035 : .075) * vis;
          txI = max(txI, jl * vis * (cord ? .45 : .7));
          if (cord) txI = max(txI, txRiga(abs(eU - .015) * pxm, 1.6) * .75 * txK);   // il filo del ciglio verso la strada
          else { float hh = fract(h * 23.71), hk = fract(h * 7.13); vec2 lc = pvLoc.xy, sz = pvLoc.zw;
            if (hh < .035 && fam < 1.5) {   // la pietra mancante (solo i basoli: una lastra grande che manca è un buco, non un segno): la buca di terra col bordo d'inchiostro
              float inS = smoothstep(jw, jw + mpp, F.x); col = mix(col, blur * vec3(.5, .43, .36) * (.85 + .3 * pvH(floor(p * 18.))), inS * vis);
              txV *= 1. - .18 * inS * vis; txI = max(txI, jl * vis); txWet = max(txWet, .3 * inS); txG = max(txG, inS * vis * step(.5, hk) * smoothstep(.6, .78, pvN(p * 9. + 9.)) * .75); }
            else if (hh < .09) { txV *= 1. - .12 * vis; txI = max(txI, jl * vis * .25); }   // affondata, sporca: il giunto più pieno
            else if (hh < .12) { txV *= 1. + .07 * vis; pvPol = max(pvPol, .4); }        // consumata, lucida
            else if (hh < .3) {   // l'angolo scheggiato: un triangolo tagliato via, col filo sul taglio
              vec2 cc = vec2(hk < .5 ? lc.x : sz.x - lc.x, fract(hk * 2.) < .5 ? lc.y : sz.y - lc.y); float ch = (.05 + .08 * fract(hk * 4.)) * min(1., sz.y * 2.2), e = cc.x + cc.y - ch;
              float vc = smoothstep(2., 4., ch * pxm) * vis, inC = 1. - smoothstep(-mpp * .6, mpp * .6, e);
              col = mix(col, blur * vec3(.66, .6, .54), inC * vc); txV *= 1. - inC * vc * .22; txI = max(txI, txRiga(abs(e) * pxm, max(1.1, .006 * pxm)) * step(max(cc.x, cc.y), ch) * vc * .85); }
            if (hh > .28 && hh < (fam < 1.5 ? .36 : .5)) {   // la crepa disegnata a mano: dal dentro della pietra fino al bordo, mossa, ferma al giunto
              vec2 c0 = sz * (.25 + .5 * vec2(fract(h * 31.7), fract(h * 57.3))), nn = vec2(cos(h * 41.), sin(h * 41.));
              float d = dot(lc - c0, nn) + (pvN(lc * 2.7 + h * 97.) - .5) * .1 * sz.y, al = dot(lc - c0, vec2(-nn.y, nn.x));
              float cr = txRiga(abs(d) * pxm, max(1., .005 * pxm)) * step(al, sz.x) * step(-sz.x * (hh < .4 ? 1. : .2), al) * smoothstep(jw, jw + mpp * 1.5, F.x);
              txI = max(txI, cr * vis * smoothstep(5., 9., sp) * .85); } }
        }
        mean = 1. - (jw * 2. / rw) * .5;
      } else if (fam < 3.5) {   // porfido a coda di pavone: cubetti di 11 cm su file ad arco (archi di 1,6 m), rosso-viola e grigio
        #ifdef PV_CALMO
        const float A = 2.4, PCU = .16;   // [coerenza] sempre porfido a coda di pavone: il cubetto da 16 cm (era 11), il ventaglio da 2,4 m: il motivo si legge, non frigge
        #else
        const float A = 1.6, PCU = .11;
        #endif
        float u = fract(q.x / A) - .5; vec2 qa = vec2(q.x, q.y + u * u * A * .7);
        #ifndef PV_LITE
        qa += (vec2(pvN(q * 9.), pvN(q * 9. + 4.)) - .5) * .012;
        #endif
        vec4 F = pvFile(qa, PCU, PCU * .82, PCU * 1.18, 31.); float jwE = max(.009, mpp * .5);
        jt = (1. - smoothstep(jwE - aa, jwE + aa, F.x)) * sqrt(.009 / jwE); bv = 1. - smoothstep(.009, .032, F.x); tq = F.zw * bv;
        float h = F.y; tone = .82 + h * .32; col *= h < .3 ? vec3(1.07, .94, .94) : h < .6 ? vec3(.95, .96, 1.05) : h < .8 ? vec3(1.03, 1., .96) : vec3(.92);
        mean = .9;
        #ifndef PV_LITE
        tone += (pvN(p * 19.) - .5) * .08 * fin;
        #endif
        // da lontano i cubetti (2 pixel) farebbero grana: sfumano, e resta il ventaglio, gli archi e le file più scure ogni 55 cm
        float pc = 1. - smoothstep(.02 * PCU / .11, .05 * PCU / .11, mpp); jt *= pc; tq *= pc; tone = mix(.92 + (pvN(qa * vec2(.8, 3.)) - .5) * .1, tone, pc);
        float RA = PCU * 5., ar = min(abs(fract(qa.y / RA) - .5) * RA, abs(u) > .47 ? 0. : 9.), al = (1. - smoothstep(.012, .012 + mpp * 1.2, ar)) * (1. - pc * .6);
        #ifdef PV_CALMO
        al *= .55;   // [coerenza] le file scure del ventaglio più leggere
        #endif
        tone *= 1. - al * .22; jt = max(jt, al * .5);
        if (pvTx > 0.) {   // [texture] il porfido: i cubetti a tre valori col giunto d'inchiostro finché si leggono (≥ 3-5 px), poi restano gli archi e il
          // confine dei ventagli come righe di un pixel (fino a 5 px fra un arco e l'altro); qualche cubetto saltato, scuro, a volte con l'erba
          float vis = smoothstep(3., 5.5, PCU * pxm) * txK, jwI = max(.009, mpp * .45), jl = 1. - smoothstep(jwI, jwI + mpp * 1.1, F.x);
          float va = smoothstep(4., 7., RA * pxm) * txK, ra = abs(fract(qa.y / RA) - .5) * RA, fb = (.5 - abs(u)) * A;
          txJ = F.x; txS = vis; txV *= 1. + (floor(h * 3.) - 1.) * .07 * vis;
          txI = max(txI, max(jl * vis * .45, max(txRiga(ra * pxm, 1.2), txRiga(fb * pxm, 1.4)) * va * .6));
          if (fract(h * 23.71) < .025) { float inS = smoothstep(.009, .009 + mpp, F.x); txV *= 1. - .3 * inS * vis; txG = max(txG, inS * vis * step(.6, fract(h * 7.13))); } }
      } else if (fam < 4.5) {   // asfalto: la grana degli inerti, le chiazze, le crepe, le ruote sulle corsie, la canaletta
        // una tinta sola per tutte le vie e i piazzali (la tela dipingeva ogni via con la sua usura: cambi netti agli incroci); della tela
        // restano i segni, cioè quello che si stacca dalla tela sfocata (strisce, tombini, rattoppi, olio), con le chiazze lente del mondo
        col = (pvStr > .5 ? pvAsf * 1.55 + vec3(.012, .008, 0.) : pvAsf) * (.92 + pvN(p * .06 + 31.) * .16) + clamp(base - blur, vec3(-.05), vec3(.6));   // [strade] chiazze lente più calme: un asfalto pulito   // [strade] un grigio consumato e caldo, non il nero: i segni dell'uso si leggono
        #ifdef PV_LITE
        float pt = pvN(p * .5),
        #else
        float pt = pvN(p * .37) * .6 + pvN(p * 1.3) * .4,
        #endif
              mid = 1. - smoothstep(.04, .1, mpp), gr = step(.9, pvH(floor(p * 24.) + 7.)) - step(pvH(floor(p * 24.) + 3.), .07);   // gli inerti grossi (4 cm): chiari e scuri, leggibili allo zoom del gioco
        tone = .92 + (pt - .5) * .22 + gr * .11 * mid * (1. - .5 * rsK) + (pvN(p * 4.7) - .5) * .12 * mid * (1. - .6 * rsK) + (pvN(p * 9.3 + 5.) - .5) * .09 * lod;   // [verifica] gli inerti e la grana media restano anche con la rifinitura e nel profilo leggero (il telefono): senza, la via era una tinta sola   // [verifica] un terzo più marcate: nell'ombra viola del fumetto l'asfalto restava una tinta piatta con sopra solo il tratteggio   // le chiazze, gli inerti grossi, la grana media: a 5 cm per pixel l'asfalto ha una pelle
        #ifndef PV_LITE
        float g1 = pvN(p * 38.), sp = step(.94, pvH(floor(p * 85.))), ag = pvN(p * 9.) * .6 + pvN(p * 17.) * .4;
        tone += (ag - .5) * .14 * lod * (1. - .6 * rsK) + ((g1 - .5) * .12 + sp * .22) * fin * (1. - rsK);
        // le crepe: la curva di livello di un rumore, larga uguale ovunque (distanza in metri dalla curva), solo dove l'asfalto è vecchio
        vec2 qc = lungo ? q : p; float cn = pvN(qc * vec2(.16, 1.9) + 3.) * .85 + pvN(qc * vec2(.6, 3.)) * .15, cdist = abs(cn - .5) * mpp / max(fwidth(cn), 1e-5), cz = smoothstep(.74, .86, pvN(p * .11 + 17.)) * (lungo ? 1. : .4);
        float crack = (1. - smoothstep(.004, .004 + mpp * .8, cdist)) * cz; tone -= crack * .07 * lod; rsI = max(rsI, crack * .28 * lod);   /* [rifinitura suolo] la crepa: una riga */
        #endif
        if (via) { float lane = abs(av - hw * .5), tr = pvG((lane - .8) / .3) * jf, oil = pvG(lane / .35) * step(2.6, hw) * jf;
          tone *= 1. + tr * (.07 + .05 * pvS2) - oil * (.1 + .06 * pvS2); pvPol = tr * .6;
          float gut = smoothstep(hw - .5, hw - .05, av) * jf; tone *= 1. - gut * .14; pvWet = max(pvWet, gut * .35);
          float sk = pvSab * jf;   // la sabbia portata dal vento: lingue dal ciglio verso il centro, a chiazze
          if (sk > 0.) { float dr = sk * sk * smoothstep(.62, .8, pvN(vec2(s * .4, v * 1.6) + 3.) * .6 + pvN(p * 2.2) * .25 + (av / hw - .6) * .8);   // solo lingue rade sul ciglio
            col = mix(col, vec3(.6, .5, .34) * (.9 + pvN(p * 9.) * .2), clamp(dr, 0., .6)); tone = mix(tone, 1., dr); pvPol = 0.; } }
        if (pvStr > .5 && mod(pvDbg, 2.) < .5) {   // [strade] l'asfalto vissuto
          if (lungo && via) {
            // i giunti di ripresa: quello lungo in mezzeria (la stesa in due passate) e quelli di traverso ogni 30-50 m
            float cs = floor(s / 41.), sj = cs * 41. + pvH(vec2(cs, 5.)) * 12., gl = (1. - smoothstep(.005, .005 + aa, abs(v))) * step(2.6, hw), gt = 1. - smoothstep(.005, .005 + aa, abs(s - sj));
            float sea = max(gl * smoothstep(.35, .55, pvN(vec2(s * .08, 3.))), gt) * jf * lod * (1. - smoothstep(.012, .025, mpp));   /* [verifica] sotto il pixel il giunto di 1 cm diventava una fila di puntini neri: svanisce prima */ tone *= 1. - sea * .09; jt = max(jt, sea * .22); rsI = max(rsI, sea * .3);   // sottili e a tratti: sigillati, non tagli
            // le toppe: rettangoli di asfalto più nuovo, scuro e liscio, col bordo netto e il filo di bitume che li sigilla
            float cp = floor(s / 13.), hp = pvH(vec2(cp, hw * 7. + 3.));
            if (hp < .16) {   /* [strade] le toppe rare (prima quasi una ogni 26 m: la via a riquadri) */ float L = 1.6 + pvH(vec2(cp, 9.)) * 4.4, Wd = .8 + pvH(vec2(cp, 11.)) * min(2., hw), s0 = cp * 13. + 1. + pvH(vec2(cp, 13.)) * (11. - L), v0 = (pvH(vec2(cp, 17.)) * 2. - 1.) * max(0., hw - Wd * .5 - .3);
              vec2 dq = vec2(abs(s - s0 - L * .5) - L * .5, abs(v - v0) - Wd * .5); float ed = max(dq.x, dq.y), inP = 1. - smoothstep(-aa, aa, ed), rim = 1. - smoothstep(.01, .01 + aa * 1.5, abs(ed));
              tone = mix(tone, (hp < .07 ? .84 : 1.04) + (pvN(p * 3.) - .5) * .04, inP * jf); pvPol = mix(pvPol, .35, inP); tone *= 1. - rim * .18 * jf; rsI = max(rsI, rim * .6 * jf); jt = max(jt, rim * .3 * jf); } }   // le toppe nuove scure e quelle vecchie sbiadite, il filo di bitume
          // le crepe a ragnatela nei punti stanchi: sulle ruote e dove l'asfalto è vecchio
          float tired = smoothstep(.6, .76, pvN(p * .23 + 41.)) * (via ? .35 + .65 * pvG((abs(av - hw * .5) - .8) / .6) : .5);
          #ifndef PV_LITE
          if (tired > .02) { float rg = pvRagno(p, mpp) * smoothstep(.0, .25, tired - .08 - .3 * rsK); tone -= rg * .16 * lod; rsI = max(rsI, rg * .35 * lod); jt = max(jt, rg * .3); }
          #endif
          if (via) {
            float dip = smoothstep(.74, .84, pvN(p * .38 + 23.)) * pvG((abs(av - hw * .5) - .8) / .45) * jf; pvWet = max(pvWet, dip * .45); tone *= 1. - dip * .1;   // gli avvallamenti sulle ruote tengono l'acqua
            float gh = smoothstep(hw - .45, hw - .1, av), sp2 = pvN(p * 11. + 51.); tone += (smoothstep(.6, .8, sp2) * .07 - smoothstep(.4, .2, sp2) * .06) * gh * mid;   /* [verifica] il ghiaino come grana morbida: le celle da 3 cm a scatto facevano puntini e trattini chiari lungo il cordolo */   // il ghiaino sul ciglio
          }
        }
        if (pvTx > 0.) {   // [texture] l'asfalto con la grinta: le crepe, i giunti e il filo delle toppe come inchiostro (dopo la calma), le crepe anche nel
          // profilo leggero (una lettura), le buche col bordo e il fondo di ghiaia, lo sporco lungo il cordolo
          txI = max(txI, rsI * .8 * txK);
          { vec2 qc = lungo ? q : p; float cn = pvN(qc * vec2(.16, 1.9) + 3.), cdx = abs(cn - .5) / max(fwidth(cn), 1e-5), cz = smoothstep(.22, .5, txM) * (lungo ? 1. : .45);
            txI = max(txI, txRiga(cdx, 1.) * cz * .25 * txK); }   /* [verifica] la crepa un accenno, non una riga nera */   // le crepe: l'isolinea di un rumore stirato lungo la via (anche nel profilo leggero)
          { // le crepe sigillate col bitume (le strade italiane): righe nere lucide, lunghe e mosse lungo la via, a tratti; 1,5-2 px
            vec2 qs = lungo ? vec2(s, v) : p; float sb = pvN(qs * vec2(.07, .4) + 77.), sbx = abs(sb - .5) / max(fwidth(sb), 1e-5), sz = smoothstep(.35, .5, pvN(qs * vec2(.02, .3) + 5.));
            float bl = txRiga(sbx, max(1., .012 * pxm)) * sz * smoothstep(.55, .7, pvN(qs * vec2(.013, .2) + 41.)) * txK; txI = max(txI, bl * .4);   /* [verifica] bitume più raro e sottile */ pvPol = max(pvPol, bl * .6); }
          if (via) {
            txV *= 1. - smoothstep(hw - .45, hw - .04, av) * .12 * jf;   // lo sporco contro il cordolo
            vec2 qh = lungo ? vec2(s, v) : p; float hcx = floor(qh.x / 6.), hp = pvH(vec2(hcx, hw * 3.1 + 7.));
            if (hp < .22) {   // la buca: un ovale storto, scuro dentro, il bordo d'inchiostro, il labbro chiaro e sbrecciato, l'acqua dopo la pioggia
              vec2 ctr = vec2((hcx + .2 + .6 * pvH(vec2(hcx, 9.1))) * 6., (pvH(vec2(hcx, 4.3)) * 2. - 1.) * max(0., hw - .9)); float rad = .2 + .32 * pvH(vec2(hcx, 6.6));
              vec2 dq = (qh - ctr) / (rad * vec2(1.3, .85)); float rr = length(dq);
              if (rr < 1.8) { rr += (pvN(qh * 4.3 + hcx * 7.) - .5) * .45; float ew = mpp / rad, vh = smoothstep(2.5, 6., rad * pxm) * txK * jf;
                float inH = 1. - smoothstep(1. - ew, 1. + ew, rr), rim = 1. - smoothstep(ew * .4, ew * 1.5, abs(rr - 1.)), lip = smoothstep(1., 1.08, rr) * (1. - smoothstep(1.15, 1.5, rr));
                col = mix(col, blur * vec3(.46, .42, .4) * (.8 + .45 * step(.78, pvH(floor(qh * 24.)))), inH * vh);
                txV *= (1. - inH * .2 * vh) * (1. + lip * .1 * vh); txI = max(txI, rim * vh * .9); txWet = max(txWet, inH * .55 * step(.08, hp)); } } }
        }
      } else if (fam < 6.5 || fam > 7.5) {   // terra battuta e spianata: polvere a chiazze, sassolini, le carreggiate delle sterrate
        #ifdef PV_LITE
        vec4 S = vec4(0., 0., 1., 0.); float peb = 0.;
        #else
        vec4 S = pvSassi(p / .09, .9); float peb = (1. - smoothstep(.22, .36, length(S.zw))) * step(.7, S.y) * fin;
        #endif
        tone = .9 + (pvN(p * .9) - .5) * .18 + (pvN(p * 4.) - .5) * .1 + peb * .14 * (1. - rsK); tq = normalize(S.zw + 1e-5) * peb * .7 * (1. - rsK);
        float mid = 1. - smoothstep(.05, .12, mpp), gv = pvH(floor(p * 22.) + 11.), bat = smoothstep(.55, .7, pvN(p * .5 + 4.));   // la ghiaia da 4 cm, chiara e scura; la terra battuta più liscia e chiara a chiazze
        tone += ((step(.88, gv) * .16 - step(gv, .1) * .14) * (1. - bat * .7)) * mid * (1. - rsK) + bat * .05;
        if (rsK > 0.) {   // [rifinitura suolo] la terra: niente ghiaietta a puntini; a chiazze larghe a due toni col bordo netto, qualche sasso grande col
          // contorno, le crepe della terra secca come righe rade
          float ch = pvN(p * .35 + 4.) * .7 + pvN(p * 1.1) * .3, fc = max(fwidth(ch), 1e-4); tone = mix(tone, .94 + smoothstep(.55 - fc, .55 + fc, ch) * .08 - (1. - smoothstep(.36 - fc, .36 + fc, ch)) * .07, rsK);
          vec2 gc = floor(p / 1.3), lp = p - (gc + .2 + .6 * vec2(pvH(gc + 3.1), pvH(gc + 7.7))) * 1.3; float hc = pvH(gc + 2.);
          if (hc < .22) { float rr = .05 + .06 * pvH(gc + 5.3), e = length(lp / vec2(rr, rr * .7)), epx = (e - 1.) * rr * .7 / mpp, sz = smoothstep(1.6, 3., rr * .7 / mpp);
            col = mix(col, base * vec3(.82, .8, .78) * (.9 + pvH(gc + 9.) * .25), (1. - smoothstep(-.5, .5, epx)) * sz * rsK); rsI = max(rsI, rsRiga(abs(epx), 1.) * sz * .6); }
          float cq = pvN(p * .8 + 13.), sec2 = smoothstep(.62, .75, pvN(p * .12 + 5.)) * (via ? 0. : 1.);
          rsI = max(rsI, rsIso(cq - .5, 1.1) * sec2 * smoothstep(5., 8., 1.25 / mpp) * .45); }
        #ifndef PV_LITE
        float pass = smoothstep(.62, .7, pvN(p * vec2(.25, .9) + 9.)) * smoothstep(.4, .6, pvN(p * .12));   // le tracce dei passi, più lisce e scure
        tone *= 1. - pass * .07; pvPol = max(pvPol, pass * .3);
        #endif
        float rutO = .75 + (pvN(vec2(s * .09, 7.)) - .5) * .3, rutW = .17 * (.7 + .6 * pvN(vec2(s * .21, 3.))), rutK = smoothstep(.3, .55, pvN(vec2(s * .06, 11.) + v * .1));   /* [verifica] il solco mosso, largo e stretto, a tratti: due righe dritte per tutta la via sembravano la tessitura stirata */
        if (via) { float rut = pvG((av - rutO) / (rutW * 1.3)) * (.4 + .6 * rutK); tone *= 1. - rut * .12; pvPol = rut * .3;
          if (rsK > 0.) { float re = abs(av - rutO) - rutW; tone *= 1. - (1. - smoothstep(-aa, aa, re)) * .06 * rsK * rutK; rsI = max(rsI, rsRiga(abs(re) / mpp, 1.2) * .3 * rutK); } }   // [rifinitura suolo] il solco delle ruote col bordo disegnato
        if (pvTx > 0.) {   // [texture] la terra battuta e la ghiaia: chiazze a due toni col bordo netto, la ghiaia a sassolini (una cella, niente vicini) sulle
          // spalle e sulla gobba delle sterrate e a chiazze, i sassi grandi col contorno e l'ombra sotto, le crepe della terra secca, il bordo dei solchi
          float ch = pvN(p * .5 + 4.) * .7 + pvN(p * 1.6) * .3, fc = max(fwidth(ch), 1e-4) * 1.5;
          txV *= 1. + (smoothstep(.56 - fc, .56 + fc, ch) * .12 - (1. - smoothstep(.38 - fc, .38 + fc, ch)) * .14) * txK;
          float gz = clamp(smoothstep(.45, .62, pvN(p * .17 + 3.)) * .8 + (via ? smoothstep(hw * .5, hw * .85, av) + pvG(av / .3) * .7 - pvG((av - .75) / .3) : .35) + max(0., 1. - (1. - K.r) * 4.4) * .5, 0., 1.);
          vec2 gq = p / .1, gi = floor(gq), gf = fract(gq) - .5 - (pvH2(gi) - .5) * .3; float gs = pvH(gi + 2.), gr = .2 + .18 * pvH(gi + 5.), gd = length(gf * vec2(1., 1.25)) - gr, gw = mpp / .1;
          float gv2 = smoothstep(1.4, 3., gr * .2 * pxm) * txK * gz * step(.3, pvH(gi + 9.)), gin = 1. - smoothstep(-gw * .5, gw * .5, gd);
          txV *= 1. + gin * gv2 * (gs < .33 ? -.26 : gs < .7 ? .08 : .22) - (1. - gin) * (1. - smoothstep(0., gw * 1.5 + .08, gd)) * step(0., gf.y) * gv2 * .16;   // il sassolino e la sua ombra
          txI = max(txI, txRiga(abs(gd) / gw, 1.) * gv2 * step(.55, gs) * .4);   // qualcuno col filo
          vec2 gc = floor(p / 1.1), lp = p - (gc + .2 + .6 * vec2(pvH(gc + 3.1), pvH(gc + 7.7))) * 1.1; float hc = pvH(gc + 2.);
          if (hc < .38) { float rr = .07 + .09 * pvH(gc + 5.3), e = length(lp / vec2(rr, rr * .72)), epx = (e - 1.) * rr * .72 * pxm, sz2 = smoothstep(1.6, 3.5, rr * .72 * pxm) * txK;
            float inR = 1. - smoothstep(-.5, .5, epx); col = mix(col, base * vec3(.84, .82, .8) * (.85 + pvH(gc + 9.) * .3), inR * sz2);
            txV *= 1. - inR * sz2 * (.12 + smoothstep(-.2, .7, lp.y / rr) * .2) + inR * sz2 * (1. - smoothstep(-.7, -.2, lp.y / rr)) * .14; txI = max(txI, txRiga(abs(epx), 1.2) * sz2 * .75); }   // il sasso: l'ombra sotto, la luce sopra, il contorno
          float cq = pvN(p * .8 + 13.); txI = max(txI, txRiga(abs(cq - .5) / max(fwidth(cq), 1e-5), 1.) * smoothstep(.6, .74, txM) * (1. - gz) * (via ? 0. : 1.) * smoothstep(5., 8., 1.25 * pxm) * .5 * txK);
          if (via) { float re = abs(av - rutO) - rutW; txI = max(txI, txRiga(abs(re) * pxm, 1.2) * .3 * rutK * txK); }
        }
      } else {   // sabbia: le increspature del vento, la grana, più scura e liscia dove è bagnata
        rsSb = 1.;   // [rifinitura suolo] la sabbia disegnata si stende in fondo (dopo le correzioni di tono)
        float ph = dot(p, vec2(.8, .6)) * 11. + pvN(p * .7) * 7.;
        tone = .96 + sin(ph) * .035 * lod + (pvH(floor(p * 120.)) - .5) * .1 * fin + (pvN(p * .3) - .5) * .08;
        tq = vec2(.8, .6) * cos(ph) * .12 * lod;
      }
      // il disegno da lontano si fonde nel suo valore medio (niente moiré)
      #ifdef PV_CALMO
      tone = mix(mean, tone, .65);   // [coerenza] da pietra a pietra un terzo di contrasto in meno: la massa del suolo prima della grana
      #endif
      if (pvS2 > .5 && (fam < 1.5 || (fam > 3.5 && fam < 4.5))) tone = mean + (tone - mean) * 1.45;   // [strade2] il basolo e l'asfalto: quasi metà di contrasto in più
      tone = mix(mean, tone / mean, lod) ;
      if (pvS2 > .5 && via && fam > 3.5 && fam < 4.5) col *= pvS2Asf(s, v, hw, p);   // [strade2] l'usura larga, fuori dal lod
      col *= tone * (1. - jt * PV_JT * lod) * (1. - bv * bv * PV_BV * lod);   // il bordo a cuscino: la pietra si arrotonda verso il giunto, uguale da ogni lato
      vec2 tw = (ux * tq.x + uy * tq.y) * .22 * lod;   // (sotto: il selciato attorno alle case vi aggiunge la sua luce)   // la luce radente sullo smusso, leggera
      // [strade] le finiture: tombini, chiusini, caditoie, pozzetti, rattoppi, olio e gomma, nitidi (la lista di render.js, nella mappa)
      if (pvStr > .5 && pvHas > .5 && mod(floor(pvDbg / 2.), 2.) < .5) { vec4 Fi = texture2D(pvFi, uv); float ft = mod(Fi.a, 16.);
        if (ft > .5) { vec2 d0 = pvRot(p - Fi.xy, Fi.z); float rr = length(d0), sh = pvH(floor(Fi.xy * 3.) + 7.);
          if (ft < 1.5) {   // il tombino tondo di ghisa: la cornice, il disco a bugne, la scritta circolare, l'alone
            float rim = 1. - smoothstep(.36 - aa, .36 + aa, rr), dk = 1. - smoothstep(.3 - aa, .3 + aa, rr); vec2 gq = abs(fract(d0 / .045) - .5);
            float bug = step(.28, min(gq.x, gq.y)) * fin, an = (1. - smoothstep(.006, .006 + aa, abs(rr - .22))) * dk;
            vec3 gh = mix(vec3(.25, .24, .23), col, .35) * (.9 + bug * .22 + pvN(p * 21.) * .1) * (1. - an * .25), cr = mix(vec3(.31, .29, .27), col, .3) * (.92 + pvN(p * 13.) * .12);   /* [strade] ghisa vicina alla tinta della via: un tombino, non un buco */
            col = mix(col, mix(cr, gh, dk), rim * lod); col *= 1. - (1. - smoothstep(.36, .46, rr)) * (1. - rim) * .07; jt = max(jt, (1. - smoothstep(.0, .01 + aa, abs(rr - .3))) * rim); pvWet *= 1. - rim * .6; pvPol = max(pvPol, dk * .5); }
          else if (ft < 2.5) {   // il chiusino quadro: il telaio di pietra, la piastra di ghisa a rombi
            vec2 a = abs(d0); float e = max(a.x, a.y), inS = 1. - smoothstep(.36 - aa, .36 + aa, e), inG = 1. - smoothstep(.29 - aa, .29 + aa, e);
            vec2 dm = abs(fract(vec2(d0.x + d0.y, d0.x - d0.y) / .06) - .5); float rom = step(.32, min(dm.x, dm.y)) * fin;
            col = mix(col, mix(vec3(.42, .4, .37) * (.9 + pvN(p * 9.) * .2), vec3(.2, .19, .18) * (.9 + rom * .3), inG), inS * lod); jt = max(jt, (1. - smoothstep(.0, .01 + aa, abs(e - .29))) * inS); pvWet *= 1. - inS * .5; }
          else if (ft < 3.5) {   // la caditoia sul ciglio: la griglia con le sbarre, il buio sotto, il telaio
            vec2 a = abs(d0); float inC = (1. - smoothstep(.45 - aa, .45 + aa, a.x)) * (1. - smoothstep(.18 - aa, .18 + aa, a.y)), inB = (1. - smoothstep(.41 - aa, .41 + aa, a.x)) * (1. - smoothstep(.14 - aa, .14 + aa, a.y));
            float bar = 1. - smoothstep(.018, .018 + aa, abs(fract(d0.x / .07) - .5) * .07);
            col = mix(col, mix(vec3(.24, .23, .21), mix(vec3(.03, .03, .035), vec3(.23, .22, .2), bar), inB), inC * lod); col *= 1. - (1. - smoothstep(.18, .6, a.y)) * (1. - smoothstep(.45, .9, a.x)) * (1. - inC) * .2; pvWet = max(pvWet, (1. - smoothstep(.45, 1., rr)) * .5); }
          else if (ft < 4.5) {   // il pozzetto della rete: il coperchio di cemento a righe, la cornice di ferro
            vec2 a = abs(d0); float e = max(a.x, a.y), inS = 1. - smoothstep(.31 - aa, .31 + aa, e), rib = 1. - smoothstep(.008, .008 + aa, abs(fract(d0.y / .06) - .5) * .06);
            col = mix(col, mix(vec3(.46, .44, .41), vec3(.3, .29, .27), step(.27, e)) * (1. - rib * .2 * fin), inS * lod); jt = max(jt, (1. - smoothstep(.0, .01 + aa, abs(e - .27))) * inS); }
          else if (ft < 5.5) {   // l'olio dove le auto stanno ferme: la macchia scura irregolare e l'alone che luccica
            float r2 = length(d0 * vec2(1., 1.7)) + (pvN(p * 3.1 + sh * 9.) - .5) * .6, o = 1. - smoothstep(.35, 1.05, r2);
            col = mix(col, col * vec3(.72, .71, .75), o * .45);   /* [strade] l'olio appena un velo, non una macchia nera */ col += vec3(.012, .004, .02) * (1. - smoothstep(.0, .12, abs(r2 - .9))) * lod; pvPol = max(pvPol, o); }
          else if (ft < 6.5) {   // il rattoppo di bitume nuovo (quelli della lista del boom)
            float L = mod(floor(Fi.a / 16.), 256.) / 10., Wd = floor(Fi.a / 4096.) / 10.; vec2 dq = abs(d0) - vec2(L, Wd) * .5; float ed = max(dq.x, dq.y), inP = 1. - smoothstep(-aa, aa, ed), rim = 1. - smoothstep(.01, .01 + aa * 1.5, abs(ed));
            col = mix(col, col * (.86 + (pvN(p * 3.) - .5) * .04), inP); col *= 1. - rim * .1; jt = max(jt, rim * .3);   /* [strade] il bitume nuovo appena più scuro, il bordo netto ma leggero */ pvPol = mix(pvPol, .35, inP); }
          else {   // la gomma dove si frena (le fermate, gli STOP): strisciate scure lungo la corsia
            float al = 1. - smoothstep(2.5, 6.5, abs(d0.x)), tk = pvG((abs(abs(d0.y) - .8)) / .16) + pvG((abs(abs(d0.y) - .8) - .0) / .3) * .3;
            col *= 1. - al * tk * (.22 + pvN(vec2(d0.x * 1.7, d0.y * 9.)) * .2) * lod; pvPol = max(pvPol, al * tk * .5); }
        } }
      // la scala del mondo: due rumori lenti sopra la tinta della tela (niente ripetizione a 16 m)
      #ifdef PV_LITE
      col *= .95 + pvN(p * .07) * .09;
      #else
      col *= .95 + pvN(p * .045) * .08 + (pvN(p * .21) - .5) * .06;
      #endif
      // la fila di confine: fra due suoli (sulla linea interpolata) e sul ciglio della via verso il suolo fuori (dove il disegno passa
      // dalle coordinate della via a quelle del mondo): cubetti da 12 cm allineati, poco più scuri dei vicini, come una guida a raso
      bool ciglio = rf > 0. && pvForce < .5 && av >= hw && av < hw + .5 && gf > .5;
      if (pvStr > .5 && via && rf > .5 && (rf < 3.5 || rf > 4.5) && scA > 0. && scA < .45 && pvForce < .5) {   // [strade] dove l'asfalto incontra una via di pietra: la fascia di cubetti, mai il taglio
        vec4 Fb = pvFile(vec2(s, scA), .15, .12, .18, 43.); float bj = 1. - smoothstep(.008 - aa, .008 + aa, Fb.x), bw = 1. - smoothstep(.36, .4 + aa, scA);
        col = mix(col, blur * vec3(.86, .85, .84) * (.84 + Fb.y * .22) * (1. - bj * .35), bw * lod); jt = max(jt, bj * bw); }
      if ((bord > 0. || ciglio) && !via) {
        vec2 qb = ciglio ? vec2(s, av - hw) : p; float bw = ciglio ? 1. - smoothstep(.36, .4 + aa, av - hw) : bord;
        vec4 Fb = pvFile(qb, .12, .1, .14, 41.); float bj = 1. - smoothstep(.008 - aa, .008 + aa, Fb.x);
        vec3 bs = blur * vec3(.9, .89, .88) * (.86 + Fb.y * .2) * (1. - bj * .3);
        col = mix(col, bs, bw * lod); jt = max(jt, bj * bw);
      }
      // il selciato attorno alle case che stanno su sabbia o terra: ciottoli fitti per un metro circa, il bordo irregolare, qualche sasso
      // che scappa oltre; così la casa non è una scatola posata sullo spiazzo
      float dw = (1. - K.r) * 3.5, wall = pow(max(0., 1. - dw / 1.4), 2.);   // la distanza dal muro più vicino e la sua vicinanza
      #ifdef PV_LITE
      if (fam > 5.5 && fam < 8.5 && dw < 2.8) { float ed = fam > 6.5 && fam < 7.5 ? 2.6 : .8, inL = (1. - smoothstep(ed - .1, ed + .1, dw)) * lod;   // leggera: la fascia di pietra, senza disegno
        col = mix(col, mix(base * vec3(.8, .78, .74), vec3(pvLum(base)) * vec3(.98, .93, .86) * .78, .55), inL); }
      #else
      if (fam > 6.5 && fam < 7.5 && dw < 3.4) {   // il lungomare: davanti alle case che stanno sulla sabbia, lastre a correre, la cordonata, la sabbia che ci soffia sopra
        float ed = 2.6 + (pvN(p * .35) - .5) * .25, inL = 1. - smoothstep(ed - aa * 2., ed + aa * 2., dw);
        vec2 ql = p; vec4 F = pvFile(ql + (vec2(pvN(ql * 2.), pvN(ql * 2. + 5.)) - .5) * .015, .45, .5, .85, 77.);
        float cb = smoothstep(ed - .34, ed - .3, dw) * inL, lj = 1. - smoothstep(.01 - aa, .01 + aa, cb > .5 ? abs(fract(dot(ql, vec2(1., 0.)) / 1.1) - .5) * 1.1 : F.x);
        vec3 lst = mix(base * vec3(.8, .78, .74), vec3(pvLum(base)) * vec3(.98, .93, .86) * .78, .55) * (.84 + F.y * .24) * (cb > .5 ? 1.18 : 1.);   // pietra calda, più grigia della sabbia
        float drift = smoothstep(.55, .75, pvN(p * 1.1 + 8.)) * smoothstep(ed - 1.4, ed, dw);   // la sabbia portata dal vento sul bordo
        lst = mix(lst * (1. - lj * .4) * (1. - (1. - smoothstep(.01, .04, F.x)) * .12), base, drift * .8);
        col = mix(col, lst, inL * lod); rsLst = inL; rsI = max(rsI, lj * inL * .5); tw += F.zw * (1. - smoothstep(.01, .04, F.x)) * .15 * inL * (1. - drift);
        col *= 1. - (1. - smoothstep(0., .12, abs(dw - ed - .06))) * .3 * lod;   // la riga in ombra dove la cordonata finisce nella sabbia
        jt = max(jt, lj * inL);
      }
      if (fam > 5.5 && fam < 8.5 && fam != 7. && dw < 1.6) {
        float edge = .8 + (pvN(p * 1.3) - .5) * .35, inA = 1. - smoothstep(edge - .06, edge + .06, dw);
        #ifdef PV_LITE
        vec4 C = vec4(.1, pvN(p * 4.), 1., 0.);   // leggera: la fascia di pietra senza i ciottoli
        #else
        vec4 C = pvSassi(p / .2, .8);
        #endif
        float ce = C.x * .2, cj = 1. - smoothstep(.014 - aa, .014 + aa, ce);
        float stray = (1. - smoothstep(.2, .34, length(C.zw))) * step(.62, C.y) * (1. - smoothstep(edge, edge + .5, dw)) * (1. - inA);
        vec3 stone = base * vec3(.86, .84, .82) * (.78 + C.y * .3);   // la pietra del posto: la tinta del suolo, più scura e grigia
        float k = max(inA, stray) * lod;
        col = mix(col, stone * (1. - cj * .45) * (1. - (1. - smoothstep(.012, .045, ce)) * .14), k);
        tw += normalize(C.zw + 1e-5) * (1. - smoothstep(.012, .045, ce)) * .18 * k;
        jt = max(jt, cj * inA);
      }
      #endif
      // sporco e umido nei punti giusti
      float dirt = wall * (.18 + jt * .3);
      col = mix(col, col * vec3(1.05, .97, .84), wall * .35); col *= 1. - dirt;
      if (fam < 3.5 || fam > 8.5) col = mix(col, vec3(.2, .26, .13) * (pvLum(base) * 2.2 + .1), jt * wall * .5 * lod);   // muschio nei giunti al piede dei muri
      #ifdef PV_LITE
      float pud = 0.;
      #else
      float pud = smoothstep(.76, .81, pvN(p * .42 + 5.)) * smoothstep(.45, .6, pvN(p * .09 + 2.)) * step(fam, 5.5);   // pozze rade (e piccole) nei punti bassi
      #endif
      pvWet = max(max(pvWet, K.g * .9), pud * .4 + jt * .25 * wall);
      if (pvTx > 0.) {   // [texture] lo sporco al piede dei muri: una fascia a bordo mosso e netto (la riga dell'acqua che schizza, a tratti), più scura e calda;
        // i giunti più pieni vicino al muro; le erbacce dipinte nelle fughe, a ciuffi, dove nessuno pulisce (vicino ai muri, ai margini)
        if (dw < 1.) { float wb = .24 + .22 * pvN(p * 1.3 + 33.), gb = 1. - smoothstep(wb - mpp, wb + mpp, dw);
          txV *= 1. - gb * .14; txT *= mix(vec3(1.), vec3(1.025, .97, .9), gb); txI = max(txI, txRiga(abs(dw - wb) * pxm, 1.2) * .4 * smoothstep(.45, .62, pvN(p * .7 + 3.)) * smoothstep(3., 6., .2 * pxm) * txK);
          txI += (txJ < .04 ? 1. - smoothstep(.012, .03, txJ) : 0.) * wall * .25 * txS; }
        if (txS > 0. && txJ < .05) { float wz = smoothstep(.79, .85, pvN(p * 1.1 + 51.) + wall * .5 + (via ? (abs(v) / max(hw, .5) - 1.) * .25 : 0.)), wj = 1. - smoothstep(jw + .01, jw + .032, txJ);
          txG = max(txG, wj * wz * txS * step(.3, pvH(floor(p * 9.) + 3.))); }
      }
      if (fam > 6.5 && fam < 7.5) pvWet = K.g;
      col *= 1. - pvWet * .26;
      col = mix(col, col * vec3(.42, .38, .36), K.b * pvForza);   // l'ombra di contatto, calda
      #ifdef TONE_MAPPING
      // [sguardo] il suolo calmo: la luminosità del disegno torna a metà strada verso la tinta media del posto (blur), i colori dei segni
      // restano; un valore medio (45-60) sotto i muri; il raccordo col muro più deciso (l'occlusione di contatto); l'ombra delle nuvole
      { float s2v = pvS2 > .5 && (fam < 1.5 || (fam > 3.5 && fam < 4.5)) ? 1. : 0.;   // [strade2] sulle vie il suolo calmo stringe meno
        float lc = pvLum(col), lb = pvLum(blur); col *= mix(1., lb / max(lc, 1e-3), (.5 - .35 * s2v) * lod * (1. - pvKerb) * (1. - rsK * .7)); col *= mix(1., .5 / max(pvLum(col), .05), (.28 - .1 * s2v) * (1. - pvKerb)) * (1.04 + pvKerb * .16); tw *= .6; }   // i valori del suolo stretti attorno ai medi: né il lastrico che abbaglia né l'asfalto nero   // il cordolo no: la linea fra strada e marciapiede resta netta, un filo più chiara
      col = mix(col, col * vec3(.5, .45, .42), K.a * .75);
      { float cl = smoothstep(.42, .7, pvN((p + pvCl.xy) * .022) * .7 + pvN((p + pvCl.xy * 1.3) * .061 + 7.) * .3); col *= 1. - cl * pvCl.z; }
      #else
      col = mix(col, col * vec3(.62, .56, .5), K.a * .55);   // il raccordo muro-terreno: la riga calda e scura dove il muro tocca terra
      #endif
      if (pvTx > 0.) {   // [texture] dopo la calma: il valore pietra per pietra, le macchie larghe, lo sporco, l'inchiostro (viola scuro come le ombre del look),
        // le erbacce nelle fughe (verde oliva scuro, il ciuffo più chiaro in punta). pvTx 0: niente di questo
        col *= txMv * txV * txMc * txT;
        col = mix(col, col * vec3(.33, .29, .36), clamp(txI, 0., 1.) * .62);
        if (txG > 0.) { float gp = pvH(floor(p * 23.)); col = mix(col, vec3(.26, .4, .11) * (.7 + .6 * gp) * (.55 + pvLum(blur)), clamp(txG, 0., 1.) * .8); }
        pvWet = max(pvWet, txWet);
      }
      if (rsK > 0.) {   // [rifinitura suolo] la sabbia disegnata (rifinitura_suolo.js), poi l'inchiostro delle righe sopra a tutto
        if (rsSb > .5) { float sw = rsK * (1. - rsLst) * lod; vec3 sd = rsSabbia(col, p, mpp, K.g, (1. - K.g) * 4. - 3.4); sd = mix(sd, sd * vec3(.42, .38, .36), K.b * pvForza);
          col = mix(col, sd * (1. - rsInk * .9) + rsLuce, sw); }
        col = mix(col, col * vec3(.3, .27, .29), clamp(rsI, 0., 1.) * .55 * rsK * lod);
      }
      if (pvTx > 0. && pvFd < 1.) col = mix(pvCalmo(base) * txMv * txMc, col, pvFd);   // [texture] il blocco appena arrivato: il disegno entra in 0,7 s (prima scattava sopra la tela sfocata)
      col = mix(col, c0, pvLt); pvTilt = tw * pvForza * (1. - pvLt);
      return mix(base, col, pvForza);
    }`;
  // [hd] i dettagli del lastrico misurati in pixel stabili (v7/ANALISI_HD.md, «regola»): pvHk = righe interne / righe di riferimento (render.js
  // HDK), così quando la scala dinamica sale o scende la grana e i giunti non compaiono né spariscono; la sfumatura dei giunti (aa) resta al pixel vero
  const HDPV = typeof window !== 'undefined' && !!window.PV_HD && window.PV_HD.on('regola');
  const GLSL_HD = !HDPV ? GLSL : GLSL.replace('uniform float pvSmo;', 'uniform float pvSmo; uniform float pvHk;')
    .replace('smoothstep(.04, .12, mpp), fin = 0.', 'smoothstep(.04, .12, mpp * pvHk), fin = 0.')
    .replace('smoothstep(.07, .2, mpp), fin = 1. - smoothstep(.01, .035, mpp)', 'smoothstep(.07, .2, mpp * pvHk), fin = 1. - smoothstep(.01, .035, mpp * pvHk)');
  // aggiunge il disegno a un materiale (suolo: MeshStandardMaterial; marciapiede: MeshLambertMaterial)
  const DUMMY = { id: null, mk: null };
  const CIELO = { value: new THREE.Vector3() };   // [sguardo] x, z: lo scorrimento delle nuvole (m); forza
  function dummy() { if (DUMMY.id) return DUMMY; DUMMY.id = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); DUMMY.id.needsUpdate = true; DUMMY.mk = new THREE.DataTexture(new Uint8Array(4), 1, 1); DUMMY.mk.needsUpdate = true; return DUMMY; }
  // [rifinitura suolo] lo stile E (rifinitura_suolo.js): con lo stile la uniform rsK e il disegno; senza, rsK è la costante 0 (lo shader di oggi)
  // [integra1] RS1: il ramo E entra nello shader (con E, o nella cottura dei tasselli: RifSuolo.capace); la manopola rsK di StileE lo accende
  const RS1 = () => typeof RifSuolo !== 'undefined' && RifSuolo.capace;
  const rsPre = () => (RS1() ? RifSuolo.pre() : '#define rsK 0.\n') + (typeof RifSuolo !== 'undefined' ? RifSuolo.GLSL : RS0);
  const rsChiave = () => RS1() ? '|rs' + RifSuolo.ver + (typeof StileE !== 'undefined' ? StileE.chiave() : '') : '';
  const RS0 = 'float rsInk; float rsLuce; float rsRiga(float d, float w){ return 0.; } float rsIso(float x, float w){ return 0.; } vec3 rsSabbia(vec3 c, vec2 p, float m, float w, float d){ return c; }\n';
  function patch(mat, U, chiave) {
    const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r); STAT.comp++; STAT.ok = sh.fragmentShader.includes('#include <map_fragment>');
      Object.assign(sh.uniforms, U); if (QUAL.v === 'leggera') sh.fragmentShader = '#define PV_LITE\n' + sh.fragmentShader;
      if (RS1()) sh.uniforms.rsK = RifSuolo.k;   // [rifinitura suolo] la manopola dal vivo (solo con lo stile E)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + rsPre() + GLSL_HD)
        .replace('#include <map_fragment>', '#include <map_fragment>\n #ifdef USE_MAP\n diffuseColor.rgb = pvDett(diffuseColor.rgb, vPw.xz, diffuse * texture2D(map, vUv, 4.).rgb);\n #else\n diffuseColor.rgb = pvDett(diffuseColor.rgb, vPw.xz, diffuseColor.rgb);\n #endif')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .32, pvWet * pvForza); roughnessFactor = mix(roughnessFactor, roughnessFactor * .75, pvPol * pvForza);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n #ifndef PV_LITE\n normal = normalize(normal + (viewMatrix * vec4(pvTilt.x, 0., pvTilt.y, 0.)).xyz);\n #endif');
      // [rifinitura suolo] il prato del terreno (render.js prato9, già nel testo): con lo stile E i fili a righe fitte (che friggono) a un
      // quinto, e il prato a cespi a due toni col bordo netto e il filo scuro sul bordo del cespo
      if (RS1()) sh.fragmentShader = RifSuolo.hot(sh.fragmentShader);
      if (RS1()) sh.fragmentShader = sh.fragmentShader.replace('vec3 c = base * (k + (bl * .5 - gap * .38) * aa + tuft * .22 * aa2);',
        'float fc9 = max(fwidth(cl), 1e-4), ms9 = smoothstep(.52 - fc9, .52 + fc9, cl); k = mix(k, .8 + ms9 * .17 + (zo - .5) * .2, rsK); vec3 c = base * (k + (bl * .5 - gap * .38) * aa * (1. - .8 * rsK) + tuft * .22 * aa2); c *= 1. - rsIso(cl - .52, 1.1) * .22 * rsK * aa2;');
    };
    mat.customProgramCacheKey = () => (pk ? pk.call(mat) : '') + '|' + chiave + '|' + QUAL.v + rsChiave();
    mat.needsUpdate = true; MATS.add(mat); return mat;
  }
  // [pavimenti] la qualità: 'alta' (il disegno pieno) o 'leggera' (telefoni e qualità bassa: una via per texel, niente grana fine,
  // niente celle di ciottoli, il disegno si spegne prima). In automatico all'avvio; il livello di qualità del gioco la pilota con qualita()
  const QUAL = { v: /[?&]pavleggero\b/.test(typeof location !== 'undefined' ? location.search : '') ? 'leggera' : 'alta' }, MATS = new Set();
  function qualita(q) { if (q === undefined) return QUAL.v; if (q !== 'alta' && q !== 'leggera') return QUAL.v; if (q === QUAL.v) return q; QUAL.v = q; MATS.forEach(m => { m.needsUpdate = true; }); return q; }
  // [texture] la manopola del suolo con grinta (1 di serie; ?notexture: 0; window.__TEX.imposta(0|1) dal vivo per le tavole prima/dopo)
  const TX = { value: typeof location !== 'undefined' && /[?&]notexture\b/.test(location.search) ? 0 : 1 }, FD1 = { value: 1 };
  const FORZA = { value: 1 }, STRU = { value: STRADE ? 1 : 0 }, DBG = { value: 0 }, SMO = { value: SPIGOLI ? 0 : 1 };   // DBG: 1 spegne l'asfalto vissuto, 2 le finiture (per le prove)   // window.__PAV.forza.value = 0 per confrontare dal vivo
  let NZ = null;   // la tessitura di rumore della variante leggera: valori a caso per cella, filtrata, ripetuta
  function nz() { if (NZ) return NZ; const N = 256, a = new Uint8Array(N * N * 4); let sd = 7; for (let i = 0; i < a.length; i++) { sd = (sd * 16807) % 2147483647; a[i] = sd & 255; }
    NZ = new THREE.DataTexture(a, N, N, THREE.RGBAFormat); NZ.wrapS = NZ.wrapT = THREE.RepeatWrapping; NZ.magFilter = NZ.minFilter = THREE.LinearFilter; NZ.generateMipmaps = false; nzMip(NZ, TX.value > 0); NZ.needsUpdate = true; return NZ; }
  // [texture] il rumore con le mipmap (la più vicina, bilineare: un ciclo di filtro come prima): letto ad alta frequenza da lontano (grana, pori,
  // crepe) si media da solo invece di sfarfallare quando la camera si muove. 256 KB → 341 KB
  function nzMip(t, on) { t.minFilter = on ? THREE.LinearMipmapNearestFilter : THREE.LinearFilter; t.generateMipmaps = !!on; }
  function uniforms(b, force) { const d = dummy(); return { ...(HDPV ? { pvHk: window.__HDK || { value: 1 } } : {}), pvNz: { value: nz() }, pvAsf: ASF, pvS2: S2, pvStr: STRU, pvDbg: DBG, pvSmo: SMO, pvId: { value: b ? b.id : d.id }, pvId2: { value: b ? b.id2 : d.id }, pvFi: { value: b ? b.fi : d.id }, pvMk: { value: b ? b.mk : d.mk }, pvBox: { value: b ? b.box : new THREE.Vector4(0, 0, 1, 1) }, pvRes: { value: b ? b.res : new THREE.Vector2(1, 1) }, pvHas: { value: b ? 1 : 0 }, pvForza: FORZA, pvForce: { value: force || 0 }, pvCl: CIELO, pvTx: TX, pvFd: FD1 }; }

  // il suolo di un blocco: le mappe e il materiale (chiamato da buildChunkGen)
  function suolo(mat, tx0, ty0, n, m) { const it = suoloG(mat, tx0, ty0, n, m, null); let r; do r = it.next(); while (!r.done); return r.value; }
  // [scarico] le mappe di un blocco non si ritoccano (il blocco cambiato si rifà): dopo l'invio alla scheda video la copia in memoria se ne va (~25 MB a gioco)
  function libera(t) { if (typeof window !== 'undefined' && window.__PAV_TIENI) return t;   /* [texture] le sonde: la mappa resta leggibile */ t.onUpdate = () => { t.onUpdate = null; if (t.image) t.image.data = null; }; return t; }
  // [fluido] lo stesso a pezzi: cede() vero → cede il passo (render.js buildChunkGen)
  function* suoloG(mat, tx0, ty0, n, m, cede) {
    if (!attivo()) return mat; const key = tx0 / 32 + ',' + ty0 / 32, b = yield* mappeG(tx0, ty0, n, m, cede); BLK.set(key, b); mat.userData.pav = key; mat.userData.pavB = b;
    const U = uniforms(b, 0); dissolvi(mat, U); return patch(mat, U, 'pav1');
  }
  // [texture] il blocco appena arrivato: il disegno del suolo entra in 0,7 s dal primo fotogramma in cui si vede (prima scattava: «il suolo
  // sfocato che diventa piastrelle»). Una uniform per blocco (il materiale è già uno per blocco), il tempo nel suo onBeforeRender
  const FDT = .7;
  function dissolvi(mat, U) {
    if (FDT <= 0 || /[?&]nodissolvi\b/.test(typeof location !== 'undefined' ? location.search : '')) return; const fd = U.pvFd = { value: 0 }; let t0 = -1; const prev = mat.onBeforeRender;
    mat.onBeforeRender = function () { if (prev) prev.apply(this, arguments); if (fd.value >= 1) return; const t = performance.now(); if (t0 < 0) t0 = t; fd.value = Math.min(1, (t - t0) / (FDT * 1000)); if (fd.value >= 1) mat.onBeforeRender = prev || function () {}; };
  }
  function via(mat) { const key = mat && mat.userData.pav, b = mat && mat.userData.pavB; if (!b) return; MATS.delete(mat); b.id.dispose(); b.id2.dispose(); b.fi.dispose(); b.mk.dispose(); if (BLK.get(key) === b) BLK.delete(key); }   // il blocco rifatto ha già messo la sua
  // il marciapiede di un riquadro da 64 m: la stessa mappa del blocco sotto (le file seguono la via, il cordolo sul ciglio)
  function marciapiede(mesh, i, j) {
    if (!attivo()) return; if (i === undefined) { const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const C = A.TS * 32; i = Math.floor(g.boundingSphere.center.x / C); j = Math.floor(g.boundingSphere.center.z / C); }
    const key = i + ',' + j, U = uniforms(null, FAM.lastre), mat = patch(mesh.material.clone(), U, 'pav1m'); mesh.material = mat;
    mesh.onBeforeRender = () => { const b = BLK.get(key); if (b) { U.pvId.value = b.id; U.pvId2.value = b.id2; U.pvFi.value = b.fi; U.pvMk.value = b.mk; U.pvBox.value = b.box; U.pvRes.value = b.res; U.pvHas.value = 1; } else U.pvHas.value = 0; };
  }

  // ---------------- 4. L'APPOGGIO: chi è posato a terra lascia l'ombra di contatto nel suolo; e la misura del piede ----------------
  const _b = typeof THREE !== 'undefined' ? new THREE.Box3() : null, _s = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
  // posa: se vero e l'oggetto è piccolo e libero, rende quanto abbassarlo (galleggia di 2,5-12 cm: tocca terra nel punto più basso) o
  // alzarlo (negativo: sepolto di 10-35 cm anche lì); render.js lo sposta prima di fonderlo. I pezzi fissi (porte, gradini, reti) no
  const POSA = { giu: 0, su: 0 };
  function oggetto(obj, nome, posa) {
    if (!attivo() || !obj) return 0; _b.setFromObject(obj); if (_b.isEmpty()) return 0; _b.getSize(_s);
    const cx = (_b.min.x + _b.max.x) / 2, cz = (_b.min.z + _b.max.z) / 2, gh = A.groundH(cx, cz), dy = _b.min.y - gh;
    if (_s.y < .25 || _s.x * _s.z < .06 || Math.max(_s.x, _s.z) > 9 || dy > .35 || dy < -.5) return 0;
    // il suolo sotto l'impronta: il punto più basso e il più alto (al centro e ai quattro angoli, appena dentro)
    // [disposizione] per una cosa girata (non a squadra) gli angoli veri del piede, dalla scatola nel suo riferimento: quelli della scatola del
    // mondo stanno fuori dal piede (fino a mezzo metro per una recinzione in diagonale) e sul pendio trovavano un suolo più basso: la cosa affondava
    let P = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, c]) => [cx + a * _s.x * .45, cz + c * _s.z * .45]);
    if (!obj.parent && Math.abs(Math.sin(2 * obj.rotation.y)) > .02 && typeof THREE !== 'undefined') { const pp = obj.position.clone(), qq = obj.quaternion.clone(), L = new THREE.Box3(); obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.updateMatrixWorld(true); L.setFromObject(obj); obj.position.copy(pp); obj.quaternion.copy(qq); obj.updateMatrixWorld(true);
      if (!L.isEmpty()) { const co = Math.cos(obj.rotation.y), sn = Math.sin(obj.rotation.y), mx = (L.min.x + L.max.x) / 2, mz = (L.min.z + L.max.z) / 2, hx = (L.max.x - L.min.x) * .45, hz = (L.max.z - L.min.z) * .45;
        P = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, c]) => { const lx = mx + a * hx, lz = mz + c * hz; return [pp.x + lx * co + lz * sn, pp.z - lx * sn + lz * co]; }); } }
    let g0 = gh, g1 = gh; P.forEach(([x, z]) => { const h = A.groundH(x, z); if (h < g0) g0 = h; if (h > g1) g1 = h; });
    let su = _b.min.y - g0;   // > 3 cm: c'è luce sotto anche nel punto più basso; < -10 cm: sepolto anche lì
    let mv = 0; if (posa && Math.max(_s.x, _s.z) < 3.5) { if (su > .025 && su <= .12) { mv = su - .005; POSA.giu++; } else if (su < -.1 && su > -.35) { mv = su + .02; POSA.su++; } }
    if (MIS.length < 60000) { const flag = su > .03 || su < -.1; MIS.push([nome || obj.name || (flag ? chi() : ''), +cx.toFixed(2), +cz.toFixed(2), +(su - mv).toFixed(3), +_s.y.toFixed(2), +(g1 - g0).toFixed(3), +su.toFixed(3)]); }   // [.., dopo la posa, altezza, pendenza sotto, prima della posa]
    su -= mv; if (su > .12 || Math.max(_s.x, _s.z) > 3.2 || _s.y > 3.5) return mv;   // sospeso (su un davanzale, un tavolo), o grande e aperto (gru, tettoie): niente ombra a terra
    const f = Math.min(.7, .4 + _s.y * .1) * (Math.max(_s.x, _s.z) > 1.6 ? .7 : 1);   // più alto, più ombra; i lunghi (panche, banchi) più leggera
    ombra(cx, cz, _s.x / 2, _s.z / 2, f);
    return mv;
  }
  // chi l'ha messo: la prima funzione di render.js sopra addStatic (solo per i casi segnati: costa)
  function chi() { const st = (new Error().stack || '').split('\n').map(l => (l.match(/at (?:Object\.)?([\w$]+) /) || [])[1]).filter(Boolean); const i = st.findIndex(f => f === 'addStatic'); return (i >= 0 ? st.slice(i + 1).find(f => !/^(place|at1|put|G0|add)$/.test(f)) : st[3]) || '?'; }
  function ombra(cx, cz, rx, rz, f) {
    if (!attivo()) return; const C = A.TS * 32, ks = new Set(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => ks.add(Math.floor((cx + a * (rx * 1.18 + .2)) / C) + ',' + Math.floor((cz + b * (rz * 1.18 + .2)) / C)));
    ks.forEach(k => { (OMB.get(k) || OMB.set(k, []).get(k)).push([cx, cz, rx, rz, f]); if (BLK.has(k)) { DIRTY.add(k); if (!dirtyT) dirtyT = setTimeout(() => { dirtyT = null; DIRTY.forEach(k2 => { const [i, j] = k2.split(',').map(Number); A.dirtyAt((i + .5) * C, (j + .5) * C); }); DIRTY.clear(); }, 400); } });
  }
  // la misura: chi galleggia e chi affonda (rispetto al punto più basso di groundH sotto l'impronta); i gradini scendono apposta sotto terra (la fondazione)
  function misura(soglia) {
    const s = soglia || .03, su = MIS.filter(q => q[3] > s && q[3] <= .12), giu = MIS.filter(q => q[3] < -.1 && q[0] !== 'gradino'), per = L => { const o = {}; L.forEach(q => { const k = q[0] || '?'; o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 25); };
    const su0 = MIS.filter(q => q[6] > s && q[6] <= .12).length, giu0 = MIS.filter(q => q[6] < -.1 && q[0] !== 'gradino').length;
    return { primaDellaPosa: { galleggiano: su0, affondano: giu0 }, posati: POSA, oggetti: MIS.length, galleggiano: su.length, affondano: giu.length, perNomeSu: per(su), perNomeGiu: per(giu), esempiSu: su.slice(0, 20), esempiGiu: giu.slice(0, 20), tutti: MIS };
  }
  // [strade] LE RUOTE: quanto un punto sta sulle traiettorie delle ruote (0-1), per consumare la vernice dove si passa
  let RH = null;
  function ruote(x, z) {
    if (!strade()) return 0; if (!RH) { RH = new Map(); vieTutte().forEach(rd => { if (rd.kind === 'vicolo' || rd.kind === 'sterrato') return; const P = rd.pts;
      for (let k = 0; k < P.length - 1; k++) { const kx = Math.floor((P[k][0] + P[k + 1][0]) / 16), kz = Math.floor((P[k][1] + P[k + 1][1]) / 16), key = kx * 4096 + kz; (RH.get(key) || RH.set(key, []).get(key)).push([P[k][0], P[k][1], P[k + 1][0], P[k + 1][1], rd.w / 2]); } }); }
    let best = 9, hw = 0; const kx = Math.floor(x / 8), kz = Math.floor(z / 8);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) (RH.get((kx + a) * 4096 + kz + b) || []).forEach(([ax, az, bx, bz, h]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d - h < best - hw) { best = d; hw = h; } });
    if (best > hw) return 0; const lane = Math.abs(best - hw * .5), g = u => Math.exp(-u * u);
    return Math.min(1, g((lane - .8) / .28) + (hw < 2.6 ? g(best / .3) : 0));
  }
  // [strade] LA VERNICE: il materiale delle strisce (segnaletica.js) legge la grana dell'asfalto e le crepe a ragnatela sotto, si scrostata
  // a chiazze; da lontano resta piena. Stessa scala mondo dello shader del suolo
  function vernice(mat) {
    if (!STRADE) return mat; const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); sh.uniforms.pvNz = { value: nz() };
      if (QUAL.v === 'leggera') sh.fragmentShader = '#define PV_LITE\n' + sh.fragmentShader;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw = (modelMatrix * vec4(transformed, 1.)).xyz;');
      if (RS1()) sh.uniforms.rsK = RifSuolo.k;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;\n' + rsPre() + GLSL_FN)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 p = vPw.xz; vec2 fw = fwidth(p); float mpp = max(max(fw.x, fw.y), 1e-4), lod = 1. - smoothstep(.05, .16, mpp);
            float pg = pvN(p * 9.) * .6 + pvN(p * 17.) * .4, gr = step(.9, pvH(floor(p * 24.) + 7.)) - step(pvH(floor(p * 24.) + 3.), .07);
            diffuseColor.rgb *= mix(1., .86 + pg * .2 - gr * .12, lod * (1. - rsK));   // la grana sotto la vernice   [rifinitura suolo] con lo stile E la vernice piena e pulita
            float sc = smoothstep(.58, .78, pvN(p * 1.6 + 3.) * .7 + pvN(p * 7.) * .3), fresca = step(.86, pvH(floor(p / 6.)));
            if (rsK > 0.) { float sn = pvN(p * 1.1 + 3.) * .8 + pvN(p * 3.3) * .2, fs = max(fwidth(sn), 1e-4); sc = mix(sc, smoothstep(.7 - fs, .7 + fs, sn), rsK); }   // le scrostature: poche, larghe, col bordo netto
            #ifndef PV_LITE
            float rg = pvRagno(p, mpp) * smoothstep(.62, .8, pvN(p * .23 + 41.));
            #else
            float rg = 0.;
            #endif
            diffuseColor.a *= mix(1., (1. - sc * mix(.75, .95, rsK) * (1. - fresca)) * (1. - rg * .9 * (1. - rsK)), lod); diffuseColor.rgb *= 1. + fresca * .06; }`);
    };
    mat.customProgramCacheKey = () => (pk ? pk.call(mat) : '') + '|vern1|' + QUAL.v + rsChiave(); mat.needsUpdate = true; MATS.add(mat); return mat;
  }
  // la sonda: cosa dice la mappa in (x, z)
  const STAT = { comp: 0, ok: null };
  function sonda(x, z) { const C = A.TS * 32, key = Math.floor(x / C) + ',' + Math.floor(z / C), b = BLK.get(key); if (!b) return { key, blocco: false, blocchi: BLK.size, STAT };
    const i = Math.floor((x - b.box.x) / b.box.z * b.res.x), j = Math.floor((z - b.box.y) / b.box.w * b.res.y), d = b.id.image.data, o = (j * b.res.x + i) * 4; if (!d) return { key, blocco: true, liberata: true, STAT }; const pk = d[o + 3];
    return { key, s: d[o], v: d[o + 1], th: d[o + 2], rf: pk % 16, gf: Math.floor(pk / 16) % 16, hw: Math.floor(pk / 256) / 8, blocchi: BLK.size, STAT }; }
  const API = { piazzolaPiccola: (tx, ty) => !!A && piazzolaPiccola(tx, ty), TX, tx: TX, U: { 'PAV.tx': TX },   /* [texture] la manopola (render.js la mette fra le uniform dei tasselli) */ S2,   /* [strade2] window.__PAV.S2.value: 1 con ?strade2 (dal vivo per confrontare) */ CIELO,   /* [sguardo] l'ombra delle nuvole: render.js la muove */ SPIGOLI, STRU, DBG, strade, ruote, quota: (x, z) => A && A.quota ? A.quota(x, z) : null, vernice, cucite: () => (vieTutte(), CUCITE), vie: B => ON ? vieTutte(B) : B.roads, qualita, sonda, STAT, __mappe: mappe, __patch: patch, __uniforms: uniforms, get on() { return ON; }, init, attivo, piatto, suolo, suoloG, via, marciapiede, oggetto, ombra, misura, FAM, forza: FORZA, blocchi: BLK };
  if (typeof window !== 'undefined') window.__PAV = API;
  // [texture] le sonde (strumenti/texture_tavola.js): prima (0) e dopo (1) nello stesso fotogramma; le erbacce (erbacce.js) seguono
  if (typeof window !== 'undefined') window.__TEX = { k: TX, imposta(on) { TX.value = on ? 1 : 0; if (NZ) { nzMip(NZ, on); NZ.needsUpdate = true; } if (window.__ERBACCE && window.__ERBACCE.imposta) window.__ERBACCE.imposta(on); return TX.value; },
    stato() { return { k: TX.value, qual: QUAL.v, erbacce: window.__ERBACCE ? { on: window.__ERBACCE.on, ciuffi: window.__ERBACCE.ciuffi, vivi: window.__ERBACCE.vivi, err: window.__ERBACCE.err } : null }; } };
  return API;
})();
if (typeof window !== 'undefined') window.Pavimenti = Pavimenti;
