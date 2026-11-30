/* ================= PEZZI DELLA CITTÀ: la libreria dei pezzi urbani grandi che fanno leggere le epoche =================
   [pezzi_citta] Campanili, portici, torri, tettoie, stazioni, binari, moli, bastioni, mura, sopraelevate, Vele, gradoni, pozzi, posti di
   blocco: i pezzi che nessuna casa a schiera può raccontare. Parametrici (lunghezze, campate, piani, lato dell'apertura), con le misure
   vere in metri, e NON posati: chi fa i volumi della città (world_cittanuova.js) li prende da qui e li mette al loro posto.
   Convenzioni, uguali per tutti i pezzi:
     - la base sta a y = 0 (il piano di posa; dove l'origine è sotto il piano, come il fossato, lo dice userData.quotaPosa);
     - la lunghezza corre lungo +X a partire da x = 0 (i segmenti si accostano traslando di L); il fronte guarda +Z (il lato della strada,
       del mare, del binario), il retro sta verso −Z; l'asse di simmetria sta su x = L/2 dove ha senso;
     - tutte le parti si toccano (grafo di contatto connesso: lo controlla strumenti/pezzi_check.js) e nulla galleggia;
     - 2-5 materiali condivisi per genere (tufo, travertino, pietra, ghisa, cemento, ferro, maioliche...) presi da mat(): chi posa molte
       copie dello stesso pezzo può fondere le mesh per materiale, come fa Superfici.unisci;
     - opzioni.lod = 'basso' toglie smussi, conci, ringhiere fini e lampade: la stessa sagoma con un decimo dei triangoli, per la distanza.
   PezziCitta.make(tipo, opzioni) → THREE.Group (userData: { tipo, opzioni, misure: [L, H, P] });  PezziCitta.TIPI;  PezziCitta.DOC[tipo]
   dice le opzioni con i valori di base. Niente marchi veri: solo nomi dell'isola. */
var PezziCitta = (function () {
  'use strict';
  if (typeof THREE === 'undefined') return null;
  const PI = Math.PI, HP = PI / 2;
  // [integra1] RC: la rifinitura entra (cottura dei tasselli o stile E). Le tinte E sono varianti dei materiali (StileE.colore: rcE nei userData),
  // le righe delle scale materiali solo di E (StileE.soloE), l'usura e il tono delle vesti dietro la manopola rcK: A resta com'era
  const RC = typeof RifCostruito !== 'undefined' && RifCostruito && RifCostruito.capace ? RifCostruito : null, SE = RC && typeof StileE !== 'undefined' ? StileE : null;
  // ---------------- tavolozza: pochi materiali condivisi per genere ----------------
  const COL = {
    tufo: '#b2a283', tufoScuro: '#958667', carparo: '#c2a167', carparoScuro: '#a1834f',   /* [rocca2] il carparo dorato del castello a mare */ travertino: '#ddd3bb', travertinoScuro: '#b4a990',   /* [pezzi2] il tufo vero, grigio-giallo spento (era #c9a86a) */ travertinoChiaro: '#ece4d0', intradosso: '#a89e88', tenda: '#d8ccb0', tendaRossa: '#a8483a', tapparella: '#cbc2aa',   // [facciate2]
    pietra: '#8d8378', pietraScura: '#6e665c', pietraChiara: '#a9a090',   // la pietra di zoccoli, cornici, chiavi di volta (era finita nel commento qui sopra)
    ghisa: '#2f4a3a', cemento: '#9a968e', cementoScuro: '#7c7873', ferro: '#4a4c50', ferroScuro: '#2e3034', ruggine: '#7a4a30',
    maiolica: '#2e7d5a', intonaco: '#d3c5a3', calce: '#ddd7c8', intonacoRosso: '#b5604a', ocra: '#c29a5e', coppi: '#8f6656', tegole: '#9b5a3c', legno: '#7a5a38',
    vetro: '#7fa3b8', asfalto: '#4a4a48', massicciata: '#7d7467', terra: '#8b7355', acqua: '#3f6f7a', bianco: '#e8e4da', rosso: '#b8322a',
    buio: '#1c1a18', naso: '#f2e6c8', acquaFonda: '#1d4a58', acquaLuce: '#bfe6ec', lampada: '#ffe9b0', verde: '#3e6b3a', ottone: '#b08d4a', alluminio: '#b9bcc0', arancio: '#d8772a', giallo: '#e3b23c', blu: '#2a4a7a',
    zinco: '#8c9298', piombo: '#64676a', castano: '#6a3d2c', castanoScuro: '#4a2c22', isabella: '#d6c49a', erba: '#6f7a4a', rotaia: '#8a8580',
    mattone: '#9a5a40', lamiera: '#7d8288', intonacoGrigio: '#b9b4aa', azzurro: '#8fb0c0', verdeScuro: '#2c3d2e', corda: '#b8a27a', legnoScuro: '#5a4028', tela: '#a8936a'
  };
  const MC = {};
  const VSU3_P = typeof location !== 'undefined' && /[?&]vecchiosuolo3\b/.test(location.search);   // [suolo] la veste dei piani com'era
  function mat(nome) {
    if (MC[nome]) return MC[nome];
    const o = { color: COL[nome] || nome, roughness: .85, metalness: 0 };
    const solo = RC && /^(naso|buio)E$/.test(nome); if (solo) o.color = COL[nome.slice(0, -1)];   // [integra1] i pezzi solo di E (le righe delle scale)
    const tE = RC && !solo && !/vetro|acqua|lampada|faro|neon|vapore|naso|buio/.test(nome) ? RC.tinta(o.color, null, .6) : null;   // [rifcostruito] la tavolozza unica (in E)
    if (/ferro|ghisa|ruggine|alluminio|ottone|zinco|rotaia|lamiera/.test(nome)) Object.assign(o, { roughness: .5, metalness: .25 });   // (metallo pieno senza riflessi attorno viene nero)
    if (nome === 'vetro') Object.assign(o, { roughness: .2, metalness: .1, transparent: true, opacity: .7 });
    if (nome === 'acqua') Object.assign(o, { roughness: .15, metalness: .05, transparent: true, opacity: .8 });
    if (nome === 'acquaFonda') Object.assign(o, { roughness: .08, metalness: .1 });
    if (nome === 'acquaLuce') Object.assign(o, { roughness: .2, emissive: '#6aa8b4', emissiveIntensity: .25, transparent: true, opacity: .55, depthWrite: false });
    if (nome === 'lampada') Object.assign(o, { emissive: '#ffd890', emissiveIntensity: .8 });
    if (nome === 'rosso') Object.assign(o, { roughness: .6 });
    if (nome === 'faro') Object.assign(o, { color: '#ff3a2a', emissive: '#ff2a1a', emissiveIntensity: 1 });   // la lampada rossa in cima alle antenne
    if (nome === 'neon') Object.assign(o, { color: '#5ab8ff', emissive: '#3a8aff', emissiveIntensity: .9 });
    if (nome === 'vapore') Object.assign(o, { color: '#e8e6e0', roughness: 1, transparent: true, opacity: .35, depthWrite: false });   // [mappa_compatta] il pennacchio della grata
    if (NOTTE[nome]) Object.assign(o, NOTTE[nome]);   // [pezzi2] le finestre accese, i quadranti e la cella: chi posa ne regola l'emissione con la notte
    const m = new THREE.MeshStandardMaterial(o); m.name = nome; veste(m, nome);
    if (tE && tE !== o.color && !(NOTTE[nome] && NOTTE[nome].color)) { if (SE) SE.colore(m, tE); else m.color.set(tE); } if (solo && SE) { m.name = nome.slice(0, -1); SE.soloE(m); }   // [integra1]
    return (MC[nome] = m);
  }
  /* [pezzi2] LE VESTI DEI MATERIALI: niente tinte piatte. Ogni materiale di un genere murario porta il suo disegno in coordinate di mondo
     (calcolato nel frammento, nessuna texture e nessuna chiamata in più: le mesh si fondono per materiale come prima):
       conci   tufo, travertino, mattone: corsi coi giunti incassati (il rilievo lo fa la normale perturbata), ogni concio il suo tono, la
               grana porosa, qualche pietra mancante (buio nel muro);
       pietra  pietra grigia: blocchi grandi in verticale, lastre squadrate in piano (camminamenti, basolati, copertine);
       liscia  cornici, conci lavorati, cordoni: solo il tono che vaga, la grana e lo sporco (un giunto a caso sui pezzi piccoli stona);
       intonaco l'intonaco a calce che vaga di tono, i rappezzi più chiari, le scrostature che lasciano vedere il tufo coi suoi corsi;
       cemento le tavole della cassaforma, i fori dei distanziatori, le riprese di getto;  metallo la vernice che salta, la ruggine;
       lamiera le onde (lungo la falda, orientate dalla normale), il bianco dello zinco che si ossida;  coppi i canali e i corsi, i coppi
               nuovi a macchie e i licheni;  legno le tavole;  vetro le lastre fra i regoli;  terra la terra battuta a chiazze.
     L'USURA (sui generi murari): l'umido e il muschio alla base, le colature sotto il bordo di cima, le croste nere sotto le cornici
     (dove la pioggia non lava), i licheni e lo sporco sulle facce in piano. Per sapere dov'è la base e dov'è la cima ogni mesh vestita
     porta nell'attributo uv l'altezza sopra il piano di posa (u) e la distanza dal bordo di cima della mesh (v): lo scrive make() alla
     fine (vestiUV), e [posa] in render.js lo conserva fondendo. I giunti svaniscono con la distanza (fwidth): niente luccichio da lontano. */
  const NOTTE = {
    finestraAccesa: { color: '#2a2722', roughness: .3, emissive: '#ffb45a', emissiveIntensity: .04 },   // di giorno vetro scuro, di notte la stanza accesa
    quadrante: { color: '#ece6d4', roughness: .5, emissive: '#fff0c0', emissiveIntensity: .04 },           // il quadrante dell'orologio illuminato da dietro
    cella: { color: '#3a2e22', roughness: .9, emissive: '#ffc070', emissiveIntensity: .04 }                 // il fondo della cella campanaria
  };
  COL.persiana = '#41584a';   // [pezzi2] le persiane di legno verde, con le stecche (genere lamelle)
  const VESTI = {
    tufo: { g: 'conci', rh: .35, rl: .62, gi: .02, tono: .34, manca: .003, u: 1 }, carparo: { g: 'conci', rh: .42, rl: .82, gi: .018, tono: .3, manca: .002, u: 1 }, carparoScuro: { g: 'conci', rh: .42, rl: .82, gi: .018, tono: .28, manca: .003, u: 1 }, tufoScuro: { g: 'conci', rh: .35, rl: .62, gi: .02, tono: .3, manca: .004, u: 1 },
    travertino: { g: 'conci', rh: .6, rl: 1.2, gi: .009, tono: .1, manca: 0, u: .45 }, travertinoScuro: { g: 'conci', rh: .6, rl: 1.2, gi: .009, tono: .1, manca: 0, u: .45 },
    mattone: { g: 'conci', rh: .075, rl: .26, gi: .011, tono: .34, manca: .006, u: .8 },
    pietra: { g: 'pietra', rh: .5, rl: 1.05, gi: .016, tono: .16, la: .62, u: .8 }, pietraScura: { g: 'pietra', rh: .5, rl: 1.05, gi: .016, tono: .16, la: .62, u: .8 },
    pietraChiara: { g: 'liscia', tono: .14, u: .8 }, travertinoChiaro: { g: 'liscia', tono: .08, u: .4 }, intradosso: { g: 'liscia', tono: .1, u: .3 },
    intonaco: { g: 'intonaco', u: 1 }, intonacoRosso: { g: 'intonaco', u: 1 }, intonacoGrigio: { g: 'intonaco', u: .9 }, ocra: { g: 'intonaco', u: 1 }, calce: { g: 'intonaco', u: .8 },
    cemento: { g: 'cemento', u: .9 }, cementoScuro: { g: 'cemento', u: .9 },
    ghisa: { g: 'metallo' }, ferro: { g: 'metallo' }, ferroScuro: { g: 'metallo' },
    zinco: { g: 'lamiera' }, lamiera: { g: 'lamiera' }, piombo: { g: 'lamiera' },
    persiana: { g: 'lamelle' }, coppi: { g: 'coppi' }, tegole: { g: 'coppi' }, legno: { g: 'legno' }, legnoScuro: { g: 'legno' }, vetro: { g: 'vetro' }, terra: { g: 'terra' }, erba: { g: 'terra' }
  };
  const GEN = { conci: 1, pietra: 2, liscia: 3, intonaco: 4, cemento: 5, metallo: 6, lamiera: 7, coppi: 8, legno: 9, vetro: 10, terra: 11, lamelle: 12 };
  // [programmi] UN PROGRAMMA SOLO PER TUTTE LE VESTI. Prima i parametri della veste (genere, usura, corso, giunto, tono, mancanti, lastra) erano
  // costanti scritte nel GLSL e la chiave del programma portava il JSON della veste: 23 programmi da ~100 KB solo per i pezzi della città,
  // compilati nel caricamento e a scatti durante il gioco. Ora entrano come due uniform (pzA: genere, usura, corso, giunto; pzB: giunto
  // minimo, tono, mancanti, lastra) e il genere sceglie il ramo con un if su uniform (coerente: la scheda video non paga la divergenza):
  // lo stesso testo per tutti, la stessa chiave ('pz2'), un programma. La città a tasselli ne eredita il testo unico (tassella_pagina.js)
  // [rifcostruito] lo stile E (rifinitura_costruito.js): l'usura a un terzo (niente croste, colature e licheni a macchie) e il tono dei conci
  // più calmo; i giunti restano netti. Solo uniform: lo stesso programma ('pz2'), la stessa città a tasselli
  // [integra1] i fattori di E (usura .3, tono .6) nello shader dietro rcK: le uniform di A non cambiano, il testo cotto porta tutti e due
  const vesteUni = v => [GEN[v.g], (v.u || 0) * (RC && !SE ? .3 : 1), v.rh || .35, v.rl || .62, v.gi || .02, (v.tono || .15) * (RC && !SE ? .6 : 1), v.manca || 0, v.la || .6];
  let VESTE_GLSL = null;
  function vesteGLSL() {
    if (VESTE_GLSL) return VESTE_GLSL;
    const G = 'pzA.x', U = SE ? '(pzA.y * (1. - .7 * rcK))' : 'pzA.y', RH = 'pzA.z', RL = 'pzA.w', GI = 'pzB.x', TO = SE ? '(pzB.y * (1. - .4 * rcK))' : 'pzB.y', MA = 'pzB.z', LA = 'pzB.w';
    // [suolo] LA GRINTA DEI PIANI DEI PEZZI (pavimento dei portici, selciato del lavatoio, gradino delle fontane, piattaforma del pozzo, camminamento
    // e scala dei gradoni): sono pietra «a file» ma non passano dallo shader del suolo (pavimenti.js). Sulle facce in piano fino a 3 m dal piano di
    // posa: lo sporco nei giunti (caldo e scuro), l'erba in qualche giunto, una pietra su nove crepata (la riga storta da giunto a giunto), le
    // pietre affondate più scure. Tutto dentro la stessa veste: niente disegni né materiali in più. ?vecchiosuolo3: com'era
    const GRINTA = VSU3_P ? '' : `{ float fl = (1. - ver) * (1. - step(3., hB)), jn = (1. - jm) * fd * fl, t2 = pzH1(vec2(ci, row) + 7.3), mo = smoothstep(.62, .78, pzF(p * .9 + 17.));
      c = mix(c, c * vec3(.6, .55, .5), jn * .55); c = mix(c, vec3(.2, .27, .13) * (.8 + gr * .6), jn * mo * .6);   // lo sporco e l'erba nei giunti
      float u = fract(bx), v = fract(q.y / rh), cr = abs(v - .5 - .32 * sin(u * 5.3 + t2 * 40.) * (u - .5)) * rh;
      c *= 1. - step(t2, .11) * (1. - smoothstep(max(.004, px * .6), max(.008, px * 1.3), cr)) * fd * fl * .55;   // la crepa
      c *= 1. - step(.93, t2) * fl * .14; }`;   // la pietra affondata, sporca
    return VESTE_GLSL = `{ vec3 nW = normalize(vPzN), aN = abs(nW); float ver = 1. - step(.6, aN.y);
  vec2 p = ver > .5 ? vec2(aN.x > aN.z ? vPzW.z : vPzW.x, vPzW.y) : vPzW.xz;
  vec2 nh = length(nW.xz) > .05 ? normalize(nW.xz) : vec2(0., 1.); vec2 pf = vec2(dot(vPzW.xz, vec2(-nh.y, nh.x)), dot(vPzW.xz, nh));   // in falda: lungo e attraverso
  float hB = vPzU.x, dT = vPzU.y, px = length(fwidth(vPzW)) + 1e-4;
  vec3 c = diffuseColor.rgb; float H = 1.;
  float gr = pzN(p * 23.) - .5, fn = pzF(p * .7);
  if (${G} < 2.5) {
  { float rh = ${RH}, rl = ${RL}, gi = ${GI};
    vec2 q = p; if (${G} > 1.5 && ver < .5) { rh = ${LA}; rl = ${LA}; }
    float row = floor(q.y / rh), bx = q.x / rl + mod(row, 2.) * .5 + (pzH1(vec2(row, 3.7)) - .5) * .3, ci = floor(bx), tn = pzH1(vec2(ci, row));
    float fd = 1. - smoothstep(rh * .2, rh * .45, px);   // il giunto resta almeno di un pixel finché il corso è alto cinque pixel, poi svanisce
    float jx = min(fract(bx), 1. - fract(bx)) * rl, jy = min(fract(q.y / rh), 1. - fract(q.y / rh)) * rh, jm = smoothstep(0., max(gi, px * .85), min(jx, jy));
    jm = mix(1., jm, fd);
    c *= (1. - ${TO} * .5 + tn * ${TO}) * (1. + gr * .1) * mix(.68, 1., jm) * mix(1., .92, 1. - fd) * (.88 + pzN(p * .3 + 4.) * .24);   // (le zone di pietra di cava diversa: si leggono a ogni distanza)
    c *= 1. - step(.94, pzH1(floor(q * 11.) + 3.1)) * .16;   // i pori
    float ma = step(tn, ${MA}) * ver; c = mix(c, c * .45, ma);   // la pietra mancante
    ${GRINTA}
    H = jm * .7 + gr * .12 - ma; } }
  else if (${G} < 3.5) { c *= (1. - ${TO} * .5 + fn * ${TO}) * (1. + gr * .09); H = gr * .1; }
  else if (${G} < 4.5)
  { float m2 = pzF(p * 1.9 + 5.), sk = (1. - ${U}) * .22, sc = smoothstep(.72 + sk, .74 + sk, pzF(p * .45 + 11.)) * ver, rp = smoothstep(.66, .68, pzF(p * .32 + 23.)) * (1. - sc);   // [ombre_strada] sk: con l'usura bassa (lo stile E) le scrostature si stringono
    c *= (.9 + fn * .2) * (1. + (m2 - .5) * .09) * (1. + gr * .05);
    c = mix(c, c * vec3(1.06, 1.05, 1.0) + .03, rp * .7);   // il rappezzo di calce nuova
    float row = floor(p.y / .3), bx = p.x / .55 + mod(row, 2.) * .5, jt = min(min(fract(bx), 1. - fract(bx)) * .55, min(fract(p.y / .3), 1. - fract(p.y / .3)) * .3);
    vec3 tf = vec3(.62, .55, .42) * (.85 + pzH1(vec2(floor(bx), row)) * .25) * mix(.6, 1., smoothstep(0., max(.02, px * .85), jt));
    tf = mix(tf, c * vec3(.8, .78, .76), sk * 2.7);   // [ombre_strada] e il tufo sotto prende il tono del muro, più scuro: su un muro rosso o ocra il tufo chiaro fisso si leggeva come una macchia di sole (la Vittoria)
    c = mix(c, tf, sc); c *= 1. - smoothstep(.72 + sk, .735 + sk, pzF(p * .45 + 11.)) * (1. - smoothstep(.735 + sk, .75 + sk, pzF(p * .45 + 11.))) * .35 * ver;   // il bordo della scrostatura
    H = gr * .06 - sc * .8; }
  else if (${G} < 5.5)
  { float tv = floor(p.y / .17), fd = 1. - smoothstep(.02, .045, px);
    c *= (.92 + pzH1(vec2(tv, floor(p.x / 2.4))) * .1) * (1. + gr * .08) * (.9 + fn * .14);
    c *= 1. - fd * (1. - smoothstep(0., max(.008, px * .85), min(fract(p.y / .17), 1. - fract(p.y / .17)) * .17)) * .12 * ver;   // le tavole
    vec2 fo = abs(fract(p / vec2(.6, .51)) - .5) * vec2(.6, .51); c *= 1. - fd * (1. - smoothstep(.012, .02, length(fo))) * .5 * ver;   // i fori
    H = gr * .1; }
  else if (${G} < 6.5)
  { float ch = smoothstep(.7, .74, pzF(p * 5. + 3.)), st = smoothstep(.55, .8, pzN(vec2(p.x * 14., p.y * .7))) * .5;
    c = mix(c * (1. + gr * .1), vec3(.24, .15, .1), ch * .8); c = mix(c, vec3(.3, .18, .11), st * .35 * ver); H = -ch * .6; }
  else if (${G} < 7.5)
  { float u = ver > .5 ? p.x : pf.x, on = sin(u * 82.), fd = 1. - smoothstep(.015, .05, px);
    c *= (1. + on * .09 * fd) * (.86 + fn * .22) * (1. + gr * .06); c = mix(c, vec3(.42, .3, .22), smoothstep(.7, .8, pzF(p * .9 + 7.)) * .45); c *= 1. - smoothstep(.55, .75, pzF(vec2(p.x * 1.5, p.y * .3) + 2.)) * .12; H = on * .5 * fd; }   // la ruggine a chiazze larghe, le colate scure
  else if (${G} < 8.5)
  { float u = pf.x / .23, v = pf.y / .42, cu = floor(u), cv = floor(v + mod(cu, 2.) * .5), t = pzH1(vec2(cu, cv)), fu = fract(u) * 2. - 1., fd = 1. - smoothstep(.02, .08, px);
    float sh = mix(1., .72 + .34 * sqrt(max(0., 1. - fu * fu)), fd);
    c *= sh * (.86 + t * .24) * mix(1., .82, fd * (1. - smoothstep(0., .1, fract(v + mod(cu, 2.) * .5))));
    c = mix(c, vec3(.7, .42, .28), step(.975, t) * .6);   // i coppi nuovi
    c = mix(c, vec3(.55, .54, .44), smoothstep(.7, .74, pzF(p * 1.6 + 4.)) * .55);   // i licheni
    H = sh; }
  else if (${G} < 9.5)
  { float pl = floor((ver > .5 ? p.x : pf.x) / .14); c *= (.86 + pzH1(vec2(pl, 2.)) * .22) * (1. + (pzN(vec2((ver > .5 ? p.x : pf.x) * 60., (ver > .5 ? p.y : pf.y) * 2.)) - .5) * .16);
    H = smoothstep(0., .01, min(fract((ver > .5 ? p.x : pf.x) / .14), 1. - fract((ver > .5 ? p.x : pf.x) / .14)) * .14); c *= mix(.7, 1., H); }
  else if (${G} < 10.5)
  { vec2 q = ver > .5 ? p : pf; vec2 f = abs(fract(q / vec2(.62, .9)) - .5) * vec2(.62, .9); float mu = smoothstep(.27, .29, max(f.x / .62 * .62, 0.)) + smoothstep(.41, .43, f.y);
    c = mix(c * (.9 + pzN(q * .8) * .25), vec3(.16, .2, .18), min(1., mu) * (1. - smoothstep(.02, .06, px))); }
  else if (${G} < 11.5) { c *= (.8 + fn * .32) * (1. + gr * .14); }
  else if (${G} < 12.5)
  { float fd = 1. - smoothstep(.01, .04, px), sl = fract(vPzW.y / .065); c *= mix(1., .72 + .4 * smoothstep(0., .8, sl), fd) * (.85 + fn * .25); c = mix(c, vec3(.5, .52, .44), smoothstep(.68, .72, pzF(p * 4.)) * .5); H = sl * fd; }
  if (${G} < 5.5) { float uz = ${U}, nb = pzN(p * vec2(1.3, .5) + 1.7), n2 = pzF(p * 2.2 + 9.);   // (due rumori soli per tutta l'usura)
    float um = (1. - smoothstep(.1, .9 + nb * 1.1, hB)) * ver; c = mix(c, c * vec3(.6, .63, .58), um * .8 * uz);   // l'umido che sale da terra
    c = mix(c, vec3(.24, .29, .17), um * smoothstep(.5, .75, n2) * .6 * uz);   // il muschio
    float cl = floor(p.x * 2.4), lc = .5 + pzH1(vec2(cl, 7.)) * 3.2, sk = step(.5, pzH1(vec2(cl, 1.3))) * (1. - smoothstep(0., lc, dT)) * smoothstep(.2, .7, pzN(vec2(p.x * 6., dT * .7)));
    c *= 1. - sk * .26 * uz * ver;   // le colature sotto il bordo di cima
    float cr = (1. - smoothstep(.04, .3 + nb * .45, dT)) * smoothstep(.25, .6, n2) * ver; c = mix(c, c * vec3(.36, .35, .34), cr * .7 * uz);   // la crosta nera dove la pioggia non lava
    float up = step(.6, nW.y); c *= 1. - up * (1. - fn) * .22 * uz; c = mix(c, vec3(.56, .55, .43), up * smoothstep(.68, .74, n2) * .5 * uz);   // sopra: sporco e licheni
    c *= 1. - step(.6, -nW.y) * .2; }
#ifdef TONE_MAPPING
  { float l0 = dot(diffuseColor.rgb, vec3(.3, .59, .11)), l1 = dot(c, vec3(.3, .59, .11)); c *= mix(1., l0 / max(l1, 1e-3), .15) * .985; H *= .9; }   // [sguardo] meno rumore   // [tratto] la trama e l'usura quasi piene (erano a metà: la pietra, i conci, i coppi sembravano lisci)
#endif
  diffuseColor.rgb = c; pzH = H; }`;
  }
  // [hd] (v7/ANALISI_HD.md) «regola»: la misura del pixel (px) in pixel stabili (render.js HDK: righe interne / di riferimento), così i giunti
  // e le trame non cambiano quando la scala dinamica si muove; «pulito»: la grana a 23 per metro e i pori (sotto il pixel alla zoom di gioco:
  // rumore che frigge) svaniscono sotto i due pixel. ?hd=0 la stessa veste di prima
  const HDPZ = typeof window !== 'undefined' && !!window.PV_HD, HDPZr = HDPZ && window.PV_HD.on('regola'), HDPZp = HDPZ && window.PV_HD.on('pulito');
  function vesteHD(f) {
    if (HDPZr) f = f.replace('px = length(fwidth(vPzW)) + 1e-4;', 'px = length(fwidth(vPzW)) * pzHk + 1e-4;');
    if (HDPZp) f = f.replace('float gr = pzN(p * 23.) - .5,', 'float gr = (pzN(p * 23.) - .5) * (1. - smoothstep(.011, .022, px)),')
      .replace('c *= 1. - step(.94, pzH1(floor(q * 11.) + 3.1)) * .16;', 'c *= 1. - step(.94, pzH1(floor(q * 11.) + 3.1)) * .16 * (1. - smoothstep(.02, .045, px));');
    return f;
  }
  function veste(m, nome) {
    const v = VESTI[nome]; if (!v) return; m.userData.veste = v.g;
    const frag = vesteHD(vesteGLSL()), uni = vesteUni(v);
    m.customProgramCacheKey = () => 'pz2' + (SE ? 'e' + SE.chiave() : '');   // [programmi] la stessa chiave per tutte le vesti: un programma   [integra1] col ramo E: un'altra
    m.onBeforeCompile = sh => {
      if (HDPZr) sh.uniforms.pzHk = window.__HDK || { value: 1 };   // [hd]
      sh.uniforms.pzA = { value: new THREE.Vector4(uni[0], uni[1], uni[2], uni[3]) }; sh.uniforms.pzB = { value: new THREE.Vector4(uni[4], uni[5], uni[6], uni[7]) };   // [programmi] la veste come uniform
      if (SE) sh.uniforms.rcK = RC.k;   // [integra1]
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPzW; varying vec3 vPzN; varying vec2 vPzU;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 w4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n w4 = instanceMatrix * w4;\n#endif\n vPzW = (modelMatrix * w4).xyz; vPzN = normalize(mat3(modelMatrix) * objectNormal); vPzU = uv; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPzW; varying vec3 vPzN; varying vec2 vPzU; float pzH = 1.; uniform vec4 pzA; uniform vec4 pzB;${HDPZr ? ' uniform float pzHk;' : ''}${SE ? SE.pre('rcK') : ''}
float pzH1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }   // senza seno: costa poco anche sui processori grafici deboli
float pzN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(pzH1(i), pzH1(i + vec2(1., 0.)), f.x), mix(pzH1(i + vec2(0., 1.)), pzH1(i + vec2(1., 1.)), f.x), f.y); }
float pzF(vec2 p) { return pzN(p) * .64 + pzN(p * 2.37 + 7.1) * .36; }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + frag)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(pzH) * .012, hy = dFdy(pzH) * .012;
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
  if (abs(det) > 1e-12) { vec3 gq = sign(det) * (hx * r1 + hy * r2); vec3 nn = abs(det) * normal - gq; if (dot(nn, nn) > 1e-20) normal = normalize(nn); } }`);
    };
  }
  // [pezzi2] alla fine di make(): l'altezza sopra il piano di posa (u) e la distanza dal bordo di cima (v, solo per le mesh alte più di
  // 1,2 m: sui pezzi piccoli la crosta li coprirebbe tutti) nell'uv di ogni mesh vestita. La geometria si copia (le forme in cache sono condivise)
  const _v = new THREE.Vector3();
  function vestiUV(g) {
    g.updateMatrixWorld(true); const q = g.userData.quotaPosa || 0;
    g.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || !o.material.userData.veste) return;
      const geo = o.geometry.clone(), pos = geo.attributes.position, n = pos.count, ys = new Float32Array(n); let top = -1e9, bot = 1e9;
      for (let i = 0; i < n; i++) { _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); ys[i] = _v.y; if (_v.y > top) top = _v.y; if (_v.y < bot) bot = _v.y; }
      const alto = top - bot > 1.2, uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { uv[2 * i] = ys[i] - q; uv[2 * i + 1] = alto ? top - ys[i] : 99; }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.geometry = geo;
    });
  }
  let LOD = false;   // acceso da make() con opzioni.lod = 'basso'
  const SGUARDO = !/[?&]look=vecchio\b/.test(typeof location !== 'undefined' ? location.search : '');   // [sguardo] il look nuovo (?look=vecchio: com'era)
  const GC = {};     // geometrie condivise per chiave (pilastri, traversine, merli... la stessa forma non si rifà)
  function geoCache(k, f) { return GC[k] || (GC[k] = f()); }
  function add(g, geo, m, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
  function grp(p, x, y, z, ry) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); g.rotation.y = ry || 0; p.add(g); return g; }
  // scatola smussata: w lungo X, h lungo Y (dalla base y0), d lungo Z, centrata in x e z; b = smusso (niente con il lod basso)
  function blocco(g, w, h, d, m, x, y0, z, b, ry) {
    b = LOD ? 0 : Math.min(b || 0, w / 2.5, h / 2.5, d / 2.5);
    const geo = geoCache(`B${w}|${h}|${d}|${b}`, () => {
      if (!b) return new THREE.BoxGeometry(w, h, d);
      const s = new THREE.Shape(); s.moveTo(-w / 2 + b, -h / 2 + b); s.lineTo(w / 2 - b, -h / 2 + b); s.lineTo(w / 2 - b, h / 2 - b); s.lineTo(-w / 2 + b, h / 2 - b); s.lineTo(-w / 2 + b, -h / 2 + b);   // (lo smusso riporta la scatola a w×h×d)
      const e = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 }); e.translate(0, 0, -(d - 2 * b) / 2); e.computeVertexNormals(); return e;
    });
    return add(g, geo, m, x, (y0 || 0) + h / 2, z, 0, ry);
  }
  function cil(g, rb, rt, h, seg, m, x, y0, z) { return add(g, geoCache(`C${rb}|${rt}|${h}|${seg}|${LOD}`, () => new THREE.CylinderGeometry(rt, rb, h, LOD ? Math.max(6, seg >> 1) : seg)), m, x, (y0 || 0) + h / 2, z); }
  function tornito(g, pts, seg, m, x, y0, z) { return add(g, new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(0, p[0]), p[1])), LOD ? Math.max(6, seg >> 1) : seg), m, x, y0, z); }
  function toro(g, r, t, seg, m, x, y, z, rx, ry, arco) { return add(g, new THREE.TorusGeometry(r, t, LOD ? 3 : 5, LOD ? Math.max(8, seg >> 1) : seg, arco || PI * 2), m, x, y, z, rx, ry); }
  // prisma verticale su un poligono in pianta [[x, z], ...], alto h dalla base y0
  function prisma(g, pts, h, m, x, y0, z, ry) {
    const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1]));
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); geo.rotateX(-HP); geo.computeVertexNormals();
    return add(g, geo, m, x, y0, z, 0, ry);
  }
  // sezione [[z, y], ...] estrusa lungo +X per L (muri a scarpa, rilevati, massicciate, impalcati); x0 = inizio, ry per girarla
  function sezione(g, pts, L, m, x0, y0, z0, ry) {
    const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(-p[0], p[1]) : s.moveTo(-p[0], p[1]));
    const geo = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false }); geo.rotateY(HP); geo.computeVertexNormals();
    return add(g, geo, m, x0 || 0, y0 || 0, z0 || 0, 0, ry);
  }
  // parete lungo X da x a x+L, alta H dalla base y0, spessa T (centrata in z), con aperture: { x (centro), w, h, tipo: 'arco' | 'rett' | 'sesto' }
  // 'arco' = a tutto sesto (rettangolo + semicerchio fino all'altezza h); 'sesto' = arco acuto; 'rett' = finestra/porta rettangolare, da y = h0 (0 se manca); 'tondo' = oculo di raggio w/2 centrato in (x, h)
  function pareteArchi(g, L, H, T, archi, m, x, y0, z, ry) {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, H); s.lineTo(0, H); s.lineTo(0, 0);
    (archi || []).forEach(a => {
      const p = new THREE.Path(), w = a.w, r = w / 2, h0 = a.h0 || 0;
      if (a.tipo === 'tondo') p.absarc(a.x, a.h, r, 0, PI * 2, false);
      else if (a.tipo === 'rett') { p.moveTo(a.x - r, h0); p.lineTo(a.x + r, h0); p.lineTo(a.x + r, a.h); p.lineTo(a.x - r, a.h); p.lineTo(a.x - r, h0); }
      else if (a.tipo === 'sesto') { const hs = a.h - h0 - r * 1.3; p.moveTo(a.x - r, h0); p.lineTo(a.x + r, h0); p.lineTo(a.x + r, h0 + hs); p.absarc(a.x - r, h0 + hs, w, 0, PI / 3, false); p.absarc(a.x + r, h0 + hs, w, PI * 2 / 3, PI, false); p.lineTo(a.x - r, h0); }
      else { p.moveTo(a.x - r, h0); p.lineTo(a.x + r, h0); p.lineTo(a.x + r, a.h - r); p.absarc(a.x, a.h - r, r, 0, PI, false); p.lineTo(a.x - r, h0); }
      s.holes.push(p);
    });
    const geo = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: LOD ? 6 : 14 }); geo.translate(0, 0, -T / 2); geo.computeVertexNormals();
    return add(g, geo, m, x || 0, y0 || 0, z || 0, 0, ry);
  }
  // scala piena che sale verso +Z: w di larghezza, n gradini per hTot di dislivello, pedata p; con il lod basso è un cuneo
  function scala(g, w, hTot, n, p, m, x, y0, z, ry) {
    const a = (hTot / n), gg = grp(g, x, y0, z, ry);
    if (LOD) { sezione(gg, [[0, 0], [n * p, 0], [n * p, hTot], [p, a]], w, m, -w / 2, 0, 0); return gg; }
    for (let i = 0; i < n; i++) blocco(gg, w, a * (i + 1), p, m, 0, 0, p * (i + .5), .02);
    if (RC) { const nE = SE ? 'nasoE' : 'naso', bE = SE ? 'buioE' : 'buio'; for (let i = 0; i < n; i++) { blocco(gg, w - .04, .03, .075, nE, 0, a * (i + 1) - .022, p * i + .028); blocco(gg, w - .04, .04, .01, bE, 0, a * (i + 1) - .064, p * i - .003); } }   // [rifcostruito] in E il naso chiaro e la riga d'ombra sotto   [integra1] materiali solo di E
    return gg;
  }
  // ringhiera di ferro lungo +X: montanti, corrimano, corrente basso (col lod basso solo il corrimano)
  function ringhiera(g, L, h, m, x, y0, z, ry, passo) {
    const gg = grp(g, x, y0, z, ry), n = Math.max(1, Math.round(L / (passo || 1.5)));
    blocco(gg, L, .05, .05, m, L / 2, h - .05, 0); if (!LOD) blocco(gg, L, .03, .03, m, L / 2, .12, 0);
    for (let i = 0; i <= n; i++) if (!LOD || i === 0 || i === n) blocco(gg, .05, h, .05, m, i * L / n, 0, 0);
    return gg;
  }
  // merli lungo +X sopra un muro: hm alti, wm larghi, passo (merlo + vuoto); se tipo 'guelfo' sono squadrati, 'ghibellino' a coda di rondine
  function merli(g, L, hm, wm, passo, m, x, y0, z, ry, tipo, fer) {
    const gg = grp(g, x, y0, z, ry), n = Math.floor((L + .01) / passo);
    for (let i = 0; i < n; i++) { const cx = i * passo + wm / 2 + (L - n * passo) / 2; blocco(gg, wm, hm, .5, m, cx, 0, 0, .03);
      if (fer && !LOD) { blocco(gg, .1, hm * .5, .04, 'buio', cx, hm * .2, .25); blocco(gg, wm + .06, .08, .56, 'pietraChiara', cx, hm, 0); }   // [pezzi2] la feritoia nel merlo e la copertina
      if (tipo === 'ghibellino' && !LOD) { blocco(gg, wm * .3, hm * .35, .5, m, cx - wm * .35, hm, 0); blocco(gg, wm * .3, hm * .35, .5, m, cx + wm * .35, hm, 0); } }
    return gg;
  }
  // ghiera di conci attorno a un arco a tutto sesto di raggio r (luce interna), spessa T, centro (x, y); la chiave di volta più alta
  function conci(g, r, T, n, m, x, y, z) {
    if (LOD) return null;
    const gg = grp(g, x, y, z), d = PI / n, lw = 2 * (r + .2) * Math.sin(d / 2) * 1.02;
    for (let i = 0; i < n; i++) { const a = d * (i + .5), chiave = i === (n - 1) / 2, h = chiave ? .62 : .4; const b = blocco(gg, lw, h, T, m, Math.cos(a) * (r + h / 2 + .02), -h / 2, 0, .02); b.position.y += Math.sin(a) * (r + h / 2 + .02); b.rotation.z = a - HP; }
    return gg;
  }
  // cornice sporgente: una fascia più larga del muro, con il sottosquadro (due gradini)
  function cornice(g, L, D, sp, hh, m, x, y0, z, ry) { const gg = grp(g, x, y0, z, ry); blocco(gg, L + sp, hh * .55, D + sp, m, L / 2, 0, 0, .02); blocco(gg, L + sp * 2, hh * .45, D + sp * 2, m, L / 2, hh * .55, 0, .03); return gg; }
  // mensola di pietra sotto un balcone o una gronda (un cuneo che va dal muro al bordo)
  function mensola(g, sp, h, w, m, x, y, z, ry) { return sezione(g, [[0, 0], [sp, h * .4], [sp, h], [0, h]], w, m, x - w / 2, y - h, z, ry); }
  // orologio con le lancette: quadrante bianco di raggio r sul piano +Z, cerchio di ghisa, dodici tacche, ore e minuti (ora:min)
  function orologio(g, r, x, y, z, ry, ora, min) {
    const gg = grp(g, x, y, z, ry); ora = ora === undefined ? 17 : ora; min = min === undefined ? 45 : min;
    add(gg, geoCache(`Oq${r}`, () => new THREE.CylinderGeometry(r, r, .06, 24)), 'quadrante', 0, 0, 0, HP);   // [pezzi2] il quadrante si illumina di notte
    toro(gg, r, .05, 20, 'ghisa', 0, 0, .03);
    if (!LOD) for (let i = 0; i < 12; i++) { const a = i * PI / 6, l = i % 3 ? .06 : .12; blocco(gg, l, .03, .02, 'buio', Math.sin(a) * (r - l / 2 - .04), Math.cos(a) * (r - l / 2 - .04) - .015, .04, 0, 0).rotation.z = -a; }
    const am = min * PI / 30, ah = (ora % 12) * PI / 6 + am / 12;
    const lm = blocco(gg, .03, r * .85, .02, 'buio', 0, -.01, .05), lh = blocco(gg, .04, r * .6, .02, 'buio', 0, -.01, .055);
    lm.geometry = lm.geometry.clone(); lm.geometry.translate(0, -r * .85 / 2 + .04, 0); lm.rotation.z = -am; lm.position.y = 0;
    lh.geometry = lh.geometry.clone(); lh.geometry.translate(0, -r * .6 / 2 + .04, 0); lh.rotation.z = -ah; lh.position.y = 0;
    add(gg, new THREE.CylinderGeometry(.04, .04, .04, 10), 'buio', 0, 0, .07, HP);   // il perno
    return gg;
  }
  // scritta su una tela (lettere lapidarie, insegne, numeri): solo dove c'è il documento; in Node (il check) non fa niente
  function scritta(g, txt, w, h, x, y, z, ry, colore, fondo, font) {
    if (typeof document === 'undefined' || LOD) return null;
    const c = document.createElement('canvas'), px = 512; c.width = px; c.height = Math.max(32, Math.round(px * h / w)); const ctx = c.getContext('2d');
    if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.fillStyle = colore || '#3a3630'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = c.height * .72; ctx.font = `${font || 'bold'} ${fs}px Georgia, "Times New Roman", serif`; while (ctx.measureText(txt).width > px * .92 && fs > 8) { fs *= .94; ctx.font = `${font || 'bold'} ${fs}px Georgia, "Times New Roman", serif`; }
    ctx.fillText(txt, px / 2, c.height / 2);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, transparent: !fondo, roughness: .9 });
    const o = add(g, new THREE.PlaneGeometry(w, h), m, x, y, z, 0, ry); o.userData.noVeste = true; return o;
  }
  // maioliche a losanghe (verde e giallo) per cuspidi e cupole: tela ripetuta; in Node resta il verde pieno
  let MAIOLICA = null;
  function maioliche() {
    if (MAIOLICA) return MAIOLICA;
    if (typeof document === 'undefined') return (MAIOLICA = mat('maiolica'));
    // [pezzi2] losanghe grandi e leggibili da lontano: due per faccia della cuspide (la tela si ripete una volta per faccia), gialle
    // filettate di bianco sul verde, ogni mattonella col suo smalto un po' diverso; le righe orizzontali dei corsi
    const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d'), r = caso(77);
    ctx.fillStyle = COL.maiolica; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${(r() * .1).toFixed(3)})`; ctx.fillRect(i * 32, j * 32, 32, 32); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const cx = i * 64, cy = j * 64, lo = (w, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx, cy - 30 * w); ctx.lineTo(cx + 30 * w, cy); ctx.lineTo(cx, cy + 30 * w); ctx.lineTo(cx - 30 * w, cy); ctx.fill(); };
      lo(1, '#f2ecd8'); lo(.84, COL.giallo); lo(.3, '#c0582e'); }   // la losanga: il filetto bianco, il giallo, il cuore di cotto
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const cx = 32 + i * 64, cy = 32 + j * 64; ctx.fillStyle = '#1f5a40'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, PI * 2); ctx.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 3); t.magFilter = THREE.NearestFilter;
    return (MAIOLICA = new THREE.MeshStandardMaterial({ map: t, roughness: .35, metalness: .05 }));
  }
  // lampioni delle tre epoche: 'ghisa' (palo tornito con la lanterna), 'regime' (palo liscio con il globo), 'boom' (palo di cemento col braccio e la plafoniera)
  function lampione(g, tipo, x, z, h) {
    const gg = grp(g, x, 0, z); h = h || (tipo === 'boom' ? 9 : tipo === 'regime' ? 5 : 4);
    if (tipo === 'boom') { cil(gg, .18, .11, h, 10, 'cemento', 0, 0, 0); if (!LOD) { sezione(gg, [[0, 0], [.14, 0], [1.6, .9], [1.6, 1.05], [.1, .18], [0, .2]], .14, 'cemento', -.07, h - .2, 0); blocco(gg, .2, .14, .7, 'alluminio', 0, h + .6, 1.45, .03); blocco(gg, .18, .03, .6, 'lampada', 0, h + .58, 1.45); } return gg; }
    if (tipo === 'regime') { cil(gg, .22, .22, .4, 8, 'travertino', 0, 0, 0); cil(gg, .1, .07, h - .4, 10, 'ferro', 0, .4, 0); add(gg, new THREE.SphereGeometry(.3, LOD ? 8 : 14, LOD ? 6 : 10), 'lampada', 0, h + .25, 0); return gg; }
    if (LOD) { cil(gg, .14, .07, h, 6, 'ghisa', 0, 0, 0); blocco(gg, .36, .56, .36, 'lampada', 0, h, 0); return gg; }
    tornito(gg, [[0, 0], [.22, 0], [.2, .12], [.12, .3], [.07, 1.2], [.06, h - .6], [.09, h - .5], [.06, h - .4], [.05, h], [0, h]], 8, 'ghisa', 0, 0, 0);
    if (!LOD) { blocco(gg, .36, .5, .36, 'vetro', 0, h, 0, .02); blocco(gg, .4, .04, .4, 'ghisa', 0, h - .02, 0); blocco(gg, .44, .06, .44, 'ghisa', 0, h + .5, 0, .02); cil(gg, .14, .04, .16, 8, 'ghisa', 0, h + .56, 0); blocco(gg, .12, .2, .12, 'lampada', 0, h + .12, 0); }
    else blocco(gg, .36, .56, .36, 'lampada', 0, h, 0);
    return gg;
  }
  // un'asta (tubo, trave, montante) da un punto a un altro, di raggio r: per tralicci, controventi, tiranti
  const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  function asta(g, a, b, r, m, seg) { const A = V3(a), B = V3(b), d = B.clone().sub(A), o = add(g, new THREE.CylinderGeometry(r, r, d.length(), LOD ? 4 : (seg || 6)), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o; }
  // traliccio a tronco di piramide (antenne, pali dei riflettori): base b, cima c, alto h, con gli anelli ogni passo e i controventi a croce
  function traliccio(g, b, c, h, m, x, y0, z, passo) {
    const gg = grp(g, x, y0, z), r = LOD ? .05 : .035; passo = passo || 2;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) asta(gg, [sx * b / 2, 0, sz * b / 2], [sx * c / 2, h, sz * c / 2], r, m);
    for (let y = passo; y < h - .1; y += passo) { const w = b + (c - b) * y / h; for (let k = 0; k < 4; k++) { const gq = grp(gg, 0, y, 0, k * HP); blocco(gq, w, .05, .05, m, 0, -.025, w / 2); if (!LOD) { const w2 = b + (c - b) * (y - passo) / h; asta(gq, [-w2 / 2, -passo, w2 / 2], [w / 2, 0, w / 2], .02, m); } } }
    blocco(gg, c + .1, .06, c + .1, m, 0, h, 0); return gg;
  }
  // falda di tegole: un prisma a doppia falda lungo X (L), largo P, alto hc al colmo, con la gronda sporgente
  function tettoFalde(g, L, P, hc, m, x, y0, z, sp) { sp = sp || .5; return sezione(g, [[-P / 2 - sp, 0], [P / 2 + sp, 0], [P / 2 + sp, .12], [0, hc + .12], [-P / 2 - sp, .12]], L + 2 * sp, m, x - sp, y0, z); }

  const T = {}, DOC = {};
  const def = (o, d) => Object.assign({}, d, o || {});

  // ================= 1. IL BORGO: campanile e Chiesa Madre (E0) =================
  DOC.campanile = { h: 28, lato: 5, campane: 2, orologio: true, cuspide: true, nota: 'torre in tufo con lo zoccolo di pietra, cella ad archi su quattro lati, cuspide ottagonale a maioliche con la palla e la croce' };
  T.campanile = o => {
    o = def(o, DOC.campanile); const g = new THREE.Group(), L = o.lato, hCusp = o.cuspide ? L * 1.3 : 0, hCella = 4.2, hFusto = o.h - hCusp - hCella - 1.2 - .6;
    blocco(g, L + .4, 1.2, L + .4, 'pietraScura', L / 2, 0, 0, .04);                       // zoccolo di pietra
    blocco(g, L, hFusto, L, 'tufo', L / 2, 1.2, 0, .03);                                     // fusto
    for (let y = 1.2 + 6; y < 1.2 + hFusto - 1; y += 6) cornice(g, L, L, .18, .3, 'tufoScuro', 0, y, 0);   // fasce marcapiano
    if (!LOD) for (let y = 4; y < 1.2 + hFusto - 2.5; y += 6) for (let k = 0; k < 4; k++) {                 // monofore strette sui quattro lati
      const gg = grp(g, L / 2, 0, 0, k * HP); blocco(gg, .5, 1.6, .2, 'buio', 0, y, L / 2 - .05); blocco(gg, .9, .12, .26, 'tufoScuro', 0, y + 1.6, L / 2 - .02, .02); blocco(gg, .9, .14, .3, 'tufoScuro', 0, y - .14, L / 2, .02); }
    if (o.orologio) orologio(g, 1, L / 2, 1.2 + hFusto - 2.6, L / 2 + .02, 0, o.ora, o.min);
    const yC = 1.2 + hFusto; cornice(g, L, L, .25, .4, 'tufoScuro', 0, yC - .4, 0);
    for (let k = 0; k < 4; k++) { const gg = grp(g, L / 2, yC, 0, k * HP); pareteArchi(gg, L, hCella, .5, [{ x: L / 2, w: 1.9, h: 3.4 }], 'tufo', -L / 2, 0, L / 2 - .25); conci(gg, .95, .56, 7, 'tufoScuro', 0, 3.4 - .95, L / 2 - .25); if (!LOD) blocco(gg, 2.3, .28, .6, 'tufoScuro', 0, -.01, L / 2 - .25, .02); }   // cella: quattro archi con la ghiera e il davanzale
    blocco(g, L - .9, .4, L - .9, 'tufo', L / 2, yC, 0);                                     // il pavimento della cella (ci stanno le campane)
    for (let k = 0; k < 4; k++) { const gg = grp(g, L / 2, yC, 0, k * HP); pareteArchi(gg, L - 1, hCella - .4, .04, [{ x: (L - 1) / 2, w: 1.9, h: 3 }], 'cella', -(L - 1) / 2, .4, L / 2 - .52); }   // [pezzi2] l'intonaco dentro la cella: di notte la luce calda dietro gli archi
    blocco(g, L - 1, .05, L - 1, 'cella', L / 2, yC + hCella - .05, 0);
    if (!LOD) { blocco(g, L - 1, .18, .18, 'legno', L / 2, yC + 3.3, 0); for (let i = 0; i < o.campane; i++) { const x = L / 2 + (i - (o.campane - 1) / 2) * 1.6, y = yC + 3.3; blocco(g, .12, .3, .12, 'ferro', x, y - .3, 0); tornito(g, [[0, 0], [.42, 0], [.4, .08], [.3, .35], [.2, .75], [.1, .9], [0, .92]], 14, 'ottone', x, y - 1.2, 0); } }   // trave e campane col ceppo
    const yT = yC + hCella; cornice(g, L, L, .3, .5, 'tufoScuro', 0, yT, 0);
    if (!LOD) for (let k = 0; k < 4; k++) for (let i = -1; i <= 1; i++) { const gg = grp(g, L / 2, yT + .5, 0, k * HP); blocco(gg, .4, .9, .4, 'tufo', i * (L / 2 - .3), 0, L / 2 - .1, .03); }   // i pilastrini d'angolo e di mezzo del parapetto
    if (o.cuspide) {
      blocco(g, L - .6, .6, L - .6, 'tufo', L / 2, yT + .5, 0);                              // tamburo
      add(g, new THREE.CylinderGeometry(.25, (L - .6) / 2 * 1.06, hCusp - 1.1, 8), maioliche(), L / 2, yT + 1.1 + (hCusp - 1.1) / 2, 0, 0, PI / 8);   // cuspide ottagonale a losanghe
      add(g, new THREE.SphereGeometry(.4, LOD ? 8 : 14, LOD ? 6 : 10), 'ottone', L / 2, yT + hCusp + .3, 0);   // la palla
      blocco(g, .08, 1.6, .08, 'ferro', L / 2, yT + hCusp + .6, 0); blocco(g, .8, .08, .08, 'ferro', L / 2, yT + hCusp + 1.6, 0);   // la croce
    }
    g.userData.misure = [L + .4, o.h + 2.2, L + .4]; return g;
  };
  DOC.facciata_chiesa = { w: 14, h: 16, spessore: 1.2, portale: true, rosone: true, timpano: true, gradini: 3, nota: 'facciata in tufo a due ordini con lesene, portale con la ghiera e il timpano, rosone, timpano con la croce; corpo retrostante corto (corpo = profondità, 0 per la sola facciata)' };
  T.facciata_chiesa = o => {
    o = def(o, DOC.facciata_chiesa); const g = new THREE.Group(), W = o.w, H = o.h, S = o.spessore, h1 = H * .56, lw = W / 3;
    const gS = o.gradini * .17; scala(g, W + 1.2, gS, o.gradini, .4, 'pietraChiara', W / 2, 0, S / 2 + o.gradini * .4, PI);   // il sagrato: tre gradini davanti al portale
    const pw = W * .22, ph = h1 * .62;
    pareteArchi(g, W, h1, S, [{ x: W / 2, w: pw, h: ph }], 'tufo', 0, gS, 0);                 // primo ordine con il vuoto del portale
    if (o.portale) { conci(g, pw / 2, S + .3, 9, 'tufoScuro', W / 2, gS + ph - pw / 2, 0); for (const s of [-1, 1]) blocco(g, .5, ph - pw / 2 + .2, S + .3, 'tufoScuro', W / 2 + s * (pw / 2 + .25), gS, 0, .02);   // stipiti e ghiera di conci con la chiave di volta
      blocco(g, pw + 1.5, .35, S + .5, 'tufoScuro', W / 2, gS + ph + .5, 0, .03); sezione(g, [[-S / 2 - .3, 0], [S / 2 + .3, 0], [S / 2 + .3, .2], [0, 1.4], [-S / 2 - .3, .2]], pw + 1.9, 'tufoScuro', W / 2 - pw / 2 - .95, gS + ph + .85, 0);   // trabeazione e timpano del portale
      blocco(g, pw - .3, .3, S + .1, 'legno', W / 2, gS + ph - pw / 2 - .4, 0); blocco(g, pw - .3, ph - pw / 2 - .4, .14, 'legno', W / 2, gS, S / 2 - .1); }   // il portone (chiuso; la lunetta sopra resta vuota)
    for (let i = 0; i <= 3; i++) if (!LOD || i === 0 || i === 3) blocco(g, .7, h1 + .3, .35, 'tufoScuro', i * lw + (i === 0 ? .35 : i === 3 ? -.35 : 0), gS, S / 2 + .1, .03);   // lesene del primo ordine
    cornice(g, W, S, .4, .6, 'tufoScuro', 0, gS + h1, 0);                                     // cornicione di mezzo
    const w2 = W * .62, y2 = gS + h1 + .6, h2 = H - h1 - .6 - 2.4, rr = w2 * .17;
    pareteArchi(g, w2, h2, S, o.rosone ? [{ x: w2 / 2, w: rr * 2, h: h2 * .5, tipo: 'tondo' }] : [], 'tufo', (W - w2) / 2, y2, 0);   // secondo ordine con l'oculo del rosone
    if (o.rosone) { const cy = y2 + h2 * .5; toro(g, rr + .12, .14, 24, 'tufoScuro', W / 2, cy, S / 2 + .02, 0, 0); add(g, new THREE.CircleGeometry(rr + .05, 24), 'vetro', W / 2, cy, -S / 2 + .3);   // ghiera e vetro (dietro, in ombra)
      if (!LOD) { toro(g, rr * .22, .07, 12, 'tufoScuro', W / 2, cy, S / 2 - .2, 0, 0); for (let i = 0; i < 6; i++) blocco(g, .12, rr * 2 - .1, .16, 'tufoScuro', W / 2, cy - rr + .05, S / 2 - .2, 0, 0).rotation.z = i * PI / 6; } }   // occhio e dodici raggi (sei stecche passanti)
    for (const s of [-1, 1]) { sezione(g, [[-S / 2, 0], [S / 2, 0], [S / 2, .3], [-S / 2, .3]], (W - w2) / 2 - .2, 'tufoScuro', s > 0 ? W / 2 + w2 / 2 + .2 : .0, y2, 0); if (!LOD) sezione(g, [[-S / 2 + .1, 0], [S / 2 - .1, 0], [S / 2 - .1, .4], [0, 2.4], [-S / 2 + .1, .4]], 1, 'tufoScuro', s > 0 ? W - 1 : 0, y2 + .3, 0); }   // le ali col raccordo a voluta (semplificata a cuneo)
    if (!LOD) for (const s of [-1, 1]) blocco(g, .7, h2, .35, 'tufoScuro', W / 2 + s * (w2 / 2 - .35), y2, S / 2 + .1, .03);
    const yT = y2 + h2; cornice(g, w2, S, .35, .5, 'tufoScuro', (W - w2) / 2, yT, 0);
    if (o.timpano) { const ht = 2.4;   // il timpano: un triangolo di fronte, spesso quanto la facciata, con gli spioventi di pietra scura
      const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(w2, 0); tri.lineTo(w2 / 2, ht); tri.lineTo(0, 0); const geo = new THREE.ExtrudeGeometry(tri, { depth: S, bevelEnabled: false }); geo.translate(0, 0, -S / 2); add(g, geo, 'tufo', (W - w2) / 2, yT + .5, 0);
      sezione(g, [[-S / 2 - .3, 0], [S / 2 + .3, 0], [S / 2 + .3, .3], [-S / 2 - .3, .3]], Math.hypot(w2 / 2, ht) + .2, 'tufoScuro', (W - w2) / 2 - .1, yT + .45, 0).rotation.z = Math.atan2(ht, w2 / 2);
      sezione(g, [[-S / 2 - .3, 0], [S / 2 + .3, 0], [S / 2 + .3, .3], [-S / 2 - .3, .3]], Math.hypot(w2 / 2, ht) + .2, 'tufoScuro', W / 2, yT + .5 + ht + .15, 0).rotation.z = -Math.atan2(ht, w2 / 2);   // spioventi
      blocco(g, .6, .6, .6, 'tufoScuro', W / 2, yT + .5 + ht, 0); blocco(g, .1, 1.8, .1, 'ferro', W / 2, yT + ht + 1.1, 0); blocco(g, .9, .1, .1, 'ferro', W / 2, yT + ht + 2.3, 0); }   // acroterio e croce
    if (o.corpo) { blocco(g, W - .4, h1 - .3, o.corpo, 'intonaco', W / 2, gS, -S / 2 - o.corpo / 2 + .05); tettoFalde(g, W - .4, o.corpo, 2.2, 'coppi', .2, gS + h1 - .3, -S / 2 - o.corpo / 2 + .05, .3); }   // corpo retrostante (facoltativo)
    g.userData.misure = [W + 1.2, H + 2.4, S + o.gradini * .4 + (o.corpo || 0)]; return g;
  };

  // ================= 2. IL REGIME: portico razionalista e torre littoria (E4) =================
  DOC.portico = { campate: 6, campata: 4, h: 5, piani: 4, profondita: 4, pilastro: .8, lettere: 'MINISTERO DELL\'ORDINE', stile: 'regime', tinta: 'ocra', nota: '[pianta] varchi: le x locali delle porte delle case dietro, dove il fondo del portico è aperto. [cucitura] stile: regime (travertino) o ottocento (arcate d\'intonaco nella tinta, persiane, cornicione e coppi); pilastri quadrati di travertino a passo di campata, trabeazione con le lettere lapidarie, cortina di travertino sopra con le finestre a nastro; il retro è cieco; L = campate × campata' };
  // [facciate2] il portico vero: pilastri con la base e il capitello, l'intradosso con le travi fra i pilastri (e la sua ombra), il
  // marcapiano al piano delle arcate, la cortina di travertino a lastre (i giunti li disegna il materiale) con le finestre incassate
  // (lo sguincio è lo spessore del muro), la cornice piatta razionalista e il davanzale, le tapparelle a più altezze, il cornicione con
  // l'aggetto e le mensole; qualche segno di vita composto: una bandiera, i vasi su un davanzale, le tende dietro i vetri.
  // [cucitura] il portico di bottega dell'Ottocento (stile: 'ottocento'), quello di una via vissuta e non di una parata: l'arcata a tutto sesto
  // nel muro d'intonaco (tinta), lo zoccolo e le imposte di pietra, la chiave in cima a ogni arco, sotto le vetrine e i portoni di legno delle
  // botteghe, il soffitto a volta in ombra; sopra uno o due piani d'intonaco con le finestre incorniciate e le persiane verdi, il marcapiano,
  // il cornicione su mensole e il tetto di coppi che scende verso la strada. Stesse misure e stesso piano di posa del portico del regime.
  // [suolo] il pavimento del portico (15 cm sopra il piano di posa): in piano, o inclinato come la via sul fronte (o.y0 al capo x = 0, o.salita
  // fino a x = L, da world_cittanuova.js 8b); la massa scende sempre fino al piano di posa, il fianco sul capo basso fa il gradino in pietra
  function pavPortico(g, o, L, P, m) {
    if (!o.salita && !o.y0) return blocco(g, L, .15, P + .5, m, L / 2, 0, -.25);
    const a = (o.y0 || 0) + .15, b = a + (o.salita || 0);
    return profilo(g, [[0, 0], [L, 0], [L, Math.max(.15, b)], [0, Math.max(.15, a)]], P + .5, m, 0, 0, -.25);
  }
  function porticoOttocento(o) {
    const g = new THREE.Group(), cw = o.campata, n = o.campate, L = n * cw, P = o.profondita, H = o.h, pl = o.pilastro, hP = o.piani * 3.2, tinta = o.tinta || 'ocra';
    const hs = (a, b) => { let h = (a * 374761393 + b * 668265263 + L * 131) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const zF = P / 2 - .25, hA = H + .7;   // il filo dell'arcata, l'altezza del piano delle arcate (chiave e imposta comprese)
    pavPortico(g, o, L, P, 'pietra');                                                          // il pavimento del portico, a lastre
    const archi = []; for (let i = 0; i < n; i++) archi.push({ x: i * cw + cw / 2, w: cw - pl, h: H });
    pareteArchi(g, L, hA, .5, archi, tinta, 0, 0, zF);                                         // l'arcata nel muro d'intonaco
    for (let i = 0; i <= n; i++) { const x = Math.min(L - pl / 2, Math.max(pl / 2, i * cw));
      blocco(g, pl + .12, .6, .56, 'pietraChiara', x, 0, zF, .02);                            // lo zoccolo di pietra dei pilastri
      if (!LOD) blocco(g, pl + .1, .16, .58, 'pietraChiara', x, H - (cw - pl) / 2 - .08, zF, .02); }   // l'imposta dell'arco
    if (!LOD) archi.forEach(a => blocco(g, .34, .5, .58, 'pietraChiara', a.x, H - .28, zF, .02));   // la chiave
    const porte = []; for (let i = 0; i < n; i++) { const v = hs(i, 1) < .62; porte.push({ x: i * cw + cw / 2, w: v ? Math.min(2.6, cw - 1) : 1.5, h: v ? 3.1 : 3.3, tipo: 'rett', h0: v ? .55 : 0, v }); }
    // [pianta] varchi: le porte vere delle case dietro (x locali); lì il fondo è aperto e si vede il portone della casa, senza la vetrina finta
    if (o.varchi && o.varchi.length) { const aperte = new Set(); o.varchi.forEach(x => { for (let i = 0; i < n; i++) if (x + 1.3 > i * cw && x - 1.3 < (i + 1) * cw) aperte.add(i); });   // la campata intera: il portone disegnato cade fino a un metro dal centro della casella
      for (let i = n - 1; i >= 0; i--) if (aperte.has(i)) porte.splice(i, 1);
      aperte.forEach(i => porte.push({ x: i * cw + cw / 2, w: cw - .3, h: 3.1, tipo: 'rett', h0: 0, aperto: true })); }
    pareteArchi(g, L, hA, .4, porte, 'calce', 0, 0, -P / 2 - .25);                            // il fondo: vetrine e portoni delle botteghe
    if (!LOD) porte.forEach(a => { if (a.aperto) return; if (a.v) { blocco(g, a.w, a.h - a.h0, .08, 'vetro', a.x, a.h0, -P / 2 - .25); blocco(g, a.w + .2, .12, .3, 'pietraChiara', a.x, a.h0 - .12, -P / 2 - .1); }
      else { blocco(g, a.w, a.h, .1, 'legnoScuro', a.x, 0, -P / 2 - .3); blocco(g, .5, .5, .1, 'vetro', a.x, a.h - .7, -P / 2 - .24); } });
    blocco(g, L, .5, P, 'intradosso', L / 2, hA - .5, -.25);                                    // il soffitto in ombra
    blocco(g, L + .2, .2, .7, 'pietraChiara', L / 2, hA, zF - .1, .02);                          // il marcapiano sopra le arcate
    // i piani: il corpo d'intonaco con le finestre a filo dell'arcata, le persiane aperte, socchiuse o chiuse
    blocco(g, L, hP, P + .1, tinta, L / 2, hA + .2, -.25);
    if (!LOD) for (let p = 0; p < o.piani; p++) for (let i = 0; i < n; i++) { const x = i * cw + cw / 2, y0 = hA + .2 + p * 3.2 + .9, q = hs(i, p + 7);
      finestra(g, 1.05, 1.6, x, y0, zF + .06, { cornice: 'pietraChiara', persiane: q < .7 ? 'persiana' : null });
      if (q >= .7) blocco(g, 1.05, 1.6, .05, 'persiana', x, y0, zF + .1);                       // le persiane chiuse
      if (p === 0 && q > .4 && q < .6) { blocco(g, 1.5, .1, .55, 'pietraChiara', x, y0 - .15, zF + .28); ringhiera(g, 1.5, .9, 'ferroScuro', x - .75, y0 - .05, zF + .52, 0, .12); } }   // un balconcino
    const yC = hA + .2 + hP;
    for (let x = .5; x < L; x += 1.1) if (!LOD) mensola(g, .4, .3, .16, 'pietraChiara', x, yC + .02, zF + .05, 0);   // le mensole del cornicione
    cornice(g, L, P - 1.2, .45, .5, 'pietraChiara', 0, yC, .3);                               // il cornicione (sporge sulla strada, non sulla casa dietro)
    tettoFalde(g, L, P, 1.1, 'coppi', 0, yC + .5, -.05, .2);                                  // il tetto di coppi
    g.userData.misure = [L + .8, yC + 1.8, P + .9]; return g;
  }
  T.portico = o => {
    if (o && o.stile === 'ottocento') return porticoOttocento(def(o, DOC.portico));
    o = def(o, DOC.portico); const g = new THREE.Group(), L = o.campate * o.campata, P = o.profondita, H = o.h, pl = o.pilastro, hP = o.piani * 3.4, zF = P / 2 - pl / 2, cw = o.campata;
    const hs = (a, b) => { let h = (a * 374761393 + b * 668265263 + L * 97) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    pavPortico(g, o, L, P, 'travertino');                                                    // il pavimento del portico
    for (let i = 0; i <= o.campate; i++) { const x = i * cw + (i === 0 ? pl / 2 : i === o.campate ? -pl / 2 : 0);
      blocco(g, pl, H - .15, pl, 'travertino', x, .15, zF, .03);
      if (!LOD) { blocco(g, pl + .2, .45, pl + .2, 'travertinoScuro', x, .15, zF, .03); blocco(g, pl + .26, .12, pl + .26, 'travertino', x, .6, zF, .02);   // la base a due gradi, sporca in basso
        blocco(g, pl + .18, .14, pl + .18, 'travertino', x, H - .42, zF, .02); blocco(g, pl + .34, .22, pl + .34, 'travertino', x, H - .28, zF, .03); }   // il capitello: collarino e abaco
      if (!LOD && i > 0 && i < o.campate) blocco(g, pl * .9, .55, P - pl, 'intradosso', x, H - .55, zF - (P - pl) / 2 - pl / 2); }   // la trave dell'intradosso fra pilastro e muro
    const porte = []; for (let i = 0; i < o.campate; i++) porte.push({ x: i * cw + cw / 2, w: i % 2 ? 2.4 : 2.2, h: i % 2 ? 4 : 3.2, tipo: 'rett', h0: i % 2 ? 0 : .8 });
    pareteArchi(g, L, H, .5, porte, 'travertino', 0, 0, -P / 2 - .25);                      // la parete di fondo: portoni alti e vetrine
    if (!LOD) porte.forEach(a => { if (a.h0) blocco(g, a.w, a.h - a.h0, .08, 'vetro', a.x, a.h0, -P / 2 - .25); else { blocco(g, a.w, a.h, .1, 'legno', a.x, 0, -P / 2 - .3); blocco(g, .06, a.h, .12, 'ottone', a.x, 0, -P / 2 - .3); } });   // vetrine e portoni a due ante
    blocco(g, L, .6, P + .5, 'intradosso', L / 2, H, -.25);                                 // il soffitto (l'intradosso, in ombra)
    if (!LOD) blocco(g, L - .1, .5, .3, 'travertino', L / 2, H - .5, P / 2 - .15);          // l'architrave sul filo dei pilastri
    blocco(g, L, 1.4, .7, 'travertino', L / 2, H + .6, P / 2 - .35, .03);                   // trabeazione (la fascia delle lettere)
    if (o.lettere) scritta(g, o.lettere, Math.min(L * .8, o.lettere.length * .9), .9, L / 2, H + 1.3, P / 2 + .01, 0, '#5a5248');
    blocco(g, L + .3, .22, .95, 'travertino', L / 2, H + 2, P / 2 - .3, .02);              // il marcapiano al piano delle arcate
    // la cortina: il nucleo dietro e il fronte di travertino coi vani (30 cm di spessore: lo sguincio)
    blocco(g, L, hP, P - .1, 'travertino', L / 2, H + 2, -.5);
    const T0 = .32, zW = P / 2 - .45 + T0 / 2, vani = [], wW = 1.15, wH = 1.75, perC = cw >= 3.6 ? 2 : 1;
    for (let p = 0; p < o.piani; p++) for (let i = 0; i < o.campate; i++) for (let k = 0; k < perC; k++) vani.push({ x: i * cw + cw * (k + .5) / perC, w: wW, h: p * 3.4 + 2.55, h0: p * 3.4 + .8, tipo: 'rett', p, i, k });
    pareteArchi(g, L, hP, T0, vani, 'travertino', 0, H + 2, zW);
    const zFr = zW + T0 / 2;   // il filo del fronte
    if (!LOD) { let flag = false, vasi = false;
      vani.forEach(v => { const y0 = H + 2 + v.h0, h = v.h - v.h0, q = hs(v.i * 3 + v.k, v.p);
        blocco(g, v.w, h, .05, 'buio', v.x, y0, zW - T0 / 2 + .06);                         // il vetro in fondo allo sguincio
        if (q < .3) { const c = ['tenda', 'tendaRossa'][Math.floor(q * 7) % 2]; for (const s of [-1, 1]) blocco(g, v.w * .28, h - .1, .03, c, v.x + s * (v.w / 2 - v.w * .14), y0 + .05, zW - T0 / 2 + .1); }
        const tp = q < .25 ? 0 : q < .5 ? .35 : q < .72 ? .6 : q < .86 ? 1 : .15;            // la tapparella: alzata, a un terzo, a metà, giù, appena scesa
        if (tp > 0) blocco(g, v.w - .02, h * tp, .04, 'tapparella', v.x, y0 + h * (1 - tp), zW + T0 / 2 - .1);
        for (const s of [-1, 1]) blocco(g, .14, h + .14, .07, 'travertinoChiaro', v.x + s * (v.w / 2 + .07), y0 - .07, zFr + .03);   // la cornice piatta
        blocco(g, v.w + .42, .14, .07, 'travertinoChiaro', v.x, y0 + h, zFr + .03);
        blocco(g, v.w + .36, .09, .22, 'travertino', v.x, y0 - .09, zFr + .08);                // il davanzale col gocciolatoio
        if (!vasi && v.p === 0 && q > .55 && q < .7) { vasi = true; for (let k = 0; k < 3; k++) { cil(g, .07, .09, .16, 8, 'coppi', v.x - .32 + k * .32, y0, zFr + .12); cil(g, .1, .06, .14, 6, 'verde', v.x - .32 + k * .32, y0 + .16, zFr + .12); cil(g, .05, .03, .06, 6, 'rosso', v.x - .32 + k * .32, y0 + .28, zFr + .12); } }
        if (!flag && v.p === o.piani - 1 && v.i === Math.floor(o.campate / 2) && v.k === 0) { flag = true; const ga = grp(g, v.x + .7, y0 + .2, zFr + .1); ga.rotation.x = .6;   // il tricolore all'ultimo piano
          blocco(ga, .04, 1.9, .04, 'bianco', 0, 0, 0); ['verde', 'bianco', 'rosso'].forEach((c, n) => blocco(ga, .02, .7, .3, c, .03, 1.1, .17 + n * .3)); }
      });
      for (let x = .6; x < L; x += 1.2) mensola(g, .45, .35, .18, 'travertino', x, H + 2 + hP + .02, zFr, 0);   // le mensole sotto il cornicione
    }
    cornice(g, L, P + .2, .55, .7, 'travertino', 0, H + 2 + hP, -.35);                     // il cornicione con l'aggetto
    blocco(g, L + .7, .9, .4, 'travertino', L / 2, H + 2.7 + hP, P / 2 + .2);               // parapetto del lastrico sul fronte
    g.userData.misure = [L + .7, H + 3.6 + hP, P + .5]; return g;
  };
  DOC.torre_littoria = { h: 30, lato: 8, orologio: true, balcone: true, antenna: true, scritta: 'ORDINE', nota: 'torre di travertino su zoccolo di pietra, fenditura di finestre sul fronte, arengario su mensole a 7 m, orologio, loggia in cima e traliccio dell\'antenna col faro rosso' };
  T.torre_littoria = o => {
    o = def(o, DOC.torre_littoria); const g = new THREE.Group(), L = o.lato, H = o.h, hL = 3, hF = H - hL - 1.5 - .6, zF = L / 2;
    blocco(g, L + .6, 1.5, L + .6, 'pietraScura', L / 2, 0, 0, .04);                      // zoccolo
    blocco(g, L, hF, L, 'travertino', L / 2, 1.5, 0, .03);                                   // fusto
    const yW0 = o.balcone ? 11 : 4, yW1 = 1.5 + hF - (o.orologio ? 7 : 2);
    blocco(g, 1.4, yW1 - yW0, .12, 'finestraAccesa', L / 2, yW0, zF - .04);   // [pezzi2] la scala accesa di notte if (!LOD) for (let y = yW0 + 3; y < yW1; y += 3) blocco(g, 1.6, .25, .2, 'travertino', L / 2, y, zF);   // la fenditura di finestre col traverso ogni piano
    if (!LOD) for (const s of [-1, 1]) { const gg = grp(g, L / 2, 0, 0, s * HP); for (let y = 6; y < yW1; y += 6) blocco(gg, .4, 2.4, .12, 'buio', 1.5, y, zF - .04); }   // feritoie sui fianchi
    if (o.balcone) { const yB = 7; for (let i = -1; i <= 1; i++) mensola(g, 1.8, 1.2, .5, 'travertino', L / 2 + i * 2.2, yB, zF + .9, 0); blocco(g, 6, .4, 1.9, 'travertino', L / 2, yB, zF + .95, .03); blocco(g, 6, 1.1, .3, 'travertino', L / 2, yB + .4, zF + 1.75, .03); for (const s of [-1, 1]) blocco(g, .3, 1.1, 1.6, 'travertino', L / 2 + s * 2.85, yB + .4, zF + .9, .03); if (!LOD) blocco(g, 6.2, .15, .35, 'travertino', L / 2, yB + 1.5, zF + 1.75, .02);
      blocco(g, 2, 3, .12, 'finestraAccesa', L / 2, yB + .4, zF - .04); if (!LOD) blocco(g, .06, 2, .3, 'ferro', L / 2 + 1.3, yB + 1.6, zF + 1.5).rotation.z = .3; }   // arengario su tre mensole, porta dietro, pennone inclinato
    if (o.scritta) scritta(g, o.scritta, Math.min(L - 1, o.scritta.length * .9), 1.1, L / 2, yW0 - 1.2, zF + .01, 0, '#5a5248');
    if (o.orologio) orologio(g, Math.min(1.8, L * .22), L / 2, 1.5 + hF - 3.2, zF + .02, 0, o.ora, o.min);
    const yL = 1.5 + hF; cornice(g, L, L, .3, .6, 'travertino', 0, yL - .6, 0);
    for (let k = 0; k < 4; k++) { const gg = grp(g, L / 2, yL, 0, k * HP); pareteArchi(gg, L, hL, .6, [{ x: L / 4, w: 1.6, h: hL - .5, tipo: 'rett', h0: .5 }, { x: L * 3 / 4, w: 1.6, h: hL - .5, tipo: 'rett', h0: .5 }], 'travertino', -L / 2, 0, L / 2 - .3); }   // la loggia in cima: due vuoti squadrati per lato
    blocco(g, L - 1.2, hL, L - 1.2, 'travertino', L / 2, yL, 0);                               // il nucleo dentro la loggia (le scale)
    blocco(g, L + .2, .6, L + .2, 'travertino', L / 2, yL + hL, 0, .03);                      // il coronamento
    if (o.antenna) { traliccio(g, 1.6, .5, 8, 'ferro', L / 2, yL + hL + .6, 0); add(g, new THREE.SphereGeometry(.25, 10, 8), 'faro', L / 2, yL + hL + 8.9, 0); }
    g.userData.misure = [L + .6, H + (o.antenna ? 9.2 : 0), L + .6 + (o.balcone ? 1.9 : 0)]; return g;
  };


  // ================= aiuti comuni dei gruppi 3-7 =================
  // cilindro coricato lungo X o lungo Z (assi, respingenti, tubi, rulli)
  function cilX(g, r, l, seg, m, x, y, z) { return add(g, geoCache(`CX${r}|${l}|${seg}|${LOD}`, () => new THREE.CylinderGeometry(r, r, l, LOD ? Math.max(6, seg >> 1) : seg)), m, x, y, z, 0, 0, HP); }
  function cilZ(g, r, l, seg, m, x, y, z) { return add(g, geoCache(`CZ${r}|${l}|${seg}|${LOD}`, () => new THREE.CylinderGeometry(r, r, l, LOD ? Math.max(6, seg >> 1) : seg)), m, x, y, z, HP, 0, 0); }
  // vano (porta, finestra, arcata, lapide) come lastra sottile: w × h dalla base y0, 'arco' a tutto sesto o 'rett'; spessa t, centrata in (x, z)
  function vano(g, w, h, tipo, m, x, y0, z, t, ry) {
    t = t || .06;
    const geo = geoCache(`V${w}|${h}|${tipo}|${t}|${LOD}`, () => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0);
      if (tipo === 'arco') { s.lineTo(r, Math.max(0, h - r)); s.absarc(0, Math.max(0, h - r), r, 0, PI, false); } else { s.lineTo(r, h); s.lineTo(-r, h); }
      s.lineTo(-r, 0); const e = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: LOD ? 4 : 6 }); e.translate(0, 0, -t / 2); return e; });
    return add(g, geo, m, x, y0, z, 0, ry);
  }
  // finestra completa su un muro che guarda +Z (la faccia del muro a z): cornice di pietra, vetro scuro, davanzale, cimasa, persiane aperte (colore) se richieste
  function finestra(g, w, h, x, y0, z, o) {
    o = o || {}; const mc = o.cornice || 'pietraChiara', tipo = o.arco ? 'arco' : 'rett';
    if (LOD) return vano(g, w + .2, h + .1, tipo, o.vetro || 'buio', x, y0, z + .03, .06);
    vano(g, w + .36, h + .22, tipo, mc, x, y0 - .04, z + .02, .04);
    vano(g, w, h, tipo, o.vetro || 'buio', x, y0, z + .045, .03);
    blocco(g, w + .5, .12, .24, mc, x, y0 - .14, z + .12);
    if (o.cimasa !== false) blocco(g, w + .6, .16, .2, mc, x, y0 + h + .18, z + .1);
    if (o.persiane) for (const s of [-1, 1]) blocco(g, w / 2, h, .04, o.persiane, x + s * (w * .75 + .2), y0, z + .02);
  }
  // balaustra di pietra lungo +X: zoccolo, balaustrini, pilastrini ogni 3 m, cimasa (col lod basso un parapetto pieno)
  function balaustra(g, L, h, m, x, y0, z, ry) {
    const gg = grp(g, x, y0, z, ry); blocco(gg, L, .18, .4, m, L / 2, 0, 0); blocco(gg, L + .1, .14, .46, m, L / 2, h - .14, 0, LOD ? 0 : .02);
    if (LOD) { blocco(gg, L, h - .32, .26, m, L / 2, .18, 0); return gg; }
    const np = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= np; i++) blocco(gg, .36, h - .32, .36, m, Math.min(L - .18, Math.max(.18, i * L / np)), .18, 0);
    for (let i = 0; i < np; i++) { const x0 = i * L / np + .2, x1 = (i + 1) * L / np - .2, n = Math.max(1, Math.round((x1 - x0) / .45)); for (let j = 0; j < n; j++) blocco(gg, .13, h - .32, .13, m, x0 + (j + .5) * (x1 - x0) / n, .18, 0); }
    return gg;
  }
  // mantovana (frangia a denti) sotto una gronda: lastra sottile lunga L lungo +X da x, alta h, che pende da y
  function frangia(g, L, h, dente, m, x, y, z, ry) {
    if (LOD) return null;
    const n = Math.max(1, Math.round(L / dente)), d = L / n, s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, -h * .45);
    for (let i = n - 1; i >= 0; i--) { s.lineTo(i * d + d / 2, -h); s.lineTo(i * d, -h * .45); }
    s.lineTo(0, 0); const geo = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }); geo.translate(0, 0, -.015);
    return add(g, geo, m, x, y, z, 0, ry);
  }
  // materiale a strisce (sbarre, travi di testa, cavalli di Frisia): n coppie di strisce lungo la u della faccia, diagonali se diag; in Node il primo colore
  const STR = {};
  function strisce(c1, c2, n, diag) {
    const k = `${c1}|${c2}|${n}|${diag}`; if (STR[k]) return STR[k];
    if (typeof document === 'undefined') return (STR[k] = mat(c1));
    const c = document.createElement('canvas'); c.width = 32 * n * 2; c.height = 32; const ctx = c.getContext('2d');
    ctx.fillStyle = COL[c1] || c1; ctx.fillRect(0, 0, c.width, 32); ctx.fillStyle = COL[c2] || c2;
    for (let i = 0; i < n; i++) { const x = i * 64 + 32; ctx.beginPath(); if (diag) { ctx.moveTo(x, 0); ctx.lineTo(x + 32, 0); ctx.lineTo(x, 32); ctx.lineTo(x - 32, 32); } else { ctx.rect(x, 0, 32, 32); } ctx.fill(); }
    if (diag) { ctx.beginPath(); ctx.moveTo(c.width, 0); ctx.lineTo(c.width + 32, 0); ctx.lineTo(c.width, 32); ctx.lineTo(c.width - 32, 32); ctx.fill(); }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter;
    return (STR[k] = new THREE.MeshStandardMaterial({ map: t, roughness: .6 }));
  }
  // traversine di un binario lungo +X in un'unica geometria (solo la faccia di sopra: 2 triangoli l'una; dall'alto i fianchi non si vedono)
  function traversine(L, passo, lw, h, d) {
    return geoCache(`TR${L}|${passo}|${lw}|${h}|${d}`, () => {
      const P = [], n = Math.max(1, Math.floor(L / passo)), q = (a, b, c, e) => P.push(...a, ...b, ...c, ...a, ...c, ...e);
      for (let i = 0; i < n; i++) { const x0 = (i + .5) * L / n - lw / 2, x1 = x0 + lw, z0 = -d / 2, z1 = d / 2;
        q([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0]); }
      P.push(0, 0, 0, L, 0, 0, L, 0, 0);   // un triangolo nullo sul piano di posa: l'ingombro arriva fino alla massicciata su cui le traverse poggiano
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals(); return geo; });
  }
  // un binario lungo +X da x0 per L, asse in z, posato a y0 (sopra la massicciata): traverse di legno ogni 65 cm, due rotaie con la suola (scartamento 1,435)
  function binario(g, L, x0, y0, z) {
    const gg = grp(g, x0, y0, z);
    if (LOD) blocco(gg, L, .15, 2.4, 'legno', L / 2, 0, 0); else add(gg, traversine(L, .65, .24, .15, 2.4), 'legno', 0, 0, 0);
    for (const s of [-1, 1]) { blocco(gg, L, .15, .07, 'rotaia', L / 2, .15, s * .7535); if (!LOD) blocco(gg, L, .03, .15, 'rotaia', L / 2, .15, s * .7535); }
    return gg;
  }
  // massicciata a trapezio lungo +X da x0 per L, fra z0 e z1 (in cima), alta h, con le scarpe a 45°
  function massicciata(g, L, z0, z1, h, x0, y0) { return sezione(g, [[z0 - h, 0], [z1 + h, 0], [z1, h], [z0, h]], L, 'massicciata', x0 || 0, y0 || 0, 0); }
  // colonna di ghisa tornita su plinto di pietra: alta hc sopra il plinto (da y0)
  function colonnaGhisa(g, x, y0, z, hc, plinto, seg) {
    const hp = plinto === false ? 0 : .4; if (hp) blocco(g, .6, hp, .6, 'pietraChiara', x, y0, z, .03);
    if (LOD) return cil(g, .14, .14, hc, 6, 'ghisa', x, y0 + hp, z);
    return tornito(g, [[.22, 0], [.22, .12], [.12, .32], [.1, hc - .6], [.14, hc - .45], [.24, hc - .08], [.27, hc], [0, hc]], seg || 8, 'ghisa', x, y0 + hp, z);
  }

  // [pezzi2] falda ottagonale (tronco di piramide aperto) fra il raggio r0 alla quota y0 e r1 a y1, vertici come ott() della tettoia;
  // sotto = true la gira verso il basso (il perlinato visto da sotto)
  function falda(g, r0, y0, r1, y1, m, cx, sotto) {
    const P = [], o = r => Array.from({ length: 8 }, (_, k) => { const t = k * PI / 4 + PI / 8; return [Math.cos(t) * r, Math.sin(t) * r]; }), A = o(r0), B = o(r1);
    for (let k = 0; k < 8; k++) { const a = A[k], b = A[(k + 1) % 8], c = B[(k + 1) % 8], d = B[k], q = [[a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]];
      const tri = sotto ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; tri.forEach(i => P.push(...q[i])); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
    return add(g, geo, m, cx, 0, 0);
  }
  // ================= 3. L'OTTOCENTO: Mercato, stazione, ferrovia (E3) =================
  DOC.tettoia_mercato = { diametro: 32, h: 7, lanterna: true, orologio: true, nota: 'tettoia ottagonale (diametro fra i lati) in ghisa verde: colonne tornite su plinti, archetti fra le colonne con gli occhi, trave di gronda con la mantovana, falde di lamiera zincata, colonne interne e lanterna di aerazione vetrata con l\'orologio; basolato con lo scalino. Centro in (diametro/2, 0, 0)' };
  T.tettoia_mercato = o => {
    o = def(o, DOC.tettoia_mercato); const g = new THREE.Group(), D = o.diametro, a = D / 2, H = o.h, cx = a, c8 = Math.cos(PI / 8), s8 = Math.sin(PI / 8), yP = .2;
    const ott = r => Array.from({ length: 8 }, (_, k) => { const t = k * PI / 4 + PI / 8; return [Math.cos(t) * r, Math.sin(t) * r]; });
    const Rc = a / c8, Rk = Rc - .6, ak = Rk * c8, e = 2 * Rk * s8, nb = Math.max(2, Math.round(e / 4.5)), bay = e / nb, V = ott(Rk);
    // [pezzi2] il basolato è a filo di terra (4 cm: i banchi e la gente ci stanno sopra, non dentro) e lo scalino è il cordolo di pietra
    // largo un metro sotto le colonne del perimetro
    if (LOD) prisma(g, ott(Rc), yP, 'pietra', cx, 0, 0);   // da lontano basta la sagoma
    else { prisma(g, ott(Rc - .5), .04, 'pietra', cx, 0, 0); const Vo = ott(Rc), Vn = ott(Rc - .95 / c8); for (let k = 0; k < 8; k++) prisma(g, [Vo[k], Vo[(k + 1) % 8], Vn[(k + 1) % 8], Vn[k]], yP, 'pietraChiara', cx, 0, 0); }
    const RE = Rc + .9, aE = RE * c8, eE = 2 * RE * s8, yE = H + .45, rL = o.lanterna ? Math.max(2.2, Rc * .26) : .5, hr = (RE - rL) * .3, yTop = yE + hr;
    for (let k = 0; k < 8; k++) {
      const A = V[k], B = V[(k + 1) % 8];
      for (let i = 0; i < nb; i++) colonnaGhisa(g, cx + A[0] + (B[0] - A[0]) * i / nb, yP, A[1] + (B[1] - A[1]) * i / nb, H - yP - .4, true, 6);   // [pezzi2] sei facce bastano (i triangoli vanno alle falde)
      const gq = grp(g, cx, 0, 0, HP - (k + 1) * PI / 4);                                           // il lato k: x lungo il lato, +Z verso fuori
      blocco(gq, e + .4, .45, .3, 'ghisa', 0, H, ak);                                                // trave di gronda
      if (!LOD) for (let i = 0; i < nb; i++) { const r = bay / 2 - .1; add(gq, geoCache(`TA${r}|${LOD}`, () => new THREE.TorusGeometry(r, .07, 4, LOD ? 5 : 9, PI)), 'ghisa', -e / 2 + bay * (i + .5), H - r, ak);   // archetto fra le colonne
        if (i % 2 === 0) add(gq, geoCache('TO', () => new THREE.TorusGeometry(.24, .04, 3, 8)), 'ghisa', -e / 2 + bay * i, H - .32, ak); }                 // l'occhio sopra il capitello
      if (!LOD) { blocco(gq, eE, .16, .22, 'zinco', 0, yE - .16, aE); frangia(gq, eE, .55, .7, 'ghisa', -eE / 2, yE - .16, aE + .12); }   // grondaia e mantovana
    }
    // [pezzi2] le falde a spicchi: la corona esterna di lamiera ondulata, l'anello delle lastre di vetro coi regoli, la corona alta di
    // lamiera fino alla lanterna; sotto la lamiera il perlinato scuro (da sotto non si vede il cielo); i costoloni di ghisa sugli otto
    // displuvi e i regoli sul vetro; da sopra la tettoia è un ottagono a spicchi, non più un piatto grigio
    const RR = t => RE + (rL - RE) * t, YY = t => yE + hr * t, t1 = .4, t2 = .78;
    falda(g, RR(0), YY(0), RR(t1), YY(t1), 'zinco', cx); falda(g, RR(t1), YY(t1), RR(t2), YY(t2), LOD ? 'piombo' : 'vetro', cx); falda(g, RR(t2), YY(t2), rL, yTop, 'zinco', cx);   // (da lontano il vetro è lamiera scura: niente trasparenze)
    if (!LOD) { falda(g, RR(0) - .1, YY(0) - .06, RR(t1), YY(t1) - .06, 'legnoScuro', cx, true); falda(g, RR(t2), YY(t2) - .06, rL, yTop - .06, 'legnoScuro', cx, true); }
    { const Ve = ott(RE), Vt = ott(rL); for (let k = 0; k < 8; k++) asta(g, [cx + Ve[k][0], yE + .06, Ve[k][1]], [cx + Vt[k][0], yTop + .06, Vt[k][1]], LOD ? .1 : .09, 'ghisa', 6);   // i costoloni
      if (!LOD) { const A = ott(RR(t1)), B = ott(RR(t2)); for (let k = 0; k < 8; k++) for (let j = 1; j < 3; j++) { const f = j / 3, a = [A[k][0] + (A[(k + 1) % 8][0] - A[k][0]) * f, A[k][1] + (A[(k + 1) % 8][1] - A[k][1]) * f], b = [B[k][0] + (B[(k + 1) % 8][0] - B[k][0]) * f, B[k][1] + (B[(k + 1) % 8][1] - B[k][1]) * f]; asta(g, [cx + a[0], YY(t1) + .04, a[1]], [cx + b[0], YY(t2) + .04, b[1]], .035, 'ghisa', 3); }
        for (const t of [t1, t2]) { const P = ott(RR(t)); for (let k = 0; k < 8; k++) asta(g, [cx + P[k][0], YY(t) + .05, P[k][1]], [cx + P[(k + 1) % 8][0], YY(t) + .05, P[(k + 1) % 8][1]], .05, 'ghisa', 3); } } }   // i regoli e le traverse del lucernario
    if (!LOD) for (let k = 0; k < 8; k++) { const gq = grp(g, cx, 0, 0, HP - (k + 1) * PI / 4); blocco(gq, .04, .04, 1.25, 'ferroScuro', 0, H + .05, ak - .5); blocco(gq, .03, .77, .03, 'ferroScuro', 0, H - .52, ak - 1.1); add(gq, geoCache('TLp', () => new THREE.CylinderGeometry(.08, .32, .22, 8, 1, true)), 'zinco', 0, H - .62, ak - 1.1); add(gq, geoCache('TLb', () => new THREE.SphereGeometry(.13, 6, 4)), 'lampada', 0, H - .7, ak - 1.1); }   // le lampade appese alla trave, coi piatti di lamiera
    const Vi = ott(rL - .25);
    for (let k = 0; k < 8; k++) { colonnaGhisa(g, cx + Vi[k][0], .04, Vi[k][1], yTop - .04 - .4, true, 6);   // colonne interne fino alla lanterna
      const gq = grp(g, cx, 0, 0, HP - (k + 1) * PI / 4); blocco(gq, 2 * (rL - .25) * s8 + .3, .3, .25, 'ghisa', 0, yTop - .3, (rL - .25) * c8);
      if (!LOD) asta(g, [cx + V[k][0], H - .1, V[k][1]], [cx + Vi[k][0], yTop - .6, Vi[k][1]], .04, 'ghisa'); }   // tiranti
    if (o.lanterna) { const hL = 1.4 + D * .02, rd = rL * .92;
      add(g, new THREE.CylinderGeometry(rd, rd, hL, 8), 'vetro', cx, yTop + hL / 2, 0, 0, PI / 8);
      if (!LOD) for (const p of ott(rd)) blocco(g, .14, hL, .14, 'ghisa', cx + p[0], yTop, p[1]);
      add(g, new THREE.CylinderGeometry(rL * 1.12, rL * 1.12, .25, 8), 'ghisa', cx, yTop + hL + .12, 0, 0, PI / 8);
      add(g, new THREE.CylinderGeometry(.15, rL * 1.12, rL * .55, 8), 'zinco', cx, yTop + hL + .25 + rL * .275, 0, 0, PI / 8);
      const yF = yTop + hL + .25 + rL * .55; add(g, new THREE.SphereGeometry(.22, LOD ? 6 : 10, LOD ? 4 : 8), 'ottone', cx, yF + .1, 0);
      if (!LOD) { blocco(g, .05, 1.4, .05, 'ferro', cx, yF + .25, 0); blocco(g, .6, .3, .02, 'ferro', cx + .3, yF + 1.2, 0); }   // asta con la banderuola
      if (o.orologio) orologio(g, Math.min(.85, rd * .38), cx, yTop + hL / 2, rd * c8 + .05, 0, o.ora, o.min);
    } else add(g, new THREE.SphereGeometry(.3, 8, 6), 'ottone', cx, yTop + .1, 0);
    g.userData.misure = [2 * RE, yTop + (o.lanterna ? 4 : .4), 2 * RE]; return g;
  };

  DOC.stazione = { L: 40, piani: 2, piazzale: true, binari: 2, pensilina: true, orologio: true, nome: 'PORTO VECCHIO', P: 11, hp: 5, marc: 6, hMarc: .9, abbandonata: false, nota: 'fabbricato viaggiatori dell\'Ottocento: zoccolo di pietra, ali in ocra con le arcate al piano terra e le finestre con le persiane, cantonali, corpo centrale avanzato con le lesene, il nome e l\'attico dell\'orologio, cornicione su modiglioni e balaustra, la marquise di ferro e vetro sull\'ingresso con le lanterne; dietro (−Z) le porte con l\'architrave, le finestre, il marciapiede (marc m, alto hMarc) col cordolo di pietra e la pensilina in ghisa: colonne coi capitelli e i saettoni, falda di zinco a campate col perlinato sotto, lucernario, gronda e pluviali, mantovana anche sulle testate, lampade appese, l\'orologio a bandiera, i cartelli del nome, la bacheca dell\'orario, panchine, la fontanella, il carrello dei bagagli, i cestini; i binari; davanti (+Z) il piazzale coi lampioni. P: profondità, hp: altezza dei piani; abbandonata: vani bui o murati, niente luci, la mantovana e la falda a pezzi, l\'orologio fermo' };
  T.stazione = o => {
    o = def(o, DOC.stazione); const g = new THREE.Group(), L = o.L, P = o.P, hp = o.hp, hW = o.piani * hp, Lc = Math.min(14, L * .34), xc = L / 2, zF = P / 2, hC = hW + 1.2, rr = caso(L * 7 + o.piani), ab = !!o.abbandonata, ha = Math.min(4, hp - .7);
    const luce = p => ab ? (rr() < .25 ? 'mattone' : 'buio') : rr() < p ? 'finestraAccesa' : 'buio';   // [campagna] la stazione abbandonata: vani bui, qualcuno murato
    blocco(g, L, .9, P + .2, 'pietra', L / 2, 0, 0, .03);                                          // zoccolo
    blocco(g, L, hW - .9, P, 'ocra', L / 2, .9, 0);                                                 // le ali
    blocco(g, Lc, hC, P + .8, 'intonaco', xc, 0, 0);                                                // corpo centrale, avanzato di 40 cm
    const nB = Math.max(3, Math.round(L / 4)), bay = L / nB, zC = zF + .4, hD = Math.min(3.5, ha - .5), hF = Math.min(2.4, hp - 1.3);
    for (let i = 0; i < nB; i++) { const x = (i + .5) * bay, cen = Math.abs(x - xc) < Lc / 2 - .5, z = cen ? zC : zF;
      if (Math.abs(x - xc) > Lc / 2 - .5 && Math.abs(x - xc) < Lc / 2 + .5) continue;            // niente vano a cavallo dello spigolo del corpo centrale
      if (!LOD) vano(g, 2.6, ha, 'arco', 'pietraChiara', x, .15, z + .02, .04); vano(g, 2.1, ha - .3, 'arco', cen && !ab ? 'finestraAccesa' : luce(.3), x, .15, z + .045, .03);   // arcate del piano terra (la sala d'aspetto e qualche ufficio accesi di notte) [pezzi2]
      if (!LOD) blocco(g, .4, .55, .14, 'pietraChiara', x, ha - .25, z + .07, .02);   // chiave di volta
      if (!LOD) { const zb = -zF - (cen ? .4 : 0); vano(g, 1.9, hD, 'rett', ab && rr() < .3 ? 'mattone' : 'buio', x, .15, zb - .03, .06); if (nB <= 10) blocco(g, 2.3, .14, .2, 'pietraChiara', x, hD + .15, zb - .1);   // porte sul marciapiede, con l'architrave
        if (nB <= 10 || i % 2 === 0) for (let p = 1; p < o.piani; p++) finestra(g, 1.2, hF, x, p * hp + .7, zb, { persiane: ab || i % 2 ? null : 'persiana', vetro: luce(.2) }); }   /* sul fabbricato lungo una campata sì e una no */   // [campagna] le finestre anche sul lato dei binari
      for (let p = 1; p < o.piani; p++) finestra(g, 1.2, hF, x, p * hp + .7, z, { persiane: (i + p) % 3 ? 'persiana' : null, arco: cen, vetro: luce(.35) });   // [pezzi2] gli alloggi del capostazione, accesi a caso
    }
    for (let p = 1; p < o.piani; p++) cornice(g, L, P, .12, .3, 'pietraChiara', 0, p * hp - .1, 0);   // fasce marcapiano
    for (const s of [-1, 1]) blocco(g, .8, hC, .25, 'pietraChiara', xc + s * (Lc / 2 - .4), 0, zC + .1, .03);   // lesene bugnate del corpo centrale
    if (!LOD) for (const s of [-1, 1]) for (const xx of [.25, L - .25]) blocco(g, .55, hW - .9, .55, 'pietraChiara', xx, .9, s * (zF - .25), .02);   // [campagna] i cantonali delle ali
    cornice(g, L, P, .3, .6, 'pietraChiara', 0, hW, 0); cornice(g, Lc, P + .8, .35, .6, 'pietraChiara', xc - Lc / 2, hC, 0);
    if (!LOD) for (let x = .5; x < L; x += L > 44 ? 1.4 : .9) if (Math.abs(x - xc) > Lc / 2 + .2) blocco(g, .18, .3, .3, 'pietraChiara', x, hW - .3, zF + .15);   // modiglioni sotto il cornicione
    for (const [x0, x1] of [[0, xc - Lc / 2], [xc + Lc / 2, L]]) balaustra(g, x1 - x0 - .3, 1, 'pietraChiara', x0 + .15, hW + .6, zF - .1);   // balaustre delle ali
    const wA = Lc * .62, yA = hC + .6; blocco(g, wA, 3, 1.4, 'intonaco', xc, yA, zC - .7);            // l'attico dell'orologio
    cornice(g, wA, 1.4, .25, .45, 'pietraChiara', xc - wA / 2, yA + 3, zC - .7);
    if (!LOD) for (const s of [-1, 1]) { blocco(g, .5, .5, .5, 'pietraChiara', xc + s * (wA / 2 - .25), yA + 3.45, zC - .4); add(g, new THREE.SphereGeometry(.3, 10, 8), 'pietraChiara', xc + s * (wA / 2 - .25), yA + 4.2, zC - .4); }   // acroteri a palla
    if (o.orologio) { const ro = Math.min(1.1, wA * .36); toro(g, ro + .15, .12, 24, 'pietraChiara', xc, yA + 1.5, zC + .02, 0, 0); orologio(g, ro, xc, yA + 1.5, zC + .04, 0, ab ? 4 : o.ora, ab ? 37 : o.min); }
    if (o.nome) { blocco(g, Math.min(Lc - .6, o.nome.length * .55 + 1), .9, .1, 'pietraChiara', xc, hC - 1.6, zC + .05); scritta(g, o.nome, Math.min(Lc - .8, o.nome.length * .5), .7, xc, hC - 1.15, zC + .11, 0, '#3a3630'); }   // il nome sulla fascia sotto il cornicione
    // [campagna] la marquise sull'ingresso (ferro e vetro sulle mensole) e le lanterne a muro ai lati del corpo centrale
    if (!LOD) { const wM = Math.min(Lc - 1, 5), yM = ha + .35;
      blocco(g, wM, .1, 1.6, ab ? 'ruggine' : 'vetro', xc, yM, zC + .8); blocco(g, wM + .1, .14, .08, 'ghisa', xc, yM - .02, zC + 1.66); frangia(g, wM, .3, .3, 'ghisa', xc - wM / 2, yM, zC + 1.7);
      for (const s of [-1, 1]) { asta(g, [xc + s * (wM / 2 - .2), yM - .9, zC + .05], [xc + s * (wM / 2 - .2), yM, zC + 1.6], .04, 'ghisa'); asta(g, [xc + s * (wM / 2 - .2), yM + 1.1, zC + .05], [xc + s * (wM / 2 - .2), yM + .1, zC + 1.6], .025, 'ghisa'); }
      for (const s of [-1, 1]) { const xl = xc + s * (Lc / 2 + .7); blocco(g, .08, .08, .45, 'ghisa', xl, ha - .2, zF + .22); blocco(g, .3, .45, .3, ab ? 'buio' : 'lampada', xl, ha - .55, zF + .45); blocco(g, .38, .06, .38, 'ghisa', xl, ha - .1, zF + .45); } }
    if (o.pensilina) { const dm = o.marc, hm = o.hMarc, dy = hm - .9, zE = -zF - dm + .4, zc = -zF - dm * .63, nc = Math.max(2, Math.round(L / 6)), Lp = L + 4, yT = 4.5 + dy, yW = 5.5 + dy, yE = 4.75 + dy;
      blocco(g, L + 6, hm, dm, 'cemento', L / 2, 0, -zF - dm / 2, .03); blocco(g, L + 6, .04, .45, 'pietraChiara', L / 2, hm, -zF - dm + .23); blocco(g, L + 6, .02, .12, ab ? 'cemento' : 'giallo', L / 2, hm + .01, -zF - dm + .75);   // marciapiede col cordolo   [ferrovia] la linea gialla di sicurezza (12 cm, a 75 cm dal ciglio) come nelle stazioni italiane di pietra e la linea
      const cols = []; for (let i = 0; i <= nc; i++) cols.push(1 + i * (L - 2) / nc);
      cols.forEach((x, ic) => { colonnaGhisa(g, x, hm, zc, 3.6, false, nc > 6 ? 5 : 6); if (!LOD && (nc <= 6 || ic % 2 === 0 || ic === nc)) { blocco(g, .5, .2, .5, 'ghisa', x, yT - .62, zc); for (const s of [-1, 1]) asta(g, [x, yT - .9, zc], [x, yT - .05, zc + s * 1.2], .045, 'ghisa'); } });   // le colonne coi capitelli e i saettoni
      blocco(g, Lp, .48, .22, 'ghisa', L / 2, yT, zc);                                              // trave sulle colonne
      const yAt = z => yW + (yE - yW) * (z + zF) / (zE + zF);                                         // la quota della falda
      // la falda di zinco a campate (alla stazione abbandonata ne manca qualcuna), il perlinato sotto, il lucernario
      const nf = ab ? Math.max(2, Math.round(Lp / 4)) : 1, lf = Lp / nf;   /* a campate solo all'abbandonata (ne mancano); intera: una lastra sola */ for (let k = 0; k < nf; k++) { if (ab && (k === 1 || (k === nf - 2 && nf > 4))) continue;
        sezione(g, [[-zF, yW], [zE, yE], [zE, yE + .15], [-zF, yW + .18]], lf + .02, ab && k % 3 === 2 ? 'ruggine' : 'zinco', -2 + k * lf, 0, 0);
        if (!LOD) sezione(g, [[-zF, yW - .1], [zE + .1, yE - .1], [zE + .1, yE - .06], [-zF, yW - .06]], lf, 'legno', -2 + k * lf, 0, 0); }
      if (!LOD && !ab) { const z0 = -zF - dm * .2, z1 = z0 - Math.min(1.4, dm * .25); sezione(g, [[z0, yAt(z0) + .14], [z1, yAt(z1) + .14], [z1, yAt(z1) + .3], [z0, yAt(z0) + .3]], Lp - 1, 'vetro', -1.5, 0, 0); }
      if (!LOD) { cilX(g, .1, Lp, 8, 'zinco', L / 2, yE + .02, zE - .08); for (const x of [cols[0], cols[cols.length - 1]]) asta(g, [x + .3, yE, zE - .08], [x + .3, hm + .1, zc - .3], .06, 'zinco'); }   // la gronda e i pluviali
      if (!LOD) { frangia(g, ab ? Lp * .45 : Lp, .45, L > 44 ? 1.2 : .9, 'legno', -2, yE + .03, zE - .02); if (ab) frangia(g, Lp * .3, .45, .9, 'legno', -2 + Lp * .62, yE + .03, zE - .02);   // la mantovana (a pezzi, all'abbandonata)
        if (L <= 44) for (const xe of [-2, L + 2]) frangia(g, dm - .5, .35, .7, 'legno', xe, yAt(-zF - (dm - .4) / 2) - .05, -zF - .1, HP);   // le testate
        const bc = (L - 2) / nc, xo = 1 + (Math.floor(nc / 2) - .5) * bc, xn = xo + bc; blocco(g, .08, .8, .08, 'ghisa', xo, yT - .8, zc); for (const r of [0, PI]) orologio(g, .45, xo, yT - 1.1, zc + (r ? -.05 : .05), r, ab ? 4 : o.ora, ab ? 37 : o.min);   // l'orologio a bandiera, a due facce
        for (const xs of nc > 2 && nc <= 6 ? [cols[1] - bc / 2, xn, cols[nc - 1] + bc / 2] : [xn]) { const wc = Math.min(3.6, bc - .6); blocco(g, wc, .7, .08, 'blu', xs, yT - .4, zc); for (const s of [-1, 1]) asta(g, [xs + s * (wc / 2 - .3), yT + .25, zc], [xs + s * (wc / 2 - .3), yT - .05, zc], .02, 'ferro'); scritta(g, o.nome || 'STAZIONE', wc - .3, .55, xs, yT - .05, zc - .05, PI, '#ffffff'); }   // i cartelli del nome
        for (let i = nc > 6 ? 1 : 0; i < nc; i += nc > 6 ? 2 : 1) { const x = cols[i] + bc / 2;   /* sulle pensiline lunghe una campata sì e una no */ asta(g, [x, yAt(zc) - .1, zc], [x, yT - .9, zc], .015, 'ferro'); blocco(g, .3, .36, .3, ab ? 'vetro' : 'lampada', x, yT - 1.26, zc); blocco(g, .5, .05, .5, 'ghisa', x, yT - .88, zc); }   // le lampade appese
        { const xb = L * .5 + bc * .5; blocco(g, 2.2, 1.4, .08, 'legno', xb, hm + 1.2, -zF - .06); blocco(g, 1.9, 1.1, .03, ab ? 'buio' : 'intonaco', xb, hm + 1.35, -zF - .11); scritta(g, ab ? 'ORARIO' : 'ORARIO DEI TRENI', 1.7, .2, xb, hm + 2.25, -zF - .14, PI, '#2a2620'); }   // la bacheca dell'orario
        for (const s of [-1, 1]) { const xb = xc + s * L * .28; for (const dx of [-.8, .8]) blocco(g, .08, .45, .45, 'ghisa', xb + dx, hm, -zF - 1.2); blocco(g, 1.8, .06, .45, 'legno', xb, hm + .45, -zF - 1.2); blocco(g, 1.8, .4, .06, 'legno', xb, hm + .5, -zF - .96); }   // panchine
        { const xf = Math.min(L - 1.5, xc + L * .42); cil(g, .3, .3, .12, 10, 'ghisa', xf, hm, zc + .9); cil(g, .2, .16, .9, 8, 'ghisa', xf, hm + .12, zc + .9); blocco(g, .5, .08, .5, 'ghisa', xf, hm + 1.02, zc + .9); }   // la fontanella
        if ((!ab || rr() < .7) && L <= 44) { const gc = grp(g, Math.max(1.5, xc - L * .4), hm, zc + .4, .2); blocco(gc, 2.2, .1, 1, 'legno', 0, .45, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cilZ(gc, .22, .08, 10, ab ? 'ruggine' : 'ferroScuro', sx * .7, .22, sz * .45); asta(gc, [1.1, .55, 0], [1.7, 1.1, 0], .03, 'ferro'); if (!ab) { blocco(gc, .8, .5, .6, 'castano', -.4, .55, 0); blocco(gc, .5, .35, .4, 'legno', .45, .55, .1); } }   // il carrello dei bagagli
        for (const x of [cols[0] + .6, cols[cols.length - 1] - .6]) cil(g, .2, .2, .7, 6, 'ghisa', x, hm, -zF - .5); }   // i cestini
      const zB0 = -zF - dm, zB1 = zB0 - 1.8 - (o.binari - 1) * 4.2 - 1.8;
      if (o.binari > 0) { massicciata(g, L + 6, zB1, zB0, .3, -3, 0); for (let i = 0; i < o.binari; i++) binario(g, L + 6, -3, .3, zB0 - 1.75 - i * 4.2); }
    }
    if (o.piazzale) { blocco(g, L + 4, .15, 4, 'pietraChiara', L / 2, 0, zF + 2); blocco(g, L + 4, .06, 12, 'asfalto', L / 2, 0, zF + 10);
      for (let x = 2; x <= L - 2 + .01; x += Math.max(12, (L - 4) / Math.round((L - 4) / 16))) lampione(g, 'ghisa', x, zF + 3.5); }
    g.userData.misure = [L + 6, yA + 4.5, P + (o.pensilina ? o.marc + o.binari * 4.2 + 2 : 0) + (o.piazzale ? 16 : 0)]; return g;
  };

  DOC.binari = { L: 25, binari: 2, rilevato: true, hRilevato: 2.5, palo: true, nota: 'segmento di ferrovia lungo +X: rilevato di terra col muro di pietra a scarpa sul fronte (+Z, il mare) con la copertina e i barbacani, scarpata d\'erba dietro, massicciata, traverse e rotaie; palo del telegrafo con gli isolatori. Si accostano traslando di L' };
  T.binari = o => {
    o = def(o, DOC.binari); const g = new THREE.Group(), L = o.L, n = Math.max(1, o.binari), h = o.rilevato ? o.hRilevato : 0, wb = (n - 1) * 4 + 3.6, Wt = wb + 3.2;
    if (o.rilevato && h > .8) {
      sezione(g, [[-Wt / 2 - 1.5 * h, 0], [Wt / 2 + .2 * h, 0], [Wt / 2, h], [-Wt / 2, h]], L, 'terra', 0, 0, 0);        // il corpo del rilevato
      sezione(g, [[-Wt / 2 - 1.5 * h, 0], [-Wt / 2 - 1.5 * h + .4, 0], [-Wt / 2 + .3, h - .02], [-Wt / 2, h]], L, 'erba', 0, 0, 0);   // la scarpata d'erba dietro
      sezione(g, [[Wt / 2 - .4, 0], [Wt / 2 + .2 * h + .1, 0], [Wt / 2 + .1, h], [Wt / 2 - .4, h]], L, 'pietra', 0, 0, 0);   // il muro a scarpa sul fronte
      blocco(g, L, .25, .75, 'pietraChiara', L / 2, h, Wt / 2 - .2, LOD ? 0 : .03);                       // copertina
      if (!LOD) for (let x = 2.5; x < L; x += 5) blocco(g, .14, .14, .2, 'buio', x, .6, Wt / 2 + .2 * h * (1 - .6 / h) + .05);   // barbacani
      if (!LOD) for (let x = 1.25; x < L; x += 5) blocco(g, .5, h * .6, .03, 'pietraScura', x, h * .3, Wt / 2 + .1 + .2 * h * .4 + .01).rotation.x = -Math.atan(.2);   // le colature sotto la copertina (usura)
    }
    massicciata(g, L, -wb / 2, wb / 2, .3, 0, h);
    for (let i = 0; i < n; i++) binario(g, L, 0, h + .3, (i - (n - 1) / 2) * 4);
    if (o.palo) { const zp = h ? -Wt / 2 + .6 : -wb / 2 - .35, x = L / 2; cil(g, .12, .09, 7.5, 8, 'legno', x, h, zp);
      blocco(g, 1.6, .12, .12, 'legno', x, h + 6.8, zp); if (!LOD) for (const dx of [-.65, -.25, .25, .65]) cil(g, .05, .04, .18, 6, 'bianco', x + dx, h + 6.92, zp); }
    g.userData.misure = [L, h + (o.palo ? 7.5 : .8), Wt + (h ? 1.7 * h : 0)]; return g;
  };

  DOC.sottopasso = { w: 5, h: 3.6, L: 16, binario: true, hRilevato: 0, nota: 'sottopasso a volta sotto il rilevato (la strada passa lungo Z, la ferrovia corre lungo X): fornice a tutto sesto con la ghiera di conci e la chiave, spalle di bugnato, cornice e parapetti, colature, lampada sotto la volta, strada d\'asfalto; hRilevato 0 = altezza minima' };
  T.sottopasso = o => {
    o = def(o, DOC.sottopasso); const g = new THREE.Group(), L = Math.max(o.L, o.w + 6), w = o.w, Hr = Math.max(o.hRilevato, o.h + 1.6), P = 9, xc = L / 2;
    pareteArchi(g, L, Hr, P, [{ x: xc, w, h: o.h }], 'pietra', 0, 0, 0);                             // il rilevato murato, col fornice che lo attraversa
    blocco(g, w + .6, .06, P + 6, 'asfalto', xc, 0, 0);                                              // la strada sotto
    for (const s of [1, -1]) { const gg = grp(g, xc, 0, 0, s > 0 ? 0 : PI), zf = P / 2;
      conci(gg, w / 2, .5, 11, 'pietraChiara', 0, o.h - w / 2, zf - .15);
      for (const d of [-1, 1]) blocco(gg, .9, o.h - w / 2 + .15, .4, 'pietraChiara', d * (w / 2 + .45), 0, zf, LOD ? 0 : .03);   // spalle
      if (!LOD) for (let y = .55; y < o.h - w / 2; y += .55) for (const d of [-1, 1]) blocco(gg, .95, .05, .42, 'pietraScura', d * (w / 2 + .45), y - .03, zf);   // i giunti del bugnato
      cornice(gg, L, .5, .15, .35, 'pietraChiara', -xc, Hr - .35, zf);                               // cornice
      blocco(gg, L, .9, .4, 'pietraChiara', 0, Hr, zf - .2, LOD ? 0 : .03);                          // parapetto
      if (!LOD) for (const dx of [-w / 2 - 1.6, w / 2 + 1.3, -w / 2 - 3]) blocco(gg, .35 + Math.abs(dx) * .02, Hr * .45, .03, 'pietraScura', dx, Hr * .5, zf + .01);   // colature
    }
    if (!LOD) { blocco(g, .3, .2, .3, 'ferro', xc, o.h - .2, 0); blocco(g, .2, .12, .2, 'lampada', xc, o.h - .32, 0); }   // la lampada sotto la volta
    if (o.binario) { massicciata(g, L, -2.2, 2.2, .3, 0, Hr); binario(g, L, 0, Hr + .3, 0); }
    g.userData.misure = [L, Hr + 1, P + 6]; return g;
  };

  DOC.passaggio_livello = { w: 8, aperto: false, casello: true, nota: 'passaggio a livello: binario lungo X, strada lungo Z (larga w) con le rampe e il riempimento fra le rotaie; due sbarre a strisce bianche e rosse col contrappeso e la forcella, croci di Sant\'Andrea, lanterne rosse, casello del guardiano col tetto di coppi' };
  T.passaggio_livello = o => {
    // [campagna] obliquo: l'angolo fra la strada e il binario (di serie π/2, a squadra); la strada e le sue cose girano attorno al centro
    o = def(o, DOC.passaggio_livello); const g = new THREE.Group(), ob = Math.max(.6, Math.min(PI - .6, o.obliquo || HP)), sq = Math.abs(ob - HP) < .001, w = o.w, wx = sq ? w : w / Math.sin(ob), Lt = wx + 14, xc = Lt / 2, sk = sq ? 1 : 1 / Math.sin(ob);
    massicciata(g, Lt, -1.6, 1.6, .15, 0, 0); binario(g, Lt, 0, .15, 0);                          // binario (rotaie in cima a .45)
    const r = sq ? g : grp(g, xc, 0, 0, HP - ob), x0 = sq ? xc : 0;
    blocco(r, w, .44, 3.4 * sk, 'asfalto', x0, 0, 0);                                                // il riempimento fra le rotaie
    for (const s of [-1, 1]) { sezione(r, [[s * 1.7 * sk, 0], [s * 4.7 * sk, 0], [s * 4.7 * sk, .06], [s * 1.7 * sk, .44]], w, 'asfalto', x0 - w / 2, 0, 0); blocco(r, w, .06, 5, 'asfalto', x0, 0, s * (4.7 * sk + 2.5)); }   // rampe e strada
    const strada = strisce('bianco', 'rosso', 4, false);
    for (const s of [1, -1]) {                                                                       // le due sbarre, una per lato, ai capi opposti della strada
      const xp = x0 - s * (w / 2 + .7), zp = s * 4 * sk, hb = 1.1;
      blocco(r, .5, .5, .5, 'cemento', xp, 0, zp); cil(r, .12, .1, hb + .1, 8, 'bianco', xp, .5, zp);
      const pv = grp(r, xp, .5 + hb, zp); if (o.aperto) pv.rotation.z = s * HP * .95;
      blocco(pv, w + .6, .12, .1, strada, s * (w + .6) / 2, -.06, .14); blocco(pv, 1.1, .3, .25, 'cemento', -s * .6, -.15, .14);   // asta e contrappeso
      if (!LOD) { blocco(pv, .2, .2, .2, 'ferro', 0, -.1, 0); cil(r, .05, .05, .5 + hb - .18, 6, 'bianco', xp + s * (w + .3), 0, zp + .14); blocco(r, .3, .08, .1, 'bianco', xp + s * (w + .3), .5 + hb - .2, zp + .14); }   // perno e forcella
      if (!LOD) { cil(r, .05, .05, 1, 6, 'ferro', xp, .6 + hb, zp); blocco(r, .25, .3, .2, 'buio', xp, 1.6 + hb, zp); for (const d of [-1, 1]) blocco(r, .14, .14, .05, 'faro', xp, 1.68 + hb, zp + d * .11); }   // lanterna rossa
      const xc2 = x0 + s * (w / 2 + .9), zc = s * 6.5 * sk; cil(r, .05, .05, 2.6, 6, 'ferro', xc2, 0, zc);   // croce di Sant'Andrea
      for (const rq of [.55, -.55]) { const b = blocco(r, 1.3, .22, .04, 'rosso', xc2, 2.3, zc + s * .05); b.rotation.set(0, s > 0 ? 0 : PI, rq); if (!LOD) { const c = blocco(r, 1.1, .1, .02, 'bianco', xc2, 2.36, zc + s * .08); c.rotation.set(0, s > 0 ? 0 : PI, rq); } }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) blocco(r, 1.4, .12, 7.9, 'cemento', x0 + sx * (w / 2 + .7), 0, sz * (5.75 * sk));   // le banchine ai lati della strada
    if (o.casello) { const gx = x0 + w / 2 + 3.1, gz = -6.4 * sk, gc = grp(r, gx, 0, gz);
      blocco(gc, 3.6, .4, 3.6, 'pietra', 0, 0, 0); blocco(gc, 3.4, 2.6, 3.4, 'intonacoRosso', 0, .4, 0); tettoFalde(gc, 3.4, 3.4, 1.1, 'coppi', -1.7, 3, 0, .35);
      finestra(gc, .8, 1.1, .7, 1.3, 1.7, { persiane: 'verdeScuro', cimasa: false }); vano(gc, .9, 2, 'rett', 'legno', -.8, .4, 1.73, .06);
      if (!LOD) { blocco(gc, 1.2, .3, .04, 'bianco', -.8, 2.55, 1.72); scritta(gc, o.nome || 'CASELLO 21', 1.1, .26, -.8, 2.7, 1.75, 0, '#222'); cil(gc, .12, .12, .8, 8, 'cemento', 1.2, 3.2, -.6); } }   // targa e comignolo
    g.userData.misure = [Lt + (o.casello ? 6 : 0), 4.2, 19 * sk]; return g;
  };

  DOC.carro_merci = { aperto: false, colore: 'castano', numero: 'PV 21 83 140', nota: 'carro chiuso a due assi (10 m ai respingenti): ruote, assi, boccole e balestre, longheroni e traverse di testa, respingenti e gancio, cassa con i montanti e le crociere, porta scorrevole sulla guida (aperta = buio dentro), tetto a botte, finestrelle d\'aerazione, scaletta. Le ruote poggiano a y = 0 (il piano del ferro)' };
  T.carro_merci = o => {
    o = def(o, DOC.carro_merci); const g = new THREE.Group(), C = o.colore, Cs = C === 'castano' ? 'castanoScuro' : 'ferroScuro', xc = 5, yF = 1.2, hb = 2.35, W = 2.75;
    for (const dx of [-2.75, 2.75]) { const x = xc + dx; cilZ(g, .08, 2.1, 8, 'ferroScuro', x, .5, 0);
      for (const s of [-1, 1]) { cilZ(g, .5, .14, 16, 'ferroScuro', x, .5, s * .75); if (!LOD) cilZ(g, .22, .16, 10, 'ferro', x, .5, s * .75);
        blocco(g, .32, .36, .26, 'ferroScuro', x, .32, s * 1.0, LOD ? 0 : .03); if (!LOD) for (let i = 0; i < 4; i++) blocco(g, 1.3 - i * .22, .045, .14, 'ferro', x, .68 + i * .045, s * 1.0); blocco(g, .9, .6, .04, 'ferroScuro', x, .45, s * 1.08); } }   // ruote, boccole, balestre, parasale
    for (const s of [-1, 1]) blocco(g, 9.1, .32, .14, 'ferroScuro', xc, .85, s * 1.0);               // longheroni
    for (const x of [.55, 9.45]) { blocco(g, .22, .38, 2.9, 'ferroScuro', x, .82, 0);               // traverse di testa coi respingenti
      for (const s of [-1, 1]) { const d = x < 5 ? -1 : 1; cilX(g, .17, .42, 10, 'ferro', x + d * .32, 1.05, s * .875); cilX(g, .21, .05, 12, 'ferroScuro', x + d * .55, 1.05, s * .875); }
      if (!LOD) { blocco(g, .4, .1, .12, 'ferro', x + (x < 5 ? -.25 : .25), .98, 0); blocco(g, .12, .35, .18, 'ferro', x + (x < 5 ? -.42 : .42), .88, 0); } }   // gancio a vite
    blocco(g, 8.8, .12, W + .1, 'ferroScuro', xc, yF - .1, 0);                                       // pavimento
    blocco(g, 8.6, hb, W, C, xc, yF, 0);                                                              // la cassa
    const tetto = []; for (let i = 0; i <= 8; i++) { const z = -W / 2 - .06 + i * (W + .12) / 8; tetto.push([z, .26 * (1 - (2 * z / (W + .12)) ** 2)]); }
    sezione(g, [...tetto, [W / 2 + .06, -.04], [-W / 2 - .06, -.04]], 8.8, 'piombo', xc - 4.4, yF + hb + .04, 0);   // tetto a botte
    for (const s of [-1, 1]) { const gs = grp(g, xc, 0, 0, s > 0 ? 0 : PI), zf = W / 2;
      if (!LOD) for (let x = -4.25; x <= 4.26; x += 8.5 / 8) blocco(gs, .08, hb, .05, Cs, x, yF, zf + .02);   // montanti
      if (!LOD) for (const d of [-1, 1]) { asta(gs, [d * 4.25, yF + .1, zf + .03], [d * 2.2, yF + hb - .1, zf + .03], .035, Cs); blocco(gs, .5, .3, .04, 'buio', d * 3.6, yF + hb - .45, zf + .03); blocco(gs, .6, .08, .1, Cs, d * 3.6, yF + hb - .12, zf + .05); }   // crociere e finestrelle col tettuccio
      const xd = o.aperto ? 1.9 : 0; if (o.aperto) blocco(gs, 1.9, 2.05, .03, 'buio', 0, yF + .05, zf + .01);
      blocco(gs, 1.9, 2.15, .06, C, xd, yF + .02, zf + .06); if (!LOD) { blocco(gs, .06, 2.1, .08, Cs, xd - .7, yF + .05, zf + .1); blocco(gs, .06, 2.1, .08, Cs, xd + .7, yF + .05, zf + .1); blocco(gs, .04, .5, .08, 'ferro', xd - .5, yF + 1, zf + .11); }   // porta scorrevole
      blocco(gs, 4.2, .08, .12, 'ferroScuro', .9, yF + 2.18, zf + .06); blocco(gs, 4.2, .08, .12, 'ferroScuro', .9, yF - .04, zf + .06);   // guide della porta
      if (!LOD) { blocco(gs, 1.2, .35, .03, Cs, -2.6, yF + .25, zf + .02); scritta(gs, o.numero, 1.1, .2, -2.6, yF + .42, zf + .06, 0, '#e8e4da'); scritta(gs, 'Gs  25 t', .7, .18, 2.9, yF + .5, zf + .03, 0, '#e8e4da'); }
      if (!LOD) { blocco(gs, .5, .05, .2, 'ferro', 4.1, .55, zf); blocco(gs, .04, .54, .04, 'ferro', 4.1, .58, zf + .03); blocco(gs, .04, 1.2, .04, 'ferro', 4.2, yF + .6, zf + .03); }   // predellino e maniglione
    }
    blocco(g, .2, .2, 2.0, 'ferroScuro', xc, .9, 0); if (!LOD) { cilX(g, .16, .6, 10, 'ferroScuro', xc, .82, .3); blocco(g, 2.4, .05, .05, 'ferro', xc, .88, -.3); }   // traversa di mezzo, cilindro del freno e tirante   // cilindro del freno
    g.userData.misure = [10.2, yF + hb + .3, 3]; return g;
  };

  DOC.locomotiva = { colore: 'castano', numero: 'LM 6031', nota: 'locomotiva da manovra diesel a tre assi accoppiati (9,2 m ai respingenti): telaio, ruote con le bielle, piano di passaggio con le ringhiere, cofano lungo con le griglie e il radiatore, fumaiolo, cabina a una estremità coi vetri, tetto bombato con le trombe, fanali, travi di testa a strisce gialle e nere, respingenti, scalette. Ruote a y = 0' };
  T.locomotiva = o => {
    o = def(o, DOC.locomotiva); const g = new THREE.Group(), C = o.colore, L = 9.2, xc = L / 2, yW = 1.35, ax = [2.3, 3.75, 5.2], zebra = strisce('giallo', 'buio', 5, true);
    for (const x of ax) { cilZ(g, .09, 1.9, 8, 'ferroScuro', x, .52, 0);
      for (const s of [-1, 1]) { cilZ(g, .52, .14, 16, 'ferroScuro', x, .52, s * .75); if (!LOD) { cilZ(g, .1, .14, 8, 'ferro', x, .52 + .22, s * .87); blocco(g, .34, .3, .2, 'ferroScuro', x, .38, s * .55); } } }
    if (!LOD) for (const s of [-1, 1]) blocco(g, ax[2] - ax[0] + .3, .1, .05, 'rosso', (ax[0] + ax[2]) / 2, .69, s * .96);   // bielle d'accoppiamento
    for (const s of [-1, 1]) blocco(g, L - 1, .75, .14, 'ferroScuro', xc, .6, s * .55);              // il telaio
    blocco(g, L - .4, .2, 2.9, 'ferroScuro', xc, yW - .2, 0);                                        // piano di passaggio
    for (const x of [.3, L - .3]) { blocco(g, .4, .55, 2.9, zebra, x, .75, 0);                       // travi di testa a strisce
      for (const s of [-1, 1]) { const d = x < xc ? -1 : 1; cilX(g, .17, .4, 10, 'ferro', x + d * .38, 1.0, s * .875); cilX(g, .21, .05, 12, 'ferroScuro', x + d * .6, 1.0, s * .875);
        if (!LOD) { blocco(g, .2, .2, .06, 'bianco', x + d * .22, 1.1, s * .9); blocco(g, .08, .52, .4, 'ferro', x + d * .1, .35, s * 1.25); } }   // respingenti, fanali bassi, scalette
      if (!LOD) blocco(g, .4, .1, .12, 'ferro', x + (x < xc ? -.35 : .35), .95, 0); }
    const xh0 = .6, xh1 = 6.2, hH = 1.7;                                                             // il cofano
    blocco(g, xh1 - xh0, hH, 1.8, C, (xh0 + xh1) / 2, yW, 0, LOD ? 0 : .06); blocco(g, xh1 - xh0, .12, 1.9, 'ferroScuro', (xh0 + xh1) / 2, yW + hH, 0);
    if (!LOD) { for (const s of [-1, 1]) for (const x0 of [1.3, 3.6]) { blocco(g, 1.6, 1, .03, 'buio', x0, yW + .35, s * .91); for (let i = 0; i < 7; i++) blocco(g, 1.6, .04, .05, C, x0, yW + .38 + i * .14, s * .92); }   // griglie
      blocco(g, .04, 1.2, 1.4, 'buio', xh0 - .01, yW + .25, 0); for (let i = 0; i < 6; i++) blocco(g, .05, 1.2, .05, 'ferro', xh0 - .02, yW + .25, -.6 + i * .24);   // radiatore
      blocco(g, .2, .2, .06, 'bianco', xh0 - .02, yW + hH - .2, 0).rotation.y = HP;   // fanale alto
      cil(g, .12, .14, .5, 8, 'ferroScuro', 2.4, yW + hH + .1, 0); cil(g, .15, .15, .06, 8, 'ferroScuro', 2.4, yW + hH + .58, 0);   // fumaiolo
      for (const s of [-1, 1]) ringhiera(g, xh1 - xh0, 1, 'giallo', xh0, yW, s * 1.38, 0, 1.4); }
    const xk0 = xh1, xk1 = L - .5, hK = 2.5, gk = grp(g, (xk0 + xk1) / 2, yW, 0);                  // la cabina
    blocco(gk, xk1 - xk0, 1.1, 2.7, C, 0, 0, 0, LOD ? 0 : .04);
    for (const [dx, wx] of [[-(xk1 - xk0) / 2 + .06, .12], [(xk1 - xk0) / 2 - .06, .12]]) for (const s of [-1, 1]) blocco(gk, wx, hK - 1.1, .35, C, dx, 1.1, s * 1.17);   // montanti d'angolo
    blocco(gk, xk1 - xk0 - .2, hK - 1.1, .06, 'vetro', 0, 1.1, 1.3); blocco(gk, xk1 - xk0 - .2, hK - 1.1, .06, 'vetro', 0, 1.1, -1.3);
    for (const d of [-1, 1]) blocco(gk, .06, hK - 1.1, 2.1, 'vetro', d * ((xk1 - xk0) / 2 - .06), 1.1, 0);
    const tetto = []; for (let i = 0; i <= 8; i++) { const z = -1.45 + i * 2.9 / 8; tetto.push([z, .22 * (1 - (z / 1.45) ** 2)]); }
    sezione(gk, [...tetto, [1.45, -.06], [-1.45, -.06]], xk1 - xk0 + .2, 'isabella', -(xk1 - xk0) / 2 - .1, hK + .06, 0);   // tetto bombato
    if (!LOD) { for (const s of [-1, 1]) cilX(gk, .06, .45, 8, 'ottone', .2, hK + .3, s * .4); blocco(gk, .2, .2, .06, 'bianco', (xk1 - xk0) / 2 + .02, hK - .2, 0).rotation.y = HP;
      blocco(gk, 1.6, .35, .03, C, 0, .55, 1.37); scritta(gk, o.numero, 1.4, .3, 0, .72, 1.39, 0, '#e8e4da'); scritta(gk, o.numero, 1.4, .3, 0, .72, -1.39, PI, '#e8e4da'); }
    blocco(g, xk1 - xk0 + .1, .12, 2.9, 'ferroScuro', (xk0 + xk1) / 2, yW + 1.1, 0);                // la fascia sotto i vetri
    g.userData.misure = [L + .5, yW + hK + .4, 2.9]; return g;
  };


  // ================= 4. LA MARINA: magazzini, scalinate, bitte, darsena, molo, scalo (E2) =================
  // profilo [[x, y], ...] estruso lungo Z per D (centrato in z): scalinate, muri a gradoni, sagome di fianco
  function profilo(g, pts, D, m, x, y0, z) {
    const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
    const geo = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false }); geo.translate(0, 0, -D / 2); geo.computeVertexNormals();
    return add(g, geo, m, x || 0, y0 || 0, z || 0);
  }
  // numeri pseudo-casuali ripetibili (massi, usura): ogni pezzo uguale a sé stesso a ogni chiamata
  function caso(seme) { let s = seme >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  // bitta di ghisa a fungo sul suo blocco di pietra (h sopra il piano); con la cima avvolta al collo se cima
  function bittaG(g, x, y0, z, h, cima, ry) {
    const gg = grp(g, x, y0, z, ry); blocco(gg, .7, .1, .7, 'pietraChiara', 0, 0, 0, LOD ? 0 : .02);
    if (LOD) { cil(gg, .16, .24, h, 6, 'ferroScuro', 0, .1, 0); return gg; }
    tornito(gg, [[0, 0], [.27, 0], [.27, .05], [.18, .1], [.15, .3], [.14, h - .2], [.2, h - .12], [.25, h - .07], [.24, h - .02], [.18, h], [0, h]], 12, 'ferroScuro', 0, .1, 0);
    if (cima && !LOD) { add(gg, new THREE.TorusGeometry(.19, .035, 4, 12), 'corda', 0, .1 + h - .25, 0, HP); asta(gg, [0, .1 + h - .25, .2], [0, .06, .55], .022, 'corda'); asta(gg, [0, .06, .55], [.15, .03, 1.6], .022, 'corda'); }
    return gg;
  }
  // scaletta alla marinara di ferro sulla faccia di un muro che guarda +Z (in un gruppo girato per le altre): dal pelo del piano y = 0 giù fino a y1
  function scaletta(g, x, y1, z, ry) {
    const gg = grp(g, x, 0, z, ry);
    for (const s of [-1, 1]) { blocco(gg, .05, -y1 + .9, .05, 'ferro', s * .24, y1, .03); if (!LOD) asta(gg, [s * .24, .9, .03], [s * .24, .9, -.35], .025, 'ferro'); }
    if (!LOD) for (let y = -.3; y > y1 + .1; y -= .3) blocco(gg, .48, .04, .04, 'ferro', 0, y, .05);
    return gg;
  }
  // parabordo: un copertone appeso con la sua cima davanti a una faccia che guarda +Z
  function parabordo(g, x, y, z, ry) { if (LOD) return null; const gg = grp(g, x, 0, z, ry); toro(gg, .32, .12, 12, 'buio', 0, y, .13); blocco(gg, .03, -y + .1 - .3, .03, 'corda', 0, y + .3, .13); return gg; }

  DOC.magazzini_volta = { n: 4, w: 8, p: 16, h: 5.5, aperti: [1], nota: 'fila di magazzini a volta della marina (8 × 16 l\'uno lungo X): fronte di tufo sagomato sulla volta, fornice con la ghiera di conci, la chiave e gli stipiti, portone a due ante (aperti = indici dei fornici spalancati), occhio sopra, lesene e fascia d\'imposta, estradossi a botte intonacati a calce coi rinfianchi, lanterne a braccio, fascia d\'umido alla base' };
  T.magazzini_volta = o => {
    o = def(o, DOC.magazzini_volta); const g = new THREE.Group(), n = Math.max(1, o.n), w = o.w, P = o.p, hI = o.h, f = .45, rv = w / 2, L = n * w, zF = P / 2, tf = .7;
    const wp = Math.min(4.4, w * .54), hp = Math.min(hI - 1.1, 4.6), yo = hI + rv * f * .5;
    const fronte = geoCache(`MF${w}|${hI}|${LOD}`, () => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, hI); s.absellipse(0, hI, w / 2, rv * f + .3, 0, PI, false); s.lineTo(-w / 2, 0);
      const p = new THREE.Path(); p.moveTo(-wp / 2, 0); p.lineTo(wp / 2, 0); p.lineTo(wp / 2, hp - wp / 2); p.absarc(0, hp - wp / 2, wp / 2, 0, PI, false); p.lineTo(-wp / 2, 0); s.holes.push(p);
      if (!LOD) { const q = new THREE.Path(); q.absarc(0, yo, .45, 0, PI * 2, false); s.holes.push(q); }
      const e = new THREE.ExtrudeGeometry(s, { depth: tf, bevelEnabled: false, curveSegments: LOD ? 5 : 10 }); e.translate(0, 0, -tf); return e; });
    const volta = geoCache(`MV${rv}|${P}|${LOD}`, () => new THREE.CylinderGeometry(rv, rv, P - tf, LOD ? 8 : 14, 1, false, -HP, PI));
    for (let i = 0; i < n; i++) { const xc = i * w + w / 2, aperto = (o.aperti || []).includes(i);
      blocco(g, w, hI, P - tf, 'tufo', xc, 0, -tf / 2);                                              // il corpo
      add(g, volta, 'calce', xc, hI, -tf / 2, -HP).scale.z = f;                                      // l'estradosso a botte (ribassato), dato a calce [pezzi2]
      add(g, fronte, 'tufo', xc, 0, zF);                                                             // il fronte sagomato col fornice
      vano(g, wp, hp, 'arco', 'buio', xc, 0, zF - tf - .02, .04);                                    // il buio dentro
      if (!LOD) add(g, geoCache('MO', () => new THREE.CircleGeometry(.45, 12)), 'buio', xc, yo, zF - tf + .05);
      if (!aperto) { vano(g, wp - .04, hp - .04, 'arco', 'legno', xc, 0, zF - .42, .08);             // portone chiuso con la battuta e le fasce di ferro
        if (!LOD) { blocco(g, .05, hp - .1, .04, 'buio', xc, 0, zF - .36); for (const y of [.8, 2.6]) blocco(g, wp - .2, .08, .03, 'ferroScuro', xc, y, zF - .36); blocco(g, .9, 1.8, .03, 'legno', xc + wp * .22, 0, zF - .36); } }   // e lo sportello
      conci(g, wp / 2, tf + .12, 9, 'pietraChiara', xc, hp - wp / 2, zF - tf / 2 + .06);
      for (const s of [-1, 1]) blocco(g, .5, hp - wp / 2, tf + .12, 'pietraChiara', xc + s * (wp / 2 + .25), 0, zF - tf / 2 + .06, LOD ? 0 : .02);   // stipiti
      blocco(g, wp + .8, .12, .7, 'pietraChiara', xc, 0, zF + .2);                                   // soglia
      if (!LOD) toro(g, .52, .07, 16, 'pietraChiara', xc, yo, zF + .02, 0, 0);                       // cornice dell'occhio
    }
    for (let i = 0; i <= n; i++) { const x = i * w + (i === 0 ? .35 : i === n ? -.35 : 0);
      blocco(g, .7, hI + .2, .25, 'pietraChiara', x, 0, zF + .12, LOD ? 0 : .02);                    // lesene
      blocco(g, i % n ? 1.4 : .7, rv * f * .6, P - tf, 'tufo', x, hI, -tf / 2);                      // rinfianchi fra le volte
      if (!LOD && i % n) blocco(g, .5, .1, P - tf, 'pietraChiara', x, hI + rv * f * .6, -tf / 2);    // il compluvio
      if (!LOD && i % 2 === 1 && i < n) { asta(g, [x, 3.6, zF + .25], [x, 3.6, zF + .9], .03, 'ferro'); blocco(g, .25, .35, .25, 'vetro', x, 3.25, zF + .9); blocco(g, .3, .06, .3, 'ferroScuro', x, 3.6, zF + .9); blocco(g, .12, .14, .12, 'lampada', x, 3.3, zF + .9); }   // lanterne a braccio
    }
    blocco(g, L, .3, .32, 'pietraChiara', L / 2, hI - .3, zF + .14);                                // fascia d'imposta
    // (l'umido alla base lo disegna il materiale) [pezzi2]
    g.userData.misure = [L, hI + rv * f + .3, P + .6]; return g;
  };

  DOC.scalinata = { w: 4, dislivello: 8, pianerottoli: 1, lampada: true, pedata: .36, nota: 'scalinata parametrica che sale lungo +X: gradini di pietra (alzata ~17 cm), rampe divise da pianerottoli di 1,6 m, arrivo in cima, muri d\'ambito di tufo con la copertina inclinata, corrimano di ferro sul muro, lampioni di ghisa sui pianerottoli, fascia d\'umido al piede dei muri' };
  T.scalinata = o => {
    o = def(o, DOC.scalinata); const g = new THREE.Group(), H = o.dislivello, n = Math.max(1, Math.ceil(H / .17)), a = H / n, pd = o.pedata, nf = Math.max(1, o.pianerottoli + 1), lp = 1.6, W = o.w;
    const pts = [[0, 0]], rampe = [], pian = [], naso = []; let x = 0, y = 0;
    for (let f = 0; f < nf; f++) { const k = Math.round(n * (f + 1) / nf) - Math.round(n * f / nf), xb = x, yb = y;
      for (let i = 0; i < k; i++) { y += a; naso.push([x, y]); if (LOD) pts.push([x, y]); else pts.push([x, y - .045], [x + .03, y - .005], [x + .06, y]); x += pd; pts.push([x, y]); }   // [pezzi2] lo spigolo del gradino consumato
      rampe.push([xb, yb, x - pd, y]); const lx = f < nf - 1 ? lp - pd : 1.2; x += lx; pts.push([x, y]); pian.push([x - lx - pd, x, y]); }
    pts.push([x, 0]); profilo(g, pts, W, 'pietraChiara', 0, 0, 0);                                  // i gradini e la massa sotto
    if (!LOD && SGUARDO && naso.length) {   // [sguardo] la grammatica delle scale: il filo chiaro sul ciglio di ogni gradino (una mesh sola), il gradino si conta
      const sh = naso.map(([nx, ny]) => { const q = new THREE.Shape(); q.moveTo(nx - .01, ny - .035); q.lineTo(nx + .075, ny - .035); q.lineTo(nx + .075, ny + .012); q.lineTo(nx - .01, ny + .012); return q; });
      const ng = new THREE.ExtrudeGeometry(sh, { depth: W - .08, bevelEnabled: false }); ng.translate(0, 0, -(W - .08) / 2); ng.computeVertexNormals(); add(g, ng, 'naso', 0, 0, 0).castShadow = false; }
    // [rifcostruito] lo stile E: sotto il naso chiaro la riga d'ombra sull'alzata (4 cm, d'inchiostro) e al piede di ogni alzata la riga del contatto
    // con la pedata di sotto (il disegnatore conta i gradini: chiaro, scuro, pedata). Una mesh sola in 'buio' per scalinata, fusa per materiale
    if (!LOD && RC && naso.length) {
      const sh = []; naso.forEach(([nx, ny]) => { const q = new THREE.Shape(); q.moveTo(nx - .009, ny - .078); q.lineTo(nx + .001, ny - .078); q.lineTo(nx + .001, ny - .036); q.lineTo(nx - .009, ny - .036); sh.push(q);
        const f = new THREE.Shape(); f.moveTo(nx - .04, ny - a - .002); f.lineTo(nx + .001, ny - a - .002); f.lineTo(nx + .001, ny - a + .007); f.lineTo(nx - .04, ny - a + .007); sh.push(f); });
      const og = new THREE.ExtrudeGeometry(sh, { depth: W - .1, bevelEnabled: false }); og.translate(0, 0, -(W - .1) / 2); og.computeVertexNormals(); add(g, og, SE ? 'buioE' : 'buio', 0, 0, 0).castShadow = false; }
    const top = [[0, 0]]; rampe.forEach((r, f) => { top.push([r[0], r[1] + a + 1]); top.push([r[2], r[3] + 1]); top.push([pian[f][1], r[3] + 1]); }); top.push([x, 0]);
    for (const s of [-1, 1]) { profilo(g, top, .45, 'tufo', 0, 0, s * (W / 2 + .225));                // muri d'ambito
    }   // (la fascia d'umido la disegna il materiale) [pezzi2]
    for (const s of [-1, 1]) { rampe.forEach((r, f) => { const dx = r[2] - r[0], dy = r[3] - r[1] - a, l = Math.hypot(dx, dy);
        const c = blocco(g, l + .1, .12, .58, 'pietraChiara', r[0] + dx / 2, r[1] + a + 1 + dy / 2 - .02, s * (W / 2 + .225)); c.rotation.z = Math.atan2(dy, dx);
        blocco(g, pian[f][1] - r[2] + (f === rampe.length - 1 ? 0 : 0), .12, .58, 'pietraChiara', (r[2] + pian[f][1]) / 2, r[3] + 1, s * (W / 2 + .225)); }); }   // copertine
    if (!LOD) rampe.forEach(r => asta(g, [r[0] + .2, r[1] + a + .9, -W / 2 + .03], [r[2], r[3] + .9, -W / 2 + .03], .025, 'ferro'));   // corrimano
    if (o.lampada) pian.forEach(p => { const gl = lampione(g, 'ghisa', (p[0] + p[1]) / 2 + .3, W / 2 - .35); gl.position.y = p[2]; });
    g.userData.misure = [x, H + 1.12, W + .9]; return g;
  };

  DOC.bitta = { h: .6, cima: true, nota: 'bitta di ghisa a fungo sul suo blocco di pietra, con la cima avvolta al collo che scende verso +Z' };
  T.bitta = o => { o = def(o, DOC.bitta); const g = new THREE.Group(); bittaG(g, 0, 0, 0, o.h, o.cima); g.userData.misure = [.7, o.h + .1, o.cima ? 1.7 : .7]; return g; };

  // [pianta] il parapetto del lungomare: lungo X da 0 a L, la strada verso -Z. mare: il muretto di pietra con la cimasa e la ringhiera di
  // ferro sopra, i pilastrini ogni 6 m (il parapetto del lungomare di città); guardrail: la lama zincata su paletti ogni 2 m (fra la strada e la ferrovia)
  DOC.parapetto = { L: 12, tipo: 'mare', nota: '[pianta] parapetto del lungomare lungo X da 0 a L: tipo mare (muretto di pietra 0,6 m, cimasa, ringhiera di ferro, pilastrini ogni 6 m) o guardrail (lama zincata su paletti ogni 2 m)' };
  T.parapetto = o => {
    o = def(o, DOC.parapetto); const g = new THREE.Group(), L = o.L;
    if (o.tipo === 'guardrail') { const n = Math.max(1, Math.round(L / 2));
      for (let i = 0; i <= n; i++) blocco(g, .1, .78, .1, 'ferro', i * L / n, 0, .06);
      blocco(g, L + .1, .3, .06, 'cemento', L / 2, .42, -.02, .02); if (!LOD) blocco(g, L + .1, .05, .07, 'ferro', L / 2, .5, -.06);
      g.userData.misure = [L, .8, .3]; return g; }
    blocco(g, L, .6, .42, 'pietra', L / 2, 0, 0, .03); blocco(g, L + .04, .09, .52, 'pietraChiara', L / 2, .6, 0, .02);   // muretto e cimasa
    ringhiera(g, L, .55, 'ferroScuro', 0, .69, 0, 0, 1.5);
    const np = Math.max(1, Math.round(L / 6)); for (let i = 0; i <= np; i++) blocco(g, .5, .95, .55, 'pietraChiara', i * L / np, 0, 0, .03);   // i pilastrini
    g.userData.misure = [L, 1.24, .55]; return g;
  };

  DOC.darsena = { L: 40, W: 30, hq: 1.4, banchina: 6, scalette: 2, rocca: false, gradini: 2, nota: '[rocca2] rocca: la darsena del castello (gradini di pietra all\'acqua invece di bitte, copertoni e lampioni). darsena (L lungo X × W lungo Z, la bocca verso +Z): tre banchine di pietra col piano a y = 0, ciglio, testate tonde, bitte ogni 8 m, scalette alla marinara, parabordi di copertoni, fascia di alghe al pelo dell\'acqua (a −hq), lampioni; quotaPosa = piede dei muri' };
  T.darsena = o => {
    o = def(o, DOC.darsena); const g = new THREE.Group(), L = o.L, W = o.W, hq = o.hq, B = o.banchina, yF = -hq - 1.2, Lt = L + 2 * B, xc = Lt / 2;
    blocco(g, Lt, -yF, B, 'pietra', xc, yF, -W / 2 - B / 2);                                         // banchina di fondo
    for (const s of [-1, 1]) { const xb = xc + s * (L / 2 + B / 2); blocco(g, B, -yF, W, 'pietra', xb, yF, 0); cil(g, B / 2, B / 2, -yF, LOD ? 16 : 20, 'pietra', xb, yF, W / 2); }   // fianchi con le testate
    blocco(g, L + .6, .15, .6, 'pietraChiara', xc, 0, -W / 2 - .3); for (const s of [-1, 1]) blocco(g, .6, .15, W, 'pietraChiara', xc + s * (L / 2 + .3), 0, 0);   // ciglio
    blocco(g, L, .04, W + 3, 'acqua', xc, -hq - .04, 1.5);                                           // lo specchio d'acqua
    if (!LOD) { blocco(g, L, .5, .03, 'verdeScuro', xc, -hq - .15, -W / 2 + .015); for (const s of [-1, 1]) blocco(g, .03, .5, W, 'verdeScuro', xc + s * (L / 2 - .015), -hq - .15, 0); }   // le alghe
    if (o.rocca) {   // [rocca2] la darsena del castello: i gradini di pietra che scendono all'acqua dalla banchina di fondo, qualche anello di ferro
      const ng = o.gradini || 2, n = 6, pd = .4, hT = hq + .3;
      for (let k = 0; k < ng; k++) { const x = xc - L / 2 + L * (k + .5) / ng; scala(g, 3.2, hT, n, pd, 'pietraChiara', x, -hT, -W / 2 + n * pd, PI); if (!LOD) blocco(g, 3.4, .12, .3, 'pietra', x, 0, -W / 2 + .1); }
      if (!LOD) for (let i = 0; i < 5; i++) toro(g, .14, .03, 10, 'ferroScuro', xc - L / 2 + 2 + i * (L - 4) / 4, -.35, -W / 2 + .03); }
    else {
    const nb = Math.max(1, Math.floor(L / 8)); for (let i = 0; i <= nb; i++) { const x = xc - L / 2 + .8 + i * (L - 1.6) / nb; bittaG(g, x, 0, -W / 2 - .9, .55, i % 3 === 1); parabordo(g, x + 2 > xc + L / 2 - 1 ? x - 2 : x + 2, -.7, -W / 2); }
    const ns = Math.max(1, Math.floor(W / 8)); for (const s of [-1, 1]) for (let i = 0; i <= ns; i++) { const z = -W / 2 + 1 + i * (W - 2) / ns; bittaG(g, xc + s * (L / 2 + .9), 0, z, .55, false); parabordo(g, xc + s * (L / 2), -.7, z + 2.5 > W / 2 - 1 ? z - 2.5 : z + 2.5, -s * HP); }
    for (let k = 0; k < o.scalette; k++) { const lato = k % 3, t = (Math.floor(k / 3) + .5) / Math.ceil(o.scalette / 3);
      if (lato === 0) scaletta(g, xc - L / 2 + L * (.3 + .4 * t), yF + .3, -W / 2); else { const s = lato === 1 ? -1 : 1; scaletta(g, xc + s * L / 2, yF + .3, -W / 2 + W * (.35 + .3 * t), -s * HP); } }
    lampione(g, 'ghisa', xc - L / 2 - B / 2, -W / 2 - B / 2); lampione(g, 'ghisa', xc + L / 2 + B / 2, -W / 2 - B / 2); }
    g.userData.quotaPosa = yF; g.userData.misure = [Lt, -yF + 4.6, W + B + B / 2]; return g;
  };

  DOC.molo_vecchio = { L1: 50, L2: 30, w: 7, hq: 1.6, paraonde: 2.4, lanterna: true, nota: 'Molo Vecchio a gomito: il primo braccio corre lungo +X (radice a x = 0), il secondo piega verso +Z; piano a y = 0, paraonde di pietra a scarpa sul lato del mare aperto (−Z e +X) con la copertina e gli scoli, scogliera di massi al piede, ciglio, bitte, scalette, parabordi, lampioni; in testata la lanterna bianca a fasce rosse col ballatoio. quotaPosa = piede dei muri' };
  T.molo_vecchio = o => {
    o = def(o, DOC.molo_vecchio); const g = new THREE.Group(), L1 = o.L1, L2 = o.L2, w = o.w, hq = o.hq, hp = o.paraonde, tp = 1.5, yF = -hq - 1.6, r = caso(L1 * 7 + L2 * 13 + w);
    blocco(g, L1, -yF, w, 'pietra', L1 / 2, yF, 0);                                                    // primo braccio
    if (L2 > 0) blocco(g, w, -yF, L2, 'pietra', L1 - w / 2, yF, w / 2 + L2 / 2);                      // secondo braccio
    const sez = [[0, yF], [0, hp], [-tp * .65, hp], [-tp, hp - .7], [-tp - 1.2, yF]];
    const d1 = sezione(g, sez, L1 + (L2 > 0 ? tp + 1.2 : 0), 'pietra', 0, 0, -w / 2);                 // il paraonde del primo braccio (sul lato −Z)
    if (L2 > 0) sezione(g, sez, L2 + w + tp + 1.2, 'pietra', L1, 0, -w / 2 - tp - 1.2, -HP);         // e del secondo (sul lato +X)
    blocco(g, L1 + (L2 > 0 ? tp * .65 : 0), .18, tp * .65 + .1, 'pietraChiara', (L1 + (L2 > 0 ? tp * .65 : 0)) / 2, hp, -w / 2 - tp * .325);   // copertine
    if (L2 > 0) blocco(g, tp * .65 + .1, .18, L2 + w, 'pietraChiara', L1 + tp * .325, hp, L2 / 2);
    if (!LOD) for (let x = 4; x < L1 - 2; x += 6) blocco(g, .5, .35, .3, 'buio', x, 0, -w / 2 + .1);   // gli scoli alla base del paraonde
    blocco(g, L1 - (L2 > 0 ? w : 0), .15, .5, 'pietraChiara', (L1 - (L2 > 0 ? w : 0)) / 2, 0, w / 2 - .25);   // ciglio sul lato del porto
    if (L2 > 0) blocco(g, .5, .15, L2, 'pietraChiara', L1 - w + .25, 0, w / 2 + L2 / 2);
    // la scogliera di massi al piede del paraonde (col lod basso una scarpa sola)
    const massi = (x0, x1, fz) => { if (LOD) return; for (let x = x0; x < x1; x += 2.2) { const s = 1.2 + r() * 1.1, m = blocco(g, s, s * .8, s, r() < .3 ? 'pietraScura' : 'pietra', 0, 0, 0); const [px, pz] = fz(x, r()); m.position.set(px, yF + s * .75 + r() * Math.max(0, -yF - hq - s * .6), pz); m.rotation.set(r() * .6, r() * PI, r() * .6); } };
    massi(0, L1 + (L2 > 0 ? tp : 0), (x, q) => [x, -w / 2 - tp - .9 - q * 1.2]);
    if (L2 > 0) massi(-w / 2, L2 + w / 2, (z, q) => [L1 + tp + .9 + q * 1.2, z]);
    if (LOD) { sezione(g, [[0, yF], [0, -hq + .2], [-3, yF]], L1, 'pietraScura', 0, 0, -w / 2 - tp - 1.2); if (L2 > 0) sezione(g, [[0, yF], [0, -hq + .2], [-3, yF]], L2 + w, 'pietraScura', L1 + tp + 1.2, 0, -w / 2, -HP); }
    for (let x = 5; x < L1 - (L2 > 0 ? w : 2); x += 10) { bittaG(g, x, 0, w / 2 - .9, .55, x % 20 < 10); parabordo(g, x + 2.5, -.8, w / 2); }
    for (let z = w / 2 + 5; z < w / 2 + L2 - 3; z += 10) { bittaG(g, L1 - w + .9, 0, z, .55, false); parabordo(g, L1 - w, -.8, z + 2.5, -HP); }
    scaletta(g, L1 * .35, yF + .3, w / 2); if (L2 > 0) scaletta(g, L1 - w, yF + .3, w / 2 + L2 * .5, -HP);
    if (!LOD) { blocco(g, L1 - (L2 > 0 ? w : 0), .45, .03, 'verdeScuro', (L1 - (L2 > 0 ? w : 0)) / 2, -hq - .15, w / 2 + .015); if (L2 > 0) blocco(g, .03, .45, L2, 'verdeScuro', L1 - w - .015, -hq - .15, w / 2 + L2 / 2); }
    for (let x = 14; x < L1 - 4; x += 22) lampione(g, 'ghisa', x, -w / 2 + .6);
    const hx = L2 > 0 ? L1 - w / 2 : L1, hz = L2 > 0 ? w / 2 + L2 : 0;                                  // la testata
    cil(g, w / 2 + .6, w / 2 + .6, -yF, LOD ? 12 : 24, 'pietra', hx, yF, hz); toro(g, w / 2 + .45, .12, 24, 'pietraChiara', hx, .02, hz, HP, 0);
    if (o.lanterna) { const gl = grp(g, hx, 0, hz);
      blocco(gl, 2.8, 1, 2.8, 'pietraChiara', 0, 0, 0, .04); cil(gl, 1.05, .85, 6, 16, 'bianco', 0, 1, 0);
      for (const yb of [2.2, 4.4]) cil(gl, 1.02 - yb * .033, 1.0 - yb * .033, .7, 16, 'rosso', 0, yb, 0);   // fasce rosse
      blocco(gl, .7, 1.7, .1, 'legno', 0, 1, 1); cil(gl, 1.4, 1.4, .15, 16, 'bianco', 0, 7, 0);             // porta e ballatoio
      if (!LOD) { for (let i = 0; i < 10; i++) { const t = i * PI / 5; blocco(gl, .04, .9, .04, 'ferro', Math.cos(t) * 1.32, 7.15, Math.sin(t) * 1.32); } toro(gl, 1.32, .03, 20, 'ferro', 0, 8.03, 0, HP, 0); }
      cil(gl, .65, .65, 1.2, 12, 'vetro', 0, 7.15, 0); add(gl, new THREE.SphereGeometry(.3, 10, 8), 'faro', 0, 7.7, 0);
      cil(gl, .75, .1, .7, 12, 'rosso', 0, 8.35, 0); add(gl, new THREE.SphereGeometry(.14, 8, 6), 'ottone', 0, 9.1, 0); }
    else bittaG(g, hx, 0, hz, .6, false);
    g.userData.quotaPosa = yF; g.userData.misure = [L1 + tp + 3, -yF + (o.lanterna ? 9.3 : hp), w + tp + 3 + L2]; return g;
  };

  DOC.scalo_alaggio = { L: 12, w: 6, hq: 1.4, argano: true, nota: 'scalo d\'alaggio: rampa di cemento che scende verso +Z dal piano (y = 0) fin sott\'acqua, chiusa fra due spallette di pietra, guide di legno con le traversine, alghe sotto il pelo dell\'acqua, argano a mano in cima con il cavo, bitta; quotaPosa = piede' };
  T.scalo_alaggio = o => {
    o = def(o, DOC.scalo_alaggio); const g = new THREE.Group(), L = o.L, w = o.w, hq = o.hq, yF = -hq - 1.2, yE = -hq - .8, th = Math.atan2(-yE, L), lr = Math.hypot(L, yE);
    sezione(g, [[-3, yF], [-3, 0], [0, 0], [L, yE], [L, yF]], w, 'cemento', 0, 0, 0);                // la rampa
    for (const s of [0, 1]) blocco(g, 1.2, -yF, L + 3, 'pietra', s ? w + .6 : -.6, yF, (L - 3) / 2); // spallette
    for (const s of [0, 1]) blocco(g, 1.3, .15, L + 3, 'pietraChiara', s ? w + .6 : -.6, 0, (L - 3) / 2);
    const gr = grp(g, w / 2, 0, 0); gr.rotation.x = th;                                             // le guide di legno, inclinate come la rampa
    for (const s of [-1, 1]) blocco(gr, .25, .18, lr, 'legno', s * w * .22, 0, lr / 2);
    if (!LOD) for (let z = .6; z < lr; z += 1.2) blocco(gr, w * .6, .08, .2, 'legno', 0, 0, z);
    if (!LOD) { const zw = L * hq / -yE; blocco(gr, w - .2, .02, lr - Math.hypot(zw, hq), 'verdeScuro', 0, .005, (Math.hypot(zw, hq) + lr) / 2); }   // le alghe sotto il pelo
    if (o.argano) { const ga = grp(g, w / 2, 0, -1.6);
      blocco(ga, 1.6, .2, .6, 'legno', 0, 0, 0); for (const s of [-1, 1]) blocco(ga, .16, 1.05, .3, 'ferroScuro', s * .6, .2, 0);
      cilX(ga, .2, 1.36, 12, 'legno', 0, 1, 0); if (!LOD) { for (const s of [-1, 1]) { blocco(ga, .05, .42, .05, 'ferro', s * .71, .6, 0); blocco(ga, .25, .05, .05, 'ferro', s * .83, .6, 0); } cilX(ga, .3, .06, 14, 'ferroScuro', -.5, 1, 0); }
      asta(g, [w / 2, .82, -1.6 + .15], [w / 2, yE * .3 + .3, L * .3], .02, 'ferroScuro'); }       // il cavo fino al gancio
    bittaG(g, -.6, .15, -1.5, .5, false);
    g.userData.quotaPosa = yF; g.userData.misure = [w + 2.4, -yF + 1.3, L + 3]; return g;
  };


  // ================= 5. LA ROCCA SPAGNOLA E LE MURA (E0-E1) =================
  // area con segno di un poligono in pianta [[x, z], ...] (positiva = il verso di tronco e allarga)
  function areaP(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; }
  // poligono allargato verso fuori: il lato i (da i a i+1) si sposta di d[i] (0 = fermo); i vertici stanno all'incrocio dei lati spostati
  function allarga(pts, d) {
    const n = pts.length, sg = areaP(pts) > 0 ? 1 : -1;
    const nor = i => { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [sg * dz / l, -sg * dx / l]; };
    return pts.map((v, i) => { const j = (i - 1 + n) % n, n1 = nor(j), n2 = nor(i), d1 = d[j], d2 = d[i], det = n1[0] * n2[1] - n1[1] * n2[0];
      if (Math.abs(det) < 1e-6) return [v[0] + n2[0] * d2, v[1] + n2[1] * d2];
      return [v[0] + (d1 * n2[1] - d2 * n1[1]) / det, v[1] + (n1[0] * d2 - n2[0] * d1) / det]; });
  }
  // tronco di prisma: poligono pb alla base (y0) e pt in cima (y0 + h), stessi vertici; fianchi a scarpa e coperchio
  function tronco(g, pb, pt, h, m, x, y0, z) {
    if (areaP(pt) < 0) { pb = pb.slice().reverse(); pt = pt.slice().reverse(); }
    const P = [], n = pt.length, B = i => [pb[i % n][0], 0, pb[i % n][1]], Tt = i => [pt[i % n][0], h, pt[i % n][1]];
    for (let i = 0; i < n; i++) P.push(...B(i), ...Tt(i + 1), ...B(i + 1), ...B(i), ...Tt(i), ...Tt(i + 1));
    THREE.ShapeUtils.triangulateShape(pt.map(p => new THREE.Vector2(p[0], p[1])), []).forEach(([a, b, c]) => { const A = Tt(a), Bv = Tt(b), C = Tt(c), ny = (Bv[2] - A[2]) * (C[0] - A[0]) - (Bv[0] - A[0]) * (C[2] - A[2]); if (ny >= 0) P.push(...A, ...Bv, ...C); else P.push(...A, ...C, ...Bv); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals();
    return add(g, geo, m, x || 0, y0 || 0, z || 0);
  }
  // un gruppo sul lato a-b di un poligono in pianta: origine a metà lato, +X lungo il lato, +Z verso fuori (out = segno del verso)
  function sulLato(g, a, b, sg, y) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ox = sg * dz / l, oz = -sg * dx / l; const gq = grp(g, (a[0] + b[0]) / 2, y || 0, (a[1] + b[1]) / 2, Math.atan2(ox, oz)); gq.userData.l = l; return gq; }
  // stemma: scudo con la partizione e la corona, alto s, sulla faccia che guarda +Z, centro in (x, y)
  function stemma(g, s, m, x, y, z, ry) {
    const gg = grp(g, x, y, z, ry), w = s * .74;
    const geo = geoCache(`ST${s}`, () => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, s * .42); sh.lineTo(w / 2, s * .42); sh.lineTo(w / 2, -s * .05); sh.quadraticCurveTo(w / 2, -s * .42, 0, -s * .5); sh.quadraticCurveTo(-w / 2, -s * .42, -w / 2, -s * .05); sh.lineTo(-w / 2, s * .42);
      const e = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: false, curveSegments: 5 }); return e; });
    add(gg, geo, m, 0, 0, 0);
    if (!LOD) { blocco(gg, .06, s * .8, .06, m, 0, -s * .42, .15); blocco(gg, w * .9, .06, .06, m, 0, .05, .15);   // la partizione in quarti
      blocco(gg, w * .8, .14, .2, m, 0, s * .44, .07); for (const dx of [-.3, 0, .3]) blocco(gg, .1, .2 + (dx ? 0 : .08), .1, m, dx * w, s * .58, .07);   // la corona
      blocco(gg, w * 1.2, .16, .18, m, 0, -s * .62, .07); }   // il cartiglio sotto
    return gg;
  }
  // ciuffi d'erba e di capperi sui muri vecchi (usura): n ciuffi su una faccia che guarda +Z larga L, fra y0 e y1, a scarpa k (z = z0 - k·y)
  // [pulizia-verde] spenti: erano tre scatole verdi a cuscino (cespugli-cubo sul muro, il low poly che il committente vuole via); il muro resta pulito
  const CAPPERI = false;
  function capperi(g, n, L, y0, y1, z0, k, seme, x0, libero) {   // libero(x): dove il ciuffo può stare (il gradone: non dietro la scala)
    if (LOD || !CAPPERI) return; const r = caso(seme);
    for (let i = 0; i < n; i++) { const y = y0 + r() * (y1 - y0), s = .3 + r() * .35, x = (x0 || 0) + .5 + r() * (L - 1), z = z0 - k * y + .05; if (libero && !libero(x)) { if (r() < .5) r(); continue; }   // [pezzi2] il ciuffo nella crepa: tre foglie a cuscino e il ramo che pende
      blocco(g, s, s * .6, .3, 'verde', x, y, z); blocco(g, s * .7, s * .5, .36, 'erba', x + s * .35, y + s * .25, z + .02); blocco(g, s * .5, s * .45, .32, 'verdeScuro', x - s * .4, y - s * .1, z + .01);
      if (r() < .5) blocco(g, .14, s * 1.4, .12, 'verde', x + (r() - .5) * s, y - s * 1.3, z + .04 + k * s * 1.3); }
  }
  // [pezzi2] la cannoniera strombata nel varco (largo w) fra due merloni di un parapetto spesso P che guarda +Z: le guance a cuneo che
  // stringono la bocca verso dentro, il fondo inclinato che scende verso fuori, il buio della gola; centro del varco in (x, y0 = piano del varco, zc = metà spessore)
  function cannoniera(g, w, P, hh, m, x, y0, zc) {
    if (LOD) return; const zo = zc + P / 2, zi = zc - P / 2, bi = .22;
    for (const s of [-1, 1]) prisma(g, [[x + s * w / 2, zo], [x + s * bi, zi], [x + s * w / 2, zi]], hh, m, 0, y0, 0);   // le guance
    sezione(g, [[zi, 0], [zo, -.22], [zo, 0]], w, m, x - w / 2, y0, 0);   // il fondo che scende
    blocco(g, bi * 2, hh * .8, .05, 'buio', x, y0, zi + .02);   // la gola
  }
  // [pezzi2] cantonali: blocchi d'angolo alternati lungo/corto (ammorsati), sporgenti di pochi centimetri dalle due facce di uno spigolo;
  // spigolo verticale in (x, z) dalla base y0 a y1; dx, dz = verso delle due facce (±1); k = scarpa (lo spigolo rientra di k·y)
  function cantonali(g, x, z, y0, y1, dx, dz, m, k, hb) {
    if (LOD) return; hb = hb || .5; k = k || 0;
    for (let y = y0, i = 0; y < y1 - .1; y += hb, i++) { const lx = i % 2 ? .95 : .55, lz = i % 2 ? .55 : .95, o = k * (y - y0 + hb / 2); blocco(g, lx, hb - .03, lz, m, x - dx * (lx / 2 - .05 + o), y, z - dz * (lz / 2 - .05 + o)); }
  }

  DOC.cortina = { L: 40, h: 12, cordone: true, cannoniere: 0, terrapieno: 9, nota: 'cortina della Rocca: muro di tufo a scarpa fino al cordone, parapetto spesso con le cannoniere (0 = una ogni 10 m), banchina e camminamento sul terrapieno, muretto interno, doccioni con le colature, capperi. Il piede del fronte sta a z = 0 (il fronte guarda +Z, il fossato), il terrapieno verso −Z' };
  T.cortina = o => {
    o = def(o, DOC.cortina); const g = new THREE.Group(), L = o.L, h = o.h, hc = h - 2.4, hT = h - 1.9, zc = -hc * .2, D = o.terrapieno, nc = o.cannoniere || Math.max(1, Math.round(L / 10));
    sezione(g, [[0, 0], [zc, hc], [zc, hT], [zc - D, hT], [zc - D, 0]], L, 'tufo', 0, 0, 0);          // muro a scarpa e terrapieno
    blocco(g, L, .7, 3, 'tufo', L / 2, hT, zc - 1.5);                                                 // parapetto, parte bassa
    const gap = 1.1; let xa = 0;
    for (let i = 0; i <= nc; i++) { const xb = i < nc ? (i + .5) * L / nc - gap / 2 : L; if (xb - xa > .1) { blocco(g, xb - xa, h - hT - .7, 3, 'tufo', (xa + xb) / 2, hT + .7, zc - 1.5); if (!LOD) blocco(g, xb - xa, .1, 3.1, 'pietraChiara', (xa + xb) / 2, h, zc - 1.5); } if (i < nc) cannoniera(g, gap, 3, h - hT - .7, 'tufo', xb + gap / 2, hT + .7, zc - 1.5); xa = xb + gap; }   // i merloni e le cannoniere strombate [pezzi2]
    if (o.cordone) cilX(g, .32, L, 10, 'pietraChiara', L / 2, hc, zc + .06);
    blocco(g, L, .06, D - 3, 'pietra', L / 2, hT, zc - 3 - (D - 3) / 2); blocco(g, L, .9, .5, 'tufo', L / 2, hT, zc - D + .25);   // camminamento e muretto interno
    if (!LOD) for (let x = 4; x < L - 1; x += 8) { blocco(g, .3, .25, 1, 'pietraChiara', x, hT - .5, zc + .35); blocco(g, .5, .16, .5, 'pietraChiara', x, hT - .62, zc + .35); }   // doccioni (le colature le disegna il materiale) [pezzi2]
    if (!LOD) { blocco(g, L, .5, .5, 'pietraScura', L / 2, 0, .2); for (const [x, s] of [[0, -1], [L, 1]]) cantonali(g, x, 0, .5, hc, s, 1, 'tufoScuro', .2); }   // [pezzi2] il piede di pietra e i cantonali a scarpa alle testate
    capperi(g, Math.round(L / 6), L, 1, hc - 1, 0, .2, L * 3 + h);
    g.userData.misure = [L, h + .1, -zc + D]; return g;
  };

  DOC.bastione = { faccia: 36, fianco: 12, h: 12, garitta: true, nota: 'bastione pentagonale: la gola sta su z = 0 fra x = 0 e x = gola, i fianchi e le facce sporgono verso +Z fino al saliente; muro a scarpa col cordone, parapetto con le cannoniere sui fianchi, garitta pensile sul saliente, stemma su una faccia, doccioni e capperi' };
  T.bastione = o => {
    o = def(o, DOC.bastione); const g = new THREE.Group(), F = o.fianco, h = o.h, hc = h - 2.4, hT = h - 1.9, G = Math.max(16, o.faccia * .8), df = Math.sqrt(Math.max(1, o.faccia ** 2 - (G / 2) ** 2));
    const pt = [[0, 0], [G, 0], [G, F], [G / 2, F + df], [0, F]], sg = areaP(pt) > 0 ? 1 : -1, pb = allarga(pt, [0, hc * .2, hc * .2, hc * .2, hc * .2]);
    tronco(g, pb, pt, hc, 'tufo', 0, 0, 0); prisma(g, pt, hT - hc, 'tufo', 0, hc, 0);                // la scarpa e il terrapieno
    for (let i = 1; i < 5; i++) { const a = pt[i], b = pt[(i + 1) % 5], gq = sulLato(g, a, b, sg), l = gq.userData.l, fianco = i === 1 || i === 4;
      cilX(gq, .32, l + .5, 10, 'pietraChiara', 0, hc, .05);                          // cordone
      blocco(gq, l + 2.4, .7, 3, 'tufo', 0, hT, -1.5);                                                  // parapetto basso
      const nc = fianco ? Math.max(1, Math.round(l / 6)) : 0, gap = 1.1; let xa = -l / 2 - 1.2;
      for (let k = 0; k <= nc; k++) { const xb = k < nc ? -l / 2 + (k + .5) * l / nc - gap / 2 : l / 2 + 1.2; blocco(gq, xb - xa, h - hT - .7, 3, 'tufo', (xa + xb) / 2, hT + .7, -1.5); if (k < nc) cannoniera(gq, gap, 3, h - hT - .7, 'tufo', xb + gap / 2, hT + .7, -1.5); xa = xb + gap; }   // merloni e cannoniere strombate [pezzi2]
      if (!LOD) { const ga = grp(gq, -l / 2, 0, 0); cantonali(ga, 0, hc * .2, .2, hc - .1, -1, 1, 'tufoScuro', .2); if (i === 4 || i === 1) { const gb = grp(gq, l / 2, 0, 0); cantonali(gb, 0, hc * .2, .2, hc - .1, 1, 1, 'tufoScuro', .2); } }   // [pezzi2] i cantonali sugli spigoli del bastione
      if (!LOD) { blocco(gq, l + 2.4, .1, 3.1, 'pietraChiara', 0, h, -1.5); for (let x = -l / 2 + 4; x < l / 2 - 2; x += 9) blocco(gq, .3, .25, 1, 'pietraChiara', x, hT - .5, .35); }
      capperi(gq, Math.round(l / 8), l, 1, hc - 1, hc * .2, .2, i * 17 + l, -l / 2);
      if (i === 2 && !LOD) stemma(gq, 2.2, 'pietraChiara', 0, hc - 2.2, .2 * 2.2 + .18, 0); }
    prisma(g, allarga(pt, [0, -3, -3, -3, -3]), .06, 'terra', 0, hT, 0);                               // il terrapieno di terra battuta
    if (o.garitta) { const gr = grp(g, G / 2, hT, F + df - .2);
      add(gr, geoCache(`GR${LOD}`, () => new THREE.CylinderGeometry(1.1, .2, 1.8, LOD ? 8 : 14)), 'pietraChiara', 0, -.9, .4);   // la mensola a cono
      cil(gr, 1.0, 1.0, 2.4, 14, 'tufo', 0, 0, .4); if (!LOD) for (const t of [-.8, 0, .8]) blocco(gr, .12, .5, .2, 'buio', Math.sin(t) * .95, 1.2, .4 + Math.cos(t) * .95).rotation.y = t;
      if (!LOD) { cil(gr, 1.1, 1.1, .16, 14, 'pietraChiara', 0, 0, .4); cil(gr, 1.08, 1.08, .14, 14, 'pietraChiara', 0, 2.26, .4); for (const t of [-.8, 0, .8]) blocco(gr, .3, .08, .26, 'pietraChiara', Math.sin(t) * .97, 1.12, .4 + Math.cos(t) * .97).rotation.y = t; }   // [pezzi2] l'anello di base, la cornice d'imposta della cupola e i davanzali delle feritoie
      add(gr, new THREE.SphereGeometry(1.12, LOD ? 8 : 14, LOD ? 4 : 7, 0, PI * 2, 0, HP), 'pietraChiara', 0, 2.4, .4); add(gr, new THREE.SphereGeometry(.14, 8, 6), 'pietraChiara', 0, 3.55, .4); }
    g.userData.misure = [G + hc * .4, h + (o.garitta ? 3.7 : .1), F + df + hc * .2 + .6]; return g;
  };

  DOC.fossato = { L: 30, w: 15, prof: 5, ponte: true, rivellino: true, acqua: false, nota: '[rocca2] acqua: il canale di mare della Rocca (niente fondo d\'erba; pelo = quanto sta sotto il piano il pelo dell\'acqua). fossato asciutto lungo X: fondo d\'erba a −prof (quotaPosa), escarpa a scarpa sul lato −Z (la Rocca), controscarpa diritta con la copertina e il parapetto sul lato +Z; ponte in muratura ad archi con l\'ultimo tratto levatoio di legno con le catene; oltre la controscarpa il rivellino triangolare, tronco in punta, con l\'androne a volta che la strada passa da parte a parte. Il piano della città è y = 0' };
  T.fossato = o => {
    o = def(o, DOC.fossato); const g = new THREE.Group(), L = o.L, w = o.w, pr = o.prof, xc = L / 2;
    if (!o.acqua) blocco(g, L, .3, w + 1, 'erba', xc, -pr, w / 2);                                   // il fondo (il canale della Rocca è mare: niente fondo d'erba) [rocca2]
    sezione(g, [[pr * .2, -pr], [0, 0], [-1.5, 0], [-1.5, -pr]], L, 'tufo', 0, 0, 0);   // l'escarpa a scarpa (la cortina ci sale sopra)
    blocco(g, L, pr, 1.6, 'tufo', xc, -pr, w + .8); blocco(g, L, .18, 1.9, 'pietraChiara', xc, 0, w + .8, LOD ? 0 : .03); for (const s of [-1, 1]) { const lp2 = o.ponte ? L / 2 - 2.6 : L / 2; blocco(g, lp2, .7, .5, 'tufo', xc + s * (L / 2 - lp2 / 2), .18, w + 1.4); }   // controscarpa, copertina e parapetto (aperto sul ponte)
    capperi(g, Math.round(L / 6), L, -pr + .6, -.6, w - .1, 0, L * 5 + w, 0);
    if (!LOD) { const yu = o.acqua ? -(o.pelo || pr - 1.8) - .2 : -pr + .3; blocco(g, L, .35, .03, 'verdeScuro', xc, yu, w - .015); blocco(g, L, .35, .03, 'verdeScuro', xc, yu, .2 * (-yu - .175) + .02).rotation.x = -Math.atan(.2); }   // l'umido al piede (o al pelo del mare)
    if (o.ponte) { const wb = 4.6, lp = Math.min(5, w * .35), zs = lp, ls = w - zs;                 // il ponte: archi di pietra fino a zs, poi il levatoio
      const na = Math.max(1, Math.round(ls / 6)), wa = ls / na - 1.4, gp = grp(g, xc, -pr, zs, -HP);
      pareteArchi(gp, ls, pr - .3, wb, Array.from({ length: na }, (_, i) => ({ x: (i + .5) * ls / na, w: Math.min(wa, pr * 1.4), h: Math.min(pr - 1.1, Math.min(wa, pr * 1.4) / 2 + pr * .45) })), 'tufo', 0, .3, 0);
      for (const s of [-1, 1]) blocco(g, .45, .9, ls, 'tufo', xc + s * (wb / 2 - .22), 0, zs + ls / 2); blocco(g, wb - .9, .06, ls, 'pietra', xc, 0, zs + ls / 2);   // parapetti e selciato
      blocco(g, wb - .6, .3, lp + .2, 'legno', xc, -.3, lp / 2); if (!LOD) { for (let z = .4; z < lp; z += .5) blocco(g, wb - .6, .04, .1, 'legnoScuro', xc, 0, z); for (const s of [-1, 1]) { cil(g, .25, .25, 3.2, 8, 'pietraChiara', xc + s * (wb / 2 + .1), 0, -.4); asta(g, [xc + s * (wb / 2 - .4), 0, lp - .2], [xc + s * (wb / 2 + .1), 3.1, -.4], .04, 'ferroScuro'); } }   // il levatoio con le catene sui piloni
      if (!LOD) for (let i = 0; i < na; i++) blocco(gp, .3, pr * .5, .03, 'pietraScura', (i + 1) * ls / na - .7 * (i < na - 1 ? 1 : 0) - .2, .5, wb / 2 + .01); }
    if (o.rivellino) { const R = Math.min(12, L * .4), Dr = R * .9, hR = 4.2, z0 = w + 1.6, wp = 2.6, dT = Dr * (1 - wp / R);  // il rivellino: due metà a scarpa e l'androne in mezzo
      const half = s => [[xc + s * wp, z0], [xc + s * R, z0], [xc + s * wp, z0 + Dr * (1 - wp / R)]];
      for (const s of [-1, 1]) { const p = half(s), sgn = areaP(p) > 0 ? 1 : -1; tronco(g, allarga(p, [0, .6, 0]), p, hR, 'tufo', 0, 0, 0); const gq = sulLato(g, p[1], p[2], sgn, hR); blocco(gq, gq.userData.l + .6, .9, .7, 'tufo', 0, 0, -.35); }
      pareteArchi(g, wp * 2 + .2, hR, dT, [{ x: wp + .1, w: 3.6, h: 3.4 }], 'tufo', xc - wp - .1, 0, z0 + dT / 2);   // l'androne a volta
      if (!LOD) { for (const zc of [z0 + .1, z0 + dT - .1]) conci(g, 1.8, .4, 7, 'pietraChiara', xc, 1.6, zc); blocco(g, 1.2, .45, .04, 'pietraChiara', xc, 3.65, z0 - .02); blocco(g, wp * 2 + .4, .12, .5, 'pietraChiara', xc, hR, z0 + dT - .25); } }   // le ghiere dei due fornici (il rivellino è tronco in punta: la strada lo passa da parte a parte)
    g.userData.quotaPosa = -pr; g.userData.misure = [L, pr + 3.3, w + 2 + (o.rivellino ? 12 : 0)]; return g;
  };

  DOC.torrione = { r: 7, h: 16, lanterna: true, nota: 'torrione tondo aragonese: scarpa troncoconica, cordone, fusto con le feritoie, beccatelli di pietra sotto il parapetto sporgente, merli; sulla terrazza la lanterna bianca col ballatoio; porta ad arco verso −Z, cannoniere e stemma verso +Z. Centro in (raggio di base, 0, 0)' };
  T.torrione = o => {
    o = def(o, DOC.torrione); const g = new THREE.Group(), r = o.r, H = o.h, hs = H * .42, rb = r + hs * .18, cx = rb, seg = LOD ? 16 : 28, yB = H - 1.6;
    cil(g, rb, r, hs, seg, 'tufo', cx, 0, 0); toro(g, r + .02, .3, seg, 'pietraChiara', cx, hs, 0, HP, 0);   // scarpa e cordone
    cil(g, r, r, yB - hs, seg, 'tufo', cx, hs, 0);                                                     // il fusto
    const nb = Math.round(2 * PI * r / 1.3); if (!LOD) for (let k = 0; k < nb; k++) mensola(grp(g, cx, 0, 0, k * 2 * PI / nb), .75, 1, .45, 'pietraChiara', 0, yB, r - .02);   // beccatelli
    tornito(g, [[r - .4, 0], [r + .75, 0], [r + .75, 1.6], [r - .4, 1.6], [r - .4, 0]], seg, 'tufo', cx, yB, 0);   // parapetto sporgente
    const nm = Math.round(2 * PI * (r + .2) / 2); for (let k = 0; k < nm; k++) { const gm = grp(g, cx, 0, 0, k * 2 * PI / nm); blocco(gm, 1, 1.1, 1, 'tufo', 0, H, r + .18, LOD ? 0 : .04); if (!LOD) { blocco(gm, .12, .6, .06, 'buio', 0, H + .25, r + .68); blocco(gm, 1.08, .1, 1.06, 'pietraChiara', 0, H + 1.1, r + .18); } }   // merli con la feritoia e la copertina [pezzi2]
    if (!LOD) { for (let k = 0; k < 4; k++) { const gf = grp(g, cx, 0, 0, PI / 4 + k * HP); blocco(gf, .25, 1.5, .12, 'buio', 0, hs + 2 + k * 1.6, r - .02); blocco(gf, .7, .14, .3, 'pietraChiara', 0, hs + 1.86 + k * 1.6, r + .05); blocco(gf, .6, .12, .24, 'pietraChiara', 0, hs + 3.5 + k * 1.6, r + .02); }   // feritoie col davanzale e l'architrave [pezzi2]
      for (const t of [-.5, 0, .5]) { const gc = grp(g, cx, 0, 0, t); blocco(gc, .6, .45, .4, 'buio', 0, 1.6, rb - .5); blocco(gc, 1.1, .16, .5, 'pietraChiara', 0, 1.44, rb - .45); blocco(gc, 1.1, .2, .5, 'pietraChiara', 0, 2.05, rb - .55); for (const s of [-1, 1]) blocco(gc, .22, .45, .45, 'pietraChiara', s * .43, 1.6, rb - .5); }   // cannoniere sulla scarpa, incorniciate di pietra [pezzi2]
      cil(g, rb + .2, rb + .2, .6, seg, 'pietraScura', cx, 0, 0);   // [pezzi2] il piede di pietra
      stemma(g, 2, 'pietraChiara', cx, yB - 2.6, r - .02, 0); }
    const gd = grp(g, cx, 0, 0, PI); vano(gd, 2, 2.9, 'arco', 'pietraChiara', 0, 0, rb - .12, .3); vano(gd, 1.4, 2.5, 'arco', 'legno', 0, 0, rb - .05, .3);   // la porta
    if (o.lanterna) { const gl = grp(g, cx, yB, 0);
      cil(gl, 1.7, 1.7, 2.4, 16, 'bianco', 0, 0, 0); vano(gl, .8, 1.8, 'arco', 'legno', 0, 0, 1.68, .06);
      cil(gl, 2.1, 2.1, .15, 16, 'pietraChiara', 0, 2.4, 0); if (!LOD) { for (let i = 0; i < 12; i++) { const t = i * PI / 6; blocco(gl, .04, .9, .04, 'ferro', Math.cos(t) * 2, 2.55, Math.sin(t) * 2); } toro(gl, 2, .03, 24, 'ferro', 0, 3.43, 0, HP, 0); }
      cil(gl, 1.1, 1.1, 1.5, 12, 'vetro', 0, 2.55, 0); add(gl, new THREE.SphereGeometry(.35, 10, 8), 'lampada', 0, 3.3, 0);
      cil(gl, 1.25, .15, .9, 12, 'piombo', 0, 4.05, 0); add(gl, new THREE.SphereGeometry(.15, 8, 6), 'ottone', 0, 5, 0); }
    else { blocco(g, .1, 6, .1, 'ferro', cx, yB, 0); }
    g.userData.misure = [2 * rb, H + (o.lanterna ? 3.6 : 4.4), 2 * rb]; return g;
  };

  DOC.caserma = { L: 60, piani: 2, p: 10, nota: 'caserma spagnola lunga addossata alla cortina (il retro cieco a −Z): zoccolo, cantonali di tufo, finestre con le cornici e le inferriate al piano terra, porte ad arco, portale col bugnato, la ghiera e lo stemma, fasce marcapiano, tetto di coppi a una falda verso la piazza d\'armi (+Z), gronda, comignoli in fila' };
  T.caserma = o => {
    o = def(o, DOC.caserma); const g = new THREE.Group(), L = o.L, P = o.p, hp = 4.2, hW = o.piani * hp + .6, zF = P / 2, nB = Math.max(3, Math.round(L / 4)), bay = L / nB, im = Math.floor(nB / 2), r = caso(L * 11 + o.piani);
    blocco(g, L, .7, P + .2, 'pietra', L / 2, 0, 0, .03);
    // [pezzi2] le finestre incassate: il fronte è una lastra di 30 cm coi vani (lo sguincio), dentro il vetro (acceso di notte in una su
    // tre), le persiane di legno verde in stati diversi (aperte contro il muro, chiuse, una sola anta), la mostra di pietra col davanzale
    const vani = [], fin = (x, y0, w, h, terra) => {
      if (LOD) { vano(g, w + .2, h + .1, 'rett', r() < .25 ? 'finestraAccesa' : 'buio', x, y0, zF + .03, .06); return; }
      vani.push({ x, w, h0: y0 - .7, h: y0 - .7 + h, tipo: 'rett' });
      const q = r(), acc = q < (terra ? .15 : .3), st = r();
      blocco(g, w, h, .04, acc ? 'finestraAccesa' : 'buio', x, y0, zF - .28);
      if (!acc) blocco(g, .05, h, .05, 'legnoScuro', x, y0, zF - .24);   // il montante della finestra
      for (const sx of [-1, 1]) blocco(g, .16, h + .18, .06, 'pietraChiara', x + sx * (w / 2 + .08), y0 - .06, zF + .03);   // la mostra
      blocco(g, w + .32, .18, .06, 'pietraChiara', x, y0 + h + .02, zF + .03); blocco(g, w + .44, .09, .28, 'pietraChiara', x, y0 - .1, zF + .1);   // architrave e davanzale
      if (terra) { for (let k = 0; k < 4; k++) blocco(g, .035, h, .035, 'ferroScuro', x - w / 2 + (k + .5) * w / 4, y0, zF - .1); blocco(g, w, .04, .04, 'ferroScuro', x, y0 + h * .5, zF - .1); return; }   // l'inferriata
      if (st < .45) { for (const sx of [-1, 1]) blocco(g, w / 2, h, .04, 'persiana', x + sx * (w * .75 + .18), y0, zF + .03); }   // aperte contro il muro
      else if (st < .75) blocco(g, w - .02, h - .02, .05, 'persiana', x, y0 + .01, zF - .14);   // chiuse
      else { blocco(g, w / 2, h - .02, .05, 'persiana', x - w / 4, y0 + .01, zF - .14); blocco(g, w / 2, h, .04, 'persiana', x + w * .75 + .18, y0, zF + .03); }   // una sola anta
    };
    for (let i = 0; i < nB; i++) { const x = (i + .5) * bay;
      if (i === im) { vano(g, 3.6, 4.2, 'arco', 'pietraChiara', x, 0, zF + .06, .12); vano(g, 2.6, 3.6, 'arco', 'legno', x, 0, zF + .1, .06); conci(g, 1.3, .3, 9, 'pietraChiara', x, 2.3, zF + .1); if (o.piani > 1) stemma(g, 1.6, 'pietraChiara', x, 5.3, zF, 0); continue; }   // il portale
      if (i % 3 === 1) { vano(g, 1.5, 2.8, 'arco', 'legno', x, .3, zF + .03, .06); blocco(g, 1.7, .3, .4, 'pietraChiara', x, 0, zF + .2); if (!LOD) { vano(g, 1.86, 3.06, 'arco', 'pietraChiara', x, .2, zF + .02, .04); blocco(g, .05, 2.2, .04, 'legnoScuro', x, .3, zF + .07); } }   // la porta con la mostra [pezzi2]
      else fin(x, 1.5, 1, 1.3, true);   // finestre con l'inferriata
      for (let p = 1; p < o.piani; p++) fin(x, p * hp + 1.3, 1, 1.6, false); }
    if (LOD) blocco(g, L, hW - .7, P, 'intonaco', L / 2, .7, 0);
    else { blocco(g, L, hW - .7, P - .3, 'intonaco', L / 2, .7, -.15); pareteArchi(g, L, hW - .7, .3, vani, 'intonaco', 0, .7, zF - .15); }   // il corpo e il fronte coi vani
    for (let p = 1; p < o.piani; p++) blocco(g, L, .2, .2, 'pietraChiara', L / 2, p * hp + .55, zF + .08);   // fasce marcapiano
    if (!LOD) for (const [xe, s] of [[0, 1], [L, -1]]) for (let y = .7, k = 0; y < hW - .3; y += .45, k++) { const lx = k % 2 ? .9 : .5, lz = k % 2 ? .5 : .9; blocco(g, lx, .42, lz, 'tufo', xe + s * (lx / 2 - .03), y, zF - lz / 2 + .03); }   // cantonali
    sezione(g, [[-zF - .2, hW + 1.6], [zF + .7, hW - .1], [zF + .7, hW + .05], [-zF - .2, hW + 1.75]], L + .4, 'coppi', -.2, 0, 0);   // tetto a una falda
    sezione(g, [[-zF, hW], [zF, hW], [-zF, hW + 1.62]], L, 'intonaco', 0, 0, 0);                       // il sottotetto
    if (!LOD) cilX(g, .1, L + .4, 6, 'zinco', L / 2, hW - .12, zF + .7);                               // la gronda
    for (let x = 4; x < L - 2; x += 8) { blocco(g, .8, 1.5, .55, 'mattone', x, hW + 1.2, -zF + 1); if (!LOD) { blocco(g, 1, .08, .75, 'pietraChiara', x, hW + 2.7, -zF + 1); for (const s of [-1, 1]) blocco(g, .1, .3, .1, 'mattone', x + s * .35, hW + 2.78, -zF + 1); const cp = blocco(g, 1.05, .07, .5, 'coppi', x, hW + 3.08, -zF + .8); cp.rotation.x = .5; const cq = blocco(g, 1.05, .07, .5, 'coppi', x, hW + 3.08, -zF + 1.2); cq.rotation.x = -.5; blocco(g, .82, .22, .57, 'intonaco', x, hW + 1.2, -zF + 1); } }   // i camini di mattoni col cappello di coppi [pezzi2]
    g.userData.misure = [L + .4, hW + 2.8, P + .9]; return g;
  };

  DOC.polveriera = { L: 12, p: 8, cinta: true, nota: 'polveriera: aula a muri spessi con i contrafforti a scarpa, tetto a capanna di lastre di pietra, timpani, porta di ferro con la cornice, feritoie d\'aerazione a baionetta, parafulmini e la lapide; muro di cinta a 3 m con il cancello verso +Z e il cortile di terra battuta' };
  T.polveriera = o => {
    o = def(o, DOC.polveriera); const g = new THREE.Group(), L = o.L, P = o.p, hW = 4.5, d = 3, xc = L / 2 + (o.cinta ? d + .5 : 0), zF = P / 2;
    blocco(g, L, hW, P, 'tufo', xc, 0, 0); tettoFalde(g, L, P, P * .32, 'pietra', xc - L / 2, hW, 0, .35);   // aula e tetto di lastre
    for (const s of [-1, 1]) { const tri = new THREE.Shape(); tri.moveTo(-P / 2, 0); tri.lineTo(P / 2, 0); tri.lineTo(0, P * .32); tri.lineTo(-P / 2, 0); const geo = new THREE.ExtrudeGeometry(tri, { depth: .4, bevelEnabled: false }); geo.translate(0, 0, -.2); add(g, geo, 'tufo', xc + s * (L / 2 - .2), hW, 0, 0, HP); }   // i timpani
    const nc = Math.max(2, Math.round(L / 4)); for (let i = 0; i <= nc; i++) for (const s of [-1, 1]) { const x = xc - L / 2 + .5 + i * (L - 1) / nc; sezione(g, [[0, 0], [1.4, 0], [.3, hW - .4], [0, hW - .4]].map(p => [s * (zF + p[0] - .02), p[1]]), .9, 'tufo', x - .45, 0, 0);   // contrafforti
      if (!LOD && i < nc) { const gq = grp(g, x + (L - 1) / nc / 2, 0, 0, s > 0 ? 0 : PI); blocco(gq, .14, .9, .06, 'buio', 0, 2.6, zF + .02); blocco(gq, .5, .14, .06, 'buio', .18, 2.6 + .9, zF + .02); } }   // feritoie a baionetta
    if (!LOD) { vano(g, 2, 2.8, 'rett', 'pietraChiara', xc, 0, zF + .05, .1); }
    vano(g, 1.4, 2.4, 'rett', 'ferroScuro', xc, 0, zF + .1, .06);                                     // la porta di ferro
    if (!LOD) { for (let y = .4; y < 2.4; y += .5) blocco(g, 1.4, .04, .04, 'ferro', xc, y, zF + .14); blocco(g, 1.6, .5, .08, 'pietraChiara', xc, 3.1, zF + .04); scritta(g, 'POLVERIERA 1678', 1.5, .3, xc, 3.35, zF + .09, 0, '#4a4036');
      for (const s of [-1, 1]) { blocco(g, .04, 2.2, .04, 'ferro', xc + s * (L / 2 - .5), hW + P * .32 - .5, 0); add(g, new THREE.SphereGeometry(.08, 6, 4), 'ottone', xc + s * (L / 2 - .5), hW + P * .32 + 1.72, 0); } }   // lapide e parafulmini
    if (o.cinta) { const W = L + 2 * d + 1, Dz = P + 2 * d + 1, hc = 3, ga = 2.6;                      // il muro di cinta e il cortile
      blocco(g, W, .05, Dz, 'terra', W / 2, 0, 0);
      for (const s of [-1, 1]) { blocco(g, .5, hc, Dz, 'tufo', s > 0 ? W - .25 : .25, 0, 0); blocco(g, .6, .12, Dz + .1, 'pietraChiara', s > 0 ? W - .25 : .25, hc, 0); }
      blocco(g, W, hc, .5, 'tufo', W / 2, 0, -Dz / 2 + .25); blocco(g, W + .1, .12, .6, 'pietraChiara', W / 2, hc, -Dz / 2 + .25);
      for (const s of [-1, 1]) { const lw = (W - ga) / 2 - .6; blocco(g, lw, hc, .5, 'tufo', s > 0 ? W - lw / 2 : lw / 2, 0, Dz / 2 - .25); blocco(g, lw + .1, .12, .6, 'pietraChiara', s > 0 ? W - lw / 2 : lw / 2, hc, Dz / 2 - .25);
        blocco(g, .7, hc + .6, .7, 'pietraChiara', xc + s * (ga / 2 + .35), 0, Dz / 2 - .25, LOD ? 0 : .03); }
      if (!LOD) for (let x = -ga / 2 + .1; x <= ga / 2 - .1; x += .16) blocco(g, .03, 2.2, .03, 'ferroScuro', xc + x, 0, Dz / 2 - .25);   // il cancello
      blocco(g, ga, .06, d + .5, 'pietra', xc, 0, zF + (d + .5) / 2); }
    g.userData.misure = o.cinta ? [L + 2 * d + 1, hW + P * .32 + 1.8, P + 2 * d + 1] : [L, hW + P * .32 + 1.8, P + 2.8]; return g;
  };

  DOC.porta_monumentale = { w: 10, h: 12, fornice: 4.2, merli: true, scritta: 'ANNO MDCLXXXII', pensilina: false, nota: '[rocca2] pensilina: la tettoia di ferro sopra il fornice (il portale sulla banchina della darsena). la porta della Rocca: massa di tufo profonda 6 m con l\'androne, paraste bugnate, ghiera di conci col mascherone in chiave, le fessure dei bolzoni del ponte levatoio, trabeazione con la scritta, attico con lo stemma coronato fra le volute, merli (o pinnacoli); ante aperte nell\'androne, lanterna a braccio' };
  T.porta_monumentale = o => {
    o = def(o, DOC.porta_monumentale); const g = new THREE.Group(), W = o.w, H = o.h, D = 6, wf = Math.min(o.fornice, W * .45), hf = Math.min(H * .55, wf * 1.55), zF = D / 2, hE = hf + 1.6, xc = W / 2;
    pareteArchi(g, W, H, D, [{ x: xc, w: wf, h: hf }], 'tufo', 0, 0, 0);
    conci(g, wf / 2, .5, 11, 'pietraChiara', xc, hf - wf / 2, zF - .15);
    for (const s of [-1, 1]) { const xp = xc + s * (wf / 2 + 1.1);                                     // paraste bugnate
      for (let y = 0, k = 0; y < hE - .1; y += .55, k++) blocco(g, k % 2 ? 1.5 : 1.9, .5, .35, 'pietraChiara', xp, y, zF + .08, LOD ? 0 : .06);
      if (!LOD) blocco(g, .22, hE - hf - .4, .06, 'buio', xc + s * (wf / 2 - .4), hf + .2, zF + .01); }   // fessure dei bolzoni
    if (!LOD) add(g, new THREE.SphereGeometry(.32, 10, 8), 'pietraChiara', xc, hf + .25, zF + .35);   // mascherone in chiave
    blocco(g, W + .4, 1, .6, 'pietraChiara', xc, hE, zF, LOD ? 0 : .04); cornice(g, W, D, .3, .5, 'pietraChiara', 0, hE + 1, 0);   // trabeazione e cornice
    if (o.scritta) scritta(g, o.scritta, Math.min(W * .7, o.scritta.length * .45), .6, xc, hE + .5, zF + .31, 0, '#4a4036');
    const yS = hE + 1.5 + (H - hE - 1.5) * .45; stemma(g, Math.min(2.6, (H - hE) * .55), 'pietraChiara', xc, yS, zF, 0);
    if (!LOD) for (const s of [-1, 1]) sezione(g, [[zF, 0], [zF + .3, 0], [zF + .3, .5], [zF, 1.6]], .5, 'pietraChiara', xc + s * 2 - .25, hE + 1.5, 0);   // volute (a cuneo)
    blocco(g, W + .2, .3, D + .2, 'pietraChiara', xc, H, 0);
    if (o.merli) merli(g, W, 1.2, .9, 1.6, 'tufo', 0, H + .3, zF - .3, 0, 'ghibellino');
    else for (const x of [.4, W - .4]) { blocco(g, .5, .5, .5, 'pietraChiara', x, H + .3, zF - .3); add(g, new THREE.SphereGeometry(.28, 8, 6), 'pietraChiara', x, H + 1.05, zF - .3); }
    if (!LOD) { for (const s of [-1, 1]) blocco(g, .15, hf - wf / 2, wf / 2 - .1, 'legno', xc + s * (wf / 2 - .1), 0, zF - 1.2 - wf / 4);   // ante spalancate nell'androne
      const xl = xc + wf / 2 + 1.1; asta(g, [xl, 4.2, zF + .24], [xl, 4.2, zF + 1.1], .03, 'ferro'); blocco(g, .25, .35, .25, 'vetro', xl, 3.85, zF + 1.1); blocco(g, .3, .06, .3, 'ferroScuro', xl, 4.2, zF + 1.1); }   // la lanterna a braccio sulla parasta
    conci(g, wf / 2, .4, 9, 'pietraChiara', xc, hf - wf / 2, -zF + .1);
    blocco(g, W + .3, .6, D + .2, 'pietraScura', xc, 0, 0, LOD ? 0 : .03);   // [pezzi2] lo zoccolo
    if (o.pensilina) { const yp = hf + .35, dp = 2.2;   // [rocca2] la pensilina di ferro sul portale: la lastra, i tiranti alla parete, la frangia
      blocco(g, wf + 2.4, .12, dp, 'ferroScuro', xc, yp, zF + dp / 2); if (!LOD) { blocco(g, wf + 2.5, .22, .06, 'ferro', xc, yp - .1, zF + dp); for (const s of [-1, 1]) asta(g, [xc + s * (wf / 2 + .9), yp + .12, zF + dp - .1], [xc + s * (wf / 2 + .9), yp + 2.1, zF + .05], .035, 'ferroScuro'); } }
    if (!LOD) { for (const s of [-1, 1]) { const xp = xc + s * (wf / 2 + .35); cil(g, .26, .18, .75, 10, 'pietraChiara', xp, 0, zF + .5); add(g, new THREE.SphereGeometry(.18, 8, 6), 'pietraChiara', xp, .75, zF + .5); }   // i paracarri ai lati del fornice
      for (const s of [-1, 1]) cantonali(g, xc + s * W / 2, zF, .6, hE, s, 1, 'pietraChiara', 0, .5); blocco(g, wf + .2, .2, D - .2, 'pietra', xc, 0, 0); }   // i cantonali e la soglia del fornice
    g.userData.misure = [W + .4, H + (o.merli ? 1.9 : 1.33), D + .9]; return g;
  };


  // ================= [rocca2] IL CASTELLO A MARE (riferimenti del committente: _immagini/riferimenti/fortezza_da_fuori.png, _da_dentro.webp) =================
  // Un castello aragonese su uno scoglio basso: masse a gradoni di conci dorati di carparo, muri alti e a picco con poche finestrelle, il
  // parapetto merlato o liscio, i rivellini bassi a scarpa con l'erba sulle terrazze, il mastio col faro, il torrione tondo e tozzo (T.torrione),
  // dentro la darsena allagata (T.darsena) col grande ponte ad arco, la porta d'acqua a volta e il portale con lo stemma e la pensilina.
  // le facce di una massa L × P (x da 0 a L, z centrata): [x, z, ry, larghezza] (ogni gruppo ha +X lungo la faccia e +Z verso fuori)
  const facceMassa = (L, P) => [[0, P / 2, 0, L], [L, -P / 2, PI, L], [L, P / 2, HP, P], [0, -P / 2, -HP, P]];
  // finestrelle rade su una faccia che guarda +Z, larga l: n vani piccoli col davanzale, fra y0 e y1
  function finestrelle(g, l, y0, y1, n, seme) {
    if (LOD || y1 - y0 < 2) return; const r = caso(seme);
    for (let i = 0; i < n; i++) { const w = .5 + r() * .35, h = .8 + r() * .55, x = 1 + w / 2 + r() * Math.max(.1, l - 2 - w), y = y0 + r() * Math.max(.1, y1 - y0 - h);
      blocco(g, w, h, .08, 'buio', x, y, .03); blocco(g, w + .34, .14, .22, 'pietraChiara', x, y - .14, .1); blocco(g, w + .3, .16, .12, 'pietraChiara', x, y + h, .05); }
  }
  // il coronamento di una massa: il parapetto (merlato o liscio) che sporge sui beccatelli, a filo sui lati, e il piano di cima (pietra o erba)
  function coronamento(g, L, P, H, o, seme) {
    const sp = o.beccatelli ? .45 : 0, hp = 1.1;
    facceMassa(L, P).forEach(([x, z, ry, l], i) => { const gf = grp(g, x, H, z, ry);
      blocco(gf, l + 2 * sp, hp, .55, 'carparo', l / 2, 0, sp - .27);
      if (sp && !LOD) for (let s = .6; s < l - .3; s += 1.3) mensola(gf, sp + .1, .9, .4, 'pietraChiara', s, 0, -.02);
      if (o.merli) merli(gf, l + 2 * sp, .9, .8, 1.7, 'carparo', -sp, hp, sp - .27, 0, 'guelfo', true);
      else if (!LOD) blocco(gf, l + 2 * sp + .06, .1, .62, 'pietraChiara', l / 2, hp, sp - .27); });
    blocco(g, L - .4, .06, P - .4, o.erba ? 'erba' : 'pietra', L / 2, H, 0);
    // [pulizia-verde] le scatole verdi sparse sul terrapieno erboso (cespugli-cubo): spente con i capperi, resta il prato
    if (o.erba && !LOD && CAPPERI) { const r = caso(seme); for (let i = 0; i < Math.round(L * P / 30); i++) blocco(g, .6 + r() * 1.2, .25 + r() * .3, .6 + r() * 1.2, r() < .5 ? 'verde' : 'verdeScuro', .8 + r() * (L - 1.6), H + .02, (r() - .5) * (P - 1.6), .05); }
  }

  DOC.mastio = { L: 14, P: 18, h: 24, merli: true, lanterna: true, nota: 'il mastio del castello a mare: torre quadra di conci di carparo (L lungo X da x = 0, P lungo Z centrata), il piede a scarpa col cordone, poche finestrelle, il parapetto merlato sui beccatelli; in cima il faro: il casotto di pietra, il castelletto di ferro a traliccio e la cabina di vetro con la luce rossa (il riflettore della Tutela)' };
  T.mastio = o => {
    o = def(o, DOC.mastio); const g = new THREE.Group(), L = o.L, P = o.P, H = o.h, hs = Math.min(5, H * .22), sc = hs * .2;
    const base = [[0, -P / 2], [L, -P / 2], [L, P / 2], [0, P / 2]];
    tronco(g, allarga(base, [sc, sc, sc, sc]), base, hs, 'carparo', 0, 0, 0);                         // il piede a scarpa
    blocco(g, L, H - hs, P, 'carparo', L / 2, hs, 0);                                                   // il fusto a picco
    if (!LOD) blocco(g, L + .5, .45, P + .5, 'pietraChiara', L / 2, hs - .1, 0, .08);                  // il cordone
    facceMassa(L, P).forEach(([x, z, ry, l], i) => { const gf = grp(g, x, 0, z, ry); finestrelle(gf, l, hs + 2, H - 3, i < 2 ? 3 : 2, L * 13 + i * 7 + H);
      if (i === 0 && !LOD) stemma(gf, 1.8, 'pietraChiara', l / 2, H - 4, 0, 0); });
    coronamento(g, L, P, H, { merli: o.merli, beccatelli: true }, L + P);
    if (o.lanterna) { const xl = L * .62, zl = -P * .12, hb = 2.6, ht = 5.2;                         // il faro: casotto, traliccio, cabina
      blocco(g, 3.4, hb, 3.4, 'carparo', xl, H, zl); vano(g, .9, 1.9, 'arco', 'legno', xl, H, zl + 1.72, .06);
      blocco(g, 3.8, .2, 3.8, 'pietraChiara', xl, H + hb, zl);
      traliccio(g, 2.8, 1.6, ht, 'ferro', xl, H + hb + .2, zl, 1.3);
      const yc = H + hb + .2 + ht; blocco(g, 2.2, .14, 2.2, 'ferroScuro', xl, yc, zl);
      if (!LOD) ringhiera(g, 2.2, .8, 'ferro', xl - 1.1, yc + .14, zl + 1.1);
      cil(g, .75, .75, 1.3, 10, 'vetro', xl, yc + .14, zl); add(g, new THREE.SphereGeometry(.42, 10, 8), 'faro', xl, yc + .75, zl);
      cil(g, .95, .12, .7, 10, 'piombo', xl, yc + 1.44, zl); add(g, new THREE.SphereGeometry(.12, 8, 6), 'ottone', xl, yc + 2.2, zl); }
    g.userData.misure = [L + 2 * sc, H + (o.lanterna ? 11 : 2), P + 2 * sc]; return g;
  };

  DOC.corpo_rocca = { L: 20, P: 12, h: 12, scarpa: false, merli: false, erba: false, finestre: 2, nota: 'una massa del castello a mare (L lungo X da x = 0, P lungo Z centrata): conci di carparo a picco, o a scarpa per tutta l\'altezza (i rivellini bassi); poche finestrelle, il parapetto merlato o liscio, la terrazza di lastre o d\'erba' };
  T.corpo_rocca = o => {
    o = def(o, DOC.corpo_rocca); const g = new THREE.Group(), L = o.L, P = o.P, H = o.h, base = [[0, -P / 2], [L, -P / 2], [L, P / 2], [0, P / 2]];
    if (o.scarpa) { const sc = H * .22; tronco(g, allarga(base, [sc, sc, sc, sc]), base, H, 'carparo', 0, 0, 0); if (!LOD) for (let i = 0; i < 4; i++) { const [x, z, ry, l] = facceMassa(L, P)[i]; capperi(grp(g, x, 0, z, ry), Math.round(l / 7), l, .8, H - 1, H * .22, .22, L * 5 + i, 0); } }
    else { blocco(g, L, H, P, 'carparo', L / 2, 0, 0); if (!LOD) blocco(g, L + .3, .5, P + .3, 'pietraScura', L / 2, 0, 0, .03);   // il piede di pietra
      facceMassa(L, P).forEach(([x, z, ry, l], i) => finestrelle(grp(g, x, 0, z, ry), l, 2.2, H - 2, Math.max(0, Math.round(o.finestre * l / 14)), L * 11 + P * 3 + i)); }
    coronamento(g, L, P, H, { merli: o.merli, beccatelli: !o.scarpa && H >= 10, erba: o.erba }, L * 3 + P + H);
    const sc = o.scarpa ? H * .22 : 0; g.userData.misure = [L + 2 * sc, H + (o.merli ? 2 : 1.2), P + 2 * sc]; return g;
  };

  DOC.ponte_arco = { L: 30, w: 4.6, h: 7, acqua: 1.6, nota: 'il grande ponte a tutto sesto della darsena (lungo X da x = 0, largo w lungo Z centrato): l\'arcone dal pelo dell\'acqua (a −acqua sotto la banchina) al piano del ponte a h, la ghiera di conci sulle due fronti, i rinfianchi pieni, il parapetto e il lastricato in cima' };
  T.ponte_arco = o => {
    o = def(o, DOC.ponte_arco); const g = new THREE.Group(), L = o.L, w = o.w, H = o.h + o.acqua, y0 = -o.acqua, luce = Math.min(L * .78, 2 * (H - 1.2)), r = luce / 2;
    pareteArchi(g, L, H, w, [{ x: L / 2, w: luce, h: Math.min(H - .9, r + H * .25) }], 'carparo', 0, y0, 0);
    if (!LOD) for (const z of [w / 2 - .1, -w / 2 + .1]) conci(g, r, .45, 15, 'pietraChiara', L / 2, y0 + Math.min(H - .9, r + H * .25) - r, z);
    blocco(g, L, .08, w - .5, 'pietra', L / 2, y0 + H, 0);                                             // il lastricato
    for (const s of [-1, 1]) { blocco(g, L, .95, .4, 'carparo', L / 2, y0 + H, s * (w / 2 - .2)); if (!LOD) blocco(g, L + .1, .1, .48, 'pietraChiara', L / 2, y0 + H + .95, s * (w / 2 - .2)); }
    if (!LOD) for (const s of [-1, 1]) blocco(g, L, .5, .1, 'verdeScuro', L / 2, y0, s * (w / 2 + .02));   // l'umido al pelo dell'acqua
    g.userData.quotaPosa = y0; g.userData.misure = [L, H + 1.05, w]; return g;
  };

  DOC.porta_acqua = { L: 12, h: 11, fornice: 6, acqua: 1.6, P: 4, nota: 'la porta d\'acqua: un tratto di cortina di carparo (lungo X da x = 0, spesso P centrato) col grande fornice a volta che scende fino all\'acqua (a −acqua), la ghiera di conci, la saracinesca di ferro alzata sotto la volta, il parapetto merlato' };
  T.porta_acqua = o => {
    o = def(o, DOC.porta_acqua); const g = new THREE.Group(), L = o.L, H = o.h + o.acqua, y0 = -o.acqua, wf = Math.min(o.fornice, L * .6), hf = Math.min(H * .7, wf * .5 + H * .4);
    pareteArchi(g, L, H, o.P, [{ x: L / 2, w: wf, h: hf }], 'carparo', 0, y0, 0);
    if (!LOD) { conci(g, wf / 2, .5, 13, 'pietraChiara', L / 2, y0 + hf - wf / 2, o.P / 2 - .2); conci(g, wf / 2, .5, 13, 'pietraChiara', L / 2, y0 + hf - wf / 2, -o.P / 2 + .2);
      for (let x = -wf / 2 + .25; x <= wf / 2 - .2; x += .45) blocco(g, .08, 1.6, .08, 'ferroScuro', L / 2 + x, y0 + hf - wf / 2 - 1.2, 0); blocco(g, wf, .12, .12, 'ferroScuro', L / 2, y0 + hf - wf / 2 - 1.2, 0);   // la saracinesca alzata
      blocco(g, L, .5, .12, 'verdeScuro', L / 2, y0, o.P / 2 + .04); }
    merli(g, L, .9, .8, 1.7, 'carparo', 0, y0 + H, o.P / 2 - .3, 0, 'guelfo', true);
    g.userData.quotaPosa = y0; g.userData.misure = [L, H + .9, o.P]; return g;
  };

  DOC.scogliera = { L: 10, w: 4, n: 12, seme: 1, nota: 'un tratto di frangiflutti: massi rotolati e scogli tondi di pietra chiara e scura (lungo X da x = 0, larghi w lungo Z centrati), dal fondo (a −1,6) fino a un metro sopra l\'acqua' };
  T.scogliera = o => {
    o = def(o, DOC.scogliera); const g = new THREE.Group(), L = o.L, w = o.w, r = caso(o.seme * 977 + L * 13), n = LOD ? Math.max(3, o.n >> 1) : o.n, y0 = -1.6;
    blocco(g, L, .9, w * .8, 'pietraScura', L / 2, y0, 0);                                               // il letto di pietrame
    for (let i = 0; i < n; i++) { const s = .7 + r() * 1.1, x = Math.min(L - s * .5, Math.max(s * .5, (i + .5) * L / n + (r() - .5) * 1.2)), z = (r() - .5) * (w - s), m = ['pietra', 'pietraChiara', 'pietraScura', 'tufo'][(r() * 4) | 0];
      const geo = geoCache(`SC${(i % 5)}|${LOD}`, () => new THREE.DodecahedronGeometry(1, 0)), sy = .55 + r() * .4;
      const b = add(g, geo, m, x, y0 + .9 + s * sy * .6, z, r() * 3, r() * 3, r() * 3); b.scale.set(s * (.8 + r() * .4), s * sy, s * (.8 + r() * .4)); b.updateMatrix(); b.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(b); if (bb.min.y < y0 + .05) b.position.y += y0 + .05 - bb.min.y; }
    g.userData.quotaPosa = y0; g.userData.misure = [L, 2.6, w]; return g;
  };


  // ================= [mappa_compatta] I TRE SEGNI NUOVI DELLA CITTÀ COMPATTA (MAPPA_COMPATTA.md sez. 2 e 7, passo 4) =================
  DOC.torre_acqua = { h: 18, r: 3.2, antenna: true, nota: 'la torre dell\'acqua della ferrovia (centrata nell\'origine): quattro gambe di cemento controventate, il serbatoio cilindrico di lamiera rivettata col ballatoio e la scaletta, il tetto a cono; in cima l\'antenna a traliccio di Radio Luna con la lampada bianca che lampeggia' };
  T.torre_acqua = o => {
    o = def(o, DOC.torre_acqua); const g = new THREE.Group(), H = o.h, r = o.r, hs = H * .62, ht = H * .3, lg = r * .72;
    blocco(g, 2 * lg + 1.6, .5, 2 * lg + 1.6, 'cemento', 0, 0, 0, .04);                                 // il plinto
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) blocco(g, .55, hs, .55, 'cemento', sx * lg, .5, sz * lg);   // le gambe
    for (let y = 3; y < hs; y += 3.4) for (let k = 0; k < 4; k++) { const gq = grp(g, 0, y + .5, 0, k * HP); blocco(gq, 2 * lg, .3, .3, 'cementoScuro', 0, 0, lg); }   // i traversi
    cil(g, r, r, .35, 16, 'cemento', 0, hs + .5, 0);                                                     // la soletta
    cil(g, r * .96, r * .96, ht, 18, 'lamiera', 0, hs + .85, 0);                                          // il serbatoio
    if (!LOD) { for (let y = hs + 1.6; y < hs + ht; y += 1.4) toro(g, r * .97, .05, 18, 'ferroScuro', 0, y, 0, HP, 0);   // i giunti rivettati
      toro(g, r + .55, .04, 20, 'ferro', 0, hs + 1.35, 0, HP, 0); cil(g, r + .6, r + .6, .08, 18, 'ferro', 0, hs + .5, 0);   // il ballatoio
      for (let y = 1; y < hs + ht; y += .35) blocco(g, .5, .04, .04, 'ferro', 0, y, -lg - .3); for (const s of [-1, 1]) blocco(g, .04, hs + ht, .04, 'ferro', s * .25, .5, -lg - .3); }   // la scaletta
    tornito(g, [[r * 1.02, 0], [r * 1.02, .2], [.3, r * .55], [0, r * .6]], 18, 'zinco', 0, hs + .85 + ht, 0);   // il tetto a cono
    const yt = hs + .85 + ht + r * .55;
    if (o.antenna) { traliccio(g, 1.1, .3, 7.5, 'ferro', 0, yt, 0, 1.25); add(g, new THREE.SphereGeometry(.22, 8, 6), 'lampada', 0, yt + 7.7, 0);
      if (!LOD) for (const a of [0, 2.1, 4.2]) asta(g, [0, yt + 5, 0], [Math.cos(a) * r * .9, yt + .2, Math.sin(a) * r * .9], .015, 'ferroScuro'); }   // i tiranti
    g.userData.misure = [Math.max(2 * r + 1.2, 2 * lg + 1.6), yt + (o.antenna ? 8 : .5), Math.max(2 * r + 1.2, 2 * lg + 1.6)]; return g;
  };

  DOC.gru_porto = { h: 22, braccio: 18, nota: 'la gru del porto (il piede centrato nell\'origine): il portale a quattro gambe di ferro sulla banchina, la torre a traliccio, la cabina, il braccio a traliccio lungo +X col tirante, il contrappeso dietro, il cavo col gancio; in punta la luce arancio' };
  T.gru_porto = o => {
    o = def(o, DOC.gru_porto); const g = new THREE.Group(), H = o.h, B = o.braccio, hp = 4.5;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { blocco(g, .5, hp, .5, 'ferroScuro', sx * 2, 0, sz * 2); if (!LOD) blocco(g, .9, .3, .9, 'cemento', sx * 2, 0, sz * 2); }   // il portale
    blocco(g, 4.6, .6, 4.6, 'ferroScuro', 0, hp, 0);
    traliccio(g, 2, 1.6, H - hp - 3, 'ferro', 0, hp + .6, 0, 2);                                          // la torre
    const yc = H - 2.4; blocco(g, 2.6, 2.2, 2.4, 'giallo', .4, yc, 0, .05); if (!LOD) blocco(g, 2.62, .9, 1.6, 'vetro', .4, yc + 1, .1);   // la cabina
    const yb = H; asta(g, [0, yb, -.6], [B, yb - .6, -.4], .07, 'giallo'); asta(g, [0, yb, .6], [B, yb - .6, .4], .07, 'giallo'); asta(g, [0, yb + 1.2, 0], [B, yb - .3, 0], .06, 'giallo');   // il braccio
    if (!LOD) for (let x = 2; x < B - 1; x += 2) { asta(g, [x, yb - x * .033, -.55], [x + 2, yb + 1.2 - (x + 2) * .083, 0], .03, 'giallo'); asta(g, [x, yb - x * .033, .55], [x + 2, yb + 1.2 - (x + 2) * .083, 0], .03, 'giallo'); }
    asta(g, [0, yb + 3.4, 0], [B * .8, yb - .4, 0], .03, 'ferroScuro'); blocco(g, .4, 3.6, .4, 'ferro', 0, yb, 0);   // la cuspide e il tirante
    asta(g, [0, yb, 0], [-5.5, yb, 0], .08, 'giallo'); blocco(g, 2, 1.6, 1.8, 'cemento', -5.2, yb - 1.4, 0, .05);   // il contrappeso
    blocco(g, .04, 7, .04, 'ferroScuro', B * .7, yb - 7.4, 0); blocco(g, .3, .45, .3, 'ferroScuro', B * .7, yb - 7.85, 0);   // il cavo e il gancio
    add(g, new THREE.SphereGeometry(.2, 8, 6), 'faro', B, yb - .3, 0);
    g.userData.misure = [B + 6.6, H + 3.6, 4.6]; return g;
  };

  DOC.grata_vapore = { w: 2.4, nota: 'la grata del vapore fra le baracche (centrata nell\'origine): il cordolo di cemento, la griglia di ferro, il tubo spezzato che ci esce accanto; sopra il pennacchio (sbuffi chiari, il resto lo fa la scena)' };
  T.grata_vapore = o => {
    o = def(o, DOC.grata_vapore); const g = new THREE.Group(), w = o.w;
    blocco(g, w + .5, .25, w * .7 + .5, 'cemento', 0, 0, 0, .03);
    if (!LOD) for (let x = -w / 2 + .15; x <= w / 2 - .1; x += .2) blocco(g, .06, .05, w * .7, 'ferroScuro', x, .25, 0); else blocco(g, w, .05, w * .7, 'ferroScuro', 0, .25, 0);
    cilX(g, .18, 1.2, 8, 'ruggine', w / 2 + .5, .32, 0);                                                  // il tubo della centrale
    const r = caso(7); for (let i = 0; i < (LOD ? 2 : 5); i++) { const s = .5 + i * .35, sp = add(g, new THREE.SphereGeometry(1, 8, 6), 'vapore', (r() - .5) * .5, .4 + i * .9 + s * .5, (r() - .5) * .5); sp.scale.set(s, s * .8, s); sp.castShadow = false; }
    g.userData.misure = [w + 1.4, 5, w * .7 + .5]; return g;
  };

  DOC.mura_tramontana = { L: 30, h: 8, merli: true, scala: true, nota: 'segmento delle mura di tramontana lungo X: fronte a scarpa verso il mare (+Z) poi diritto, camminamento di ronda dietro il parapetto con i merli guelfi, rampa di scale addossata dal lato della città (−Z), feritoie, doccioni, capperi e l\'umido' };
  T.mura_tramontana = o => {
    o = def(o, DOC.mura_tramontana); const g = new THREE.Group(), L = o.L, h = o.h, hs = h * .35, hw = h - 1.4, T2 = 2.6, zo = 1.3;
    sezione(g, [[zo + hs * .2, 0], [zo, hs], [zo, hw], [zo - T2, hw], [zo - T2, 0]], L, 'tufo', 0, 0, 0);   // il muro
    blocco(g, L, 1.4, .6, 'tufo', L / 2, hw, zo - .3);                                                // parapetto
    if (o.merli) merli(g, L, 1.2, 1.1, 2.2, 'tufo', 0, h, zo - .3, 0, 'guelfo', true); else blocco(g, L, .12, .7, 'pietraChiara', L / 2, h, zo - .3);
    if (!LOD) { cilX(g, .2, L, 8, 'pietraChiara', L / 2, hs, zo + .04); blocco(g, L, .12, .68, 'pietraChiara', L / 2, h - .02, zo - .3); }   // [pezzi2] il cordone fra la scarpa e il muro, la copertina del parapetto
    blocco(g, L, .06, T2 - .6, 'pietra', L / 2, hw, zo - .6 - (T2 - .6) / 2);                        // il camminamento
    if (!LOD) { for (let x = 3; x < L - 1; x += 6) { blocco(g, .2, 1, .1, 'buio', x, hw + .25, zo + .01); blocco(g, .3, .22, .8, 'pietraChiara', x + 3, hw - .4, zo + .3); blocco(g, .44, .14, .44, 'pietraChiara', x + 3, hw - .52, zo + .5); }   // feritoie e doccioni (le colature e l'umido le disegna il materiale) [pezzi2]
      blocco(g, L, .4, .4, 'pietraScura', L / 2, 0, zo + hs * .2 + .1); }   // [pezzi2] il piede di pietra
    capperi(g, Math.round(L / 5), L, .8, hs - .3, zo + hs * .2, .2, L * 13 + h);
    if (o.scala) { const n = Math.ceil(hw / .2), a = hw / n, pd = .3, x0 = Math.max(.5, L - n * pd - 1.6), pts = [[x0, 0]]; let x = x0, y = 0;   // la scala addossata, senza parapetto
      for (let i = 0; i < n; i++) { y += a; pts.push([x, y]); x += pd; pts.push([x, y]); } pts.push([Math.min(L, x + 1.2), y], [Math.min(L, x + 1.2), 0]);
      profilo(g, pts, 1.4, 'pietraChiara', 0, 0, zo - T2 - .7); }
    g.userData.misure = [L, h + (o.merli ? 1.2 : .12), T2 + hs * .2 + (o.scala ? 1.4 : 0)]; return g;
  };

  DOC.porta_terra = { w: 6, h: 9, torri: true, tw: 6.5, addossate: false, nota: '[pianta] tw: la larghezza delle torri. addossate: sul retro delle torri le casupole a una falda (in città no: lì ci sono già le case vere del tassellatore). Porta di Terra della cinta medievale: corpo con il fornice a sesto acuto, la ghiera di conci, la saracinesca alzata che si vede in alto, l\'edicola col santo e la lapide sopra, beccatelli e merli ghibellini; le due torri quadrate avanzate con le feritoie, i beccatelli e i merli' };
  T.porta_terra = o => {
    o = def(o, DOC.porta_terra); const g = new THREE.Group(), w = o.w, h = o.h, D = 6, Wc = w + 4, Hc = h + .22 * w + 4.4, tw = o.torri ? (o.tw || 6.5) : 0, W = Wc + 2 * tw, xc = W / 2, zF = D / 2;
    pareteArchi(g, Wc, Hc, D, [{ x: Wc / 2, w, h, tipo: 'sesto' }], 'tufo', tw, 0, 0);
    const hs = h - w * .65;                                                                          // la ghiera dell'arco acuto: due archi di conci
    if (!LOD) for (const s of [-1, 1]) { const cxA = xc - s * w / 2, gk = grp(g, cxA, hs, zF - .1); for (let i = 0; i < 6; i++) { const t = (s > 0 ? 0 : PI) + s * (i + .5) * (PI / 3) / 6, b = blocco(gk, .45, .5, .4, 'pietraChiara', 0, 0, 0); b.position.set(Math.cos(t) * (w + .25), Math.sin(t) * (w + .25), 0); b.rotation.z = t - HP; } }
    if (!LOD) { blocco(g, w - .1, .25, .3, 'ferroScuro', xc, h - .8, zF - .8); for (let x = -w / 2 + .3; x < w / 2 - .2; x += .45) blocco(g, .08, .7, .08, 'ferroScuro', xc + x, h - 1.4, zF - .8); }   // la saracinesca alzata
    const yL = h + .22 * w + .7, yE = yL + 1; vano(g, 1.5, 2.2, 'arco', 'pietraChiara', xc, yE, zF + .05, .1); vano(g, 1.1, 1.9, 'arco', 'buio', xc, yE + .1, zF + .07, .06);   // l'edicola col santo
    if (!LOD) { cil(g, .2, .16, 1.1, 8, 'bianco', xc, yE + .15, zF - .02); add(g, new THREE.SphereGeometry(.13, 8, 6), 'bianco', xc, yE + 1.38, zF - .02); blocco(g, 1.6, .12, .4, 'pietraChiara', xc, yE - .1, zF + .2); }
    blocco(g, 2.4, .7, .08, 'pietraChiara', xc, yL, zF + .04); scritta(g, 'PORTA DI TERRA', 2.2, .4, xc, yL + .35, zF + .09, 0, '#4a4036');
    const coro = (gx, L2, D2, y, zf) => { if (!LOD) for (let x = .4; x < L2; x += 1.1) mensola(g, .5, .7, .35, 'pietraChiara', gx + x, y, zf); blocco(g, L2 + .1, 1.2, D2 + 1, 'tufo', gx + L2 / 2, y, 0); merli(g, L2, 1.3, .9, 1.7, 'tufo', gx, y + 1.2, zf + .2, 0, 'ghibellino'); };
    coro(tw, Wc, D, Hc, zF);                                                                         // beccatelli e merli del corpo
    if (o.torri) for (const s of [0, 1]) { const x0 = s ? Wc + tw : 0, Ht = Hc + 3;                  // le torri, avanzate di 1,5 m
      blocco(g, tw, Ht, D + 3, 'tufo', x0 + tw / 2, 0, 1.5, LOD ? 0 : .05); blocco(g, tw + .5, 1.2, D + 3.5, 'tufo', x0 + tw / 2, 0, 1.5);   // con lo zoccolo
      if (!LOD) for (let y = 3; y < Ht - 2; y += 4) blocco(g, .22, 1.3, .08, 'buio', x0 + tw / 2, y, zF + 3.01);
      const gt = grp(g, 0, 0, 1.5); for (let x = .4; x < tw && !LOD; x += 1.1) mensola(gt, .5, .7, .35, 'pietraChiara', x0 + x, Ht, (D + 3) / 2);
      blocco(g, tw + .6, 1.2, D + 3.6, 'tufo', x0 + tw / 2, Ht, 1.5); merli(g, tw + .6, 1.3, .9, 1.7, 'tufo', x0 - .3, Ht + 1.2, zF + 3.05, 0, 'ghibellino', true);
      if (!LOD) { for (const sx of [-1, 1]) cantonali(g, x0 + tw / 2 + sx * tw / 2, zF + 3, 1.2, Ht, sx, 1, 'pietraChiara'); for (let y = 3; y < Ht - 2; y += 4) blocco(g, .5, .12, .2, 'pietraChiara', x0 + tw / 2, y - .12, zF + 3.08); } }   // [pezzi2] i cantonali bugnati delle torri, i davanzali delle feritoie
    capperi(g, 5, W, 1, h, zF + (o.torri ? 0 : 0), 0, w * 7 + h, 0);
    if (o.torri && o.addossate) for (const s of [0, 1]) {   // [pezzi2] le casupole addossate al retro delle torri: intonaco, porta, finestrella, falda di coppi
      const x0 = s ? Wc + tw : 0, lw = tw - .8, xm = x0 + tw / 2, z0 = -zF - .43, hh = 2.6 + s * .5;
      blocco(g, lw, hh, .86, 'intonaco', xm, 0, z0); sezione(g, [[-zF + .02, hh + .55], [-zF - .98, hh - .05], [-zF - .98, hh + .04], [-zF + .02, hh + .66]], lw + .3, 'coppi', xm - lw / 2 - .15, 0, 0);
      if (!LOD) { vano(g, .9, 2.1, 'rett', 'legno', xm - lw * .22, 0, -zF - .88, .05); blocco(g, 1.06, .1, .08, 'pietraChiara', xm - lw * .22, 2.1, -zF - .89); vano(g, .6, .7, 'rett', s ? 'finestraAccesa' : 'buio', xm + lw * .22, 1.4, -zF - .88, .05); blocco(g, .76, .06, .14, 'pietraChiara', xm + lw * .22, 1.34, -zF - .9);
        blocco(g, lw + .02, .3, .88, 'pietraScura', xm, 0, z0); } }
    if (!LOD) { stemma(g, 1.2, 'pietraChiara', xc, h + .22 * w - .05, zF + .02, 0); for (const s of [-1, 1]) cantonali(g, xc + s * (w / 2 + .25), zF, 0, h - w * .65, -s, 1, 'pietraChiara', 0, .5); }   // [pezzi2] lo stemma della città sulla chiave e gli stipiti bugnati del fornice
    // [mondo_fix] dietro: i due monconi della cinta, dal retro delle torri (e dei fianchi del corpo) fino alle case, profondi o.dietro m
    // (world_cittanuova.js riserva lì le caselle piene: «nessuna porta nascosta dietro l'arco»). Prima la riserva c'era e il muro no: due
    // strisce di suolo scuro (sotto una casella piena non si lastrica) che fermavano chi camminava come un muro mai caricato
    if (o.dietro > 0) { const dd = o.dietro, Hf = Math.min(Hc - 1.5, h + 2.2), xm = tw + 2;
      for (const [a, b] of [[-.4, xm], [W - xm, W + .4]]) { blocco(g, b - a, Hf, dd, 'tufo', (a + b) / 2, 0, -zF - dd / 2, LOD ? 0 : .05); blocco(g, b - a + .2, .35, dd + .2, 'pietraChiara', (a + b) / 2, Hf, -zF - dd / 2);
        if (!LOD) blocco(g, b - a + .1, .9, dd + .1, 'pietraScura', (a + b) / 2, 0, -zF - dd / 2); } }   // con lo zoccolo e la copertina
    g.userData.misure = [W + .6, Hc + (o.torri ? 3 : 0) + 2.9, D + (o.torri ? 3.6 : 1) + (o.dietro > 0 ? o.dietro : 0)]; return g;
  };


  // ================= 6. IL BOOM: sopraelevata, Vele, INA-Casa, torri (E5-E6) =================
  // antenne della televisione sui tetti piani: n pali con due o tre traverse, sparsi in un rettangolo (x0..x1, z0..z1) sul piano y
  function antenne(g, n, x0, x1, z0, z1, y, seme) {
    if (LOD) return; const r = caso(seme);
    for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), h = 2.5 + r() * 2.5, a = r() * PI; blocco(g, .05, h, .05, 'ferro', x, y, z);
      for (let k = 0; k < 2 + (r() < .5 ? 1 : 0); k++) { const b = blocco(g, 1.4 - k * .35, .03, .03, 'alluminio', x, y + h - .25 - k * .45, z); b.rotation.y = a; } }
  }
  // panni stesi (usura viva): n panni colorati appesi a una faccia che guarda +Z, fra x0 e x1, alla quota y
  const PANNI = ['bianco', 'azzurro', 'rosso', 'giallo', 'bianco', 'blu', 'arancio'];
  function panni(g, n, x0, x1, y, z, seme) { if (LOD) return; const r = caso(seme); for (let i = 0; i < n; i++) blocco(g, .5 + r() * .5, .5 + r() * .4, .03, PANNI[(r() * PANNI.length) | 0], x0 + r() * (x1 - x0), y - .6, z + .02); }

  DOC.sopraelevata = { L: 50, h: 7, w: 10, passo: 25, lampioni: true, nota: 'segmento di sopraelevata lungo X (si accosta traslando di L): pile di cemento ogni passo (25 m) con il plinto, il pulvino a martello, gli appoggi, il pluviale e le colature di ruggine; travi prefabbricate a doppio T, soletta, cordoli, guardrail a lama, rete sul bordo, asfalto con le strisce e i giunti, lampioni a braccio di cemento sopra le pile. h = quota del piano stradale' };
  T.sopraelevata = o => {
    o = def(o, DOC.sopraelevata); const g = new THREE.Group(), L = o.L, H = o.h, W = o.w, sl = .3, hT = 1.4, yS = H - sl, yT = yS - hT, np = Math.max(1, Math.round(L / o.passo)), nb = Math.max(3, Math.round(W / 2.4)), r = caso(L + W * 7 + H);
    for (let i = 0; i < np; i++) { const x = (i + .5) * L / np, yP = yT - 1.2;
      blocco(g, 2.6, .5, 4.6, 'cemento', x, 0, 0, LOD ? 0 : .05); blocco(g, 1.3, yP - .5, 3.2, 'cemento', x, .5, 0, LOD ? 0 : .12);   // plinto e pila
      sezione(g, [[-1.6, yP], [1.6, yP], [W / 2 - .2, yT - .4], [W / 2 - .2, yT], [-W / 2 + .2, yT], [-W / 2 + .2, yT - .4]], 1.8, 'cemento', x - .9, 0, 0);   // pulvino a martello
      if (!LOD) { for (let j = 0; j < nb; j++) blocco(g, 1.2, .1, .6, 'ferroScuro', x, yT - .1, -W / 2 + (j + .5) * W / nb);   // appoggi
        cil(g, .08, .08, yT - .9, 8, 'lamiera', x - .72, .5, 1.5); for (let k = 0; k < 3; k++) blocco(g, .25 + r() * .3, 1.5 + r() * 2.5, .03, k ? 'cementoScuro' : 'ruggine', x - .4 + r() * .8, Math.max(.6, yP - 4.4 + r() * 1.4), 1.615); } }   // pluviale e colature
    for (let j = 0; j < nb; j++) { const z = -W / 2 + (j + .5) * W / nb; blocco(g, L, hT, .28, 'cemento', L / 2, yT, z); if (!LOD) { blocco(g, L, .22, .8, 'cemento', L / 2, yT, z); blocco(g, L, .16, .9, 'cemento', L / 2, yS - .16, z); } }   // travi a doppio T
    blocco(g, L, sl, W, 'cemento', L / 2, yS, 0); blocco(g, L, .06, W - 1.2, 'asfalto', L / 2, H, 0);  // soletta e asfalto
    for (const s of [-1, 1]) { blocco(g, L, .45, .6, 'cemento', L / 2, H, s * (W / 2 - .3), LOD ? 0 : .04);   // cordoli
      blocco(g, L, LOD ? .72 : .32, .06, 'alluminio', L / 2, LOD ? H : H + .4, s * (W / 2 - .85)); if (!LOD) for (let x = 1; x < L; x += 2) blocco(g, .1, .72, .12, 'ferro', x, H, s * (W / 2 - .76));   // guardrail a lama sui paletti
      ringhiera(g, L, 1.1, 'ferro', 0, H + .45, s * (W / 2 - .12), 0, 2.5);                             // la rete del bordo (montanti e correnti)
      blocco(g, L, .02, .15, 'bianco', L / 2, H + .06, s * (W / 2 - 1.3)); }                           // strisce di margine
    if (!LOD) { for (let x = 1.5; x < L - 3; x += 12) blocco(g, 4.5, .02, .15, 'bianco', x + 2.25, H + .06, 0);   // la mezzeria tratteggiata
      for (let i = 0; i <= np; i++) blocco(g, .1, .025, W - 1.2, 'buio', Math.min(L - .05, Math.max(.05, i * L / np)), H + .05, 0); }   // giunti
    if (o.lampioni) for (let i = 0; i < np; i++) { const s = i % 2 ? 1 : -1, gl = lampione(g, 'boom', (i + .5) * L / np, s * (W / 2 - .3), 9); gl.position.y = H + .45; gl.rotation.y = s > 0 ? PI : 0; }
    g.userData.misure = [L, H + (o.lampioni ? 10.5 : 1.6), W + 1.4]; return g;
  };

  DOC.vele = { L: 100, piani: 14, passerelle: 3, gap: 9, base: 14, nota: 'una Vela: due stecche di cemento a gradoni (un gradone ogni due piani, dalla base larga 14 m alla cima stretta) che si guardano attraverso il canyon interno; finestre a nastro e terrazze col parapetto sui gradoni, ballatoi (gallerie) su ogni piano nel canyon, passerelle ogni n piani, torri delle scale, cassoni e antenne in cima, panni stesi e colature. Asse lungo X, simmetrica in z' };
  T.vele = o => {
    o = def(o, DOC.vele); const g = new THREE.Group(), L = o.L, N = o.piani, hp = 2.9, G = o.gap, d0 = o.base, H = N * hp, ns = Math.ceil(N / 2), r = caso(L * 3 + N);
    const d = j => d0 - (d0 - 3.6) * j / Math.max(1, ns - 1), yj = j => Math.min(N, 2 * j) * hp;
    for (const s of [-1, 1]) {
      const pts = [[G / 2, 0]]; for (let j = 0; j < ns; j++) { pts.push([G / 2 + d(j), yj(j)]); pts.push([G / 2 + d(j), yj(j + 1)]); } pts.push([G / 2, H]);
      sezione(g, pts.map(p => [s * p[0], p[1]]), L, 'cemento', 0, 0, 0);                                // la stecca a gradoni
      for (let f = 0; f < N; f++) { const j = f >> 1, z = s * (G / 2 + d(j) + .02);                 // finestre a nastro sui gradoni
        blocco(g, L - 1.2, 1.15, .05, 'buio', L / 2, f * hp + .95, z); }
      for (let j = 0; j < ns - 1; j++) { const z = s * (G / 2 + d(j + 1) + (d(j) - d(j + 1)) - .1); blocco(g, L, 1, .16, 'intonacoGrigio', L / 2, yj(j + 1), z);   // parapetti delle terrazze
        if (!LOD) for (let k = 0; k < 3; k++) { const hh = 1.5 + r() * 2.5; blocco(g, .3 + r() * .3, hh, .03, 'cementoScuro', 2 + r() * (L - 4), yj(j + 1) - .2 - hh, s * (G / 2 + d(j) + .04)); }   // colature
        panni(g, Math.round(L / 25), 2, L - 2, yj(j + 1) + 1.2, s > 0 ? G / 2 + d(j) - .04 : -(G / 2 + d(j)) - .01, j * 7 + s); }   // panni stesi sui parapetti
      for (let f = 1; f < N; f++) { blocco(g, L, .16, 1.6, 'cemento', L / 2, f * hp - .16, s * (G / 2 - .8));   // ballatoi nel canyon
        if (!LOD) blocco(g, L, 1, .1, 'intonacoGrigio', L / 2, f * hp, s * (G / 2 - 1.55)); }
      if (!LOD) for (let f = 0; f < N; f++) blocco(g, L - 1, .9, .04, 'buio', L / 2, f * hp + 1.2, s * (G / 2 - .02));
      blocco(g, L, .9, .2, 'intonacoGrigio', L / 2, H, s * (G / 2 + d(ns - 1) - .1));                  // parapetto in cima
      for (let x = 6; x < L - 4; x += 14) blocco(g, 1.4, 1.3, 1.4, 'cementoScuro', x, H, s * (G / 2 + d(ns - 1) / 2));   // cassoni dell'acqua
      antenne(g, Math.round(L / 10), 2, L - 2, s * (G / 2 + .5), s * (G / 2 + d(ns - 1) - .5), H, L + s * 5);
    }
    const nt = Math.max(1, Math.round(L / 40)); for (let i = 0; i < nt; i++) { const x = (i + .5) * L / nt;   // le torri delle scale nel canyon
      blocco(g, 4.2, H + 2.4, G - 3.2, 'cemento', x, 0, 0, LOD ? 0 : .05); if (!LOD) for (const s of [-1, 1]) blocco(g, .6, H - 2, .04, 'buio', x + s * 1.2, 1.5, 0).position.z = G / 2 - 1.58; }
    const pf = Math.max(1, o.passerelle); for (let f = pf; f < N; f += pf) for (let x = 10; x < L - 5; x += 20) { if (Array.from({ length: nt }, (_, i) => (i + .5) * L / nt).some(xt => Math.abs(xt - x) < 4)) continue;   // passerelle fra le gallerie
      blocco(g, 2, .2, G - 3.2, 'cemento', x, f * hp - .2, 0); if (!LOD) for (const s of [-1, 1]) blocco(g, .08, 1, G - 3.2, 'intonacoGrigio', x + s * .96, f * hp, 0); }
    g.userData.misure = [L, H + 5, G + 2 * d0]; return g;
  };

  DOC.ina_casa = { L: 48, piani: 4, scale: 2, p: 10, colore: 'ocra', nota: 'stecca INA-Casa degli anni Cinquanta: piano terra rialzato in mattoni, piani sopra intonacati (colore), tetto a capanna di tegole con le gronde, vani scala con la griglia di mattoni, ingresso con la pensilina sottile e la targa di maiolica, finestre con le tapparelle a mezz\'asta, balconi con la ringhiera a correnti, marciapiede; il retro (−Z) più semplice' };
  T.ina_casa = o => {
    o = def(o, DOC.ina_casa); const g = new THREE.Group(), L = o.L, P = o.p, N = o.piani, hp = 3, h0 = .6, H = h0 + N * hp, zF = P / 2, ns = Math.max(1, o.scale), r = caso(L * 5 + N * 3 + ns);
    blocco(g, L, h0 + hp, P, 'mattone', L / 2, 0, 0); blocco(g, L, H - h0 - hp, P, o.colore, L / 2, h0 + hp, 0);   // piano terra in mattoni, sopra l'intonaco
    blocco(g, L + .1, .18, P + .1, 'cemento', L / 2, h0 + hp - .1, 0);                                // il marcapiano di cemento
    tettoFalde(g, L, P, 2.4, 'tegole', 0, H, 0, .55);
    for (const xe of [.15, L - .15]) { const tri = new THREE.Shape(); tri.moveTo(-zF, 0); tri.lineTo(zF, 0); tri.lineTo(0, 2.4); tri.lineTo(-zF, 0); const geo = new THREE.ExtrudeGeometry(tri, { depth: .3, bevelEnabled: false }); geo.translate(0, 0, -.15); add(g, geo, o.colore, xe, H, 0, 0, HP); }   // i timpani
    blocco(g, L + 2, .15, 1.6, 'cemento', L / 2, 0, zF + .8);                                        // marciapiede
    const xs = Array.from({ length: ns }, (_, k) => L * (k + .5) / ns);
    xs.forEach((x, k) => { blocco(g, 1.6, H - h0 - hp - .4, .08, LOD ? 'buio' : 'mattone', x, h0 + hp + .2, zF + .04);   // la griglia del vano scala
      if (!LOD) { for (let y = h0 + hp + .5; y < H - .4; y += .45) blocco(g, 1.4, .2, .02, 'buio', x, y, zF + .09); }
      vano(g, 1.6, 2.5, 'rett', 'vetro', x, h0, zF + .04, .06); blocco(g, 2.6, .12, 1.4, 'cemento', x, h0 + 2.7, zF + .7);   // portone vetrato e pensilina
      blocco(g, 2, h0, 1, 'pietraChiara', x, 0, zF + .5); if (!LOD) { blocco(g, .5, .5, .04, 'azzurro', x + 1.3, 1.9, zF + .02); blocco(g, .4, .4, .02, 'bianco', x + 1.3, 1.95, zF + .05); } });   // scalino e targa di maiolica
    const finestre = (zf, fronte) => { for (let f = 0; f < N; f++) { const y = h0 + f * hp + .9;
      for (let x = 1.8; x < L - 1; x += 3.2) { if (xs.some(xx => Math.abs(xx - x) < 1.8)) continue;
        const gq = grp(g, x, 0, zf, fronte ? 0 : PI); finestra(gq, 1.2, 1.4, 0, y, 0, { cornice: 'cemento', cimasa: false });
        if (!LOD) { const ht = .2 + r() * .9; blocco(gq, 1.2, ht, .04, 'intonacoGrigio', 0, y + 1.4 - ht, .07); }   // tapparella calata a mezz'asta
        if (fronte && f > 0 && Math.floor(x / 3.2) % 2 === 0) { blocco(gq, 2.6, .15, 1.2, 'cemento', 0, y - .9, .6); if (!LOD) { for (const yy of [.35, .65, .95]) blocco(gq, 2.6, .04, .04, 'ferro', 0, y - .75 + yy, 1.18); for (const dx of [-1.28, 1.28]) blocco(gq, .05, 1, .05, 'ferro', dx, y - .75, 1.18); } } } } };   // balconi
    finestre(zF, true); finestre(-zF, false);
    for (const s of [-1, 1]) for (let f = 1; f < N; f++) finestra(grp(g, s > 0 ? L : 0, 0, 0, s * HP), .7, 1, 0, h0 + f * hp + 1, 0, { cornice: 'cemento', cimasa: false });   // finestrelle sui timpani
    if (!LOD) for (let x = 4; x < L - 2; x += 9) cil(g, .25, .25, 1.6, 6, o.colore, x, H + .9, -zF + 1.8);   // comignoli
    g.userData.misure = [L + 2, H + 2.6, P + 1.6]; return g;
  };

  DOC.torre_boom = { piani: 12, lato: 18, parcheggio: true, negozi: true, nota: 'torre della speculazione (1960-80): piano terra di negozi con le serrande, le insegne e la pensilina, androne vetrato; sopra balconi a nastro con i parapetti, portefinestre e tapparelle a caso, fianchi ciechi con le colature; tetto piano col parapetto, il locale macchine, i cassoni e la selva di antenne; davanti (+Z) il parcheggio d\'asfalto con gli stalli, il cordolo e il lampione' };
  T.torre_boom = o => {
    o = def(o, DOC.torre_boom); const g = new THREE.Group(), N = o.piani, Lx = o.lato, Pz = Math.round(o.lato * .8), hp = 3, h0 = 4.2, H = h0 + (N - 1) * hp, zF = Pz / 2, r = caso(N * 31 + Lx);
    blocco(g, Lx, H, Pz, 'intonacoGrigio', Lx / 2, 0, 0);                                            // il corpo
    blocco(g, Lx + .3, .25, Pz + .3, 'cemento', Lx / 2, h0 - .25, 0);
    for (const s of [1, -1]) { const gs = grp(g, Lx / 2, 0, 0, s > 0 ? 0 : PI);                      // fronte e retro
      for (let f = 1; f < N; f++) { const y = h0 + (f - 1) * hp, wb = Lx * .72;
        blocco(gs, Lx - 1.2, 2.3, .04, 'buio', 0, y + .2, zF + .02);                                  // portefinestre
        if (!LOD) for (let k = 0; k < 5; k++) { const hh = .3 + r() * 1.8; blocco(gs, (Lx - 1.2) / 5 - .1, hh, .05, 'alluminio', -Lx / 2 + .6 + (k + .5) * (Lx - 1.2) / 5, y + 2.5 - hh, zF + .05); }   // tapparelle
        blocco(gs, wb, .18, 1.5, 'cemento', 0, y, zF + .75); blocco(gs, wb, 1, .1, f % 2 ? 'intonaco' : 'bianco', 0, y + .18, zF + 1.45);   // balcone a nastro col parapetto
        if (!LOD) for (const dx of [-wb / 2 + .05, wb / 2 - .05]) blocco(gs, .1, 1, 1.4, 'intonaco', dx, y + .18, zF + .75);
        if (!LOD && r() < .35) panni(gs, 2, -wb / 2 + 1, wb / 2 - 1, y + 1.25, zF + 1.5, f * 13 + s); }
      if (!LOD) for (let k = 0; k < 4; k++) blocco(gs, .3, 3 + r() * 8, .03, 'cementoScuro', -Lx / 2 + 1 + r() * (Lx - 2), h0 + r() * (H - h0 - 10), zF + .01); }
    for (const s of [-1, 1]) { const gs = grp(g, Lx / 2, 0, 0, s * HP);                                // fianchi ciechi: solo i bagni e le colature
      for (let f = 1; f < N; f++) blocco(gs, .6, .8, .04, 'buio', Pz * .25, h0 + (f - 1) * hp + 1.4, Lx / 2 + .02);
      if (!LOD) for (let k = 0; k < 3; k++) blocco(gs, .4, 4 + r() * 10, .03, 'cementoScuro', -Pz / 2 + 1 + r() * (Pz - 2), h0 + r() * (H - h0 - 14), Lx / 2 + .01); }
    if (o.negozi) { const nn = Math.max(2, Math.round(Lx / 5)), wn = Lx / nn, ins = ['BAR', 'TABACCHI', 'FERRAMENTA', 'ALIMENTARI', 'PARRUCCHIERE', 'ELETTRODOMESTICI'];
      for (let i = 0; i < nn; i++) { const x = (i + .5) * wn, mid = i === Math.floor(nn / 2);
        if (mid) { vano(g, wn - 1, 3, 'rett', 'vetro', x, 0, zF + .04, .06); continue; }               // l'androne vetrato
        const su = r() < .5; vano(g, wn - .8, 3, 'rett', su ? 'vetro' : 'alluminio', x, 0, zF + .04, .06);   // serranda alzata (vetrina) o abbassata
        if (!LOD) { if (su) blocco(g, wn - .8, .4, .08, 'alluminio', x, 2.6, zF + .1); const c = ['rosso', 'blu', 'giallo', 'verde', 'arancio'][(r() * 5) | 0]; blocco(g, wn - .6, .6, .12, c, x, 3.25, zF + .06); scritta(g, ins[(i * 5 + N) % ins.length], wn - 1, .45, x, 3.55, zF + .13, 0, '#ffffff'); } }   // insegne
      blocco(g, Lx + 1, .15, 1.6, 'cemento', Lx / 2, 3.9, zF + .8); }                                    // pensilina
    blocco(g, Lx, .9, .2, 'intonacoGrigio', Lx / 2, H, zF - .1); blocco(g, Lx, .9, .2, 'intonacoGrigio', Lx / 2, H, -zF + .1);   // parapetti del tetto
    for (const s of [-1, 1]) blocco(g, .2, .9, Pz, 'intonacoGrigio', s > 0 ? Lx - .1 : .1, H, 0);
    blocco(g, 3.4, 2.8, 3, 'intonacoGrigio', Lx * .35, H, -zF * .2);                                 // locale macchine
    for (let k = 0; k < 4; k++) blocco(g, 1.3, 1.1, 1, 'cementoScuro', Lx * .6 + (k % 2) * 1.6, H, -zF * .3 + (k >> 1) * 1.3);   // cassoni
    antenne(g, Math.round(Lx * .6), 1, Lx - 1, -zF + 1, zF - 1, H, N * 7 + Lx);
    if (o.parcheggio) { const Dp = 16;                                                              // il parcheggio davanti
      blocco(g, Lx + 6, .06, Dp, 'asfalto', Lx / 2, 0, zF + 1.6 + Dp / 2); blocco(g, Lx + 6, .15, .3, 'cemento', Lx / 2, 0, zF + 1.6 + Dp - .15);
      blocco(g, Lx + 2, .15, 1.6, 'cemento', Lx / 2, 0, zF + .8);
      if (!LOD) for (let x = -2; x <= Lx + 2.01; x += 2.5) { blocco(g, .1, .02, 5, 'bianco', x, .06, zF + 1.6 + 3); blocco(g, .1, .02, 5, 'bianco', x, .06, zF + 1.6 + Dp - 3.2); }
      const gl = lampione(g, 'boom', Lx + 2, zF + 1.6 + Dp / 2, 8); gl.rotation.y = -HP; }
    g.userData.misure = [o.parcheggio ? Lx + 6 : Lx + 1, H + 7, Pz + (o.parcheggio ? 18 : 2)]; return g;
  };


  // ================= 7. LE PIETRE MINUTE E IL GARANTE: gradoni, archi, edicole, acqua, Muro, riflettori =================
  // [suolo] I GRADINI DEL PIEDE delle scale dei gradoni: il piede della scala sta alla quota del punto più alto del terreno davanti (yb,
  // world_cittanuova.js scalaGradone); dove il terreno scende di traverso, dal lato basso restava scoperto lo zoccolo scuro e il primo gradino
  // era alto fino a 70 cm. Qui la scala prosegue verso il basso davanti al piede con alzate di ≤ 17 cm fino al punto più basso (o.fondo + 15 cm):
  // dal lato alto i gradini in più stanno sotto il terreno, dal lato basso sono gradini veri. game.js ci cammina sopra con la stessa regola.
  // null: niente gradini in più (il terreno davanti è in piano). ?vecchiosuolo3: com'era
  function gradiniPiede(o) { if (VSU3_P || !o || o.yb === undefined || o.fondo === undefined) return null; const D = o.yb - (o.fondo + .15); if (D < .12) return null;
    const ne = Math.ceil(D / .17); return { ne, a: D / ne, pd: .3 }; }
  DOC.gradone = { L: 12, h: 2.4, P: 4, rampa: true, scala: false, ringhiera: true, nota: 'gradone con il muro di sostegno lungo X: muro di tufo a scarpa col fronte a +Z (il piano basso), terrapieno dietro (−Z) fino a quota h, copertina, ringhiera, barbacani con le colature, capperi; la cordonata (rampa coi cordoni) o la scala addossata al fronte che sale lungo +X' };
  T.gradone = o => {
    o = def(o, DOC.gradone); const g = new THREE.Group(), L = o.L, h = o.h, P = o.P, k = .12;
    sezione(g, [[h * k, 0], [0, h], [-P, h], [-P, 0]], L, 'tufo', 0, 0, 0);                         // muro e terrapieno
    blocco(g, L, .05, P - .5, SGUARDO ? 'pietra' : 'terra', L / 2, h, -P / 2 - .25);   // [scorcio] il camminamento in cima: pietra calda spenta come il lastricato (la terra battuta, tirata dal look, diventava una fascia gialla accesa)
    blocco(g, L, .16, .6, 'pietraChiara', L / 2, h, -.2, LOD ? 0 : .03);                            // copertina
    const SX = o.scala && o.scalaX ? o.scalaX : null;   // [scorcio] il posto della scala deciso sul terreno (world_cittanuova.js scalaGradone): primo gradino, ultimo, fine del pianerottolo
    if (o.ringhiera) { if (o.scala) { const n = Math.ceil(h / .17), xt = SX ? SX[1] : Math.max(0, L - n * Math.min(.32, (L - 1.6) / n) - 1.4) + n * Math.min(.32, (L - 1.6) / n), xl = SX ? SX[2] : Math.min(L, xt + 1.4);   // [pedonale] la ringhiera si apre dove arriva la scala (il pianerottolo), come il varco di game.js
        if (xt > .3) ringhiera(g, xt, 1, 'ferro', 0, h + .16, -.2, 0, 1.2); if (L - xl > .3) ringhiera(g, L - xl, 1, 'ferro', xl, h + .16, -.2, 0, 1.2); }
      else ringhiera(g, L, 1, 'ferro', 0, h + .16, -.2, 0, 1.2); }
    const libS = x => !SX || x < SX[0] - .7 || x > SX[2] + .3;   // [scorcio] niente barbacani, colature né capperi dietro la scala: passavano dentro i gradini
    if (!LOD) for (let x = 1.5; x < L - .5; x += 3) { if (!libS(x)) continue; blocco(g, .12, .12, .3, 'buio', x, h * .3, h * k * .7 - .1); blocco(g, .25, h * .3 - .1, .03, 'tufoScuro', x, .05, h * k * .85 + .01).rotation.x = -Math.atan(k); }   // barbacani e colature
    capperi(g, Math.max(1, Math.round(L / 5)), L, .3, h - .4, h * k, k, L * 17 + h, 0, libS);
    if (o.scala || o.rampa) { const W = 1.8, z0 = h * k * .5 + W / 2, cord = !o.scala;                  // la cordonata o la scala addossata
      const SC = !cord && SX, yb = SC ? o.yb : 0, hs = SC ? o.hs : h, fondo = SC ? Math.min(0, o.fondo) : 0;   // [scorcio] la scala sul terreno: il piede a yb sopra la quota del muro, l'alzata hs, il basamento fino a fondo
      const a = cord ? .14 : .17, n = SC ? o.n : Math.ceil(h / a), pd = SC ? o.pd : Math.min(cord ? .9 : .32, (L - 1.6) / n), aa = hs / n, pts = [[0, 0]]; let x = SC ? SX[0] : Math.max(0, L - n * pd - 1.4), xi = x; pts[0] = [x, fondo];
      for (let i = 0; i < n; i++) { if (cord) { pts.push([x, aa * i + aa * .4]); x += pd; pts.push([x, aa * (i + 1)]); } else { pts.push([x, yb + aa * (i + 1)]); x += pd; pts.push([x, yb + aa * (i + 1)]); } }
      const xe = SC ? SX[2] : Math.min(L, x + 1.4); pts.push([xe, h], [xe, fondo]); profilo(g, pts, W, cord ? 'pietra' : SGUARDO ? 'travertino' : 'pietraChiara', 0, 0, z0);
      if (SGUARDO && !cord && !LOD) {   // [scorcio] la scala si stacca dal muro: gradini di pietra chiara (non lo stesso tono del tufo), l'ombra sotto ogni pedata, la spalletta scura contro il muro, lo zoccolo al piede
        for (let i = 0; i < n; i++) blocco(g, .03, aa * .55, W - .02, 'pietraScura', xi + i * pd - .016, yb + aa * i, z0);
        const run = x - xi, len = Math.hypot(run, hs), sp = add(g, new THREE.BoxGeometry(len + .3, .24, .16), 'pietraScura', xi + run / 2, yb + hs / 2 + .1, z0 - W / 2 + .08); sp.rotation.z = Math.atan2(hs, run);
        blocco(g, xe - xi + .3, yb + .06 - fondo + .04, W + .16, 'pietraScura', (xi + xe) / 2, fondo - .04, z0 + .02); }   // lo zoccolo al piede (e il basamento sotto, dove il terreno scende)
      { const E = gradiniPiede(o); if (SC && E) for (let k = 1; k <= E.ne; k++) blocco(g, E.pd, yb - (k - 1) * E.a - fondo, W, SGUARDO ? 'travertino' : 'pietraChiara', xi - (k - .5) * E.pd, fondo, z0); }   // [suolo] i gradini del piede, dove il terreno scende di traverso
      if (cord && !LOD) for (let i = 0; i < n; i++) blocco(g, .14, .14, W, 'pietraChiara', xi + i * pd + .07, Math.max(0, aa * i + aa * .4 - .1), z0);   // i cordoni
      if (!LOD) asta(g, [xi + .3, yb + 1, z0 + W / 2 - .05], [x, h + 1, z0 + W / 2 - .05], .03, 'ferro');
      if (!LOD) { cil(g, .03, .03, 1, 6, 'ferro', xi + .3, yb, z0 + W / 2 - .05); cil(g, .03, .03, 1, 6, 'ferro', x, h, z0 + W / 2 - .05); }
      // [squadra/mappa] il corrimano prosegue sul pianerottolo fino alla testata e gira sulla testata fino al muro: le barriere di world_cittanuova.js
      // opere() (corrimano fino a xl, testata da 0 al fronte) c'erano anche lì, senza niente sopra (un muro invisibile sul ciglio del pianerottolo)
      if (!LOD && xe - x > .2) { const zf = z0 + W / 2 - .05; asta(g, [x, h + 1, zf], [xe, h + 1, zf], .03, 'ferro'); asta(g, [xe, h + 1, zf], [xe, h + 1, .05], .03, 'ferro');
        cil(g, .03, .03, 1, 6, 'ferro', xe, h, zf); cil(g, .03, .03, 1, 6, 'ferro', xe, h, .05); } }
    g.userData.misure = [L, h + (o.ringhiera ? 1.16 : .16), P + h * k + (o.scala || o.rampa ? 1.8 : 0)]; return g;
  };

  DOC.arco_sottopasso = { w: 3, h: 3.4, p: 9, piani: 2, nota: 'casa del borgo traversata da un sottopasso a volta (la strada lungo Z): fornice con la ghiera di conci e la chiave sui due fronti, volta a botte, basoli consumati, lampada sotto la volta, piani sopra con le finestre e le persiane, intonaco scrostato con il tufo che affiora, terrazzo col parapetto' };
  T.arco_sottopasso = o => {
    o = def(o, DOC.arco_sottopasso); const g = new THREE.Group(), w = o.w, h = o.h, P = o.p, W = w + 4.4, hp = 3.1, Hh = h + 1 + o.piani * hp, xc = W / 2, r = caso(w * 13 + P);
    pareteArchi(g, W, Hh, P, [{ x: xc, w, h }], 'intonaco', 0, 0, 0);
    blocco(g, w + .4, .06, P + 2, 'pietra', xc, 0, 0);                                                 // basoli
    if (!LOD) for (let z = -P / 2 - .8; z < P / 2 + 1; z += .6) blocco(g, w - .2, .02, .04, 'pietraScura', xc, .06, z);
    for (const s of [1, -1]) { const gg = grp(g, xc, 0, 0, s > 0 ? 0 : PI);
      conci(gg, w / 2, .4, 9, 'tufo', 0, h - w / 2, P / 2 - .12); for (const d of [-1, 1]) blocco(gg, .5, h - w / 2, .3, 'tufo', d * (w / 2 + .25), 0, P / 2 - .1, LOD ? 0 : .02);
      for (let f = 0; f < o.piani; f++) { const y = h + 1.8 + f * hp; for (const d of [-1, 1]) finestra(gg, .9, 1.4, d * (w / 2 + .6), y, P / 2, { persiane: f % 2 ? 'verde' : 'verdeScuro', cimasa: false }); }
      if (!LOD) for (let k = 0; k < 5; k++) { const ww = .5 + r() * 1.1, hh = .3 + r() * .7, x = -W / 2 + .4 + r() * (W - .8 - ww) + ww / 2, y = .8 + r() * (Hh - 2); if (Math.abs(x) < w / 2 + .6 + ww / 2 && y < h + .6) continue; blocco(gg, ww, hh, .02, 'tufo', x, y, P / 2 + .005); } }   // l'intonaco scrostato
    blocco(g, W + .1, .9, .3, 'intonaco', xc, Hh, P / 2 - .15); blocco(g, W + .1, .9, .3, 'intonaco', xc, Hh, -P / 2 + .15); blocco(g, W + .2, .1, P + .2, 'pietraChiara', xc, Hh - .1, 0);   // terrazzo col parapetto
    if (!LOD) { blocco(g, .3, .25, .3, 'ferro', xc, h - .25, 0); blocco(g, .2, .12, .2, 'lampada', xc, h - .37, 0); }
    g.userData.misure = [W + .2, Hh + .9, P + 2]; return g;
  };

  DOC.arco_contrasto = { w: 2.6, h: 4, doppio: false, nota: 'arco di contrasto fra due case di un vicolo (il vicolo corre lungo Z, l\'arco scavalca lungo X): le due fette di muro, l\'arco ribassato con la ghiera e il rinfianco murato sopra; doppio = un secondo arco più in alto' };
  T.arco_contrasto = o => {
    o = def(o, DOC.arco_contrasto); const g = new THREE.Group(), w = o.w, h = o.h, D = .9, hT = h + w / 2 + 1.8 + (o.doppio ? 3.2 : 0), t = .7;
    for (const x of [t / 2, t + w + t / 2]) { blocco(g, t, hT, D + .6, 'intonaco', x, 0, 0); if (!LOD) blocco(g, t + .02, .5, D + .62, 'tufoScuro', x, 0, 0); }   // le fette dei muri, con l'umido
    const geo = geoCache(`AC${w}|${D}|${LOD}`, () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, w / 2 + .7); s.lineTo(w, w / 2 + .7); s.lineTo(w, 0); s.absarc(w / 2, 0, w / 2, 0, PI, false);
      const e = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false, curveSegments: LOD ? 5 : 10 }); e.translate(0, 0, -D / 2); return e; });
    const arco = y => { add(g, geo, 'tufo', t, y, 0); conci(g, w / 2, D + .08, 7, 'pietraChiara', t + w / 2, y, 0); if (!LOD) blocco(g, w, .12, D + .1, 'pietraChiara', t + w / 2, y + w / 2 + .7, 0); };   // l'arco col rinfianco e la copertina
    arco(h); if (o.doppio) arco(h + 3.2);
    g.userData.misure = [w + 2 * t, hT, D + .6]; return g;
  };

  DOC.edicola_votiva = { h: 2, lume: true, tettuccio: true, nota: 'edicola votiva (centrata nell\'origine) su pilastro d\'angolo: zoccolo, fusto intonacato, nicchia con la cornice di pietra, il quadretto della Madonna con l\'aureola, la mensolina coi fiori e il lume rosso col filo, tettuccio di coppi; h = quota del davanzale della nicchia' };
  T.edicola_votiva = o => {
    o = def(o, DOC.edicola_votiva); const g = new THREE.Group(), h = o.h, W = 1.1, D = .6, hn = 1.2, Ht = h + hn + .5;
    blocco(g, W + .2, .4, D + .2, 'pietra', 0, 0, 0, LOD ? 0 : .03); blocco(g, W, Ht - .4, D, 'intonaco', 0, .4, 0);   // pilastro
    vano(g, .9, hn + .2, 'arco', 'pietraChiara', 0, h - .1, D / 2 + .03, .06); vano(g, .7, hn, 'arco', 'buio', 0, h, D / 2 + .065, .02);   // cornice e fondo della nicchia
    blocco(g, .55, .75, .03, 'azzurro', 0, h + .15, D / 2 + .09);                                    // il quadretto
    if (!LOD) { cil(g, .12, .07, .5, 8, 'bianco', 0, h + .2, D / 2 + .13); add(g, new THREE.SphereGeometry(.07, 8, 6), 'intonaco', 0, h + .76, D / 2 + .13); toro(g, .12, .015, 12, 'ottone', 0, h + .78, D / 2 + .11, 0, 0); }   // la Madonna con l'aureola
    blocco(g, 1.0, .08, .35, 'pietraChiara', 0, h - .15, D / 2 + .17);                              // la mensolina
    if (!LOD) { const fio = ['rosso', 'giallo', 'bianco', 'rosso']; fio.forEach((c, i) => { blocco(g, .04, .25, .04, 'verde', -.38 + i * .08, h - .07, D / 2 + .22); add(g, new THREE.SphereGeometry(.06, 6, 4), c, -.38 + i * .08, h + .2, D / 2 + .22); }); blocco(g, .14, .14, .14, 'vetro', -.38 + .12, h - .07, D / 2 + .22); }   // fiori nel vasetto
    if (o.lume) { cil(g, .06, .05, .16, 8, 'faro', .3, h - .07, D / 2 + .22); if (!LOD) asta(g, [.3, h + .09, D / 2 + .22], [.45, Ht - .1, D / 2 + .02], .01, 'buio'); }   // il lume rosso e il filo
    if (o.tettuccio) { sezione(g, [[-D / 2 - .1, 0], [D / 2 + .45, 0], [D / 2 + .45, .1], [-D / 2 - .1, .45]], W + .3, 'coppi', -W / 2 - .15, Ht, 0); }
    else blocco(g, W + .15, .15, D + .15, 'pietraChiara', 0, Ht, 0);
    g.userData.misure = [W + .3, Ht + .45, D + .9]; return g;
  };

  DOC.pozzo = { r: .8, arco: true, nota: 'pozzo (centrato nell\'origine): piattaforma con lo scalino, puteale tondo di pietra con l\'orlo, archetto di ferro battuto con la carrucola, la catena e il secchio di zinco appoggiato; senza arco, il coperchio di legno' };
  T.pozzo = o => {
    o = def(o, DOC.pozzo); const g = new THREE.Group(), r = o.r, hP = .9;
    cil(g, r + .8, r + .8, .15, 16, 'pietra', 0, 0, 0);                                                // la piattaforma
    tornito(g, [[r - .15, 0], [r + .18, 0], [r + .18, hP - .12], [r + .25, hP - .1], [r + .25, hP], [r - .2, hP], [r - .2, hP - .1], [r - .15, hP - .12], [r - .15, 0]], 18, 'pietraChiara', 0, .15, 0);   // puteale con l'orlo
    add(g, new THREE.CircleGeometry(r - .15, 16), 'buio', 0, .3, 0, -HP);                              // il buio del pozzo
    if (o.arco) { for (const s of [-1, 1]) blocco(g, .05, 1.6, .05, 'ferroScuro', s * (r + .05), .15 + hP, 0);
      toro(g, r + .05, .025, 16, 'ferroScuro', 0, .15 + hP + 1.6, 0, 0, 0, PI);                          // l'archetto
      if (!LOD) { const yc = .15 + hP + 1.6 + r + .05 - .12; cilZ(g, .12, .05, 10, 'ferro', 0, yc, 0); blocco(g, .02, r + .8, .02, 'ferro', .12, yc - (r + .8), 0);
        tornito(g, [[0, 0], [.13, 0], [.17, .28], [0, .28]], 10, 'zinco', .12, yc - (r + .8) - .28, 0); } }   // carrucola, catena e secchio
    else { cil(g, r + .2, r + .2, .08, 16, 'legno', 0, .15 + hP, 0); }
    if (!LOD) tornito(g, [[0, 0], [.14, 0], [.18, .3], [0, .3]], 10, 'zinco', r + .5, .15, .3);         // un secchio a terra
    g.userData.misure = [2 * r + 1.6, .15 + hP + (o.arco ? 1.6 + r + .03 : .08), 2 * r + 1.6]; return g;
  };

  DOC.lavatoio = { L: 6, tettoia: true, nota: 'lavatoio pubblico: vasca lunga di pietra con l\'acqua, le lastre inclinate per sfregare sui due lati lunghi, la cannella di ghisa in testa col suo pilastrino, lo scolo; tettoia su pilastri di tufo con le travi e i coppi; selciato' };
  T.lavatoio = o => {
    o = def(o, DOC.lavatoio); const g = new THREE.Group(), L = o.L, W = 1.6, hv = .85, xc = L / 2 + .6;
    blocco(g, L + 3.2, .08, W + 3.4, 'pietra', xc, 0, 0);                                             // selciato
    blocco(g, L, hv, W, 'pietraChiara', xc, .08, 0, LOD ? 0 : .03); blocco(g, L - .3, .03, W - .3, 'acqua', xc, .08 + hv - .15, 0);   // vasca e acqua
    if (!LOD) for (const s of [-1, 1]) for (let x = .6; x < L; x += 1.1) { const b = blocco(g, .9, .06, .5, 'pietra', xc - L / 2 + x, .08 + hv - .05, s * (W / 2 - .05)); b.rotation.x = s * .35; }   // lastre per sfregare
    blocco(g, .4, 1.5, .4, 'pietraChiara', xc - L / 2 - .2, .08, 0); cilX(g, .04, .4, 6, 'ghisa', xc - L / 2 + .2, .08 + 1.2, 0);   // pilastrino e cannella
    if (!LOD) cil(g, .015, .015, 1.2 - hv + .15, 6, 'acqua', xc - L / 2 + .38, .08 + hv - .15, 0);     // il filo d'acqua
    if (o.tettoia) { const hT = 2.6, Wt = W + 2.6;
      for (const x of [-L / 2 - .8, L / 2 + .8]) for (const s of [-1, 1]) blocco(g, .4, hT, .4, 'tufo', xc + x, .08, s * (Wt / 2 - .3), LOD ? 0 : .03);
      for (const s of [-1, 1]) blocco(g, L + 2.4, .22, .2, 'legno', xc, .08 + hT, s * (Wt / 2 - .3));
      if (!LOD) for (let x = -L / 2 - .8; x <= L / 2 + .81; x += .9) blocco(g, .12, .12, Wt, 'legno', xc + x, .08 + hT + .22, 0);
      tettoFalde(g, L + 2.4, Wt - .4, .9, 'coppi', xc - L / 2 - 1.2, .08 + hT + (LOD ? .22 : .34), 0, .35); }
    g.userData.misure = [L + 3.2, o.tettoia ? 4.1 : 1.6, W + 3.4]; return g;
  };

  DOC.fontana = { h: 2.6, lati: 8, cannelle: 2, r: 2.2, nota: 'fontana di piazza (centrata nell\'origine): gradino, vasca poligonale di pietra con l\'orlo e l\'acqua, fusto con la tazza alta, il pomo, le cannelle di ghisa a mascherone coi fili d\'acqua nella vasca' };
  T.fontana = o => {
    o = def(o, DOC.fontana); const g = new THREE.Group(), R = o.r, n = Math.max(4, o.lati), H = o.h, hv = .6, ry = PI / n;
    add(g, new THREE.CylinderGeometry(R + .5, R + .55, .18, n), 'pietra', 0, .09, 0, 0, ry);                  // gradino
    if (SGUARDO && !LOD) {   // [sguardo] la vasca modellata: lo zoccolo, il ventre, il labbro arrotondato che sporge (più scuro sotto), lo specchio d'acqua scuro col riflesso chiaro
      const L = (pts, m, y) => add(g, new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), n, ry + PI / 2), m, 0, y, 0);
      L([[0, 0], [R + .06, 0], [R + .06, .1], [R - .02, .15], [R - .05, hv - .16], [R - .01, hv - .1]], 'pietraChiara', .18);
      L([[R - .01, hv - .1], [R + .1, hv - .05], [R + .13, hv + .02], [R + .1, hv + .08], [R - .06, hv + .1], [R - .14, hv + .04], [R - .16, hv - .08]], 'pietraChiara', .18);
      L([[R - .03, hv - .14], [R + .02, hv - .09], [R + .01, hv - .06], [R - .05, hv - .11]], 'pietra', .18);   // l'ombra sotto il labbro
      add(g, new THREE.CylinderGeometry(R - .15, R - .15, .02, n), 'acquaFonda', 0, .18 + hv - .02, 0, 0, ry);
      [[.44, .025], [.6, .018]].forEach(([k, w]) => { const rg = new THREE.RingGeometry(R * (k - w), R * (k + w), 40); rg.rotateX(-PI / 2); add(g, rg, 'acquaLuce', 0, .18 + hv, 0).castShadow = false; });   // le increspature chiare attorno al getto: due fili sottili, non una fascia ([coerenza] STILE.md, regola 5)
      for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; cil(g, .018, .018, H - .4, 5, 'acqua', Math.cos(a) * .74, .18 + hv - .02, Math.sin(a) * .74); }   // i fili d'acqua dalla tazza
    } else {
    add(g, new THREE.CylinderGeometry(R, R, hv, n), 'pietraChiara', 0, .18 + hv / 2, 0, 0, ry);              // vasca
    add(g, new THREE.CylinderGeometry(R + .08, R + .08, .1, n), 'pietraChiara', 0, .18 + hv + .05, 0, 0, ry);   // orlo
    add(g, new THREE.CylinderGeometry(R - .15, R - .15, .02, n), 'acqua', 0, .18 + hv + .02, 0, 0, ry); }
    tornito(g, [[0, 0], [.42, 0], [.42, .2], [.28, .35], [.22, H - .8], [.3, H - .6], [.25, H - .5], [0, H - .5]], 12, 'pietraChiara', 0, .18 + hv, 0);   // fusto
    tornito(g, [[0, 0], [.2, 0], [.75, .25], [.8, .35], [0, .35]], 14, 'pietraChiara', 0, .18 + hv + H - .6, 0);   // tazza
    tornito(g, [[0, 0], [.14, 0], [.18, .15], [.08, .3], [.1, .38], [0, .45]], 10, 'pietraChiara', 0, .18 + hv + H - .25, 0);   // pomo
    for (let k = 0; k < o.cannelle; k++) { const gk = grp(g, 0, 0, 0, k * 2 * PI / o.cannelle), yc = .18 + hv + 1;
      if (!LOD) add(gk, new THREE.SphereGeometry(.13, 8, 6), 'pietraChiara', 0, yc, .27);               // mascherone
      cilZ(gk, .035, .35, 6, 'ghisa', 0, yc, .42);
      if (!LOD) cil(gk, .02, .02, 1 - .02, 6, 'acqua', 0, .18 + hv + .02, .58); }                         // filo d'acqua
    g.userData.misure = [2 * R + 1.1, .18 + hv + H - .25 + .45, 2 * R + 1.1]; return g;
  };

  DOC.muro_garante = { L: 24, h: 3.6, posto_blocco: true, riflettore: true, camminamento: false, settore: 'SETTORE 4', nota: '[cucitura] camminamento: la passerella di ronda sul retro (−Z) con la ringhiera e la scaletta; il Muro del Garante: lastre prefabbricate di cemento a L coi giunti, la fascia dipinta e la scritta del settore a stencil, filo spinato a spirale sui bracci; il varco del posto di blocco in mezzo (strada lungo Z) con la sbarra, la garitta di lamiera, i cavalli di Frisia, i sacchi di sabbia, il cartello ALT; il palo col riflettore. Il fronte (+Z) è il lato dei controllati' };
  T.muro_garante = o => {
    o = def(o, DOC.muro_garante); const g = new THREE.Group(), L = o.L, h = o.h, pw = 1.2, wv = o.posto_blocco ? 6 : 0, xv = L / 2, r = caso(L * 3 + h);
    // [cucitura] il camminamento di ronda sul retro (−Z): la passerella di grigliato su mensole a 1,3 m sotto la cima, la ringhiera verso
    // dentro; si interrompe sul varco e scende a terra con una scaletta a un capo
    if (o.camminamento) { const yw = h - 1.3, tratti = wv ? [[0, xv - wv / 2], [xv + wv / 2, L]] : [[0, L]];
      tratti.forEach(([a, b], k) => { if (b - a < 1) return; blocco(g, b - a, .08, 1.1, 'ferroScuro', (a + b) / 2, yw, -.66);   // la passerella
        for (let x = a + .3; x < b; x += 1.8) { blocco(g, .08, .08, 1, 'ferro', x, yw - .12, -.6); if (!LOD) blocco(g, .06, .5, .06, 'ferro', x, yw - .6, -.16).rotation.x = -.7; }   // le mensole
        if (!LOD) { for (let x = a + .1; x <= b - .05; x += 1.2) blocco(g, .04, 1, .04, 'ferro', x, yw + .08, -1.18); blocco(g, b - a, .04, .04, 'ferro', (a + b) / 2, yw + 1.04, -1.18); blocco(g, b - a, .03, .03, 'ferro', (a + b) / 2, yw + .55, -1.18); }   // la ringhiera
        const xs = k ? b - .5 : a + .5; for (let y = .3; y < yw; y += .3) blocco(g, .45, .03, .05, 'ferro', xs, y, -1.18); blocco(g, .03, yw, .03, 'ferro', xs - .22, 0, -1.2); blocco(g, .03, yw, .03, 'ferro', xs + .22, 0, -1.2); }); }   // la scaletta
    blocco(g, L, .05, 2.2, 'cemento', L / 2, 0, -.6);                                                 // la platea
    const lastre = []; for (let x = 0; x + pw <= L + .01; x += pw) if (!wv || x + pw <= xv - wv / 2 + .01 || x >= xv + wv / 2 - .01) lastre.push(x);
    lastre.forEach(x => { blocco(g, pw - .03, h, .2, 'cemento', x + pw / 2, .05, 0); if (!LOD) { blocco(g, pw - .03, .2, 1.2, 'cemento', x + pw / 2, .05, -.7); blocco(g, pw - .03, .5, .02, (Math.floor(x / pw) % 2) ? 'giallo' : 'buio', x + pw / 2, .9, .11); } });   // lastre a L e la fascia
    if (!LOD) { lastre.forEach((x, i) => { if (i % 2 === 0) { blocco(g, .04, .45, .5, 'ferro', x + pw / 2, h + .05, 0).rotation.x = .5; toro(g, .25, .015, 10, 'ferroScuro', x + pw / 2, h + .45, .15, 0, HP); } });   // bracci e filo spinato
      blocco(g, L, .02, .02, 'ferroScuro', L / 2, h + .45, .2); blocco(g, L, .02, .02, 'ferroScuro', L / 2, h + .3, .1);
      const xs = lastre[Math.min(2, lastre.length - 1)] + .1; scritta(g, o.settore, 2.6, .5, xs + 1.2, 2.2, .11, 0, '#e8e4da');
      for (let k = 0; k < 4; k++) blocco(g, .3, 1 + r() * 1.5, .02, 'cementoScuro', r() * L, h - 2.4 + r(), .11); }
    if (wv) { const zb = 2.2; blocco(g, wv + 7, .05, 6, 'cemento', xv, 0, 2.8);   // la piazzola del posto di blocco
      blocco(g, wv, .06, 9, 'asfalto', xv, 0, 0); blocco(g, wv, .02, .2, 'bianco', xv, .06, zb + .4);   // la strada nel varco e la linea d'arresto
      const xp = xv - wv / 2 + .4; blocco(g, .5, 1, .5, 'cemento', xp, 0, zb); const sb = blocco(g, wv - .6, .12, .12, strisce('rosso', 'bianco', 5, false), xp + (wv - .6) / 2, 1, zb); sb.position.y = 1.06;   // la sbarra
      const gk = grp(g, xv + wv / 2 + 1.5, 0, 2.4); blocco(gk, 1.8, 2.3, 1.8, 'lamiera', 0, .1, 0); blocco(gk, 2.1, .12, 2.1, 'lamiera', 0, 2.4, 0); blocco(gk, 1.9, .1, 1.9, 'cemento', 0, 0, 0);   // la garitta
      blocco(gk, 1.4, .7, .04, 'vetro', 0, 1.3, .91); blocco(gk, .04, .7, 1.2, 'vetro', -.91, 1.3, 0); vano(gk, .7, 1.9, 'rett', 'ferroScuro', .5, .1, -.92, .04);
      if (!LOD) { blocco(gk, .06, .06, .7, 'ferro', .5, 2.52, 0); blocco(gk, .3, .22, .22, 'ferroScuro', .5, 2.52, .35); }   // il faretto sul tetto
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2 - (i % 2); j++) blocco(g, .6, .25, .35, 'tela', xv - wv / 2 - 1.2 + j * .62 + (i % 2) * .31, i * .25, 1.2, LOD ? 0 : .06);   // sacchi di sabbia
      for (const dx of [-wv / 2 - 2.6, wv / 2 + 3.8]) { const gf = grp(g, xv + dx, 0, 4.2, .4); for (let k = 0; k < 3; k++) { const b = blocco(gf, .1, 1.6, .1, 'ferro', 0, -.3, 0); b.rotation.set(k ? .7 : 0, k * PI / 3, k ? 0 : .7); b.position.y = .65; } }   // cavalli di Frisia
      const gc = grp(g, xv - wv / 2 - .4, 0, zb + 1.4); cil(gc, .04, .04, 2.2, 6, 'ferro', 0, 0, 0); blocco(gc, 1, .6, .04, 'rosso', 0, 1.6, .05); scritta(gc, 'ALT', .8, .45, 0, 1.9, .08, 0, '#ffffff');   // il cartello
      for (const s of [-1, 1]) blocco(g, .5, h + .6, .5, 'cemento', xv + s * (wv / 2 + .25), .05, 0, LOD ? 0 : .03); }
    if (o.riflettore) { const xr = Math.min(L - .6, (wv ? xv + wv / 2 + .25 : L / 2)); cil(g, .09, .07, h + 3, 8, 'ferro', xr, .05, -.4);
      for (const s of [-1, 1]) { const gr2 = grp(g, xr + s * .35, h + 3, -.2); blocco(gr2, .45, .35, .3, 'ferroScuro', 0, 0, 0).rotation.x = .5; blocco(gr2, .38, .28, .02, 'lampada', 0, .08, .17).rotation.x = .5; }
      blocco(g, .9, .06, .06, 'ferro', xr, h + 2.95, -.3); }
    g.userData.misure = [L + (wv ? 2.6 : 0), h + (o.riflettore ? 3.5 : .7), wv ? 9 : 2.2]; return g;
  };

  // [cucitura] la torre di guardia del Recinto del Garante: plinto, fusto tondo di cemento coi giunti dei getti, la scala alla marinara, la
  // cabina ottagonale con la fascia di vetri, il ballatoio con la ringhiera, il riflettore sul ballatoio e l'antenna con la luce rossa
  DOC.torre_guardia = { h: 11, riflettore: true, nota: 'torre di guardia del Garante: plinto, fusto cilindrico di cemento, cabina ottagonale vetrata a h − 3, ballatoio con ringhiera, riflettore puntato verso +Z, antenna con la luce rossa; centrata sull\'origine' };
  T.torre_guardia = o => {
    o = def(o, DOC.torre_guardia); const g = new THREE.Group(), H = o.h, hC = H - 3.2;
    blocco(g, 2.6, .45, 2.6, 'cemento', 0, 0, 0, LOD ? 0 : .05);                                      // il plinto
    cil(g, .95, .85, hC - .45, 12, 'cemento', 0, .45, 0);                                              // il fusto
    if (!LOD) { for (let y = 2.3; y < hC - .3; y += 1.9) cil(g, .97, .97, .06, 12, 'cementoScuro', 0, y, 0);   // i giunti dei getti
      for (let y = .9; y < hC; y += .32) blocco(g, .42, .03, .05, 'ferro', 0, y, 1.0); blocco(g, .03, hC - .6, .03, 'ferro', -.21, .6, 1.02); blocco(g, .03, hC - .6, .03, 'ferro', .21, .6, 1.02); }   // la scala alla marinara
    cil(g, 1.9, 1.75, .3, 8, 'cementoScuro', 0, hC, 0);                                                // il ballatoio
    cil(g, 1.5, 1.5, 2.2, 8, 'cemento', 0, hC + .3, 0);                                                // la cabina
    cil(g, 1.52, 1.52, .9, 8, 'vetro', 0, hC + 1.1, 0);                                                // la fascia dei vetri
    cil(g, 1.75, 1.6, .25, 8, 'cementoScuro', 0, hC + 2.5, 0);                                         // il tetto
    if (!LOD) for (let k = 0; k < 16; k++) { const a = k / 16 * PI * 2; blocco(g, .04, .9, .04, 'ferroScuro', Math.cos(a) * 1.82, hC + .3, Math.sin(a) * 1.82); }   // la ringhiera
    if (!LOD) toro(g, 1.82, .025, 16, 'ferroScuro', 0, hC + 1.2, 0, HP);
    if (o.riflettore) { const gr = grp(g, 0, hC + .3, 1.55); blocco(gr, .12, .5, .12, 'ferroScuro', 0, 0, 0); const b = blocco(gr, .5, .38, .42, 'ferroScuro', 0, .5, .05); b.rotation.x = .45; const v = blocco(gr, .42, .3, .02, 'lampada', 0, .54, .27); v.rotation.x = .45; }
    cil(g, .03, .03, 2.6, 5, 'ferro', -.7, hC + 2.75, .3);                                             // l'antenna
    if (!LOD) { const l = add(g, new THREE.SphereGeometry(.11, 6, 4), 'faro', -.7, hC + 5.4, .3); void l; }
    g.userData.misure = [3.8, H + 2.5, 3.8]; return g;
  };

  DOC.palo_riflettori = { h: 12, n: 4, nota: 'palo dei riflettori del Garante: plinto di cemento, cassetta elettrica, fusto tronco-conico zincato con i pioli e il cavo, corona in cima e n riflettori in file da tre puntati in basso verso +Z' };
  T.palo_riflettori = o => {
    o = def(o, DOC.palo_riflettori); const g = new THREE.Group(), h = o.h, n = Math.max(1, o.n), rb = .14 + h * .006;
    blocco(g, 1, .5, 1, 'cemento', 0, 0, 0, LOD ? 0 : .04); cil(g, rb, .08, h - .5, 10, 'alluminio', 0, .5, 0);   // plinto e fusto
    if (!LOD) { blocco(g, .4, .55, .22, 'lamiera', 0, .9, -rb - .1); for (let y = 2.5; y < h - .5; y += .4) blocco(g, .3, .03, .1, 'ferro', 0, y, -(rb - (rb - .08) * (y - .5) / (h - .5)) - .03); cil(g, .02, .02, h - 1.5, 6, 'buio', rb - .02, 1, 0); }   // cassetta, pioli, cavo
    const nr = Math.ceil(n / 3), wq = Math.min(3, n) * .6 + .2;
    blocco(g, wq, .08, .4, 'ferroScuro', 0, h, .1); for (let k = 1; k < nr; k++) blocco(g, wq, .08, .08, 'ferroScuro', 0, h + k * .55, .1); if (nr > 1) for (const s of [-1, 1]) blocco(g, .06, nr * .55 - .5, .06, 'ferroScuro', s * (wq / 2 - .03), h, .1);   // la corona
    for (let i = 0; i < n; i++) { const row = Math.floor(i / 3), col = i % 3, nc = Math.min(3, n - row * 3), gr2 = grp(g, (col - (nc - 1) / 2) * .6, h + .08 + row * .55, .25);
      const b = blocco(gr2, .48, .4, .3, 'ferroScuro', 0, 0, 0); b.rotation.x = .45; const v = blocco(gr2, .4, .32, .02, 'lampada', 0, .04, .16); v.rotation.x = .45; }
    g.userData.misure = [Math.max(1, wq), h + nr * .55 + .2, 1]; return g;
  };

  // ================= [campagna] LE OPERE DELLA CAMPAGNA: l'opificio, il castelletto del pozzo, la tramoggia sul binario =================
  // Le stazioni di estrazione e le fabbriche fuori città con la stessa mano della città (mattone e tufo, ferro, tegole, coppi), non più scatole
  // colorate: un corpo solo per edificio, posato in piano sul suo piazzale. Convenzioni come sopra: lungo +X da x = 0, il fronte guarda +Z.
  DOC.opificio = { L: 24, P: 10, h: 7.5, ciminiera: 24, insegna: '', banchina: true, lucernario: true, nota: 'capannone industriale di mattoni (fine Ottocento): zoccolo di pietra, lesene di tufo a campate, finestroni ad arco col telaio di ferro, due portoni sul fronte, tetto a due falde di tegole col lucernario sul colmo, timpani di mattoni con l\'occhio, cornicione; la banchina di carico sul fronte con la pensilina di lamiera; la ciminiera tonda di mattoni a fasce di ferro sul retro (ciminiera = altezza, 0 = niente); insegna sul fronte' };
  T.opificio = o => {
    o = def(o, DOC.opificio); const g = new THREE.Group(), L = o.L, P = o.P, H = o.h, zF = P / 2, hc = P * .3, rr = caso(Math.round(L * 13 + P * 7 + H));
    blocco(g, L + .3, .7, P + .3, 'pietra', L / 2, 0, 0, .03);                                          // zoccolo
    blocco(g, L, H - .7, P, 'mattone', L / 2, .7, 0);                                                   // il corpo
    const nB = Math.max(3, Math.round(L / 4)), bay = L / nB, por = new Set(nB >= 5 ? [1, nB - 2] : [Math.floor(nB / 2)]);
    for (let i = 0; i <= nB; i++) for (const s of [-1, 1]) blocco(g, .6, H - .7, .24, 'tufo', Math.min(L - .3, Math.max(.3, i * bay)), .7, s * (zF + .1), .02);   // lesene
    const wW = Math.min(2.2, bay - 1.5), hW = H - 2.6;
    for (let i = 0; i < nB; i++) { const x = (i + .5) * bay;
      for (const s of [-1, 1]) { const z = s * (zF + .03);
        if (s > 0 && por.has(i)) { const wp = Math.min(3.6, bay - 1);                                   // il portone ad arco, di legno con le fasce
          vano(g, wp + .5, 4.6, 'arco', 'tufo', x, .7, z, .06); vano(g, wp, 4.3, 'arco', 'legno', x, .7, z + s * .02, .05);
          if (!LOD) { blocco(g, .05, 4.0, .04, 'buio', x, .7, z + s * .05); for (const y of [1.6, 3.2]) blocco(g, wp - .1, .1, .04, 'ferroScuro', x, .7 + y, z + s * .05); }
          continue; }
        vano(g, wW + .4, hW + .3, 'arco', 'tufo', x, 1.25, z, .05);                                      // la ghiera
        vano(g, wW, hW, 'arco', rr() < .25 ? 'finestraAccesa' : 'buio', x, 1.4, z + s * .02, .04);
        if (!LOD) { for (const dx of [-wW / 6, wW / 6]) blocco(g, .06, hW - wW / 2, .03, 'ferroScuro', x + dx, 1.4, z + s * .04);   // il telaio di ferro
          for (let y = 1.4 + .9; y < 1.4 + hW - wW / 2; y += .9) blocco(g, wW, .05, .03, 'ferroScuro', x, y, z + s * .04);
          blocco(g, wW + .5, .12, .3, 'pietraChiara', x, 1.28, z + s * .12); } } }
    cornice(g, L, P, .22, .5, 'tufo', 0, H - .5, 0);                                                     // il cornicione
    tettoFalde(g, L, P, hc, 'tegole', 0, H, 0, .55);
    for (const x of [0, L]) { sezione(g, [[-zF, 0], [zF, 0], [0, hc]], .3, 'mattone', x - .15, H, 0);   // i timpani con l'occhio
      if (!LOD) { toro(g, .55, .09, 16, 'tufo', x + (x ? .17 : -.17), H + hc * .45, 0, 0, HP); add(g, geoCache('OPo', () => new THREE.CircleGeometry(.5, 14)), 'buio', x + (x ? .18 : -.18), H + hc * .45, 0, 0, x ? HP : -HP); } }
    if (o.lucernario && L > 10) { const lL = L * .66, x0 = (L - lL) / 2, yL = H + hc - .45;               // il lucernario sul colmo
      blocco(g, lL, 1.05, 1.9, 'legno', L / 2, yL, 0); if (!LOD) for (const s of [-1, 1]) blocco(g, lL - .4, .6, .04, 'buio', L / 2, yL + .25, s * .96);
      tettoFalde(g, lL, 1.9, .55, 'tegole', x0, yL + 1.05, 0, .3); }
    if (o.insegna) { const wI = Math.min(L - 4, o.insegna.length * .55 + 1.2); blocco(g, wI, .95, .12, 'intonaco', L / 2, H - 1.45, zF + .2); scritta(g, o.insegna, wI - .4, .7, L / 2, H - .97, zF + .27, 0, '#5a2a1c'); }
    if (o.banchina) { const bL = L - 1.2;                                                                 // la banchina di carico e la pensilina
      blocco(g, bL, 1.1, 2.4, 'cemento', L / 2, 0, zF + 1.2, .03); blocco(g, bL, .12, .25, 'pietraChiara', L / 2, 1.0, zF + 2.32);
      sezione(g, [[zF, H - 1.6], [zF + 2.8, H - 2.15], [zF + 2.8, H - 2.03], [zF, H - 1.45]], bL, 'lamiera', .6, 0, 0);
      if (!LOD) for (let x = 1.2; x < L - .8; x += 3.2) asta(g, [x, H - 3.1, zF + .12], [x, H - 2.1, zF + 2.6], .05, 'ferroScuro');
      if (!LOD) for (const x of [1.4, L - 1.4]) blocco(g, 1.2, .55, .5, 'buio', x, 0, zF + 2.65); }   // i gradini di testa
    if (o.ciminiera > 0) { const Hc = o.ciminiera, xC = L - 2, zC = -zF - 2.1;                              // la ciminiera
      blocco(g, 2.8, 3.4, 2.8, 'mattone', xC, 0, zC, .03); cornice(g, 2.8, 2.8, .14, .35, 'tufo', xC - 1.4, 3.4, zC);
      blocco(g, 1.4, 1.2, 1.2, 'mattone', xC, 0, zC + 1.85);                                              // il condotto verso la caldaia
      cil(g, 1.05, .66, Hc - 3.75, 14, 'mattone', xC, 3.75, zC);
      if (!LOD) for (let y = 6.5; y < Hc - 1.5; y += 3.4) toro(g, 1.05 - .39 * (y - 3.75) / (Hc - 3.75) + .03, .05, 14, 'ferroScuro', xC, y, zC, HP, 0);
      cil(g, .78, .92, .9, 14, 'mattone', xC, Hc - .9, zC); cil(g, .6, .6, .1, 12, 'buio', xC, Hc - .02, zC);
      if (!LOD) { asta(g, [xC + .7, Hc - 1, zC], [xC + .7, Hc + 1.4, zC], .025, 'ferro'); for (let y = 4; y < Hc - 1.5; y += .45) blocco(g, .32, .03, .03, 'ferro', xC, y, zC + 1.07 - .39 * (y - 3.75) / (Hc - 3.75) * .9); } }
    g.userData.misure = [L + 1.1, Math.max(H + hc + 1.6, o.ciminiera || 0), P + (o.banchina ? 2.9 : .4) + (o.ciminiera > 0 ? 3.5 : 0)]; return g;
  };

  DOC.castelletto = { h: 18, b: 5, funi: 12, nota: 'castelletto del pozzo (la torre di estrazione): il collare di cemento sulla bocca del pozzo, la torre a traliccio di ferro, i due puntoni verso la sala argani (+X), il ballatoio, le due ruote delle funi coi raggi, le funi che scendono verso +X per funi metri, la gabbia ferma alla bocca, la scaletta' };
  T.castelletto = o => {
    o = def(o, DOC.castelletto); const g = new THREE.Group(), H = o.h, b = o.b, c = b * .5, yT = .6 + H;
    blocco(g, b + 1.8, .6, b + 1.8, 'cemento', 0, 0, 0, .04); blocco(g, b * .5, .04, b * .5, 'buio', 0, .6, 0);   // il collare e la bocca
    traliccio(g, b, c, H, 'ruggine', 0, .6, 0, 2.4);                                                      // la torre
    for (const s of [-1, 1]) { asta(g, [c / 2 + H * .5, .6, s * b * .32], [c / 2, H * .82, s * c * .45], .16, 'ruggine', 8);   // i puntoni
      blocco(g, 1.1, .6, 1.1, 'cemento', c / 2 + H * .5, 0, s * b * .32); }
    if (!LOD) for (let k = 1; k <= 3; k++) { const t = k / 4, x = c / 2 + H * .5 * (1 - t), y = .6 + (H * .82 - .6) * t; asta(g, [x, y, -b * .32 + (b * .32 - c * .45) * t], [x, y, b * .32 - (b * .32 - c * .45) * t], .06, 'ruggine'); }
    blocco(g, c + 1.6, .16, c + 1.6, 'ferroScuro', 0, yT, 0); ringhiera(g, c + 1.6, 1, 'ferro', -(c + 1.6) / 2, yT + .16, (c + 1.6) / 2, 0); ringhiera(g, c + 1.6, 1, 'ferro', -(c + 1.6) / 2, yT + .16, -(c + 1.6) / 2, 0);
    const rw = Math.min(2, c * .75);
    for (const s of [-1, 1]) { const z = s * c * .28, y = yT + rw + .5;                                    // le ruote delle funi
      toro(g, rw, .09, LOD ? 12 : 26, 'ferroScuro', 0, y, z); if (!LOD) for (let k = 0; k < 8; k++) { const a = k * PI / 4; asta(g, [0, y, z], [Math.cos(a) * rw, y + Math.sin(a) * rw, z], .035, 'ferroScuro'); }
      for (const dx of [-rw * .7, rw * .7]) asta(g, [dx, yT + .16, z], [0, y, z], .07, 'ruggine');      // i cavalletti delle ruote
      asta(g, [rw, y, z], [rw + o.funi, 5.5, z], .025, 'buio');                                          // la fune verso l'argano
      asta(g, [-rw, y, z], [-rw, .6, z], .025, 'buio'); }                                                  // e giù nel pozzo
    cilZ(g, .12, c * .56 + .3, 8, 'ferro', 0, yT + rw + .5, 0);
    blocco(g, 1.5, 2.3, 1.5, 'ferro', -rw, .6, 0); if (!LOD) blocco(g, 1.3, 2, .04, 'buio', -rw, .75, .78);   // la gabbia alla bocca
    if (!LOD) { const zl = y => -b / 2 - .25 + (b - c) / 2 * y / H; for (let y = 1; y < H; y += .4) blocco(g, .5, .03, .03, 'ferro', 0, .6 + y, zl(y)); for (const s of [-1, 1]) asta(g, [s * .25, .6, zl(0)], [s * .25, yT + .1, zl(H)], .025, 'ferro'); }   // la scaletta coi montanti
    g.userData.misure = [b + 1.8 + H * .5 + o.funi, yT + rw * 2 + 1, b + 1.8]; return g;
  };

  DOC.tramoggia = { L: 8, W: 6.4, h: 10, nastro: 7, salita: 2.5, nota: 'la tramoggia di carico sopra il binario (lungo X, l\'asse in z = 0): quattro pilastri di cemento fuori dalla sagoma, la vasca di cemento a cassaforma, il fondo a piramide di lamiera con la bocca e la saracinesca (luce libera 5 m sul ferro), il tetto di lamiera, la scaletta e il parapetto; il nastro in galleria che sale verso +Z (nastro m, salita m) dal castelletto' };
  T.tramoggia = o => {
    o = def(o, DOC.tramoggia); const g = new THREE.Group(), L = o.L, W = o.W, H = o.h, yV = H - 3.6, zP = W / 2 - .35;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { blocco(g, .7, yV, .7, 'cemento', sx * (L / 2 - .4), 0, sz * zP, .03); blocco(g, 1.1, .5, 1.1, 'cemento', sx * (L / 2 - .4), 0, sz * zP); }
    for (const sx of [-1, 1]) blocco(g, .5, .6, W - .2, 'cemento', sx * (L / 2 - .4), yV - 1.2, 0);       // i traversi
    blocco(g, L, 3, W, 'cemento', 0, yV, 0, .04);                                                         // la vasca
    const fr = add(g, geoCache(`TRf${L}|${W}`, () => { const q = new THREE.CylinderGeometry(.75, 1, 1.6, 4, 1, false, PI / 4); q.scale(L * .66, 1, W * .66); return q; }), 'lamiera', 0, yV - .8, 0);   // il fondo a piramide
    blocco(g, 1, .9, 1, 'ferroScuro', 0, yV - 2.4, 0); if (!LOD) blocco(g, 1.2, .1, 1.2, 'ruggine', 0, yV - 2.45, 0);   // la bocca
    sezione(g, [[-W / 2 - .4, 0], [W / 2 + .4, 0], [W / 2 + .4, .1], [0, 1.2], [-W / 2 - .4, .1]], L + .8, 'lamiera', -L / 2 - .4, yV + 3, 0);   // il tetto
    if (!LOD) { for (let y = .5; y < yV + 2.8; y += .42) blocco(g, .03, .03, .5, 'ferro', L / 2 + .3, y, -zP); for (const s of [-1, 1]) blocco(g, .04, yV + 3, .04, 'ferro', L / 2 + .3, 0, -zP + s * .25);
      ringhiera(g, L, 1, 'ferro', -L / 2, yV + 3, -W / 2 - .02, 0); }
    if (o.nastro > 0) { const len = Math.hypot(o.nastro, o.salita), a = Math.atan2(o.salita, o.nastro), yS = yV + 2.2;   // la galleria del nastro
      const gq = grp(g, 0, yS, W / 2 - .3, 0); gq.rotation.x = -a; blocco(gq, 1.8, 1.7, len, 'lamiera', 0, 0, len / 2, .02); if (!LOD) for (let z = 1.5; z < len; z += 2.4) blocco(gq, .06, 1.0, .5, 'buio', .92, .4, z);
      for (const zz of [o.nastro * .45, o.nastro * .9]) { const yy = yS + o.salita * zz / o.nastro; blocco(g, .4, yy, .4, 'ferro', -.6, 0, W / 2 - .3 + zz); blocco(g, .4, yy, .4, 'ferro', .6, 0, W / 2 - .3 + zz); } }
    g.userData.misure = [L + .8, H + .6, W + .8 + (o.nastro || 0)]; return g;
  };

  const TIPI = Object.keys(T);
  function make(tipo, opzioni) {
    if (!T[tipo]) return null; LOD = !!(opzioni && opzioni.lod === 'basso');
    const g = T[tipo](opzioni || {}); LOD = false; g.name = 'pezzo_' + tipo; g.userData.tipo = tipo; g.userData.opzioni = def(opzioni, DOC[tipo]);
    vestiUV(g);   // [pezzi2]
    return g;
  }
  // [pezzi2] vesti: i materiali portano già il loro disegno (render.js non lo rifà); NOTTE: i nomi dei materiali che si accendono di notte
  return { make, TIPI, DOC, COL, mat, vesti: true, vestiUV, NOTTE: Object.keys(NOTTE).concat(['lampada']), _aiuti: { blocco, cil, tornito, prisma, sezione, pareteArchi, scala, ringhiera, merli, conci, cornice, orologio, scritta, lampione, maioliche, tettoFalde } };
})();
if (typeof module !== 'undefined') module.exports = PezziCitta;
