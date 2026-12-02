# Dogfights

[English](README.md) · **Čeština**

2D letecké souboje v prohlížeči (Canvas, procedurální grafika bez obrázků) ve třech érách:
1. světová válka (dvouplošníky), 2. světová válka (stíhačky s bombami) a moderní doba
(F-16, F-35, MiG-29, Su-27 – kanón, naváděné rakety, světlice, přídavné spalování).

## Spuštění
    npm install
    node server.js        # http://localhost:8080  (jiný port: PORT=8091 node server.js)

Server posílá statické soubory a zprostředkovává online hru pro dva hráče (místnosti s kódem).
Režim proti botům a lokální hra dvou hráčů fungují i bez serveru (otevřením index.html), online vyžaduje server.

## Ovládání
Výchozí je **rotační ovládání**: šipka nahoru letoun vždy otáčí proti směru hodinek, dolů po směru –
bez ohledu na to, kterým směrem letí. Letoun se sám převrací kolem osy, ovládání se ale nikdy neobrátí.
V menu *Ovládání* lze přepnout na klasické **pilotní** (W zvedá nos z pohledu pilota, Q převrátí letoun).

| Rotační režim | Proti botům / online | Hráč 1 (lokálně) | Hráč 2 (lokálně) |
|---|---|---|---|
| Otáčení ⟲ / ⟳ | ↑ / ↓ nebo W / S | W / S | ↑ / ↓ |
| Plyn + / − | → / ← nebo D / A | D / A | → / ← |
| Střelba | Mezerník / F | F | Enter |
| Bomba | Shift / Ctrl / E | E | / |
| Esa 1–4 | 1 2 3 4 | 1 2 3 4 | Num 1–4 |
| Raketa (moderní) | R | R | ' |
| Světlice (moderní) | C | C | ; |
| Přídavné spalování (držet) | Z | Z | Num 0 / AltGr |

Esc = pauza, M = zvuk. Jazyk (angličtina / čeština) se přepíná v hlavním menu nebo v menu *Ovládání*.

**Gamepad:** levá páčka nahoru/dolů otáčí (nahoru = proti směru hodinek; v pilotním režimu náklon, LB převrátit) · RT/LT plyn · A střelba · X bomba ·
B raketa · Y světlice · RB přídavné spalování · d-pad esa (↑ přemet, → obrat, ↓ kouř, ← výkrut) · Start pauza.
Lokálně: 1. gamepad = hráč 1, 2. gamepad = hráč 2.

**Menu** se dá ovládat i bez myši: šipky / d-pad / levá páčka přesouvají výběr, Enter, mezerník nebo A potvrdí, B vrací zpět, Start zvolí zvýrazněnou hlavní volbu.

## Herní prvky
- **Mise s briefingem:** každý level má úkol a tip. Kromě letadel je třeba ničit pozorovací balóny (v moderní éře
  radarové aerostaty), vzducholoď (AWACS), zásobovací vlak a pozemní základny. Žlutá šipka **CÍL** ukazuje směr.
- **Esa (speciální manévry):** 1 přemet, 2 obrat (Immelmann – půl smyčky a let opačným směrem), 3 kouřová clona
  (nepřátelé ani děla přes ni nevidí; v moderní éře i chaff proti raketám), 4 výkrut (krátce uhýbáte střelám). Každé eso má cooldown.
- **Poškození:** poškozený letoun hůř zatáčí, kouří a táhne k zemi; těžce poškozený hoří.
- **Skóre:** body za každý zničený cíl, série sestřelů bez zásahu zvyšuje násobič až na ×5. Každých 5000 bodů letoun navíc.
  Rekord každého levelu se ukládá.
- **Rakety:** držte nepřítele v zaměřovači, dokud rámeček nezčervená (LOCK) – pak se raketa navede.
  Bez zámku letí rovně. Zásoba se pomalu doplňuje.
- **Světlice:** když na vás míří raketa (⚠ RAKETA! + pípání), vypusťte světlice a prudce zatočte.
- **Pozemní základny** chrání protiletadlová děla, v moderní éře i raketové odpalovače (SAM). Bomby se pomalu doplňují.
- **Bedny na padáku:** oprava, munice + bomby + světlice, rakety. Stačí jimi proletět.
- **Radar** nahoře ukazuje celý (zacyklený) svět: nepřátele, cíle mise, základny, děla, bedny a rakety.

## Grafika
Vše je kreslené procedurálně, bez obrázků: malované pásy hor (šum, osvětlení svahů, sníh, lesy, opar) se generují
při startu levelu (`js/paint.js`), letadla jsou stínovaná světlem shora, zimní levely mají sníh a sněžení.

Hra vznikla s inspirací klasickými flashovými leteckými souboji (zejména *Dogfight 2*); veškerá grafika, texty
a kód jsou vlastní.

## Struktura
`js/data.js` letadla, levely a mise · `i18n.js` texty (EN/CS) · `game.js` simulace · `ai.js` boti · `render.js` + `paint.js` + `planes_art.js` grafika · `hud.js` · `audio.js` · `input.js` (klávesnice + gamepad) · `net.js` + `server.js` online · `main.js` menu a smyčka.
