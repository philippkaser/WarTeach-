import { useState } from 'react';
import { chargeChance } from '../game/ai';
import { attackCount, computeMods, expectedDamage, meleeWeapons, rangedWeapons, woundRule } from '../game/combat';
import { DATASHEETS, FACTIONS } from '../game/data/factions';
import { PHASE_INFO, STRATAGEMS } from '../game/data/glossary';
import {
  belowHalf,
  canFight,
  chargeNeed,
  edgeDist,
  engagedEnemies,
  expectedActor,
  fightEligible,
  findUnit,
  getDs,
  getWeapon,
  hasAbility,
  hasKeyword,
  isEngaged,
  objectiveControl,
  onBoard,
  shotInfo,
  stratUsed,
  unitCanCharge,
  unitCanShoot,
  visibility,
} from '../game/queries';
import { TURN_PHASES, type GameState, type PlayerId, type UnitState, type Weapon } from '../game/types';
import { useStore } from '../store';
import { PLAYER_COLORS } from './theme';
import { Tip } from './Tooltip';
import { DatasheetBody } from './UnitCard';

const pct = (p: number) => `${Math.round(Math.min(1, Math.max(0, p)) * 100)}%`;

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function Score({ g, p }: { g: GameState; p: PlayerId }) {
  const pl = g.players[p];
  const f = FACTIONS[pl.faction];
  const held = objectiveControl(g).filter((o) => o.owner === p).length;
  const active = g.phase !== 'gameover' && (g.phase === 'deploy' ? g.deployNext === p : g.active === p);
  return (
    <div className={`score panel ${active ? 'active' : ''}`} style={{ color: PLAYER_COLORS[p], flexDirection: p === 1 ? 'row-reverse' : 'row' }}>
      <span className="player-dot" />
      <div className="who" style={{ textAlign: p === 1 ? 'right' : 'left', color: 'var(--text)' }}>
        <b>{pl.name}</b>
        <span>
          {f.name} · holds {held} obj.
        </span>
      </div>
      <Tip as="div" className="cp" tip={<><b>Command Points</b><br />Spend CP on Stratagems. Both players gain 1 CP in every Command phase.</>}>
        <b>{pl.cp}</b>
        <span>CP</span>
      </Tip>
      <Tip as="div" className="vp" tip={<><b>Victory Points</b><br />From round 2, score 5 VP per objective you control in your Command phase (max 15). Most VP after 5 rounds wins.</>}>
        <b>{pl.vp}</b>
        <span>VP</span>
      </Tip>
    </div>
  );
}

export function TopBar({ g }: { g: GameState }) {
  const idx = TURN_PHASES.indexOf(g.phase);
  return (
    <div className="topbar">
      <Score g={g} p={0} />
      <div className="phase-track panel">
        <div className="round">{g.phase === 'deploy' ? 'DEPLOYMENT' : g.phase === 'gameover' ? 'BATTLE OVER' : `ROUND ${g.round} / ${g.maxRounds}`}</div>
        <div className="phase-pills">
          {TURN_PHASES.map((ph, i) => (
            <Tip key={ph} className={`phase-pill ${ph === g.phase ? 'on' : i < idx ? 'done' : ''}`} tip={<><b>{PHASE_INFO[ph].title}</b><br />{PHASE_INFO[ph].summary}</>}>
              {ph}
            </Tip>
          ))}
        </div>
      </div>
      <Score g={g} p={1} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Unit panel + attack preview
// ---------------------------------------------------------------------------

function ModelPips({ u }: { u: UnitState }) {
  const ds = getDs(u);
  const pips = [];
  for (let i = 0; i < u.startModels; i++) {
    const w = u.wounds[i];
    const dead = w === undefined;
    pips.push(
      <div key={i} className={`model-pip ${dead ? 'dead' : ''}`}>
        {Array.from({ length: Math.min(ds.stats.W, 14) }, (_, k) => (
          <i key={k} className={!dead && k >= w ? 'lost' : ''} />
        ))}
      </div>,
    );
  }
  return <div className="models">{pips}</div>;
}

function StatusChips({ g, u }: { g: GameState; u: UnitState }) {
  const chips: { t: string; c: string; tip: string }[] = [];
  if (u.battleShocked) chips.push({ t: '⚡ Battle-shocked', c: 'bad', tip: 'OC is 0 and Stratagems cannot target this unit until its next Command phase.' });
  if (onBoard(u) && g.phase !== 'deploy' && isEngaged(g, u)) chips.push({ t: '⚔ Engaged', c: 'warn', tip: 'Within 1" of an enemy. It can only Fall Back or stay, and can only fire Pistols.' });
  if (belowHalf(u)) chips.push({ t: 'Below half', c: 'warn', tip: 'Must take a Battle-shock test in its Command phase.' });
  if (u.owner === g.active && g.phase !== 'deploy') {
    if (u.moved === 'advance') chips.push({ t: 'Advanced', c: 'gold', tip: 'Cannot charge; only ASSAULT weapons can shoot.' });
    if (u.moved === 'fallback') chips.push({ t: 'Fell back', c: 'gold', tip: 'Cannot shoot or charge this turn.' });
    if (u.moved === 'stationary' || (u.moveDone && u.moved === 'none')) chips.push({ t: 'Stationary', c: 'good', tip: 'HEAVY weapons get +1 to Hit.' });
    if (u.moved === 'normal') chips.push({ t: 'Moved', c: 'gold', tip: 'Made a Normal move this turn.' });
    if (u.shotDone && rangedWeapons(u).length) chips.push({ t: 'Has shot', c: '', tip: '' });
    if (u.charged) chips.push({ t: 'Charged!', c: 'good', tip: 'Fights first this turn. LANCE weapons get +1 to Wound.' });
  }
  if (u.fought && g.phase === 'fight') chips.push({ t: 'Has fought', c: '', tip: '' });
  if (!chips.length) return null;
  return (
    <div className="status-row">
      {chips.map((c) => (
        <Tip key={c.t} className={`chip ${c.c}`} tip={c.tip || c.t}>
          {c.t}
        </Tip>
      ))}
    </div>
  );
}

function PreviewRows({ g, a, t, w, info }: { g: GameState; a: UnitState; t: UnitState; w: Weapon; info: { attackers: number; halfRange: number; cover: boolean; visible: boolean } }) {
  const ctx = { attacker: a, target: t, weapon: w, ...info };
  const e = expectedDamage(g, ctx);
  const mods = computeMods(g, ctx);
  const ac = attackCount(ctx);
  const tds = getDs(t);
  const spray = w.abilities.some((x) => x.kind === 'spray');
  const hitNeed = Math.max(2, Math.min(6, w.skill - mods.hitMod));
  const woundNeed = Math.max(2, Math.min(6, mods.woundBase - mods.woundMod));
  return (
    <div className="preview">
      <h5>
        {w.name} → {tds.name}
      </h5>
      <div className="pv-note" style={{ marginTop: 0 }}>
        {ac.text} ≈ <b>{e.attacks.toFixed(e.attacks % 1 ? 1 : 0)} attacks</b>
      </div>
      <div className="pv-row">
        <span className="lbl">Hit {spray ? 'auto' : `${hitNeed}+`}</span>
        <div className="pv-bar">
          <div style={{ width: pct(spray ? 1 : (7 - hitNeed) / 6) }} />
        </div>
        <span className="val">{spray ? '100%' : pct((7 - hitNeed) / 6)}</span>
      </div>
      <div className="pv-row">
        <span className="lbl">Wound {woundNeed}+</span>
        <div className="pv-bar">
          <div style={{ width: pct((7 - woundNeed) / 6) }} />
        </div>
        <span className="val">{pct((7 - woundNeed) / 6)}</span>
      </div>
      <div className="pv-row">
        <span className="lbl">Save {mods.saveNeed >= 7 ? '—' : `${mods.saveNeed}+`}</span>
        <div className="pv-bar">
          <div style={{ width: pct(mods.saveNeed >= 7 ? 1 : 1 - (7 - mods.saveNeed) / 6), background: 'linear-gradient(90deg,#7a2a22,#ff6a5a)' }} />
        </div>
        <span className="val" title="chance the save fails">{pct(mods.saveNeed >= 7 ? 1 : 1 - (7 - mods.saveNeed) / 6)}</span>
      </div>
      <div className="pv-note">
        {woundRule(w.strength, tds.stats.T)}. {mods.saveNotes.join(', ')}.{' '}
        {[...mods.hitNotes, ...mods.woundNotes, mods.rerollHit1 ?? '', mods.rerollWound.note ?? '', mods.dmgNote ?? ''].filter(Boolean).join(' · ')}
      </div>
      <div className="pv-total">
        <span>Expected damage</span>
        <span>
          <b>{e.damage.toFixed(1)}</b> ≈ {e.slain.toFixed(1)} model{e.slain >= 0.95 && e.slain < 1.05 ? '' : 's'} slain
        </span>
      </div>
    </div>
  );
}

function AttackPreview({ g, a, t }: { g: GameState; a: UnitState; t: UnitState }) {
  const weaponSel = useStore((s) => s.weaponSel);
  const meleeSel = useStore((s) => s.meleeWeapon);
  if (g.phase === 'shooting') {
    const ws = rangedWeapons(a).filter((w) => weaponSel.includes(w.id) && !a.firedWeapons.includes(w.id));
    if (a.shotDone) return <div className="preview pv-note">This unit has already shot this phase.</div>;
    if (!ws.length) return <div className="preview pv-note">Tick a weapon below to see the odds.</div>;
    return (
      <>
        {ws.map((w) => {
          const info = shotInfo(g, a, t, w);
          if (!info.ok)
            return (
              <div key={w.id} className="preview">
                <h5>{w.name}</h5>
                <div className="pv-note" style={{ color: 'var(--bad)' }}>
                  ✖ {info.reason}
                </div>
              </div>
            );
          return <PreviewRows key={w.id} g={g} a={a} t={t} w={w} info={info} />;
        })}
      </>
    );
  }
  if (g.phase === 'charge') {
    const why = unitCanCharge(g, a);
    if (why) return <div className="preview pv-note">✖ {why}</div>;
    const d = edgeDist(a, t);
    if (d > 12) return <div className="preview pv-note">✖ Target is {d.toFixed(1)}" away — must be within 12" to charge.</div>;
    const need = chargeNeed(a, t);
    const bonus = hasAbility(a, 'ferocious') ? 1 : 0;
    const mw = meleeWeapons(a)[0];
    return (
      <>
        <div className="preview">
          <h5>Charge {getDs(t).name}</h5>
          <div className="pv-row">
            <span className="lbl">Need {need}+</span>
            <div className="pv-bar">
              <div style={{ width: pct(chargeChance(need, bonus)) }} />
            </div>
            <span className="val">{pct(chargeChance(need, bonus))}</span>
          </div>
          <div className="pv-note">
            {d.toFixed(1)}" gap. Roll 2D6{bonus ? ' +1' : ''} — you need to move {Math.max(0, d - 1).toFixed(1)}" to reach Engagement Range (1").
          </div>
        </div>
        {mw && <PreviewRows g={g} a={{ ...a, charged: true }} t={t} w={mw} info={{ attackers: a.wounds.length, halfRange: 0, cover: false, visible: true }} />}
      </>
    );
  }
  if (g.phase === 'fight') {
    if (!engagedEnemies(g, a).some((e) => e.id === t.id)) return <div className="preview pv-note">✖ Not in Engagement Range of this unit.</div>;
    const ws = meleeWeapons(a).filter((w) => !meleeSel || w.id === meleeSel);
    return (
      <>
        {ws.map((w) => (
          <PreviewRows key={w.id} g={g} a={a} t={t} w={w} info={{ attackers: a.wounds.length, halfRange: 0, cover: false, visible: true }} />
        ))}
      </>
    );
  }
  return null;
}

export function UnitPanel({ g }: { g: GameState }) {
  const selectedId = useStore((s) => s.selectedId);
  const hoverId = useStore((s) => s.hoverUnitId);
  const weaponSel = useStore((s) => s.weaponSel);
  const meleeSel = useStore((s) => s.meleeWeapon);
  const toggleWeapon = useStore((s) => s.toggleWeapon);
  const setMelee = useStore((s) => s.setMeleeWeapon);
  const seats = useStore((s) => s.seats);
  const coach = useStore((s) => s.settings.coach);
  const sel = findUnit(g, selectedId);
  const hov = findUnit(g, hoverId);
  const shown = sel ?? hov;
  if (!shown) return null;
  const ds = getDs(shown);
  const f = FACTIONS[ds.faction];
  const actor = expectedActor(g);
  const mineActive = sel && shown.id === sel.id && actor !== null && sel.owner === actor && seats.includes(actor);
  // Preview against the hovered enemy — in the Fight phase, default to an enemy this unit is actually fighting.
  let target = sel && hov && hov.owner !== sel.owner ? hov : null;
  if (sel && mineActive && g.phase === 'fight' && onBoard(sel)) {
    const engaged = engagedEnemies(g, sel);
    if (engaged.length && (!target || !engaged.some((e) => e.id === target!.id))) target = engaged[0];
  }
  const comparing = sel && target && mineActive && ['shooting', 'charge', 'fight'].includes(g.phase);

  const rowState = (w: Weapon) => {
    if (!mineActive) return {};
    if (g.phase === 'shooting' && w.type === 'ranged') {
      const fired = shown.firedWeapons.includes(w.id);
      return { checkbox: !fired, selected: weaponSel.includes(w.id) && !fired, done: fired || shown.shotDone, onClick: fired ? undefined : () => toggleWeapon(w.id) };
    }
    if (g.phase === 'fight' && w.type === 'melee') {
      return { checkbox: true, selected: meleeSel === w.id, onClick: () => setMelee(w.id) };
    }
    return {};
  };

  return (
    <div className="unit-panel panel">
      <div className="up-head">
        <div className="stripe" style={{ background: PLAYER_COLORS[shown.owner] }} />
        <h3>{ds.name}</h3>
        <div className="sub">
          <span style={{ color: f.colors.glow }}>{f.name}</span>·<span>{ds.role}</span>·<span>{ds.points} pts</span>·
          <span style={{ color: PLAYER_COLORS[shown.owner] }}>{g.players[shown.owner].name}</span>
        </div>
        <ModelPips u={shown} />
        <StatusChips g={g} u={shown} />
      </div>
      {comparing && (
        <div className="up-section">
          <h4>ATTACK PREVIEW · vs {getDs(target!).name}</h4>
          <AttackPreview g={g} a={sel!} t={target!} />
        </div>
      )}
      <DatasheetBody ds={ds} rowState={rowState} showTip={coach} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Coach (contextual help)
// ---------------------------------------------------------------------------

export function Coach({ g }: { g: GameState }) {
  const coach = useStore((s) => s.settings.coach);
  const update = useStore((s) => s.updateSettings);
  const seats = useStore((s) => s.seats);
  const selectedId = useStore((s) => s.selectedId);
  const mode = useStore((s) => s.mode);
  if (!coach) {
    return (
      <button className="icon-btn left2 panel" title="Show the coach" onClick={() => update({ coach: true })}>
        ?
      </button>
    );
  }
  const info = PHASE_INFO[g.phase];
  const actor = expectedActor(g);
  const myTurn = actor !== null && seats.includes(actor);
  const sel = findUnit(g, selectedId);
  const selMine = sel && actor !== null && sel.owner === actor && myTurn;
  let now: React.ReactNode = null;
  if (g.phase === 'gameover') now = null;
  else if (!myTurn) now = <>Your opponent is acting. {mode === 'ai' ? 'Watch the dice tray to see how their attacks resolve.' : ''}</>;
  else if (g.phase === 'deploy') now = <>Pick a unit in the bar below, then <b>click inside your glowing zone</b>. Melee units up front, long-range guns at the back.</>;
  else if (g.phase === 'command') {
    const pending = g.units.filter((u) => u.owner === actor && onBoard(u) && u.shockTestPending).length;
    now = pending ? <>{pending} unit(s) must take a <b>Battle-shock test</b>. Roll them, then end the phase.</> : <>Nothing to test. <b>End the Command phase</b> to score objectives and move on.</>;
  } else if (g.phase === 'movement') {
    if (!selMine) now = <>Click one of your units. Units with a <b>bright ring</b> haven't moved yet.</>;
    else if (sel!.moveDone) now = <>This unit has moved. Select another, or end the phase.</>;
    else if (isEngaged(g, sel!)) now = <>This unit is in combat. Click outside the red zones to <b>Fall Back</b> (it then can't shoot or charge), or let it stay and fight.</>;
    else now = <><b>Click inside the green circle</b> to move. Red zones are enemy Engagement Range — you can't end a move there. The faint outer ring shows the best possible Advance.</>;
  } else if (g.phase === 'shooting') {
    if (!selMine) now = <>Select a unit to shoot with. Then <b>hover an enemy</b> to see line of sight and the odds.</>;
    else {
      const why = unitCanShoot(g, sel!);
      now = why ? <>{why}. Pick another unit.</> : <>Tick weapons in the datasheet (right), <b>hover a target</b> for a preview, then <b>click it to fire</b>. A yellow line means the target is in cover.</>;
    }
  } else if (g.phase === 'charge') {
    if (!selMine) now = <>Select a unit within 12" of an enemy to try a charge — or end the phase.</>;
    else {
      const why = unitCanCharge(g, sel!);
      now = why ? <>{why}.</> : <>Hover an enemy inside the yellow 12" ring to see the roll you need, then <b>click it to charge</b>.</>;
    }
  } else if (g.phase === 'fight') {
    const f = g.fight;
    if (f && f.picker !== null) {
      const el = fightEligible(g, f.picker, f.step);
      now = (
        <>
          {f.step === 'first' ? <b>Fights First: </b> : <b>Remaining combats: </b>}
          select one of your units in combat ({el.length} left), then <b>click an engaged enemy</b>.
        </>
      );
    } else now = <>All fights are done. <b>End the Fight phase</b> to finish your turn.</>;
  }
  return (
    <div className="coach panel">
      <button className="x" title="Hide coach" onClick={() => update({ coach: false })}>
        ×
      </button>
      <h3>{info.title}</h3>
      <p>{info.summary}</p>
      <ul>
        {info.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {now && <div className="now">👉 {now}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Action bar
// ---------------------------------------------------------------------------

function Strat({ id }: { id: string }) {
  const s = STRATAGEMS.find((x) => x.id === id)!;
  return (
    <>
      <b>{s.name}</b> ({s.cp} CP)
      <br />
      <i>{s.when}</i>
      <br />
      {s.effect}
    </>
  );
}

export function ActionBar({ g }: { g: GameState }) {
  const dispatch = useStore((s) => s.dispatch);
  const seats = useStore((s) => s.seats);
  const selectedId = useStore((s) => s.selectedId);
  const deployId = useStore((s) => s.deployId);
  const setDeployId = useStore((s) => s.setDeployId);
  const targeting = useStore((s) => s.targeting);
  const setTargeting = useStore((s) => s.setTargeting);
  const playing = useStore((s) => s.playing);
  const select = useStore((s) => s.select);
  const mode = useStore((s) => s.mode);
  const actor = expectedActor(g);
  const myTurn = actor !== null && seats.includes(actor);
  const sel = findUnit(g, selectedId);
  const selMine = sel && actor !== null && sel.owner === actor && myTurn;
  const cp = actor !== null ? g.players[actor].cp : 0;
  const content: React.ReactNode[] = [];

  if (g.phase === 'gameover') return null;

  if (!myTurn) {
    // Counter-strike is available to the non-picking player in the fight phase.
    const f = g.fight;
    const other = seats.find((p) => p !== actor);
    if (g.phase === 'fight' && f && f.picker !== null && other !== undefined && mode !== 'online') {
      /* hot-seat handles both seats; nothing to do */
    }
    return (
      <div className="actionbar panel">
        <div className="waiting">
          <div className="spinner" />
          {mode === 'online' ? 'Waiting for your opponent…' : `${g.players[actor ?? 0].name} is thinking…`}
        </div>
      </div>
    );
  }

  const end = (label: string, primary = true) => (
    <button key="end" className={`btn ${primary ? 'primary' : ''}`} disabled={!!playing} onClick={() => dispatch(g.phase === 'command' ? { type: 'endCommand' } : { type: 'endPhase' })}>
      {label} ▸
    </button>
  );

  switch (g.phase) {
    case 'deploy': {
      const mine = g.units.filter((u) => u.owner === actor && !u.deployed);
      content.push(
        <div key="dl" className="deploy-list">
          {mine.map((u) => (
            <button key={u.id} className={`deploy-chip ${deployId === u.id ? 'on' : ''}`} onClick={() => { setDeployId(u.id); select(u.id); }}>
              {getDs(u).name}
            </button>
          ))}
        </div>,
      );
      content.push(<div key="s" className="sep" />);
      content.push(
        <button key="auto" className="btn" onClick={() => dispatch({ type: 'autoDeploy', player: actor! })}>
          Auto-deploy the rest
        </button>,
      );
      break;
    }
    case 'command': {
      const pending = g.units.filter((u) => u.owner === actor && onBoard(u) && u.shockTestPending);
      const failed = g.units.filter((u) => u.owner === actor && onBoard(u) && u.shockFailedThisPhase && u.battleShocked);
      for (const u of pending)
        content.push(
          <button key={u.id} className="btn" disabled={!!playing} onClick={() => dispatch({ type: 'shockTest', unitId: u.id })}>
            🎲 Battle-shock test: {getDs(u).name}
          </button>,
        );
      for (const u of failed)
        content.push(
          <Tip key={'hf' + u.id} tip={<Strat id="holdFast" />}>
            <button className="btn" disabled={cp < 1 || stratUsed(g, actor!, 'holdFast') || !!playing} onClick={() => dispatch({ type: 'holdFast', unitId: u.id })}>
              Hold Fast!: {getDs(u).name} <span className="cp-cost">1 CP</span>
            </button>
          </Tip>,
        );
      if (!pending.length && !failed.length) content.push(<div key="h" className="hint">Your army is steady. {g.round >= 2 ? <>Ending the phase <b>scores your objectives</b>.</> : 'No scoring in round 1.'}</div>);
      content.push(end(pending.length ? 'Roll all & end Command' : 'End Command phase'));
      break;
    }
    case 'movement': {
      if (selMine && onBoard(sel!) && !sel!.moveDone) {
        const engaged = isEngaged(g, sel!);
        if (sel!.moved === 'none' && !engaged) {
          content.push(
            <Tip key="adv" tip={<><b>Advance</b><br />Roll a D6 and add it to Move. The unit can't charge this turn, and only ASSAULT weapons can fire.</>}>
              <button className="btn" onClick={() => dispatch({ type: 'advance', unitId: sel!.id })}>
                🎲 Advance (+D6")
              </button>
            </Tip>,
          );
        }
        if (sel!.moved === 'advance') {
          content.push(<div key="ah" className="hint">Advanced <b>+{sel!.advanceRoll}"</b> — click within {getDs(sel!).stats.M + (sel!.advanceRoll ?? 0)}" to move.</div>);
          content.push(
            <Tip key="rr" tip={<Strat id="reroll" />}>
              <button className="btn" disabled={cp < 1 || stratUsed(g, actor!, 'reroll')} onClick={() => dispatch({ type: 'rerollAdvance', unitId: sel!.id })}>
                Re-roll <span className="cp-cost">1 CP</span>
              </button>
            </Tip>,
          );
        }
        if (sel!.moved === 'none')
          content.push(
            <Tip key="st" tip={<><b>Remain Stationary</b><br />The unit doesn't move. HEAVY weapons get +1 to Hit.</>}>
              <button className="btn" onClick={() => dispatch({ type: 'stationary', unitId: sel!.id })}>
                ⏸ Remain Stationary
              </button>
            </Tip>,
          );
        if (engaged) content.push(<div key="fb" className="hint"><b>Fall Back:</b> click a spot outside the red zones.</div>);
        content.push(<div key="s" className="sep" />);
      } else {
        const left = g.units.filter((u) => u.owner === actor && onBoard(u) && !u.moveDone).length;
        content.push(<div key="h" className="hint">{left ? <>{left} unit(s) can still move. Select one.</> : 'All units have moved.'}</div>);
      }
      content.push(end('End Movement'));
      break;
    }
    case 'shooting': {
      if (selMine && !sel!.shotDone) {
        const why = unitCanShoot(g, sel!);
        if (targeting === 'grenade') {
          content.push(<div key="g" className="hint"><b>Frag Volley:</b> click a visible enemy within 8".</div>);
          content.push(<button key="c" className="btn ghost" onClick={() => setTargeting(null)}>Cancel</button>);
        } else {
          content.push(<div key="h" className="hint">{why ? why : <>Click an enemy to fire the ticked weapons.</>}</div>);
          if (hasKeyword(sel!, 'GRENADES') && sel!.firedWeapons.length === 0)
            content.push(
              <Tip key="fr" tip={<Strat id="frag" />}>
                <button className="btn" disabled={cp < 1 || stratUsed(g, actor!, 'frag') || isEngaged(g, sel!) || sel!.moved === 'advance' || sel!.moved === 'fallback'} onClick={() => setTargeting('grenade')}>
                  💥 Frag Volley <span className="cp-cost">1 CP</span>
                </button>
              </Tip>,
            );
          content.push(
            <button key="hf" className="btn ghost" onClick={() => dispatch({ type: 'holdFire', unitId: sel!.id })}>
              Done with this unit
            </button>,
          );
        }
        content.push(<div key="s" className="sep" />);
      } else {
        const left = g.units.filter((u) => u.owner === actor && onBoard(u) && !u.shotDone && !unitCanShoot(g, u));
        const anyTarget = left.some((u) => rangedWeapons(u).some((w) => g.units.some((e) => e.owner !== u.owner && onBoard(e) && shotInfo(g, u, e, w).ok)));
        content.push(<div key="h" className="hint">{left.length ? (anyTarget ? <>Select a unit to shoot with.</> : 'No targets in range or sight.') : 'No units left to shoot.'}</div>);
      }
      content.push(end('End Shooting'));
      break;
    }
    case 'charge': {
      if (selMine && sel!.chargeAttempted && !sel!.charged) {
        content.push(<div key="h" className="hint">Charge failed (rolled {sel!.chargeRoll}).</div>);
        content.push(
          <Tip key="rr" tip={<Strat id="reroll" />}>
            <button className="btn" disabled={cp < 1 || stratUsed(g, actor!, 'reroll') || sel!.battleShocked || !!playing} onClick={() => dispatch({ type: 'rerollCharge', unitId: sel!.id })}>
              🎲 Re-roll charge <span className="cp-cost">1 CP</span>
            </button>
          </Tip>,
        );
        content.push(<div key="s" className="sep" />);
      } else if (selMine) {
        const why = unitCanCharge(g, sel!);
        content.push(<div key="h" className="hint">{why ?? <>Click an enemy inside the 12" ring to charge.</>}</div>);
        content.push(<div key="s" className="sep" />);
      } else {
        const can = g.units.filter((u) => u.owner === actor && !unitCanCharge(g, u)).length;
        content.push(<div key="h" className="hint">{can ? `${can} unit(s) can charge.` : 'No unit can charge this turn.'}</div>);
      }
      content.push(end('End Charge'));
      break;
    }
    case 'fight': {
      const f = g.fight;
      if (f && f.picker !== null) {
        const el = fightEligible(g, f.picker, f.step);
        content.push(
          <div key="h" className="hint">
            {selMine && canFight(g, sel!) && (f.step === 'remaining' || sel!.charged) ? <>Click an engaged enemy to attack with <b>{getDs(sel!).name}</b>.</> : <>Select a unit to fight: {el.map((u) => getDs(u).name).join(', ')}.</>}
          </div>,
        );
      } else content.push(<div key="h" className="hint">No more fights this phase.</div>);
      // Counter-strike for the non-picking player (hot-seat / vs AI as defender).
      const other = actor === 0 ? 1 : 0;
      if (f && f.picker !== null && seats.includes(other as PlayerId)) {
        /* handled by CounterStrike when the opponent picks */
      }
      if (!f || f.picker === null) content.push(end('End turn'));
      break;
    }
  }
  return <div className="actionbar panel">{content}</div>;
}

/** Lets the defending player spend 2 CP to fight out of order while the opponent is picking. */
export function CounterStrike({ g }: { g: GameState }) {
  const seats = useStore((s) => s.seats);
  const mode = useStore((s) => s.mode);
  const targeting = useStore((s) => s.targeting);
  const setTargeting = useStore((s) => s.setTargeting);
  const selectedId = useStore((s) => s.selectedId);
  const playing = useStore((s) => s.playing);
  const f = g.fight;
  if (g.phase !== 'fight' || !f || f.picker === null || playing) return null;
  const me = (mode === 'hotseat' ? (f.picker === 0 ? 1 : 0) : seats[0]) as PlayerId;
  if (me === f.picker || !seats.includes(me)) return null;
  const eligible = g.units.filter((u) => u.owner === me && canFight(g, u) && !u.battleShocked);
  if (!eligible.length || g.players[me].cp < 2 || stratUsed(g, me, 'counter')) return null;
  const sel = findUnit(g, selectedId);
  return (
    <div className="actionbar panel" style={{ bottom: 86 }}>
      {targeting === 'counter' ? (
        <>
          <div className="hint">{sel && sel.owner === me && canFight(g, sel) ? <>Click an engaged enemy to strike with <b>{getDs(sel).name}</b>.</> : 'Select one of your engaged units first.'}</div>
          <button className="btn ghost" onClick={() => setTargeting(null)}>Cancel</button>
        </>
      ) : (
        <Tip tip={<Strat id="counter" />}>
          <button className="btn" onClick={() => setTargeting('counter')}>
            ⚔ {g.players[me].name}: Counter-strike <span className="cp-cost">2 CP</span>
          </button>
        </Tip>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Log, toasts, overlays
// ---------------------------------------------------------------------------

export function LogPanel({ g }: { g: GameState }) {
  const [open, setOpen] = useState(true);
  const entries = g.log.slice(-60).reverse();
  return (
    <div className={`log panel ${open ? '' : 'collapsed'}`}>
      <div className="lh" onClick={() => setOpen(!open)}>
        <span>BATTLE LOG</span>
        <span>{open ? '▾' : '▴'}</span>
      </div>
      {entries.map((e, i) => (
        <div key={i} className={`le ${e.kind}`}>
          {e.player !== null && <span className="pdot" style={{ background: PLAYER_COLORS[e.player] }} />}
          {e.text}
        </div>
      ))}
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Handoff({ g }: { g: GameState }) {
  const handoff = useStore((s) => s.handoff);
  const dismiss = useStore((s) => s.dismissHandoff);
  const playing = useStore((s) => s.playing);
  if (handoff === null || playing || g.phase === 'gameover') return null;
  const p = g.players[handoff];
  return (
    <div className="overlay" onClick={dismiss}>
      <div className="modal panel" style={{ borderColor: PLAYER_COLORS[handoff] }}>
        <div className="logo-sub">Pass the device</div>
        <h2 style={{ color: PLAYER_COLORS[handoff] }}>{p.name}</h2>
        <p>
          {FACTIONS[p.faction].name} — {g.phase === 'deploy' ? 'deploy your army.' : `your turn (Round ${g.round}).`}
        </p>
        <div className="row">
          <button className="btn primary big" onClick={dismiss}>
            I'm ready ▸
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOver({ g, onRematch }: { g: GameState; onRematch: () => void }) {
  const leave = useStore((s) => s.leaveGame);
  const playing = useStore((s) => s.playing);
  const [hidden, setHidden] = useState(false);
  if (g.phase !== 'gameover' || playing || hidden) return null;
  const w = g.winner;
  const survivors = (p: PlayerId) => g.units.filter((u) => u.owner === p && u.wounds.length > 0).reduce((a, u) => a + DATASHEETS[u.ds].points, 0);
  return (
    <div className="overlay">
      <div className="modal panel">
        <div className="logo-sub">{g.endReason}</div>
        <h2 className="victory">{w === 'draw' ? 'A Bitter Stalemate' : `${g.players[w as PlayerId].name} Victorious`}</h2>
        <div className="final-score">
          {[0, 1].map((p) => (
            <div key={p}>
              <span style={{ color: PLAYER_COLORS[p] }}>{g.players[p].name}</span>
              <b style={{ color: PLAYER_COLORS[p] }}>{g.players[p].vp} VP</b>
              <span className="muted">{survivors(p as PlayerId)} pts survive</span>
            </div>
          ))}
        </div>
        <p className="muted">Victory goes to whoever holds the battlefield — kills only matter when they let you take and keep objectives.</p>
        <div className="row">
          <button className="btn primary" onClick={onRematch}>
            Play again
          </button>
          <button className="btn" onClick={() => setHidden(true)}>
            View battlefield
          </button>
          <button className="btn ghost" onClick={leave}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function PauseMenu({ onClose, onConcede, canConcede }: { onClose: () => void; onConcede: () => void; canConcede: boolean }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const leave = useStore((s) => s.leaveGame);
  const resetCamera = useStore((s) => s.resetCamera);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <h2>Paused</h2>
        <div className="settings-grid">
          <span>Coach hints</span>
          <div className={`switch ${settings.coach ? 'on' : ''}`} onClick={() => update({ coach: !settings.coach })} />
          <span>Turn camera toward the active player</span>
          <div className={`switch ${settings.autoCamera ? 'on' : ''}`} onClick={() => update({ autoCamera: !settings.autoCamera })} />
          <span>High graphics (shadows, bloom)</span>
          <div className={`switch ${settings.quality === 'high' ? 'on' : ''}`} onClick={() => update({ quality: settings.quality === 'high' ? 'low' : 'high' })} />
          <span>Dice speed: {settings.diceSpeed.toFixed(1)}×</span>
          <input type="range" min={0.5} max={3} step={0.25} value={settings.diceSpeed} onChange={(e) => update({ diceSpeed: Number(e.target.value) })} />
        </div>
        <p className="muted" style={{ fontSize: 12 }}>
          Camera: drag to rotate · right-drag to pan · scroll to zoom.
        </p>
        <div className="row">
          <button className="btn primary" onClick={onClose}>
            Resume
          </button>
          <button
            className="btn"
            onClick={() => {
              resetCamera();
              onClose();
            }}
          >
            Reset camera
          </button>
          {canConcede && (
            <button className="btn danger" onClick={onConcede}>
              Concede
            </button>
          )}
          <button className="btn ghost" onClick={leave}>
            Quit to menu
          </button>
        </div>
      </div>
    </div>
  );
}

export { getWeapon, visibility };
