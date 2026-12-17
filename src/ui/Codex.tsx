import { useMemo, useState } from 'react';
import { expectedDamage, woundNeed, woundRule } from '../game/combat';
import { DATASHEETS, FACTION_UNITS, FACTIONS, WEAPONS } from '../game/data/factions';
import { ABILITY_INFO, PHASE_INFO, STAT_INFO, STRATAGEMS, WOUND_TABLE_TEXT } from '../game/data/glossary';
import { newUnit } from '../game/engine';
import type { FactionId, GameState, WeaponAbilityKind } from '../game/types';
import { useStore } from '../store';

const SECTIONS = [
  { id: 'basics', t: 'The Basics' },
  { id: 'turn', t: 'The Battle Round' },
  { id: 'move', t: 'Movement' },
  { id: 'attack', t: 'The Attack Sequence' },
  { id: 'calc', t: 'Odds Calculator' },
  { id: 'los', t: 'Line of Sight & Cover' },
  { id: 'charge', t: 'Charge & Fight' },
  { id: 'obj', t: 'Objectives & Victory' },
  { id: 'cmd', t: 'Command & Stratagems' },
  { id: 'kw', t: 'Weapon Abilities' },
];

function WoundCalc() {
  const [S, setS] = useState(4);
  const [T, setT] = useState(4);
  const need = woundNeed(S, T);
  return (
    <div className="card">
      <div className="calc">
        <div>
          <label>Strength (S): {S}</label>
          <input type="range" min={1} max={14} value={S} onChange={(e) => setS(Number(e.target.value))} />
          <label>Toughness (T): {T}</label>
          <input type="range" min={1} max={12} value={T} onChange={(e) => setT(Number(e.target.value))} />
          <div className="big-number">{need}+</div>
          <p className="muted" style={{ textAlign: 'center', marginTop: 0 }}>
            {woundRule(S, T)} → {Math.round(((7 - need) / 6) * 100)}% per roll
          </p>
        </div>
        <table className="wound-table">
          <thead>
            <tr>
              <th>Comparison</th>
              <th>Wound roll</th>
            </tr>
          </thead>
          <tbody>
            {WOUND_TABLE_TEXT.map((r) => (
              <tr key={r.cond} className={r.need === need ? 'hit' : ''}>
                <td>{r.cond}</td>
                <td>{r.need}+</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const FAKE: GameState = {
  units: [],
  terrain: [],
} as unknown as GameState;

function OddsCalc() {
  const all = Object.values(DATASHEETS);
  const [aId, setA] = useState('oathsworn');
  const [tId, setT] = useState('skitterlings');
  const [cover, setCover] = useState(false);
  const [stationary, setStationary] = useState(true);
  const [half, setHalf] = useState(false);
  const [charged, setCharged] = useState(false);
  const a = useMemo(() => ({ ...newUnit('a', aId, 0), moved: stationary ? ('stationary' as const) : ('normal' as const), charged }), [aId, stationary, charged]);
  const t = useMemo(() => newUnit('t', tId, 1), [tId]);
  const rows = DATASHEETS[aId].weapons.map((id) => {
    const w = WEAPONS[id];
    const e = expectedDamage(FAKE, { attacker: a, target: t, weapon: w, attackers: DATASHEETS[aId].models, halfRange: half && w.type === 'ranged' ? DATASHEETS[aId].models : 0, cover: cover && w.type === 'ranged', visible: true });
    return { w, e };
  });
  const sel = (v: string, set: (s: string) => void) => (
    <select className="input" value={v} onChange={(e) => set(e.target.value)}>
      {(Object.keys(FACTIONS) as FactionId[]).map((f) => (
        <optgroup key={f} label={FACTIONS[f].name}>
          {FACTION_UNITS[f].map((id) => (
            <option key={id} value={id}>
              {DATASHEETS[id].name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
  void all;
  return (
    <div className="card">
      <div className="calc">
        <div>
          <label>Attacking unit</label>
          {sel(aId, setA)}
        </div>
        <div>
          <label>Target unit</label>
          {sel(tId, setT)}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '12px 0', fontSize: 13 }}>
        <label><input type="checkbox" checked={stationary} onChange={(e) => setStationary(e.target.checked)} /> Attacker remained stationary</label>
        <label><input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} /> Within half range</label>
        <label><input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} /> Target in cover</label>
        <label><input type="checkbox" checked={charged} onChange={(e) => setCharged(e.target.checked)} /> Attacker charged</label>
      </div>
      <table className="wound-table">
        <thead>
          <tr>
            <th style={{ textAlign: 'left' }}>Weapon (whole unit)</th>
            <th>Attacks</th>
            <th>Hits</th>
            <th>Wounds</th>
            <th>Unsaved</th>
            <th>Damage</th>
            <th>Models slain</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ w, e }) => (
            <tr key={w.id}>
              <td style={{ textAlign: 'left' }}>
                {w.name} <span className="muted">({w.type})</span>
              </td>
              <td>{e.attacks.toFixed(1)}</td>
              <td>{(e.attacks * e.pHit).toFixed(1)}</td>
              <td>{(e.attacks * e.pWound).toFixed(1)}</td>
              <td>{(e.attacks * e.pUnsaved).toFixed(1)}</td>
              <td>{e.damage.toFixed(1)}</td>
              <td>
                <b style={{ color: 'var(--gold-2)' }}>{e.slain.toFixed(1)}</b> / {DATASHEETS[tId].models}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted" style={{ fontSize: 12.5 }}>
        These are averages — the dice will often surprise you! Try comparing a high-Strength weapon against a swarm, and a many-shot weapon against a monster.
      </p>
    </div>
  );
}

export function Codex() {
  const setScreen = useStore((s) => s.setScreen);
  const [sec, setSec] = useState('basics');
  const go = (id: string) => {
    setSec(id);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <button className="btn ghost" onClick={() => setScreen('menu')}>
            ◂ Back
          </button>
          <h1>Rules Codex</h1>
        </div>
        <div className="codex-grid">
          <nav className="codex-nav">
            {SECTIONS.map((s) => (
              <button key={s.id} className={sec === s.id ? 'on' : ''} onClick={() => go(s.id)}>
                {s.t}
              </button>
            ))}
          </nav>
          <div className="codex-body">
            <section className="section" id="sec-basics">
              <h2>The Basics</h2>
              <p>
                Two armies of <b>units</b> battle on a 44" × 30" battlefield. Each unit is one or more <b>models</b> that move and fight together. Every unit has a{' '}
                <b>datasheet</b> listing its characteristics, weapons and abilities.
              </p>
              <div className="grid3">
                {Object.entries(STAT_INFO).map(([k, v]) => (
                  <div className="card" key={k}>
                    <b style={{ color: 'var(--gold-2)' }}>
                      {v.short} — {v.name}
                    </b>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>{v.text}</p>
                  </div>
                ))}
              </div>
              <h3>Dice</h3>
              <p>
                Everything is decided with six-sided dice. <b>D6</b> means one die, <b>2D6</b> means two added together, <b>D3</b> is a D6 halved (rounding up). "3+" means
                you need to roll 3 or more. An <b>unmodified</b> roll of 1 always fails and an unmodified 6 always succeeds — that 6 is a <b>Critical</b> roll and triggers
                special abilities. Modifiers to Hit and Wound rolls can never be more than +1 or -1 in total.
              </p>
              <h3>Measuring</h3>
              <p>All distances are in inches and measured between the closest edges of the units' bases. The board has a faint 1" grid with stronger lines every 6".</p>
            </section>

            <section className="section" id="sec-turn">
              <h2>The Battle Round</h2>
              <p>The battle lasts 5 battle rounds. In each round, both players take one full turn. Each turn has five phases:</p>
              <div className="flow">
                {(['command', 'movement', 'shooting', 'charge', 'fight'] as const).map((p, i) => (
                  <div key={p} style={{ display: 'contents' }}>
                    {i > 0 && <div className="arrow">▸</div>}
                    <div className="fstep">
                      <b>{PHASE_INFO[p].title}</b>
                      {PHASE_INFO[p].summary}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="section" id="sec-move">
              <h2>Movement</h2>
              <ul>
                {PHASE_INFO.movement.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
                <li>
                  <b>Terrain:</b> infantry can walk through ruins; Monsters and Vehicles cannot enter them. Nobody can cross impassable rocks — except units with <b>FLY</b>,
                  which also pass over enemy units.
                </li>
              </ul>
            </section>

            <section className="section" id="sec-attack">
              <h2>The Attack Sequence</h2>
              <p>Shooting and melee both use the same four steps. Each attack is resolved separately:</p>
              <div className="flow">
                <div className="fstep">
                  <b>1 · Hit</b>Roll a D6 per attack. Equal or beat the weapon's BS (shooting) or WS (melee).
                </div>
                <div className="arrow">▸</div>
                <div className="fstep">
                  <b>2 · Wound</b>Compare Strength to the target's Toughness (table below) and roll for each hit.
                </div>
                <div className="arrow">▸</div>
                <div className="fstep">
                  <b>3 · Save</b>The defender rolls for each wound: Save + AP. An invulnerable save ignores AP.
                </div>
                <div className="arrow">▸</div>
                <div className="fstep">
                  <b>4 · Damage</b>Each failed save inflicts the weapon's Damage on one model. Excess damage is lost.
                </div>
              </div>
              <h3>The Wound Table — try it</h3>
              <WoundCalc />
              <h3>Example</h3>
              <p>
                Five Oathsworn Wardens fire their Cinder Rifles (A2, BS3+, S4, AP-1, D1) at Skitterlings (T3, Sv5+). That's 10 attacks. About 2 in 3 hit (≈6.7). Strength 4 beats
                Toughness 3, so they wound on 3+ (≈4.4 wounds). AP-1 turns the 5+ save into 6+, so only 1 in 6 is saved — roughly 3.7 Skitterlings die.
              </p>
            </section>

            <section className="section" id="sec-calc">
              <h2>Odds Calculator</h2>
              <OddsCalc />
            </section>

            <section className="section" id="sec-los">
              <h2>Line of Sight & Cover</h2>
              <p>
                A model can shoot a target only if it can <b>see</b> it. On this battlefield, the dashed footprint of a <b>ruin</b> blocks sight <i>through</i> it, but units
                standing inside a ruin can see and be seen. <b>Rocks</b> block sight completely. Huge models (the biggest vehicles and monsters) can see — and be seen — over
                terrain.
              </p>
              <p>
                A target has the <b>Benefit of Cover</b> if it stands inside a ruin or crater, or if the line between the units crosses terrain. Cover adds +1 to its armour save
                (not to invulnerable saves). Units with a 3+ save or better don't get cover against AP0 weapons.
              </p>
            </section>

            <section className="section" id="sec-charge">
              <h2>Charge & Fight</h2>
              <ul>
                {PHASE_INFO.charge.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
                {PHASE_INFO.fight.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
                <li>Units in Engagement Range can't shoot (except Pistols) and can only Fall Back in the Movement phase.</li>
              </ul>
            </section>

            <section className="section" id="sec-obj">
              <h2>Objectives & Victory</h2>
              <p>
                Five objective markers sit on the battlefield. A player controls a marker if the total <b>OC</b> of their models within 3" is higher than the opponent's. From
                round 2, at the end of your Command phase you score <b>5 VP per objective you control</b> (max 15 per turn). After 5 rounds, the player with the most VP wins — or
                you win instantly if the enemy army is wiped out.
              </p>
              <p className="muted">Tip: a ten-model swarm with OC2 has 20 OC. Kill or Battle-shock it before trying to take its objective!</p>
            </section>

            <section className="section" id="sec-cmd">
              <h2>Command & Stratagems</h2>
              <p>{PHASE_INFO.command.steps.join(' ')}</p>
              <div className="grid2">
                {STRATAGEMS.map((s) => (
                  <div className="card" key={s.id}>
                    <b style={{ color: 'var(--gold-2)' }}>
                      {s.name} — {s.cp} CP
                    </b>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {s.phase} phase
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                      <i>{s.when}</i> {s.effect}
                    </p>
                  </div>
                ))}
              </div>
              <p className="muted">Each Stratagem can be used once per phase. Battle-shocked units can't be targeted by Stratagems (except Hold Fast!).</p>
            </section>

            <section className="section" id="sec-kw">
              <h2>Weapon Abilities</h2>
              <div className="grid2">
                {(Object.keys(ABILITY_INFO) as WeaponAbilityKind[]).map((k) => (
                  <div className="card" key={k}>
                    <b style={{ color: 'var(--gold-2)' }}>{ABILITY_INFO[k].name}</b>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>{ABILITY_INFO[k].text}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
