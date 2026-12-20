// RESISTANCE Stufe 1 · Spielregeln ohne three.js (laeuft im Browser und unter Node).
// Die lebende Resistenz-Tabelle (data/resistance-table.json) ist die einzige Quelle fuer
// Werte: sie steuert Tempo/Aggression der Pathogen-KI, die Wirkung der Wirkstoffe und
// mutiert nach jeder Welle unter Selektionsdruck.

export const TABLE_VERSION = 'stufe-1';
export const ARENA_RADIUS = 22.5;
export const PATHOGEN_TYPES = ['bacterium', 'virus'];
export const HIT_RADIUS = { bacterium: 1.15, virus: 1.0 };
export const CAP = { bacterium: 14, virus: 12 };
export const NATURAL_RECOVERY = 0.5; // Infektion %/s, die der Koerper selbst abbaut
export const MUTATION_PAUSE = 6; // Sekunden zwischen den Wellen (Mutationsbericht)
export const DOCK_RADIUS = 1.25;
// Austrittspunkte = die vier Bronchien-Roehren der Lungen-Arena (scene.js nutzt dieselben Winkel).
export const SPAWN_POINTS = [0, 1, 2, 3].map((i) => {
  const a = (i / 4) * Math.PI * 2 + 1.1;
  return { x: Math.cos(a) * 17, z: Math.sin(a) * 17 };
});

export const DEFAULT_TABLE = {
  version: TABLE_VERSION,
  note: 'Lebende Resistenz-Tabelle. Steuert Tempo und Aggressivitaet der Glyphen-Pathogene und mutiert nach jeder Welle unter Selektionsdruck. Kein Pay-to-Win.',
  generation: 0,
  pathogens: [
    {
      id: 'bacterium',
      name: 'Bazillen-Rune (ᚦ)',
      klasse: 'Bakterium',
      resistenz: 0.35,
      resistenzGegen: { penicillin: 0.35, phage: 0.05 },
      tempo: 1.6,
      aggression: 0.25,
      lp: 60,
      teilung: 10,
      infektion: 0.35,
      andockInfektion: 0,
      verhalten: 'Patrouille auf Bahnen, weicht dem Jungen leicht aus, teilt sich',
      glyphe: "Grimm: Rumpelstilzchen — 'heute back ich, morgen brau ich'",
    },
    {
      id: 'virus',
      name: 'Viren-Siegel (ᛉ)',
      klasse: 'Virus',
      resistenz: 0.4,
      resistenzGegen: { virostatikum: 0.4 },
      tempo: 2.4,
      aggression: 0.8,
      lp: 40,
      teilung: 5,
      infektion: 0.2,
      andockInfektion: 2.5,
      verhalten: 'Kreist, jagt den Jungen bei Naehe, dockt an und repliziert sich',
      glyphe: 'Grimm: Der Eisenhans — das Siegel im dunklen Kaefig',
    },
  ],
  wirkstoffe: [
    {
      id: 'penicillin', name: 'Penicillin-Rune', taste: '1', farbe: '#ffc94a',
      schaden: 34, kadenz: 0.26, tempo: 20, reichweite: 16, druck: 0.45,
      wirkt: { bacterium: 1, virus: 0 },
    },
    {
      id: 'virostatikum', name: 'Virostatikum-Siegel', taste: '2', farbe: '#c46bff',
      schaden: 32, kadenz: 0.3, tempo: 20, reichweite: 16, druck: 0.2,
      wirkt: { bacterium: 0, virus: 1 },
    },
    {
      id: 'phage', name: 'Phagen-Schwarm', taste: '3', farbe: '#7dffb0',
      schaden: 26, kadenz: 0.42, tempo: 11, reichweite: 18, druck: 0.12, zielsuchend: true, freiAbWelle: 3,
      wirkt: { bacterium: 1, virus: 0 },
    },
  ],
  puls: { id: 'fieber', name: 'Fieber-Puls', taste: 'Q', schaden: 30, radius: 5, abklingzeit: 6 },
  mutation: { rueckbildung: 0.12, max: 0.92 },
  wellen: [
    { bacterium: 3, virus: 1 },
    { bacterium: 4, virus: 2 },
    { bacterium: 5, virus: 3 },
    { bacterium: 6, virus: 4 },
    { bacterium: 6, virus: 5 },
  ],
  artefakte: [
    {
      id: 'penicillin-rune', name: 'Penicillin-Artefakt', wirkstoff: 'penicillin', erscheintInWelle: 4,
      wirkung: { bacterium: -0.2, virus: 0 },
    },
  ],
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round3 = (v) => Math.round(v * 1000) / 1000;
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Optionale Felder, die nicht in jedem Default stehen, mit ihrem Pflicht-Typ.
const OPTIONAL_FIELDS = { freiAbWelle: 'number', erscheintInWelle: 'number', zielsuchend: 'boolean' };
const validAs = (v, type) => typeof v === type && (type !== 'number' || Number.isFinite(v));

/**
 * Typsicheres Mergen: bekannte Felder nur mit passendem Typ, optionale Felder nach OPTIONAL_FIELDS,
 * unbekannte Felder nur als Text (Anmerkungen). Bei numberMap (z. B. resistenzGegen) sind
 * zusaetzliche Schluessel erlaubt, solange sie endliche Zahlen sind. Verschachtelte Objekte
 * bleiben auf dem Default und werden vom Aufrufer gemerged.
 */
function mergeTyped(def, src, { numberMap = false } = {}) {
  const out = { ...def };
  if (!isObj(src)) return out;
  for (const [k, v] of Object.entries(src)) {
    if (k in def) {
      if (!isObj(def[k]) && validAs(v, typeof def[k])) out[k] = v;
    } else if (numberMap) {
      if (validAs(v, 'number')) out[k] = v;
    } else if (OPTIONAL_FIELDS[k] ? validAs(v, OPTIONAL_FIELDS[k]) : typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}
const mergeNumbers = (def, src) => mergeTyped(def, src, { numberMap: true });

function mergeById(defs, srcList, extra) {
  const list = Array.isArray(srcList) ? srcList : [];
  return defs.map((def) => {
    const src = list.find((s) => isObj(s) && s.id === def.id) || {};
    const out = mergeTyped(def, src);
    if (extra) extra(out, def, src);
    return out;
  });
}

/** Wirkstoffe, die auf einen Pathogen-Typ ueberhaupt wirken. */
export function agentsAffecting(table, pathogenId) {
  return table.wirkstoffe.filter((a) => (a.wirkt?.[pathogenId] ?? 0) > 0);
}

function finalize(table) {
  const max = table.mutation.max;
  for (const p of table.pathogens) {
    for (const k of Object.keys(p.resistenzGegen)) p.resistenzGegen[k] = round3(clamp(num(p.resistenzGegen[k], 0), 0, max));
    const rs = agentsAffecting(table, p.id).map((a) => p.resistenzGegen[a.id] ?? 0);
    p.resistenz = round3(rs.length ? Math.max(...rs) : 0);
  }
  return table;
}

/**
 * Bringt jede Tabelle (auch die alte mvp-0-Form oder einen kaputten localStorage-Stand)
 * auf das vollstaendige Stufe-1-Schema. Unbekannte Pathogene/Wirkstoffe werden ignoriert.
 */
export function normalizeTable(raw) {
  const base = clone(DEFAULT_TABLE);
  const src = isObj(raw) ? raw : {};
  const out = {
    ...base,
    note: typeof src.note === 'string' ? src.note : base.note,
    version: TABLE_VERSION,
    generation: Math.max(0, Math.floor(num(src.generation, 0))),
  };
  out.pathogens = mergeById(base.pathogens, src.pathogens, (o, def, s) => {
    o.resistenzGegen = mergeNumbers(def.resistenzGegen, s.resistenzGegen);
  });
  out.wirkstoffe = mergeById(base.wirkstoffe, src.wirkstoffe, (o, def, s) => {
    o.wirkt = mergeNumbers(def.wirkt, s.wirkt);
  });
  out.artefakte = mergeById(base.artefakte, src.artefakte, (o, def, s) => {
    o.wirkung = mergeNumbers(def.wirkung, s.wirkung);
  });
  out.puls = mergeTyped(base.puls, src.puls);
  out.mutation = mergeTyped(base.mutation, src.mutation);
  const waves = Array.isArray(src.wellen) ? src.wellen.filter(isObj) : [];
  out.wellen = waves.length
    ? waves.map((w) => Object.fromEntries(PATHOGEN_TYPES.map((t) => [t, Math.max(0, Math.floor(num(w[t], 0)))])))
    : base.wellen;
  return finalize(out);
}

/** Schaden eines Wirkstoff-Treffers: schaden × wirkt × (1 − Resistenz gegen genau diesen Wirkstoff). */
export function damageFor(table, pathogenId, agentId) {
  const a = table.wirkstoffe.find((x) => x.id === agentId);
  const p = table.pathogens.find((x) => x.id === pathogenId);
  if (!a || !p) return { dmg: 0, wirkt: 0, resistenz: 0 };
  const wirkt = a.wirkt?.[pathogenId] ?? 0;
  const resistenz = p.resistenzGegen[agentId] ?? 0;
  return { dmg: wirkt > 0 ? a.schaden * wirkt * (1 - resistenz) : 0, wirkt, resistenz };
}

/** Bewegungstempo der KI: Resistenz macht Erreger schneller (wie in MVP-0). */
export function speedOf(entry) {
  return entry.tempo * (0.6 + entry.resistenz);
}

/**
 * Selektionsdruck nach einer Welle. usage = { [pathogenId]: { [agentId]: treffer } }.
 * Je groesser der Anteil eines Wirkstoffs an den Treffern, desto staerker waechst die
 * Resistenz dagegen (saettigend). Nicht genutzte Wirkstoffe verlieren Resistenz (Fitnesskosten).
 * Treffer des Fieber-Pulses ('fieber', angeborene Abwehr) zaehlen zum Gesamtanteil, erzeugen
 * selbst aber keine Resistenz.
 *   r' = r + druck · anteil · (1 − r) − rueckbildung · (1 − anteil) · r
 */
export function mutate(table, usage = {}) {
  const next = clone(table);
  const changes = [];
  const { rueckbildung, max } = next.mutation;
  for (const p of next.pathogens) {
    const used = usage[p.id] || {};
    const agents = agentsAffecting(next, p.id);
    const total = agents.reduce((s, a) => s + (used[a.id] || 0), 0) + (used.fieber || 0);
    for (const a of agents) {
      const from = p.resistenzGegen[a.id] ?? 0;
      const share = total > 0 ? (used[a.id] || 0) / total : 0;
      const to = round3(clamp(from + a.druck * share * (1 - from) - rueckbildung * (1 - share) * from, 0, max));
      p.resistenzGegen[a.id] = to;
      if (Math.abs(to - from) >= 0.005) {
        changes.push({ pathogen: p.id, pathogenName: p.name, agent: a.id, agentName: a.name, from, to, hits: used[a.id] || 0 });
      }
    }
  }
  next.generation = (table.generation || 0) + 1;
  return { table: finalize(next), changes };
}

/**
 * Ruhephase ohne Selektionsdruck (Junge auf dem Deck): erworbene Resistenz bildet sich
 * in Richtung der Grundresistenz der Ausgangstabelle zurueck. r' = r − k · (r − basis), nur wenn r > basis.
 */
export function relax(table, baseline, k = table.mutation.rueckbildung) {
  const next = clone(table);
  let changed = false;
  for (const p of next.pathogens) {
    const bp = baseline.pathogens.find((x) => x.id === p.id);
    for (const [agentId, r] of Object.entries(p.resistenzGegen)) {
      const base = bp?.resistenzGegen?.[agentId] ?? 0;
      if (r <= base) continue;
      const to = r - base < 0.005 ? base : round3(Math.max(base, r - k * (r - base)));
      if (to !== r) { p.resistenzGegen[agentId] = to; changed = true; }
    }
  }
  return { table: finalize(next), changed };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ein Abstieg in die Nano-Lunge: Wellen, Wirkstoff-Projektile, Fieber-Puls, Teilung,
 * Andocken/Replikation, Infektion, Mutation, Sieg/Niederlage. Rein 2D (x/z).
 * step()/start() geben die Ereignisse seit dem letzten Aufruf zurueck.
 */
export class Run {
  constructor(table, { seed = 1, infection = 0 } = {}) {
    this.table = normalizeTable(table);
    this.rng = mulberry32(seed);
    this.phase = 'bereit';
    this.wave = -1;
    this.infection = clamp(num(infection, 0), 0, 100);
    this.time = 0;
    this.pathogens = [];
    this.projectiles = [];
    this.pickups = [];
    this.spawnQueue = [];
    this.usage = {};
    this.collected = new Set();
    this.fireCooldown = 0;
    this.pulseCooldown = 0;
    this.phaseTimer = 0;
    this.nextId = 1;
    this.lastChanges = [];
    this.stats = { shots: 0, hits: 0, immun: 0, kills: 0, teilungen: 0, replikationen: 0, andockungen: 0 };
    this.events = [];
  }

  get waveCount() { return this.table.wellen.length; }
  entry(type) { return this.table.pathogens.find((p) => p.id === type); }
  agent(id) { return this.table.wirkstoffe.find((a) => a.id === id); }
  isUnlocked(id) { const a = this.agent(id); return !!a && (a.freiAbWelle ?? 1) <= Math.max(1, this.wave + 1); }
  availableAgents() { return this.table.wirkstoffe.filter((a) => this.isUnlocked(a.id)); }
  count(type) { return this.pathogens.reduce((n, p) => n + (p.type === type ? 1 : 0), 0); }
  remaining() { return this.pathogens.length + this.spawnQueue.length; }

  emit(e) { this.events.push(e); }
  flush() { const ev = this.events; this.events = []; return ev; }

  start() {
    if (this.phase === 'bereit') this.beginWave(0);
    return this.flush();
  }

  beginWave(i) {
    this.wave = i;
    this.phase = 'welle';
    this.usage = {};
    const spec = this.table.wellen[i];
    const list = [];
    for (const t of PATHOGEN_TYPES) for (let n = 0; n < (spec[t] || 0); n++) list.push(t);
    for (let k = list.length - 1; k > 0; k--) { const j = Math.floor(this.rng() * (k + 1)); [list[k], list[j]] = [list[j], list[k]]; }
    const offset = Math.floor(this.rng() * SPAWN_POINTS.length);
    this.spawnQueue = list.map((type, k) => ({ type, at: this.time + 0.5 + k * 0.6, spawn: (k + offset) % SPAWN_POINTS.length }));
    for (const art of this.table.artefakte) {
      if (art.erscheintInWelle === i + 1 && !this.collected.has(art.id)) {
        this.pickups.push({ id: this.nextId++, artefakt: art.id, name: art.name, x: 0, z: -3 });
      }
    }
    const unlocked = i > 0 ? this.table.wirkstoffe.filter((a) => (a.freiAbWelle ?? 1) === i + 1).map((a) => a.id) : [];
    this.emit({ type: 'welle-start', index: i, count: list.length, unlocked });
  }

  spawnPathogen(type, x, z) {
    const e = this.entry(type);
    const r = 4 + this.rng() * 10, a = this.rng() * Math.PI * 2;
    const p = {
      id: this.nextId++, type, x, z, hp: e.lp, maxHp: e.lp,
      age: this.rng() * 2, phase: this.rng() * Math.PI * 2, orbit: 2.5 + this.rng() * 3,
      home: { x: Math.cos(a) * r, z: Math.sin(a) * r },
      state: 'patrouille', docked: false, dockAngle: 0, dockTimer: 0, dockCooldown: 0,
    };
    this.pathogens.push(p);
    this.emit({ type: 'spawn', id: p.id, pathogen: type, x, z });
    return p;
  }

  pickTarget(agent, from) {
    let best = null, bestD = Infinity, bestAny = null, bestAnyD = Infinity;
    for (const p of this.pathogens) {
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d > agent.reichweite) continue;
      if (d < bestAnyD) { bestAny = p; bestAnyD = d; }
      if ((agent.wirkt?.[p.type] ?? 0) > 0 && d < bestD) { best = p; bestD = d; }
    }
    return best || bestAny;
  }

  /** Feuert einen Wirkstoff mit Ziel-Assistent. Gibt Richtung/Ziel zurueck oder null (Abklingzeit, gesperrt). */
  fire(agentId, from, facing = { x: 0, z: -1 }) {
    if (this.phase !== 'welle' || this.fireCooldown > 0) return null;
    const a = this.agent(agentId);
    if (!a || !this.isUnlocked(agentId)) return null;
    const target = this.pickTarget(a, from);
    let dx = target ? target.x - from.x : facing.x;
    let dz = target ? target.z - from.z : facing.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    this.fireCooldown = a.kadenz;
    const pr = {
      id: this.nextId++, agent: a.id, x: from.x + dx * 0.9, z: from.z + dz * 0.9,
      vx: dx * a.tempo, vz: dz * a.tempo, life: a.reichweite / a.tempo,
      target: target ? target.id : null, homing: !!a.zielsuchend,
    };
    this.projectiles.push(pr);
    this.stats.shots++;
    this.emit({ type: 'schuss', id: pr.id, agent: a.id });
    return { dir: { x: dx, z: dz }, target: pr.target };
  }

  /** Fieber-Puls: angeborene Abwehr, Flaechenschaden ohne Resistenz, sprengt angedockte Viren ab. */
  pulse(from) {
    if (this.phase !== 'welle' || this.pulseCooldown > 0) return false;
    const P = this.table.puls;
    this.pulseCooldown = P.abklingzeit;
    this.emit({ type: 'puls', x: from.x, z: from.z, radius: P.radius });
    for (const p of [...this.pathogens]) {
      const dx = p.x - from.x, dz = p.z - from.z;
      const d = Math.hypot(dx, dz);
      if (d > P.radius) continue;
      if (p.docked) { p.docked = false; p.dockCooldown = 1.5; p.dockTimer = 0; }
      const k = 3 / (d || 1);
      p.x += dx * k; p.z += dz * k;
      this.damage(p, P.schaden, 'fieber');
    }
    return true;
  }

  damage(p, dmg, agentId) {
    const u = (this.usage[p.type] ||= {});
    u[agentId] = (u[agentId] || 0) + 1;
    p.hp -= dmg;
    this.emit({ type: 'treffer', id: p.id, pathogen: p.type, agent: agentId, dmg: round3(dmg), x: p.x, z: p.z });
    if (p.hp <= 0) {
      this.pathogens = this.pathogens.filter((q) => q !== p);
      this.stats.kills++;
      this.emit({ type: 'tod', id: p.id, pathogen: p.type, x: p.x, z: p.z });
    }
  }

  step(dt, boy) {
    this.time += dt;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    if (this.phase === 'mutation') {
      this.phaseTimer -= dt;
      this.infection = Math.max(0, this.infection - 2.5 * dt);
      if (this.phaseTimer <= 0) this.beginWave(this.wave + 1);
      return this.flush();
    }
    if (this.phase !== 'welle') return this.flush();

    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.time) {
      const s = this.spawnQueue.shift();
      const sp = SPAWN_POINTS[s.spawn];
      this.spawnPathogen(s.type, sp.x, sp.z);
    }
    for (const p of [...this.pathogens]) this.updatePathogen(p, dt, boy);
    this.separate();
    this.updateProjectiles(dt);
    this.updatePickups(boy);

    let rate = -NATURAL_RECOVERY;
    for (const p of this.pathogens) {
      const e = this.entry(p.type);
      rate += p.docked ? e.andockInfektion : e.infektion;
    }
    this.infection = clamp(this.infection + rate * dt, 0, 100);
    if (this.infection >= 100) {
      this.phase = 'niederlage';
      this.projectiles = [];
      this.emit({ type: 'niederlage', wave: this.wave });
    } else if (!this.spawnQueue.length && !this.pathogens.length) {
      this.clearWave();
    }
    return this.flush();
  }

  updatePathogen(p, dt, boy) {
    const e = this.entry(p.type);
    const sp = speedOf(e);
    const dx = boy.x - p.x, dz = boy.z - p.z;
    const dist = Math.hypot(dx, dz) || 1e-6;
    p.age += dt;
    if (p.type === 'virus') {
      p.dockCooldown = Math.max(0, p.dockCooldown - dt);
      if (p.docked) {
        p.state = 'angedockt';
        p.dockAngle += dt * 2.2;
        p.x = boy.x + Math.cos(p.dockAngle) * 1.05;
        p.z = boy.z + Math.sin(p.dockAngle) * 1.05;
        p.dockTimer += dt;
        if (p.dockTimer >= e.teilung) {
          p.dockTimer = 0;
          if (this.count('virus') < CAP.virus) {
            const a = this.rng() * Math.PI * 2;
            const child = this.spawnPathogen('virus', boy.x + Math.cos(a) * 3, boy.z + Math.sin(a) * 3);
            child.dockCooldown = 1;
            this.stats.replikationen++;
            this.emit({ type: 'replikation', id: child.id, parent: p.id, x: child.x, z: child.z });
          }
        }
        return;
      }
      if (dist < DOCK_RADIUS && p.dockCooldown <= 0) {
        p.docked = true;
        p.dockTimer = 0;
        p.dockAngle = Math.atan2(p.z - boy.z, p.x - boy.x);
        this.stats.andockungen++;
        this.emit({ type: 'andocken', id: p.id, x: p.x, z: p.z });
        return;
      }
      if (dist < 4 + 8 * e.aggression) {
        p.state = 'jagt';
        const v = sp * (0.6 + e.aggression) * dt;
        p.x += (dx / dist) * v; p.z += (dz / dist) * v;
      } else this.patrol(p, sp, dt);
    } else {
      if (dist < 3.2) {
        p.state = 'weicht-aus';
        const v = sp * 0.6 * dt;
        p.x -= (dx / dist) * v; p.z -= (dz / dist) * v;
      } else this.patrol(p, sp, dt);
      // Resistenz kostet Fitness: resistente Bazillen teilen sich langsamer.
      if (p.age >= e.teilung * (1 + 0.6 * e.resistenz)) {
        p.age = 0;
        if (this.count('bacterium') < CAP.bacterium) {
          const a = this.rng() * Math.PI * 2;
          const child = this.spawnPathogen('bacterium', p.x + Math.cos(a) * 1.4, p.z + Math.sin(a) * 1.4);
          child.home = { x: p.home.x, z: p.home.z };
          this.stats.teilungen++;
          this.emit({ type: 'teilung', id: child.id, parent: p.id, x: child.x, z: child.z });
        }
      }
    }
    const r = Math.hypot(p.x, p.z), max = ARENA_RADIUS - 1;
    if (r > max) { p.x *= max / r; p.z *= max / r; }
  }

  patrol(p, sp, dt) {
    p.state = 'patrouille';
    const a = this.time * sp * 0.25 + p.phase;
    const tx = p.home.x + Math.cos(a) * p.orbit;
    const tz = p.home.z + Math.sin(a * (p.type === 'virus' ? 2 : 1)) * p.orbit;
    const k = Math.min(1, dt * 1.5);
    p.x += (tx - p.x) * k;
    p.z += (tz - p.z) * k;
  }

  separate() {
    const ps = this.pathogens;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (a.docked || b.docked) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz), min = 1.6;
        if (d > 1e-6 && d < min) {
          const push = (min - d) * 0.5;
          a.x -= (dx / d) * push; a.z -= (dz / d) * push;
          b.x += (dx / d) * push; b.z += (dz / d) * push;
        }
      }
    }
  }

  updateProjectiles(dt) {
    const keep = [];
    for (const pr of this.projectiles) {
      const a = this.agent(pr.agent);
      if (pr.homing) {
        let t = this.pathogens.find((p) => p.id === pr.target && (a.wirkt[p.type] ?? 0) > 0);
        if (!t) {
          let bestD = Infinity;
          for (const p of this.pathogens) {
            if ((a.wirkt[p.type] ?? 0) <= 0) continue;
            const d = Math.hypot(p.x - pr.x, p.z - pr.z);
            if (d < bestD) { bestD = d; t = p; }
          }
          pr.target = t ? t.id : null;
        }
        if (t) {
          const dx = t.x - pr.x, dz = t.z - pr.z, d = Math.hypot(dx, dz) || 1;
          const k = Math.min(1, dt * 6);
          pr.vx += ((dx / d) * a.tempo - pr.vx) * k;
          pr.vz += ((dz / d) * a.tempo - pr.vz) * k;
        }
      }
      pr.x += pr.vx * dt; pr.z += pr.vz * dt;
      pr.life -= dt;
      let hit = null;
      for (const p of this.pathogens) {
        // Angedockte Erreger sitzen auf dem Jungen: unwirksame Wirkstoffe fliegen hindurch.
        if (p.docked && (a.wirkt?.[p.type] ?? 0) <= 0) continue;
        if (Math.hypot(p.x - pr.x, p.z - pr.z) < HIT_RADIUS[p.type] + 0.25) { hit = p; break; }
      }
      if (hit) {
        this.stats.hits++;
        const { dmg, wirkt, resistenz } = damageFor(this.table, hit.type, pr.agent);
        if (wirkt <= 0) {
          this.stats.immun++;
          this.emit({ type: 'immun', id: hit.id, pathogen: hit.type, agent: pr.agent, x: hit.x, z: hit.z });
        } else {
          if (resistenz >= 0.6) this.emit({ type: 'resistent', id: hit.id, pathogen: hit.type, agent: pr.agent, resistenz, x: hit.x, z: hit.z });
          this.damage(hit, dmg, pr.agent);
        }
        continue;
      }
      if (pr.life > 0 && Math.hypot(pr.x, pr.z) < ARENA_RADIUS + 2) keep.push(pr);
    }
    this.projectiles = keep;
  }

  updatePickups(boy) {
    for (const pk of [...this.pickups]) {
      if (Math.hypot(pk.x - boy.x, pk.z - boy.z) > 1.8) continue;
      this.pickups = this.pickups.filter((q) => q !== pk);
      this.collected.add(pk.artefakt);
      const art = this.table.artefakte.find((a) => a.id === pk.artefakt);
      const changes = [];
      for (const [pid, delta] of Object.entries(art.wirkung)) {
        const p = this.entry(pid);
        if (!p || !delta || p.resistenzGegen[art.wirkstoff] === undefined) continue;
        const from = p.resistenzGegen[art.wirkstoff];
        p.resistenzGegen[art.wirkstoff] = from + delta;
        finalize(this.table);
        changes.push({ pathogen: pid, pathogenName: p.name, agent: art.wirkstoff, agentName: this.agent(art.wirkstoff)?.name, from, to: p.resistenzGegen[art.wirkstoff] });
      }
      this.emit({ type: 'artefakt', id: pk.id, artefakt: art.id, name: art.name, changes, table: this.table });
    }
  }

  clearWave() {
    const { table, changes } = mutate(this.table, this.usage);
    this.table = table;
    this.lastChanges = changes;
    this.projectiles = [];
    const last = this.wave >= this.waveCount - 1;
    this.emit({ type: 'welle-geschafft', index: this.wave, changes, table });
    if (last) {
      this.phase = 'sieg';
      this.emit({ type: 'sieg', infection: this.infection });
    } else {
      this.phase = 'mutation';
      this.phaseTimer = MUTATION_PAUSE;
      const unlocked = this.table.wirkstoffe.filter((a) => (a.freiAbWelle ?? 1) === this.wave + 2).map((a) => a.id);
      this.emit({ type: 'mutation', changes, next: this.wave + 1, unlocked });
    }
  }
}
