/* Dogfights – posádka online místnosti u hostitele: kdo se připojil, na čí je straně, s čím letí a jak řídí.
 * Hostitel sám v seznamu není, má vždy pozici 0. Bez prohlížeče, ať jde testovat. */
(function () {
  const DF = window.DF;
  const EDGES = ['flip', 'missile', 'flare', 'fire', 'bomb']; // i krátký stisk, který další zpráva hned zruší
  const noEdges = () => ({ flip: false, missile: false, flare: false, ace: 0 });

  class Guest {
    constructor(id, side) { Object.assign(this, { id, side, type: null, paint: 'std', name: '', gen: 1, net: 1 }); this.seat(0, 0); }
    // slot = pozice ve hře, 0 = nehraje (teprve se připojil)
    seat(slot, now) { this.slot = slot; this.again = false; /* chce po výsledku hrát dál */ this.heard = now; this.input = { pitch: 0, thr: 0, fire: false, bomb: false, ab: false }; this.edge = noEdges(); }
    hear(input, now) {
      this.input = input; this.heard = now;
      for (const k of EDGES) if (input[k]) this.edge[k] = true;
      if (input.ace) this.edge.ace = input.ace;
    }
    // vstup pro tenhle snímek; stisky se přečtením vyberou
    read() { const inp = Object.assign({}, this.input, this.edge); this.edge = noEdges(); return inp; }
  }

  DF.Crew = class {
    constructor() { this.guests = []; }
    find(id) { return this.guests.find((q) => q.id === id) || null; }
    at(slot) { return this.guests.find((q) => q.slot === slot) || null; }
    // kdo už má letoun a poletí v příští hře
    get ready() { return this.guests.filter((q) => q.type); }

    // mine = strana hostitele; v souboji nováček doplní slabší tým, první host je vždy soupeř
    join(id, coop, mine) {
      const foes = this.guests.filter((q) => q.side !== mine).length, mates = 1 + this.guests.length - foes;
      const q = new Guest(id, coop || mates < foes ? mine : 1 - mine);
      this.guests.push(q);
      return q;
    }
    leave(id) { const q = this.find(id); if (q) this.guests = this.guests.filter((o) => o !== q); return q; }
    swap(q) { q.side = 1 - q.side; q.type = null; return q; } // druhá strana má jiná letadla
    // v souboji nesmí zůstat všichni na jedné straně: přejde naposledy příchozí. Vrací, kdo si má znovu vybrat letoun.
    balance(coop, mine) { const last = this.guests[this.guests.length - 1]; return !coop && last && this.guests.every((q) => q.side === mine) ? this.swap(last) : null; }
    // letí už někdo za obě strany?
    both(mine) { return this.ready.some((q) => q.side !== mine); }

    // hráči příští hry: hostitel a připravení hosté; slabší tým v souboji doplní wingmani
    players(host, coop) {
      const list = [host].concat(this.ready.map((q) => Object.assign({ type: q.type, paint: q.paint }, q.name ? { name: q.name } : {})));
      if (coop) return list;
      const side = list.map((p) => DF.PLANES[p.type].side), size = [0, 1].map((s) => side.filter((q) => q === s).length), weak = size[0] < size[1] ? 0 : 1, less = Math.abs(size[0] - size[1]);
      if (less && side.includes(weak)) list[side.indexOf(weak)].extra = less; // tým, ze kterého všichni odešli, nemá kdo vést
      return list;
    }
  };
  DF.Crew.NET = 2; // verze online protokolu: 2 = víc než dva hráči; starší stránka ji neposílá
  // jméno hráče jde do HTML i k ostatním: jen písmena, číslice a pár znaků
  DF.Crew.cleanName = (v) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim() : '');
})();
