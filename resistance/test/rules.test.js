// node --test resistance/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Run, normalizeTable, damageFor, mutate, relax, DEFAULT_TABLE } from '../game/rules.js';
import { botDecide } from '../game/bot.js';

const mvp0 = {
  version: 'mvp-0',
  pathogens: [
    { id: 'bacterium', name: 'Bazillen-Rune (ᚦ)', resistenz: 0.35, tempo: 1.6, aggression: 0.25 },
    { id: 'virus', name: 'Viren-Siegel (ᛉ)', resistenz: 0.72, tempo: 2.4, aggression: 0.8 },
  ],
  artefakte: [{ id: 'penicillin-rune', name: 'Penicillin-Artefakt', wirkung: { bacterium: -0.2, virus: 0 } }],
};

function play(run, decide, seconds = 600) {
  const boy = { x: 0, z: 3 };
  const dt = 1 / 30;
  const events = [...run.start()];
  for (let i = 0; i < seconds / dt && run.phase !== 'sieg' && run.phase !== 'niederlage'; i++) {
    const d = decide(run, boy);
    if (d) {
      boy.x += d.move.x * 6.5 * dt; boy.z += d.move.z * 6.5 * dt;
      if (d.pulse) run.pulse(boy);
      if (d.fire && d.agent) run.fire(d.agent, boy);
    }
    events.push(...run.step(dt, boy));
  }
  return events;
}

test('alte mvp-0-Tabelle wird auf Stufe 1 gehoben und behaelt Namen/Tempo', () => {
  const t = normalizeTable(mvp0);
  assert.equal(t.version, 'stufe-1');
  assert.deepEqual(t.wirkstoffe.map((a) => a.id), ['penicillin', 'virostatikum', 'phage']);
  const b = t.pathogens.find((p) => p.id === 'bacterium');
  assert.equal(b.name, 'Bazillen-Rune (ᚦ)');
  assert.equal(b.tempo, 1.6);
  assert.equal(b.resistenz, Math.max(b.resistenzGegen.penicillin, b.resistenzGegen.phage));
  assert.equal(t.artefakte[0].wirkstoff, 'penicillin');
});

test('ausgelieferte JSON-Tabelle ist bereits vollstaendig im Stufe-1-Schema', () => {
  const raw = JSON.parse(readFileSync(new URL('../data/resistance-table.json', import.meta.url), 'utf8'));
  assert.deepEqual(normalizeTable(raw), raw);
});

test('Antibiotika wirken nicht gegen Viren; Schaden sinkt mit der Resistenz', () => {
  const t = normalizeTable(DEFAULT_TABLE);
  assert.equal(damageFor(t, 'virus', 'penicillin').dmg, 0);
  assert.equal(damageFor(t, 'bacterium', 'virostatikum').dmg, 0);
  const r = t.pathogens[0].resistenzGegen.penicillin;
  assert.ok(Math.abs(damageFor(t, 'bacterium', 'penicillin').dmg - 34 * (1 - r)) < 1e-9);
});

test('einseitiger Penicillin-Einsatz zuechtet Resistenz, ungenutzte Phagen bilden sich zurueck', () => {
  let t = normalizeTable(DEFAULT_TABLE);
  const start = { ...t.pathogens[0].resistenzGegen };
  for (let i = 0; i < 3; i++) t = mutate(t, { bacterium: { penicillin: 20 } }).table;
  const b = t.pathogens[0];
  assert.ok(b.resistenzGegen.penicillin > 0.75, `penicillin ${b.resistenzGegen.penicillin}`);
  assert.ok(b.resistenzGegen.penicillin <= t.mutation.max);
  assert.ok(b.resistenzGegen.phage < start.phage);
  assert.equal(b.resistenz, b.resistenzGegen.penicillin);
  assert.equal(t.generation, 3);
  // Fieber-Puls-Treffer verduennen den Selektionsdruck
  const mixed = mutate(normalizeTable(DEFAULT_TABLE), { virus: { virostatikum: 5, fieber: 5 } }).table;
  const pure = mutate(normalizeTable(DEFAULT_TABLE), { virus: { virostatikum: 5 } }).table;
  assert.ok(mixed.pathogens[1].resistenzGegen.virostatikum < pure.pathogens[1].resistenzGegen.virostatikum);
});

test('Ruhephase auf dem Deck senkt Resistenz Richtung Grundresistenz, nie darunter', () => {
  const base = normalizeTable(DEFAULT_TABLE);
  let t = mutate(base, { bacterium: { penicillin: 10 } }).table;
  for (let i = 0; i < 200; i++) t = relax(t, base).table;
  assert.equal(t.pathogens[0].resistenzGegen.penicillin, base.pathogens[0].resistenzGegen.penicillin);
  assert.equal(relax(base, base).changed, false);
});

test('falscher Wirkstoff: Treffer meldet IMMUN und richtet keinen Schaden an', () => {
  const run = new Run(DEFAULT_TABLE, { seed: 3 });
  run.start();
  const virus = run.spawnPathogen('virus', 0, -4);
  run.spawnQueue = [];
  const events = [];
  run.fire('penicillin', { x: 0, z: 0 });
  for (let i = 0; i < 20; i++) events.push(...run.step(1 / 30, { x: 0, z: 0 }));
  assert.ok(events.some((e) => e.type === 'immun' && e.id === virus.id));
  assert.equal(virus.hp, virus.maxHp);
});

test('unbehandelte Infektion: Bazillen teilen sich, Viren docken an, der Junge kollabiert', () => {
  const run = new Run(DEFAULT_TABLE, { seed: 5 });
  const events = play(run, () => null, 120);
  assert.equal(run.phase, 'niederlage');
  assert.ok(events.some((e) => e.type === 'andocken'));
  assert.ok(run.stats.teilungen + run.stats.replikationen > 0);
});

test('Autopilot schafft alle fuenf Wellen; Tabelle mutiert und Phagen werden frei', () => {
  const run = new Run(DEFAULT_TABLE, { seed: 7 });
  const events = play(run, botDecide);
  assert.equal(run.phase, 'sieg');
  assert.equal(events.filter((e) => e.type === 'welle-geschafft').length, 5);
  assert.ok(events.some((e) => e.type === 'mutation' && e.unlocked.includes('phage')));
  assert.ok(events.some((e) => e.type === 'artefakt'));
  assert.equal(run.table.generation, 5);
  assert.ok(run.table.pathogens[1].resistenzGegen.virostatikum > 0.4);
});

test('angedockte Viren blockieren keine Penicillin-Schuesse auf Bazillen', () => {
  const run = new Run(DEFAULT_TABLE, { seed: 9 });
  run.start();
  run.spawnQueue = [];
  const virus = run.spawnPathogen('virus', 1, 0);
  const bact = run.spawnPathogen('bacterium', 0, -8);
  bact.home = { x: 0, z: -8 }; bact.orbit = 0;
  virus.docked = true;
  virus.dockAngle = -Math.PI / 2; // sitzt genau in der Schusslinie
  const events = [];
  run.fire('penicillin', { x: 0, z: 0 });
  for (let i = 0; i < 30; i++) events.push(...run.step(1 / 30, { x: 0, z: 0 }));
  assert.ok(!events.some((e) => e.type === 'immun'));
  assert.ok(events.some((e) => e.type === 'treffer' && e.id === bact.id));
});

test('kaputte gespeicherte Tabelle wird typsicher repariert', () => {
  const t = normalizeTable({
    version: 'stufe-1',
    pathogens: [{ id: 'bacterium', name: 42, tempo: 'schnell', resistenzGegen: { penicillin: 'hoch', phage: 0.2 } }],
    wirkstoffe: [{ id: 'penicillin', name: null, taste: 1, freiAbWelle: 'x', wirkt: null }, { id: 'phage', zielsuchend: 'ja' }],
    puls: { name: {}, radius: Infinity },
  });
  const b = t.pathogens[0];
  assert.equal(b.name, DEFAULT_TABLE.pathogens[0].name);
  assert.equal(b.tempo, 1.6);
  assert.equal(b.resistenzGegen.penicillin, 0.35);
  assert.equal(b.resistenzGegen.phage, 0.2);
  const pen = t.wirkstoffe[0];
  assert.equal(pen.name, 'Penicillin-Rune');
  assert.equal(pen.taste, '1');
  assert.equal(pen.freiAbWelle, undefined);
  assert.deepEqual(pen.wirkt, { bacterium: 1, virus: 0 });
  assert.equal(t.wirkstoffe[2].zielsuchend, true);
  assert.equal(t.puls.name, 'Fieber-Puls');
  assert.equal(t.puls.radius, 5);
});
