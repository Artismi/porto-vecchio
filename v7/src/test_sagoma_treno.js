// [ferrovia] LA SAGOMA DEL TRENO: cd v7/src && node test_sagoma_treno.js
// Il committente, sulla foto della ferrovia: «le passerelle passano direttamente dove passa il treno», «si sovrappone con le rotaie».
// Lungo tutta la linea (game.js layout().rail: un punto ogni metro con la quota del ferro), nei 2,5 m dall'asse e sotto i 5,5 m sopra il ferro:
// 1) nessuna passerella fra i tetti (tetti.js PLANKS); 2) nessuna casa (le caselle del lotto); 3) nessun pezzo che non sia della ferrovia
// (pezzi del mondo: il sottopasso, il passaggio a livello, i binari e i carri sono della linea); 4) le scale dei tetti col piede fuori.
// Le piante (il piano del verde e il verde di città) le prova test_vegetazione.js (sezione 8).
process.env.PV_CITTANUOVA = '1';
global.World = require('./world_cittanuova.js'); global.Interior = require('./interiors.js');
global.Game = require('./game.js'); global.Risacca = require('./risacca.js'); global.Popolo = require('./popolo.js'); global.Azioni = require('./azioni.js');
global.Economia = require('./economia.js'); global.Fazioni = require('./fazioni.js'); global.Soldi = require('./soldi.js'); global.Oggetti = require('./oggetti.js');
global.Livelli = require('./livelli.js'); global.Sottosuolo = require('./sottosuolo.js'); global.Tetti = require('./tetti.js');
const G = Game, T = Tetti, TS = G.TS, P = (G.layout().rail || {}).pts || [];
let ko = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  NO  ') + m); if (!c) ko++; };
ok(P.length > 100, `la linea: ${P.length} m`);
const H = new Map(); P.forEach((q, i) => { const k = Math.floor(q[0] / 8) * 65536 + Math.floor(q[1] / 8); (H.get(k) || H.set(k, []).get(k)).push(i); });
const asse = (x, y) => { let b = null; for (let i = Math.floor(x / 8) - 1; i <= Math.floor(x / 8) + 1; i++) for (let j = Math.floor(y / 8) - 1; j <= Math.floor(y / 8) + 1; j++) for (const k of H.get(i * 65536 + j) || []) { if (k >= P.length - 1) continue; const A = P[k], B = P[k + 1], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / l2)), d = Math.hypot(A[0] + dx * t - x, A[1] + dy * t - y); if (!b || d < b.d) b = { d, h: A[2] + (B[2] - A[2]) * t }; } return b; };
// 1) le passerelle
const pas = T.PLANKS.filter(Q => { const h = Math.min(T.roofRule(G.BUILDINGS[Q.a]), T.roofRule(G.BUILDINGS[Q.b])); for (let s = 0; s <= Q.L; s += .25) for (const t of [-Q.hw, 0, Q.hw]) { const q = asse(Q.x0 + Q.ox * s + Q.px * t, Q.y0 + Q.oy * s + Q.py * t); if (q && q.d < 2.5 && h < q.h + 5.5) return true; } return false; });
ok(pas.length === 0, `nessuna passerella dei tetti nella sagoma del treno (${pas.length}; passerelle in tutto ${T.PLANKS.length})`);
// 2) le case
const resta = new Set(((G.MAP.world.binariCase || {}).restano || []).map(r => r.id)), case_ = [];
G.BUILDINGS.forEach(b => { if (b.pezzo || b.lighthouse || b.isola || resta.has(b.id)) return; let dm = 1e9; for (let ty = b.y; ty < b.y + b.h; ty++) for (let tx = b.x; tx < b.x + b.w; tx++) for (const [u, v] of [[.1, .1], [.9, .1], [.1, .9], [.9, .9], [.5, .5]]) { const q = asse((tx + u) * TS, (ty + v) * TS); if (q) dm = Math.min(dm, q.d); } if (dm < 2.5) case_.push(b.id + ' a ' + dm.toFixed(1) + ' m'); });
ok(case_.length === 0, `nessuna casa nella sagoma del treno (${case_.length}) ${case_.slice(0, 5).join(', ')}`);
console.log(`     tolte dalla linea: ${JSON.stringify((G.MAP.world.binariCase || {}).tolte || [])}; restano (col nome): ${JSON.stringify((G.MAP.world.binariCase || {}).restano || [])}`);
// 3) i pezzi
const LINEA = /binari|locomotiva|carro|passaggio_livello|sottopasso|parapetto|stazione|banchina/, pz = (G.MAP.world.pezzi || []).filter(p => !LINEA.test(p.tipo)).filter(p => { const q = asse(p.x, p.y); return q && q.d < 2.5; });
ok(pz.length === 0, `nessun pezzo del mondo nella sagoma del treno (${pz.map(p => p.tipo + ' ' + p.nome).join(', ')})`);
// 4) le scale dei tetti
const lad = T.LADDERS.filter(L => { const q = asse(L.fx, L.fy); return q && q.d < 2.5; });
ok(lad.length === 0, `nessuna scala dei tetti col piede nella sagoma (${lad.length})`);
console.log(ko ? `\n${ko} controlli NON passati` : '\ntutto a posto'); process.exit(ko ? 1 : 0);
