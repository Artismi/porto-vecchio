// [suolo] L'INVENTARIO DELLE GIUNZIONI DEL SUOLO (squadra/suolo/ANALISI.md), senza browser: i piani dei pezzi della città (W.pezzi: il pavimento
// dei portici, il selciato del lavatoio, la piattaforma del pozzo, il gradino delle fontane, il piede delle scalinate e delle scale dei gradoni)
// contro il terreno che li circonda (W.vh, i vertici del suolo che render.js disegna, sui due triangoli della casella). Per ogni piano: la
// quota del piano, il terreno lungo il bordo (30 cm fuori), il SALTO più alto (il piano sopra il terreno: un bordo che si vede) e il SEPOLTO
// (il terreno sopra il piano: il suolo che passa dentro la lastra, la lastra che sparisce a pezzi). Più i gradini delle porte.
//   node strumenti/suolo_inventario.js [--json]      (da v7)
'use strict';
const path = require('path'), src = path.join(__dirname, '..', 'src');
const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
global.World = require(path.join(src, 'world_cittanuova.js')); global.Interior = require(path.join(src, 'interiors.js')); global.Game = require(path.join(src, 'game.js'));
console.log = log; console.warn = warn;
const G = Game, W = G.MAP.world, TS = W.TS, GW = W.GW, VW = GW + 1;
const VH = (i, j) => W.vh[j * VW + i];
const terr = (x, z) => { const fx = x / TS, fz = z / TS, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h00 = VH(i, j), h10 = VH(i + 1, j), h01 = VH(i, j + 1), h11 = VH(i + 1, j + 1);
  return u <= v ? h00 + (h11 - h01) * u + (h01 - h00) * v : h00 + (h10 - h00) * u + (h11 - h10) * v; };   // come render.js marciapiedi38 terr()
const pzW = (p, lx, lz) => { const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0); return [p.x + lx * c + lz * s, p.y - lx * s + lz * c]; };
// i piani: [nome, x0, x1, z0, z1 (nel riferimento del pezzo), spessore sopra q]
const PIANI = {
  portico: p => { const o = p.opz || {}, L = (o.campate || 6) * (o.campata || 4), P = o.profondita || 4; const a = (o.y0 || 0) + .15, sl = o.salita || 0; return [['pavimento del portico', 0, L, -.25 - (P + .5) / 2, -.25 + (P + .5) / 2, lx => Math.max(.15, a + sl * Math.max(0, Math.min(1, lx / L)))]]; },   // [suolo] inclinato come la via (8b)
  lavatoio: p => { const L = (p.opz || {}).L || 6, xc = L / 2 + .6; return [['selciato del lavatoio', xc - (L + 3.2) / 2, xc + (L + 3.2) / 2, -2.5, 2.5, .08]]; },
  pozzo: p => { const R = ((p.opz || {}).r || .8) + .8; return [['piattaforma del pozzo', -R * .92, R * .92, -R * .92, R * .92, .15]]; },
  fontana: p => { const R = ((p.opz || {}).r || 2.2) + .5; return [['gradino della fontana', -R * .92, R * .92, -R * .92, R * .92, .18]]; },
  scalinata: p => { const o = p.opz || {}, H = o.dislivello || 8, n = Math.max(1, Math.ceil(H / .17)), w = o.w || 4; return [['primo gradino della scalinata', 0, .36, -w / 2, w / 2, H / n]]; },
  gradone: p => { const o = p.opz || {}; if (!o.scala || !o.scalaX) return []; const W2 = 1.8, za = o.h * .12 * .5; const D = (o.yb || 0) - ((o.fondo || 0) + .15), ne = !process.env.PRIMA && D >= .12 ? Math.ceil(D / .17) : 0, xi = o.scalaX[0] - ne * .3, top = ne ? (o.yb || 0) - (ne - 1) * D / ne : (o.yb || 0) + o.hs / Math.max(1, o.n);
    return [['piede della scala del gradone', xi - 1, xi - .1, za + .2, za + W2 - .2, top, true]]; },   // con i gradini del piede (pezzi_citta.js gradiniPiede): l'ultimo sul terreno davanti; PRIMA=1: senza   // [suolo] il primo gradino sul terreno davanti (dentro la striscia)
};
const out = [];
(W.pezzi || []).forEach(p => { const f = PIANI[p.tipo]; if (!f || p.q === undefined) return;
  f(p).forEach(([nome, x0, x1, z0, z1, h0, dentro]) => { const hF = typeof h0 === 'function' ? h0 : () => h0, top = p.q + hF(x0); let salto = -9, sepolto = -9, nS = 0, nP = 0;
    const per = []; for (let t = 0; t <= 1.0001; t += .05) { per.push([x0 + (x1 - x0) * t, z0 - .3], [x0 + (x1 - x0) * t, z1 + .3]); per.push([x0 - .3, z0 + (z1 - z0) * t], [x1 + .3, z0 + (z1 - z0) * t]); }
    if (dentro) { per.length = 0; for (let a = 0; a <= 1.0001; a += .25) for (let b = 0; b <= 1.0001; b += .25) per.push([x0 + (x1 - x0) * a, z0 + (z1 - z0) * b]); }   // il piede: il terreno davanti, non il bordo
    per.forEach(([lx, lz]) => { const [x, z] = pzW(p, lx, lz), g = terr(x, z); salto = Math.max(salto, p.q + hF(Math.max(x0, Math.min(x1, lx))) - g); nP++; });
    for (let a = .1; a < .91; a += .2) for (let b = .1; b < .91; b += .2) { const lx = x0 + (x1 - x0) * a, [x, z] = pzW(p, lx, z0 + (z1 - z0) * b), g = terr(x, z), t = p.q + hF(lx); sepolto = Math.max(sepolto, g - t); if (g - t > .02) nS++; }
    out.push({ tipo: p.tipo, nome: p.nome || '', pezzo: nome, x: +p.x.toFixed(1), y: +p.y.toFixed(1), q: p.q, top: +top.toFixed(2), fine: +(p.q + hF(x1)).toFixed(2), salto: +salto.toFixed(2), sepolto: +sepolto.toFixed(2), puntiSepolti: nS }); }); });
// i portici della stessa fila: il gradino fra due pavimenti vicini
const PO = out.filter(o => o.tipo === 'portico').sort((a, b) => a.x - b.x), gradiniPortici = [];
for (let i = 1; i < PO.length; i++) if (Math.abs(PO[i].y - PO[i - 1].y) < 1) gradiniPortici.push(+(PO[i].top - PO[i - 1].fine).toFixed(2));
// i gradini delle porte (render.js, città nuova): quante porte e botteghe, e quante su un suolo in pendenza (più di 12 cm sotto la soglia di 1,7 m)
let porte = 0; (G.BUILDINGS || []).forEach(b => { if (b.door) porte++; if (b.shopFront && b.shopFront.door) porte++; });
if (process.argv.includes('--json')) { log(JSON.stringify({ piani: out, gradiniPortici, porte }, null, 1)); process.exit(0); }
const per = {}; out.forEach(o => { const k = o.pezzo; per[k] = per[k] || { n: 0, salto12: 0, sepolti: 0, saltoMax: 0, sepoltoMax: 0 }; const q = per[k]; q.n++; if (o.salto > .12) q.salto12++; if (o.puntiSepolti) q.sepolti++; q.saltoMax = Math.max(q.saltoMax, o.salto); q.sepoltoMax = Math.max(q.sepoltoMax, o.sepolto); });
log('piano                              n   bordo>12cm  sepolti  bordo max  sepolto max');
Object.entries(per).forEach(([k, q]) => log(k.padEnd(34), String(q.n).padStart(3), String(q.salto12).padStart(9), String(q.sepolti).padStart(8), (q.saltoMax.toFixed(2) + ' m').padStart(10), (q.sepoltoMax.toFixed(2) + ' m').padStart(11)));
log('gradini fra due portici vicini (m, il capo del secondo meno la fine del primo):', gradiniPortici.join(' '));
log('porte e botteghe coi gradini di marmo (render.js 18025):', porte);
out.filter(o => o.salto > .25 || o.puntiSepolti).forEach(o => log('  ', o.pezzo, o.nome, o.x, o.y, 'piano', o.top, 'bordo', o.salto, 'sepolto', o.sepolto, '(' + o.puntiSepolti + '/25)'));
