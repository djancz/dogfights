# Dogfights

[English](README.md) · **Čeština**

2D letecké souboje v prohlížeči (Canvas, procedurální grafika bez obrázků) ve třech érách:
1. světová válka (dvouplošníky), 2. světová válka (stíhačky s bombami) a moderní doba
(F-16, F-35, Typhoon, MiG-21, MiG-29, Su-27 – kanón, naváděné rakety, světlice, přídavné spalování).

## Spuštění
    npm install
    node server.js        # http://localhost:8080  (jiný port: PORT=8091 node server.js)

Server posílá statické soubory a zprostředkovává online hru pro dva až čtyři hráče (místnosti s kódem).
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
| Bomba | E / Shift | E | / |
| Esa 1–4 | 1 2 3 4 | 1 2 3 4 | Num 1–4 / 7 8 9 0 |
| Raketa (moderní) | R | R | ' |
| Světlice (moderní) | C | C | ; |
| Přídavné spalování (držet) | Z | Z | Num 0 / AltGr |

Esc = pauza, M = zvuk, N = hudba. Hra se zastaví i při přepnutí do jiného okna nebo karty (kromě online hry). Hlasitost obojího a otřesy obrazu se nastavují v pauze a v menu *Ovládání*. Hra začíná v jazyce prohlížeče; angličtina a čeština se přepínají v hlavním menu nebo v menu *Ovládání*.

**Gamepad:** levá páčka nahoru/dolů otáčí (nahoru = proti směru hodinek; v pilotním režimu náklon, LB převrátit) · RT/LT plyn · A střelba · X bomba ·
B raketa · Y světlice · RB přídavné spalování · d-pad esa (↑ přemet, → obrat, ↓ kouř, ← výkrut) · Start pauza.
Lokálně: 1. gamepad = hráč 1, 2. gamepad = hráč 2. Gamepad, který to umí, při zásahu zavibruje (vypíná se spolu s otřesy obrazu).

**Myš:** v nabídce *Ovládání* nebo v pauze zvolte *Myš*. Letoun letí za kurzorem · levé tlačítko střelba · pravé tlačítko bomba · kolečko (nebo W/S) plyn ·
stisk kolečka (nebo R) raketa; světlice, přídavné spalování a esa zůstávají na klávesnici. U jedné klávesnice má myš hráč 1 a hráč 2 létá šipkami.

**Dotyk** (telefon, tablet): levý palec položte kamkoli vlevo a ukažte, kam má letoun letět; čím dál od středu, tím víc plynu.
Zbraně jsou vpravo i s počtem zbývajících kusů, esa dole uprostřed. Kulomety pálí samy, jakmile máte nepřítele v zaměřovači; vypnout to jde v nabídce *Ovládání* a v pauze.
Nejlíp se hraje na šířku. Tlačítko Zpět let pozastaví a volba *Přidat na plochu* v nabídce prohlížeče spustí hru na celou obrazovku.

**Menu** se dá ovládat i bez myši: šipky / d-pad / levá páčka přesouvají výběr, Enter, mezerník nebo A potvrdí, B vrací zpět, Start zvolí zvýrazněnou hlavní volbu.

## Herní prvky
- **Dva hráči spolu:** spolupráce proti botům u jedné klávesnice i online – mise, zvláštní rozkazy, Bitva o frontu a Přežití. Letouny navíc máte společné a nepřítel posílá o stíhačku víc.
  U jedné klávesnice máte společný obraz, dokud letíte blízko sebe; když se rozdělíte, rozdělí se i obrazovka. Medaile a rekordy jsou za sólo lety.
  Online si ostatní přečtou briefing mise, kterou hostitel vybral.
- **Online ve třech a ve čtyřech:** místnost má čtyři místa. Hostitel dá ostatním její kód, nebo odkaz (`?room=KÓD`), který stránku otevře s vyplněným kódem.
  Ve spolupráci pošle nepřítel za každého spoluhráče o stíhačku víc: na dva hráče v první vlně, na tři a čtyři v každé. Rekordy se vedou zvlášť podle počtu hráčů.
  Souboj je pak bojem dvou týmů: počítají se sestřely celého týmu, hostitel může hráče přesouvat a menší tým doplní za každého chybějícího hráče wingman.
  Můžete si zadat jméno, ostatní ho uvidí u letounu, v seznamu spoluhráčů i ve výsledku. V souboji si každý přečte, kdo koho dostal, spoluhráč v nouzi má jantarovou značku
  a kdo v posledních osmi vteřinách před sestřelem ubral nepříteli aspoň pětinu trupu, má asistenci. Po hře můžou hosté dát hostiteli najevo, že chtějí hrát dál.
  Když někdo odejde nebo mu vypadne spojení, jeho letoun řídí autopilot a ostatní hrají dál, i když si hostitel přepne kartu; kdo přijde během hry, přidá se k další.
- **Souboj:** dva hráči proti sobě u jedné klávesnice nebo online, do 3, 5, 10 nebo 20 sestřelů. Každý může mít jednoho nebo dva wingmany,
  jejich sestřely se počítají jejich hráči. Při odvetách výsledek ukazuje i počet vyhraných soubojů.
- **Výcvik:** pár krátkých úkolů naučí ovládání (zatáčení, plyn, střelbu, míření před letící cíl, esa, bomby, v moderní éře rakety a světlice).
  Kdo se dlouho netrefuje, tomu kroužek ukáže, kam mířit. Nováček má výcvik jako první tlačítko hlavní nabídky, později je ve výběru mise.
  Pomáhá i první mise: průzkumník začíná před vámi, a když se netrefujete, ukáže se týž kroužek.
- **Pokračovat:** první tlačítko hlavní nabídky vás vezme rovnou do další mise s letounem, se kterým jste letěli naposledy.
  Napíše i to, o co v ní jde. Po třech misích nabídka přidá rozkaz dne, dokud ho nesplníte.
- **Přežití:** nekonečné a stále silnější vlny nepřátel, dokud vám nedojdou letouny. Hraje se z výběru mise, ukládá se nejlepší vlna i skóre.
- **Bitva o frontu:** dvě letky a dvě armády se přetahují o frontovou linii, sólo i ve dvou. Z obou stran k ní jezdí vozidla a kdo je na místě silnější, ten ji posouvá (tank platí za dva náklaďáky). Bez vaší pomoci naši pomalu prohrávají.
  Bombardujte a ostřelujte nepřátelská, zastavte bombardéry mířící na frontu a zničte nepřátelský sklad, tím na 45 sekund přerušíte posily.
  Vyhrajete u nepřátelského velitelství, nebo když po pěti minutách držíte víc než polovinu území. Za první vítězství v každé éře je bod k hodnosti.
- **Zvláštní rozkazy:** mise náhodně složené z cílů, vln nepřátel, počasí a krajiny. Rozkaz dne mají všichni stejný a jednou denně je za něj bod k hodnosti;
  volba *Jiný rozkaz* nabídne pokaždé novou misi.
- **Záběr:** po vyhrané misi a po souboji se poslední rána přehraje znovu a zpomaleně, i s tím, kdo ji dal a kdo ji dostal. Přeskočí ji libovolná klávesa nebo klepnutí, *Přehrát záběr* ve výsledku ji ukáže znovu.
  Po prohře se ukáže jen na přání. Vypnout jde v pauze a v menu *Ovládání*.
- **Medaile:** v každé misi jsou tři – za čas, za přesnost střelby a za splnění beze ztráty letounu. Limity ukazuje briefing
  a výsledek napoví, která těsně unikla.
- **Nepřátelská esa:** každá éra má čtyři pojmenovaná esa s vlastním zbarvením a stylem boje – jedno útočí čelně, druhé uhýbá manévry, třetí je odolné,
  ale neobratné, a čtvrté se zraněné schová do mraků. Potkáte je v misích 7, 10, 12 a 16, v každé páté vlně Přežití, v některých zvláštních rozkazech a později i v Bitvě o frontu.
- **Deník pilota:** (hlavní menu) součty a rekordy vašich letů a galerie sestřelených nepřátelských es.
- **Hodnosti a zbarvení:** bod je za každou splněnou misi, každou medaili, každé nepřátelské eso v deníku, za dosažení 5., 10. a 15. vlny v Přežití, za první vítězství na frontě v každé éře a za každý den se splněným rozkazem dne. Body zvyšují hodnost
  od kadeta po generála a každá hodnost odemkne nové zbarvení letounu (vybírá se u výběru letadla, online ho vidí i soupeř).
- **Mise s briefingem:** každá má úkol a tip. Kromě letadel je třeba ničit pozorovací balóny (v moderní éře
  radarové aerostaty), vzducholoď (AWACS), zásobovací vlak, pozemní základny a válečné lodě na moři. Směr ukazují žluté šipky s názvem cíle.
  Nepřátelský bombardér, který míří na naše letiště, město nebo frontu, má oranžovou značku.
  Kulomety vzducholodi nestřílejí skrz její trup: shora vás ohrozí jen horní, zdola jen dolní.
- **Průzkum (11. mise):** proleťte nízko vyznačenými rámečky nad čtyřmi nepřátelskými tábory, dokud necvakne závěrka, a snímky dovezte domů. Bojovat nemusíte.
- **Obr (12. mise):** na naše letiště letí obří čtyřmotorový letoun s vlastními střeleckými věžemi. Trup má pancéřovaný, dokud mu nevyřadíte všechny motory;
  s každým ztraceným motorem letí pomaleji a níž a zbyde mu o dvě pumy méně. Nepoškozený zničí letiště hned prvním náletem.
- **Kolona (13. mise):** k našemu letišti jedou náklaďáky a tanky. Jakmile dojedou na dostřel, začnou ho ostřelovat, a když ho zničí, mise je prohraná.
  Na náklaďák stačí kulomety, na tank je potřeba puma.
- **Město pod palbou (14. mise):** v noci na naše město letí vlny bombardérů. Každý ho přeletí dvakrát a pak odletí; mise je prohraná, když je v troskách všech pět čtvrtí.
- **Za linií (15. mise):** za frontou čekají tři letci a ke každému jede nepřátelská hlídka. Proleťte nízko vyznačeným rámečkem, vyzvedněte je a dovezte domů.
  Hlídky můžete i zastavit. Když nepřítel zajme všechny, mise je prohraná.
- **Létající cirkus (16. mise):** proti vám stojí všechna čtyři esa éry.
- **Vlny a obtížnost:** nepřátelé přilétají ve vlnách a na hráče útočí naráz nejvýš dva (na lehkou jen jeden), ostatní krouží opodál.
  Lehká, normální a těžká obtížnost mění sílu nepřátel, zásahů, palbu děl i počet letounů; rekordy se vedou pro každou zvlášť.
  Po odražené vlně spadne poškozenému hráči bedna s opravou (na těžkou jen při velkém poškození) a hned po návratu v novém letounu útočí jen jeden nepřítel.
- **Bonusové cíle:** průzkumník po chvíli prchá, bombardéry shazují pumy na naše letiště, vzducholoď letí k frontě. Kdo tomu
  zabrání, dostane za každý cíl 1000 bodů, stejně jako za to, že v 6. misi ochrání náš bombardér. Neúspěch stojí jen bonus, mise pokračuje.
- **Wingman:** od 4. mise letí s vámi spojenec, který jde hlavně po tom, kdo útočí na vás. Za jeho sestřely máte polovinu bodů.
  V misích 8, 9, 10, 12, 14 a 16 ho po sestřelení nahradí s další vlnou nový.
- **Mraky:** v hustých mracích vás nevidí stíhači, děla ani zaměřovače raket a nejste na radaru, pokud není nepřítel těsně u vás; ztratí vás i raketa, která už letí. Pro nepřítele platí totéž.
- **Bombardéry** brání střelec, který nevidí pod letoun – útočte zespodu.
- **Rychlé sestřely:** další sestřel do 6 sekund přidá bonusové body.
- **Letadla:** šest v každé éře, tři na každé straně, s vlastní rychlostí, obratností, pancířem a výzbrojí. Nepřátelské vlny typy střídají.
- **Boti** mají různé styly, esa používají stejné manévry jako vy a těžce poškozený bot se odpoutá. Na normální a těžkou obtížnost útočí dvě stíhačky jako dvojice:
  jedna nalétává, druhá čeká nad vámi a vrhne se dolů, jakmile první odletí.
- **Doprovod (mise 6):** mise končí, jakmile padnou obě nepřátelské základny. Hlídejte bombardér, nebo ho na chvíli opusťte a bombardujte základny sami.
- **Esa (speciální manévry):** 1 přemet, 2 obrat (Immelmann – půl smyčky a let opačným směrem), 3 kouřová clona
  (nepřátelé ani děla přes ni nevidí; v moderní éře i chaff proti raketám), 4 výkrut (krátce uhýbáte střelám). Každé eso má cooldown.
- **Poškození:** poškozený letoun hůř zatáčí, kouří a táhne k zemi; těžce poškozený hoří.
- **Skóre:** body za každý zničený cíl, série sestřelů bez zásahu zvyšuje násobič až na ×5. Každých 5000 bodů letoun navíc (ve spolupráci se body počítají dohromady).
  Rekord každé mise se ukládá.
- **Rakety:** držte nepřítele v zaměřovači, dokud rámeček nezčervená (LOCK) – pak se raketa navede.
  Bez zámku letí rovně. Zásoba se pomalu doplňuje.
- **Světlice:** když na vás míří raketa (⚠ RAKETA! + pípání), vypusťte světlice a prudce zatočte.
- **Pozemní základny** chrání protiletadlová děla, v moderní éře i raketové odpalovače (SAM). Bomby se pomalu doplňují.
- **Bedny na padáku:** oprava, munice + bomby + světlice, rakety, zápalná munice (12 sekund dvojnásobné zásahy) a pancíř (10 sekund jen třetinové poškození). Stačí jimi proletět.
- **Radar** nahoře ukazuje celý (zacyklený) svět: nepřátele, cíle mise, základny, děla, bedny a rakety.

## Grafika
Vše je kreslené procedurálně, bez obrázků: malované pásy hor (šum, osvětlení svahů, sníh, lesy, opar) se generují
při startu mise (`js/paint.js`), letadla jsou stínovaná světlem shora, zimní mise mají sníh a sněžení.
Každá mise má vlastní terén s poli, lesy, silnicí a řekami, někde i kus moře s vlnami, třpytem a loděmi. Kromě polí uvidíte podzimní lesy, poušť se stolovými horami a karavanami
a ostrovy s palmami a majáky. V zimní noci svítí polární záře, v poušti zuří písečné bouře a stáda utíkají před nízko letícím letounem. V bouři prší, blýská se a hřmí. Mraky mají barvu podle denní doby, v noci hledají letadla světlomety,
výbuchy osvětlují okolí, sestřelení piloti vyskakují na padácích a po bojích zůstávají krátery a sloupy kouře. Na letadlech je vidět poškození.
Hudba i zvuky se skládají za běhu (`js/audio.js`), hudba přitvrdí, když je nepřítel blízko.

Hra vznikla s inspirací klasickými flashovými leteckými souboji (zejména *Dogfight 2*); veškerá grafika, texty
a kód jsou vlastní.

## Struktura
`js/data.js` letadla a mise · `i18n.js` texty (EN/CS) · `progress.js` medaile, hodnosti, rekordy · `game.js` simulace · `ground.js` + `ground_art.js` vozidla, město a sestřelení letci · `front.js` bitva o frontu · `training.js` výcvik · `ai.js` boti · `render.js` + `paint.js` + `planes_art.js` + `buildings_art.js` grafika · `hud.js` · `replay.js` záběr poslední rány · `audio.js` · `input.js` (klávesnice + gamepad) · `touch.js` (dotyk) · `net.js` + `crew.js` + `server.js` online · `main.js` menu a smyčka.
