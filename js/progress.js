/* Dogfights – postup hráče: splněné mise, rekordy, medaile, hodnosti a odemčená zbarvení (localStorage) */
(function () {
  const DF = window.DF;
  const saved = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return null; } }; // null = teď nejde přečíst
  // Co prohlížeč odmítl uložit, platí aspoň do zavření stránky: { v: hodnota, was: co bylo tehdy uložené }.
  // Uložila-li mezitím jiná karta, má přednost její záznam, jinak by ho ten zdejší později přepsal.
  const mem = {};
  const get = (k) => {
    const s = saved(k), m = mem[k];
    if (m) { if (m.was === null) m.was = s; if (s === null || m.was === s) return m.v; delete mem[k]; }
    return s || '';
  };
  const set = (k, v) => { try { localStorage.setItem(k, String(v)); delete mem[k]; } catch (e) { mem[k] = { v: String(v), was: saved(k) }; } };
  const ERAS = [1, 2, 3];
  // rekordy se vedou zvlášť pro každou obtížnost (normální pod původním klíčem)
  const sfx = (diff) => (diff === 'normal' ? '' : '_' + diff);

  const MEDALS = ['time', 'acc', 'safe']; // pořadí = bity uložené masky
  const ACC = { 1: 0.35, 2: 0.35, 3: 0.25 }; // potřebná přesnost střelby podle éry
  const WAVES = [5, 10, 15]; // vlny v Přežití, za které je bod k hodnosti
  const RANKS = [0, 5, 12, 22, 35, 52, 75, 100]; // body potřebné k hodnosti

  const done = (era) => DF.clamp(Math.floor(+get('df_prog_' + era)) || 0, 0, DF.LEVELS.length);
  // Medaile misí od třinácté mají vlastní klíč: stránka starší verze v jiné kartě při ukládání zahodí všechno za dvanáctou.
  const OLD = 12;
  const medals = (era, lv) => (lv < OLD ? +get('df_medals_' + era)[lv] || 0 : +get('df_medals2_' + era)[lv - OLD] || 0) & 7;
  const crewKey = (n) => (n > 2 ? '_' + n : n > 1 ? '_duo' : ''); // ve dvou, ve třech i ve čtyřech má Přežití a Bitva o frontu vlastní rekord
  const survKey = (era, diff, players) => 'df_surv_' + era + sfx(diff) + crewKey(players);
  // Bitva o frontu: největší dobytý podíl území (v %) a nejlepší skóre
  const frontKey = (era, diff, players) => 'df_front_' + era + sfx(diff) + crewKey(players);
  const front = (era, diff, players) => { const [p, s] = get(frontKey(era, diff, players)).split('|'); return { share: Math.min(100, +p || 0), score: +s || 0 }; };
  const frontWon = (era) => DF.DIFFS.some((d) => front(era, d).share > 50);
  const survival = (era, diff, players) => { const [w, s] = get(survKey(era, diff, players)).split('|'); return { wave: +w || 0, score: +s || 0 }; };
  const bits = (m) => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
  const eraMedals = (era) => DF.LEVELS.reduce((n, l, i) => n + bits(medals(era, i)), 0);
  const aces = (era) => { const got = get('df_aces').split(','); return DF.eraAces(era).filter((id) => got.includes(id)); }; // sestřelená esa
  const points = () => ERAS.reduce((sum, era) => {
    const wave = Math.max(...DF.DIFFS.map((d) => survival(era, d).wave));
    return sum + done(era) + eraMedals(era) + aces(era).length + WAVES.filter((w) => wave >= w).length + (frontWon(era) ? 1 : 0);
  }, 0) + days().n;
  // rozkazy dne: { n: kolik dní už hráč splnil, list: posledních 60 z nich (den = RRRRMMDD) }
  const days = () => { const [list, n] = get('df_days').split('|'); return { list: list.split(',').map(Number).filter(Boolean), n: Math.max(0, +n || 0) }; };
  // nejlepší skóre rozkazu daného dne podle obtížnosti
  const dayScores = (era, day) => { const [seed, ...s] = get('df_day_' + era).split('|'); return +seed === day ? DF.DIFFS.map((d, i) => +s[i] || 0) : [0, 0, 0]; };
  const rankOf = (pts) => { let i = 0; while (i + 1 < RANKS.length && pts >= RANKS[i + 1]) i++; return i; };

  // deník pilota: součty za všechny lety proti botům
  const LOG = ['flights', 'time', 'kills', 'shots', 'hits', 'lost', 'combo', 'score'];
  const MAXED = ['combo', 'score']; // u těchto se pamatuje nejvyšší hodnota, ostatní se sčítají
  function log() {
    let o = {}; try { o = JSON.parse(get('df_log') || '{}') || {}; } catch (e) { /* poškozený záznam: začít znovu */ }
    return Object.fromEntries(LOG.map((k) => [k, Math.max(0, +o[k] || 0)]));
  }

  DF.Progress = {
    MEDALS, WAVES,
    unsaved: () => Object.keys(mem).length > 0,
    aces, log,
    // zapíše dohraný let hráče na pozici slot; esa vrací jen ta, která v deníku ještě nebyla
    logFlight(g, slot) {
      const o = log(), sl = g.slots[slot], add = { flights: 1, time: Math.round(g.t), kills: sl.kills, shots: sl.shots || 0, hits: sl.hits || 0, lost: sl.deaths || 0, combo: sl.bestCombo || 0, score: sl.score || 0 };
      for (const k of LOG) o[k] = MAXED.includes(k) ? Math.max(o[k], add[k]) : o[k] + add[k];
      set('df_log', JSON.stringify(o));
      const had = get('df_aces').split(',').filter(Boolean), fresh = [...new Set(g.acesDown)].filter((id) => !had.includes(id));
      if (fresh.length) set('df_aces', had.concat(fresh).join(','));
      return fresh;
    },
    done,
    setDone(era, n) { if (n > done(era)) set('df_prog_' + era, n); },
    best: (era, lv, diff) => +get(`df_best_${era}_${lv}${sfx(diff)}`) || 0,
    setBest(era, lv, diff, v) { set(`df_best_${era}_${lv}${sfx(diff)}`, v); },
    survival,
    // uloží lepší vlnu a skóre, vrací předchozí rekord
    setSurvival(era, diff, wave, score, players) {
      const old = survival(era, diff, players);
      set(survKey(era, diff, players), Math.max(old.wave, wave) + '|' + Math.max(old.score, score));
      return old;
    },
    front,
    // uloží lepší výsledek bitvy o frontu; vrací předchozí rekord a jestli je to první vítězství v éře (bod k hodnosti)
    setFront(era, diff, share, score, players) {
      const old = front(era, diff, players), before = frontWon(era);
      set(frontKey(era, diff, players), Math.max(old.share, share) + '|' + Math.max(old.score, score));
      return Object.assign(old, { first: !before && frontWon(era) });
    },
    dayDone: () => days().list.includes(DF.today()),
    dayBest: (era, diff, day) => dayScores(era, day)[DF.DIFFS.indexOf(diff)],
    setDayBest(era, diff, day, score) {
      if (+get('df_day_' + era).split('|')[0] > day) return; // včerejší rozkaz dohraný po dnešním nesmí přepsat dnešní rekordy
      const s = dayScores(era, day), i = DF.DIFFS.indexOf(diff);
      s[i] = Math.max(s[i], score); set('df_day_' + era, [day, ...s].join('|'));
    },
    // splněný rozkaz dne: jednou za každý den bod k hodnosti (vrací true)
    setDay(day) {
      const o = days();
      if (o.list.includes(day)) return false;
      set('df_days', o.list.concat(day).slice(-60).join(',') + '|' + (o.n + 1));
      return true;
    },
    medals, eraMedals,
    needs: (era, lv) => ({ time: DF.LEVELS[lv].par[era - 1], acc: ACC[era] }),
    // vyhodnocení vyhrané mise: [{ k, ok, v: hodnota, need }]
    judge(g) {
      const sl = g.slots[0], need = this.needs(g.era, g.cfg.level);
      const acc = sl.shots ? sl.hits / sl.shots : g.levelDef.recon || g.levelDef.strike ? 1 : 0; // průzkum a nálet jdou dokončit bez výstřelu
      return [
        { k: 'time', v: g.over.t, need: need.time, ok: g.over.t <= need.time },
        { k: 'acc', v: acc, need: need.acc, ok: acc >= need.acc },
        { k: 'safe', v: sl.deaths || 0, need: 0, ok: !sl.deaths },
      ];
    },
    // připíše medaile, vrací masku nově získaných
    award(era, lv, mask) {
      const old = medals(era, lv);
      const all = DF.LEVELS.map((l, i) => medals(era, i) | (i === lv ? mask : 0));
      if (lv < OLD) set('df_medals_' + era, all.slice(0, OLD).join('')); else set('df_medals2_' + era, all.slice(OLD).join(''));
      return mask & ~old;
    },
    // { i: hodnost, pts, next: body do další (0 = nejvyšší), k: podíl cesty k další }
    rank() {
      const pts = points(), i = rankOf(pts), a = RANKS[i], b = RANKS[i + 1];
      return { i, pts, next: b == null ? 0 : b - pts, k: b == null ? 1 : (pts - a) / (b - a) };
    },
    trained: () => get('df_trained') === '1',
    setTrained() { set('df_trained', 1); },
    // zbarvení: odemyká je hodnost
    paintOpen(id) { return !!DF.PAINTS[id] && DF.PAINTS[id].rank <= this.rank().i; },
    paint() { const id = get('df_paint'); return this.paintOpen(id) ? id : 'std'; },
    setPaint(id) { set('df_paint', id); },
  };
})();
