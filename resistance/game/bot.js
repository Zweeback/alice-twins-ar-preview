// RESISTANCE Stufe 1 · Autopilot. Spielt mit denselben Eingaben wie ein Mensch:
// Bewegungsvektor, Wirkstoffwahl, Feuer, Fieber-Puls. Genutzt fuer ?demo und die Tests.
import { damageFor, ARENA_RADIUS } from './rules.js';

/** Wirkstoff mit dem hoechsten effektiven Schaden gegen einen Pathogen-Typ (beruecksichtigt Resistenz). */
export function bestAgent(run, type) {
  let best = null, bestDmg = 0;
  for (const a of run.availableAgents()) {
    const { dmg } = damageFor(run.table, type, a.id);
    if (dmg > bestDmg) { best = a; bestDmg = dmg; }
  }
  return best;
}

export function botDecide(run, boy) {
  const out = { move: { x: 0, z: 0 }, agent: null, fire: false, pulse: false };
  const r = Math.hypot(boy.x, boy.z);
  if (run.phase !== 'welle') {
    if (r > 3) { out.move.x = -boy.x / r; out.move.z = -boy.z / r; }
    return out;
  }
  let near = null, nearD = Infinity, docked = 0, close = 0;
  for (const p of run.pathogens) {
    const d = Math.hypot(p.x - boy.x, p.z - boy.z);
    if (p.docked) docked++;
    if (d < run.table.puls.radius * 0.8) close++;
    if (d < nearD) { near = p; nearD = d; }
  }
  out.pulse = run.pulseCooldown <= 0 && (docked > 0 || close >= 3);
  let mx = 0, mz = 0;
  if (near) {
    const agent = bestAgent(run, near.type);
    out.agent = agent ? agent.id : null;
    out.fire = !!agent && nearD <= agent.reichweite;
    const dx = (near.x - boy.x) / (nearD || 1), dz = (near.z - boy.z) / (nearD || 1);
    if (nearD < 6) { mx -= dx; mz -= dz; mx += -dz * 0.6; mz += dx * 0.6; }
    else if (nearD > 11) { mx += dx; mz += dz; }
    else { mx += -dz * 0.5; mz += dx * 0.5; }
  }
  const pk = run.pickups[0];
  if (pk && (!near || nearD > 5)) {
    const dx = pk.x - boy.x, dz = pk.z - boy.z, d = Math.hypot(dx, dz) || 1;
    mx += (dx / d) * 1.5; mz += (dz / d) * 1.5;
  }
  if (r > ARENA_RADIUS - 6) { mx -= (boy.x / r) * 1.5; mz -= (boy.z / r) * 1.5; }
  const len = Math.hypot(mx, mz);
  if (len > 1e-3) { out.move.x = mx / len; out.move.z = mz / len; }
  return out;
}
