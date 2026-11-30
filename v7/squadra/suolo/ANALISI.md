# squadra/suolo — le giunzioni del suolo (APK 1.10)

Il committente: «problemi di continuità tra i diversi tipi di suolo … una pensilina al suo pavimento … una scala con l'astricato … il
pavimento sotto i tavolini del bar sono blocchi bianchi che sembrano appoggiati sopra l'altro pavimento, con una luce diversa». Poi, allargando:
«il pavimento e i suoi livelli, le scale, le piazze, i marciapiedi e i cordoli … le gradinate e le zone in pendenza, i cambi di dislivello:
glitch, pezzi low-poly o senza texture». Qui la geometria e le giunzioni (livelli, piani, bordi, materiali dei pezzi a terra); la pelle dei
pavimenti (disegno, crepe, sporco, erba) è di `/home/user/wt/texture`.

Come l'ho trovata: in pagina, un raggio dall'alto davanti al bar della Rua colpisce a 3 cm sopra il suolo una mesh MeshStandard #d9cdb2
senza mappa con `userData.noRoof` (le istanze di tetti.js); spegnere il disegno del suolo (`Pavimenti.forza = 0`) o i blocchi del terreno
non toglieva i quadri.

Strumenti: `strumenti/suolo_inventario.js` (Node, senza browser: i piani dei pezzi contro il terreno), `strumenti/suolo_tavola.js` (le viste
nel Game Boy), la sonda in pagina (raggi dall'alto sulle mesh vere della scena: quale mesh fa il piano visibile, che materiale, a che quota).

## 1. Come nasce il suolo (inventario)

| pezzo | dove | materiale | ombre | quota | bordo |
|---|---|---|---|---|---|
| terreno a blocchi (64 m) | render.js `buildChunkGen` 3301-3360 | MeshStandard + `prato9` + Pavimenti (la tela 8 px/m + il disegno nello shader) | riceve | vertici W.vh a 2 m, due triangoli per casella | — |
| marciapiedi (città nuova) | render.js `marciapiedi38` 10800-10838 | **MeshLambert** (lastre35 + colori nei vertici) + Pavimenti `marciapiede` (FAM.lastre forzata) | riceve | terreno + 15 cm, smusso 3 cm | il fianco del cordolo: Lambert a vertici, DoubleSide |
| riva fine, sabbia | riva.js | MeshStandard (+ i rami E) | riceve | quota a 50 cm | — |
| prato a fili | prato_fili.js | Lambert, normale in su | ombra letta alla base | — | — |
| pezzi della città (W.pezzi) | pezzi_citta.js, posa render.js 15605 | MeshStandard con le «vesti» nello shader | riceve | **q = il punto più basso dell'impronta** (world_cittanuova.js passo 8) | il loro: blocchi smussati |
| — pavimento dei portici | pezzi_citta.js `T.portico` / `porticoOttocento` | travertino / pietra (vesti) | | q … q + 15 cm, in piano | |
| — selciato del lavatoio (la tettoia col suo pavimento) | `T.lavatoio` | pietra | | q … q + 8 cm | |
| — gradino fontane, piattaforma pozzo | `T.fontana`, `T.pozzo` | pietra | | 18 / 15 cm | |
| — scalinate, scale dei gradoni | `T.scalinata`, `T.gradone` | pietraChiara / travertino, zoccolo pietraScura | | primo gradino sul terreno (7b) | muri d'ambito di tufo |
| gradini delle porte (559 porte e botteghe) | render.js 18025-18044 | marmo #cfc6b2 Standard, **naso emissivo** (#4a3e28 × .6), **lastrina nera del piede** (3 cm, sul selciato) | | dal suolo davanti alla soglia | |
| **lastrico delle corti** (20 corti, 260 lastre) | tetti.js `[tetti4]` 1347 (`corti4` 798) | MeshStandard #d9cdb2 (quasi bianco), polygonOffset −1, istanze | riceve | una lastra di 2 × 2 m × 3 cm per casella, **in piano alla quota del suo centro**, giunti di 4 cm che lasciano vedere il suolo sotto | nessuno: sul pendio un capo galleggia, l'altro affonda |
| dehors dei bar | pieno.js `costruisciDehors` 751 | Lambert a vertici (le cose) | riceve | sul suolo; la **pedana di legno** solo se il marciapiede scende > 12 cm | pedana a doghe |
| pensiline delle fermate | arredo3d.js `T.fermata` 255 (vievive_arte.js) | Standard | | sul marciapiede, senza pavimento proprio | — |
| la categoria nel passo D | render.js 14396-14410 | Standard e (con `SG_TAGLIO2`) Lambert/Phong/Basic: suolo se la faccia è in piano e bassa | | | la riga dove cambia categoria o faccia |

## 2. I peggiori, con i numeri (`node strumenti/suolo_inventario.js`, prima → dopo)

| giunzione | quanti | prima | dopo |
|---|---|---|---|
| **i «blocchi bianchi» sotto i tavolini**: il lastrico delle corti di tetti.js. Davanti al bar della Rua (Osteria da Gallo, 1316,308) la «corte del pozzo» (41 caselle) copre lo slargo dove pieno.js mette il dehors; i 6 «passaggi coperti» (la pergola sopra: la «pensilina col suo pavimento») hanno lo stesso lastrico | 20 corti: 4 del pozzo, 9 orti, 6 passaggi, 1 cortile delle reti; 260 lastre (tetti.js 1347) | lastre quasi bianche (#d9cdb2, più chiare di ogni pietra della città) a quadri di 2 m, ognuna in piano, coi giunti di 4 cm: sopra il basolato, con la loro luce | via: la corte è il suolo del posto (il basolato di pavimenti.js con la pelle nuova di squadra/texture), restano il pozzo, l'orto, le reti, la pergola; −1 disegno (l'istanza vuota è spenta) |
| pavimento dei portici sotto il terreno (la lastra che sparisce a pezzi) | 11 portici della Vittoria | 11 su 11, fino a 23 cm sotto | 0 |
| gradino fra due portici vicini | 10 giunti | 0,25-0,90 m | 0-0,49 m (solo dove fra due portici c'è un vuoto di 4-10 m) |
| selciato del lavatoio dentro il pendio | 1 (Piazza della Marina, 1396,377) | sepolto fino a 1,59 m (24 punti su 25) | 0, bordo 12 cm tutt'attorno |
| naso dei gradini delle porte che si accende | 559 porte e botteghe | emissivo .6 | lo stesso marmo, solo la luce |
| lastrina nera del piede posata sul selciato | 559 | 3 cm piatti, sul pendio galleggiano o affondano | via (il piede lo disegna l'inchiostro di D) |
| piede delle scale dei gradoni | 3 | alzata del primo gradino fino a 0,6 m sul lato in discesa (il terreno scende di traverso) | aperto |
| gradino fontane, pozzo, scalinate | 8 | bordo 4-22 cm, sepolti ≤ 5 cm | invariati (bordo da gradino vero) |

## 3. Le regole

1. **Un piano a terra non sparisce nel terreno**: il pezzo che ha un pavimento lo appoggia sul terreno vero — in piano dove il terreno è in
   piano, inclinato come la via dove la via sale (portici), oppure il terreno si mette in piano sotto di lui e si raccorda fuori (lavatoio).
   La massa sotto il piano scende sempre fino al punto più basso (niente vuoti), il fianco sul lato basso fa il gradino nella pietra del pezzo.
2. **Una luce sola**: niente pezzi a terra che si accendono da sé (emissivo) o che non prendono la luce del suolo.
3. **Niente lastrine piatte posate sul suolo** (3 cm, a filo, in piano su un suolo che pende): o un gradino vero col suo spessore, o niente.
   I tavolini dei dehors stanno sul basolato della via (la pedana di legno di pieno.js resta solo dove il suolo scende più di 12 cm).
4. **La quota del gioco segue il piano che si vede** (game.js `quotaSuolo`), così chi cammina non affonda e non galleggia.

## 4. Cosa resta aperto

- ~~Le scale dei gradoni del Mercato~~: fatto nel giro 2 (sotto).
- ~~I cordoli~~: il fianco più scuro nel giro 2 (sotto). Prima: il marciapiede è già un gradino vero (15 cm, smusso di 3 cm a 45°, il fianco del cordolo in granito chiaro);
  col look D il fianco in piedi è «muro» per il passo (il valore dei muri, più chiaro) e il cordolo si legge come una riga chiara più che come
  uno spessore. Toccarlo vuol dire o il colore del fianco (squadra/texture: è la pelle del marciapiede) o la categoria nel passo: non toccato.
- Le fontane (4) e il pozzo: il gradino di 18/15 cm posa sul punto più basso; sul lato a monte il terreno lo copre di 5 cm al più. Lasciati.
- Non verificato a occhio: le 6 pergole dei passaggi coperti una per una (una sola nella tavola); le corti orto e pozzo lontane dalle viste.

## 5. Per gli altri

- **squadra/texture**: nessun materiale del suolo comune toccato (pavimenti.js, erbacce.js no). Dove c'era il lastrico delle corti ora si
  vede il loro suolo (la tela d'epoca: basoli nel borgo, porfido nell'Ottocento) col loro disegno.
- **Il capo**: l'impronta dei tasselli cambia (render.js, tetti.js, pezzi_citta.js, world_cittanuova.js, game.js) e il mondo cotto pure
  (world_cittanuova.js, game.js, tetti.js): ricotti qui per la prova, da ricuocere nell'unione.

## 6. La verifica

- **La tavola**: `_immagini/squadra/suolo/giunzioni.jpg` — nel Game Boy (profilo del telefono, SwiftShader), con i tasselli: PRIMA la build
  di fe17e39 coi suoi tasselli, DOPO questa coi tasselli ricotti qui (66c7ce3e8a3c9a81). Il dehors della Rua da due lati (i quadri bianchi
  spariti: i tavolini sul basolato), il lavatoio della Marina (prima la vasca e i pilastri dentro il pendio, ora in piano col suo selciato),
  i portici della Vittoria (da lontano la differenza si vede poco: la misura è quella dell'inventario).
- **Disegni per fotogramma** (prima → dopo, stessa vista): bar 924 → 920, porta 394 → 414, lavatoio 295 → 284, portici 1050 → 1036: dentro il
  rumore delle ombre a fotogrammi alterni; nessun materiale nuovo (il lastrico delle corti spento toglie un disegno quando è in vista).
- **Prove** (uguali a prima, i NO c'erano già sulla base): test_cotto, test_suolo2, test_pedonale, test_pieno, test_vegetazione, test_posti,
  test_seduti, test_compenetrazioni, test_tasselli, test_tetti3, test_tetti_vissuti, test_rifcostruito, test_riva, test_scorci,
  test_strada_dipinta, test_strade3, test_terreno, test_scale_finestre, test_lontano9, test_graffiti passano; test_suolo (arresto_zebra),
  test_posa (5 NO), test_percorsi (il giro del Mercato), test_tetti4 (stessi NO, riga per riga), test_imperfezioni (42 salti),
  test_segnaletica (2), test_strade_integre (case fessura), test_costa2 (1) falliscono uguali sulla base.
- **sonda_incastri** 300 punti: ferme 98, di sbieco 82, strisciano 189, scale ferme a metà 0 — identica a prima.
- **sonda_partenza**: «tutto ok»; una volta su cinque esce un NO a 0° (0,4 m) dal punto della partenza, anche sulla base prima di ogni modifica.

## 7. Giro 2: il piede delle scale dei gradoni, il fianco dei cordoli, la grinta dei piani dei pezzi

- **Il piede delle scale dei gradoni** (3, il Mercato). Il terreno scende di traverso alla scala: il piede sta alla quota del punto più alto
  (`scalaGradone`, yb), dal lato basso restava lo zoccolo scuro scoperto. Primo tentativo: rialzare il terreno davanti (riporto e raccordo):
  coi vertici del suolo a 2 m il riporto alzava per interpolazione anche il terreno dentro il primo gradino (test_pedonale: «terreno sopra i
  gradini») e, tolto quello, non restava niente: scartato. Fatto invece **coi gradini**: la scala prosegue verso il basso davanti al piede
  con alzate ≤ 17 cm (e pedate di 30 cm) fino al punto più basso del suo basamento (`pezzi_citta.js gradiniPiede`; `game.js` ci cammina con la
  stessa regola, come piano normale: dove il terreno è più alto vince il terreno). Dal lato alto i gradini in più stanno sotto il terreno, dal
  lato basso sono gradini veri. Il primo gradino sul terreno davanti (`suolo_inventario.js`, `PRIMA=1` senza): 0,35 / 0,67 / 0,70 m → 0,01 /
  sotto terra / sotto terra (2 + 3 + 5 gradini in più).
- **Il fianco del cordolo** (`marciapiedi38`, i colori dei vertici del fianco): dal granito chiaro pieno (1 in cima, .62 al piede) a .80 in
  cima e .46 al piede, dove c'è la canaletta: il fianco si legge come uno spessore in ombra sotto il filo chiaro del ciglio, non come una
  riga chiara. Solo il fianco del cordolo (non quello verso le case); la pelle (pavimenti.js) non toccata.
- **La grinta dei piani dei pezzi** (portici, lavatoio, fontane, pozzo, camminamento e scale dei gradoni: pietra «a file» nelle vesti di
  `pezzi_citta.js`, fuori dallo shader del suolo, il caso che squadra/texture lascia aperto): sulle facce in piano fino a 3 m dal piano di posa
  lo sporco caldo nei giunti, l'erba in qualche giunto (a macchie), una pietra su nove crepata (la riga storta da giunto a giunto, svanisce
  quando la pietra è piccola sullo schermo), qualche pietra affondata più scura. Dentro la stessa veste: niente disegni né materiali in più.
- Il resto della grinta (crepe, sporco nei giunti e al piede dei muri, buche, ghiaia ai margini, erba nelle fessure e ciuffi 3D) c'è già nel
  suolo e nei marciapiedi da squadra/texture (pavimenti.js, erbacce.js): non rifatto.
- `?vecchiosuolo3` spegne anche questi tre (per la grafica; game.js cammina sui gradini del piede comunque).
- Prove: test_cotto, test_suolo2, test_pedonale passano; test_posa e test_imperfezioni come prima; sonda_incastri 98/82/189 → 96/80/187, scale
  ferme a metà 0; sonda_partenza «tutto ok». La veste compilata in Chromium (portico, lavatoio, gradone, fontana): nessun errore.
- **Non fotografato**: la tavola del giro 2 manca. Coi tasselli vecchi la città si costruisce nel browser (13 min per vista) e, dopo l'unione
  583775d (la camera dei ritocchi), lo zoom delle viste di `suolo_tavola.js` non è più quello di prima (0,5 e 1 stanno addosso al
  personaggio). Da guardare dopo la cottura: `VISTE='gradone3,1267.3,357.8,0;gradone2,1281.6,356.3,-45;cordolo,1306,345,180;portici,1379,339.5,180'`
  con lo zoom giusto, contro `Q_GIOCO=vecchiosuolo3` per il prima.
