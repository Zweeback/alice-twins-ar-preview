// RESISTANCE Stufe 1 · HUD (nur DOM, kein three.js). Alle Texte aus der Tabelle laufen
// ueber textContent, weil die Tabelle aus localStorage kommen und editiert sein kann.
import { damageFor } from './rules.js';

const $ = (id) => document.getElementById(id);
const GLYPH = { bacterium: 'ᚦ', virus: 'ᛉ' };

function h(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('data-')) n.setAttribute(k, v);
    else n[k] = v;
  }
  for (const c of children) if (c != null) n.append(c);
  return n;
}

// "Penicillin-Rune" -> "Penicillin" + "-Rune" (Zusatz wird auf schmalen Displays ausgeblendet)
function splitName(name) {
  const m = /^(.+?)([- ].*)$/.exec(name);
  return m ? [m[1], h('span', { className: 'long' }, m[2])] : [name];
}

export function createHud(cb) {
  const el = {
    infval: $('infval'), infbar: $('infbar'), wave: $('wave'), agents: $('agents'), fire: $('fire'),
    report: $('report'), pops: $('pops'), banner: $('banner'), bannerTitle: $('bannertitle'), bannerText: $('bannertext'),
    toast: $('toast'), missionStat: $('missionstat'), tablebody: $('tablebody'), tablejson: $('tablejson'),
    cut: $('cut'), copy: $('copyjson'), reset: $('resettable'),
  };
  const agentButtons = new Map();
  let pulseButton = null, reportOpen = false, bannerTimer = 0, toastTimer = 0;

  const blurAfter = (fn) => (e) => { fn(e); e.currentTarget.blur(); };

  function buildAgents(table) {
    el.agents.replaceChildren();
    agentButtons.clear();
    for (const a of table.wirkstoffe) {
      const eff = h('span', { className: 'eff' });
      const b = h('button', { type: 'button', tabIndex: -1, style: `--c:${a.farbe}` },
        h('b', {}, `${a.taste} `), ...splitName(a.name), eff, h('i', { className: 'cd' }));
      b.addEventListener('click', blurAfter(() => cb.onAgent(a.id)));
      agentButtons.set(a.id, { b, eff, agent: a });
      el.agents.append(b);
    }
    const eff = h('span', { className: 'eff' }, 'ohne Resistenz');
    const cd = h('i', { className: 'cd' });
    pulseButton = { b: h('button', { type: 'button', tabIndex: -1, className: 'pulse', style: '--c:#ff8a3c' },
      h('b', {}, `${table.puls.taste} `), ...splitName(table.puls.name), eff, cd), cd };
    pulseButton.b.addEventListener('click', blurAfter(() => cb.onPulse()));
    el.agents.append(pulseButton.b);
  }

  const fireOn = (e) => { e.preventDefault(); cb.onFire(true); };
  const fireOff = () => cb.onFire(false);
  el.fire.addEventListener('pointerdown', fireOn);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.fire.addEventListener(ev, fireOff);
  el.copy.addEventListener('click', blurAfter(() => cb.onCopy()));
  el.reset.addEventListener('click', blurAfter(() => cb.onReset()));

  function setLevel(level) {
    document.body.dataset.level = level;
    el.cut.textContent = level === 'deck' ? 'E · Abtauchen ⇣ Nano' : 'E · Auftauchen ⇡ Deck';
    if (level === 'deck') { el.report.style.display = 'none'; reportOpen = false; }
  }

  function banner(title, text = '', color = '#3fe3ff', ms = 1600) {
    el.bannerTitle.textContent = title;
    el.bannerTitle.style.color = color;
    el.bannerText.textContent = text;
    el.banner.style.display = 'block';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { el.banner.style.display = 'none'; }, ms);
  }

  function toast(text, ms = 3600) {
    el.toast.textContent = text;
    el.toast.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.style.display = 'none'; }, ms);
  }

  function pop(x, y, text, color) {
    if (el.pops.childElementCount > 28) el.pops.firstChild.remove();
    const n = h('div', { className: 'pop', style: `left:${x}px;top:${y}px;color:${color}` }, text);
    n.addEventListener('animationend', () => n.remove());
    el.pops.append(n);
  }

  function showReport({ index, waves, changes, unlocked, table }) {
    const rows = changes.length ? changes.map((c) => {
      const up = c.to > c.from;
      return h('div', { className: up ? 'up' : 'down' },
        `${up ? '▲' : '▼'} ${c.pathogenName} · ${c.agentName}  ${c.from.toFixed(2)} → ${c.to.toFixed(2)}`);
    }) : [h('div', {}, 'Kein Selektionsdruck – die Tabelle bleibt stabil.')];
    const neu = unlocked.map((id) => {
      const a = table.wirkstoffe.find((x) => x.id === id);
      return a ? h('div', { className: 'neu' }, `NEU: ${a.name} (${a.taste}) – dagegen gibt es kaum Resistenz.`) : null;
    });
    el.report.replaceChildren(
      h('h3', {}, `Welle ${index + 1}/${waves} gesäubert · Selektionsdruck`),
      ...rows, ...neu,
      h('div', { className: 'next', id: 'reportnext' }, ''),
    );
    el.report.style.display = 'block';
    reportOpen = true;
  }

  function effText(table, a) {
    return Object.entries(a.wirkt).filter(([, w]) => w > 0)
      .map(([pid]) => `${GLYPH[pid] || pid} ${Math.round((damageFor(table, pid, a.id).dmg / a.schaden) * 100)} %`).join(' ');
  }

  function update(s) {
    const inf = Math.round(s.infection);
    el.infval.textContent = `${inf} %`;
    el.infbar.style.width = `${Math.min(100, s.infection)}%`;
    el.infbar.classList.toggle('crit', s.infection > 70);
    const run = s.run;
    if (s.level === 'deck' || !run) {
      el.wave.textContent = `Rekord Welle ${s.progress.bestWave}/${s.waves} · Siege ${s.progress.wins} · Generation ${s.table?.generation ?? 0}`;
      el.missionStat.textContent = s.infection > s.floor + 0.5
        ? `Erholung: Auf dem Deck sinkt die Infektion bis ${s.floor} % – wer geschwächt abtaucht, kollabiert schneller.`
        : s.progress.wins
          ? `Lunge schon ${s.progress.wins}× gesäubert. Resistenz wandert mit – jeder neue Abstieg wird anders.`
          : `Die Infektion sitzt fest (min. ${s.floor} %). Nur der Abstieg hilft.`;
    } else if (run.phase === 'welle') {
      el.wave.textContent = `Welle ${run.wave + 1}/${run.waveCount} · Erreger ${run.remaining()} · ᚦ ${run.count('bacterium')} ᛉ ${run.count('virus')}`;
    } else if (run.phase === 'mutation') {
      el.wave.textContent = `Mutation · Welle ${run.wave + 2} in ${Math.ceil(run.phaseTimer)} s`;
    } else if (run.phase === 'sieg') el.wave.textContent = 'Lunge gesäubert';
    else if (run.phase === 'niederlage') el.wave.textContent = 'Kollaps';

    if (reportOpen) {
      const next = document.getElementById('reportnext');
      if (!run || run.phase !== 'mutation') { el.report.style.display = 'none'; reportOpen = false; }
      else if (next) next.textContent = `Nächste Welle in ${Math.ceil(run.phaseTimer)} s`;
    }

    const table = run ? run.table : s.table;
    if (!table) return;
    if (!agentButtons.size) buildAgents(table);
    for (const [id, { b, eff, agent }] of agentButtons) {
      const locked = run ? !run.isUnlocked(id) : (agent.freiAbWelle ?? 1) > 1;
      b.classList.toggle('sel', id === s.agent);
      b.classList.toggle('locked', locked);
      eff.textContent = locked ? `ab Welle ${agent.freiAbWelle}` : effText(table, agent);
    }
    if (pulseButton) {
      const cd = run ? run.pulseCooldown / table.puls.abklingzeit : 0;
      pulseButton.cd.style.width = `${Math.round((1 - cd) * 100)}%`;
      pulseButton.b.classList.toggle('ready', cd <= 0);
    }
  }

  function renderTable(table, base) {
    if (!table) return;
    const agents = table.wirkstoffe;
    const t = h('table');
    const head = t.insertRow();
    for (const txt of ['Erreger', ...agents.map((a) => `vs ${a.name.split(/[- ]/)[0]}`), 'Tempo', 'Aggr.']) head.append(h('th', {}, txt));
    for (const p of table.pathogens) {
      const row = t.insertRow();
      row.insertCell().textContent = p.name;
      for (const a of agents) {
        const td = row.insertCell();
        if ((a.wirkt[p.id] ?? 0) <= 0) { td.textContent = 'immun'; td.className = 'na'; continue; }
        const r = p.resistenzGegen[a.id] ?? 0;
        const b0 = base?.pathogens.find((x) => x.id === p.id)?.resistenzGegen[a.id] ?? r;
        td.textContent = `${r.toFixed(2)}${r > b0 + 0.004 ? ' ▲' : r < b0 - 0.004 ? ' ▼' : ''}`;
        if (r >= 0.6) td.className = 'hot';
      }
      row.insertCell().textContent = Number(p.tempo).toFixed(1);
      row.insertCell().textContent = Number(p.aggression).toFixed(2);
    }
    const note = h('div', { className: 'tnote' },
      `Generation ${table.generation} · Resistenz macht Erreger schneller (Tempo × (0,6 + Resistenz)) und Wirkstoffe schwächer (Schaden × (1 − Resistenz)).`);
    el.tablebody.replaceChildren(t, note);
    el.tablejson.textContent = JSON.stringify(table, null, 2);
  }

  return { setLevel, update, banner, toast, pop, showReport, renderTable, buildAgents };
}
