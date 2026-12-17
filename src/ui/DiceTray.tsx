import { useEffect, useMemo, useState } from 'react';
import type { Resolution, ResolutionStep } from '../game/types';
import { useStore } from '../store';
import { DieFace } from './Dice';
import { PLAYER_COLORS } from './theme';

interface Item {
  header?: string;
  step: ResolutionStep;
}

const LEARN: Partial<Record<Resolution['kind'], string>> = {
  shoot: 'Attack sequence: roll to Hit (vs BS) → roll to Wound (Strength vs Toughness) → the defender rolls Saves (worsened by AP) → each unsaved attack deals its Damage to one model.',
  fight: 'Melee uses the same sequence as shooting, but with Weapon Skill (WS). Every model in the unit fights.',
  charge: 'A charge needs 2D6 ≥ the distance to get within 1" (Engagement Range). Units that charge fight first this turn.',
  shock: 'Units below half strength test their nerve: 2D6 ≥ Leadership. Battle-shocked units have OC 0 and cannot benefit from Stratagems.',
  advance: 'Advancing adds a D6 to Move — but the unit cannot charge and only ASSAULT weapons may fire this turn.',
  grenade: 'Mortal wounds skip Hit, Wound and Save rolls entirely — each one simply removes a wound.',
  rolloff: 'The roll-off winner takes the first turn of every battle round.',
};

export function DiceTray() {
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.settings.diceSpeed);
  const coach = useStore((s) => s.settings.coach);
  const finish = useStore((s) => s.finishPlaying);
  const revealNow = useStore((s) => s.revealNow);
  const game = useStore((s) => s.game);
  const [shown, setShown] = useState(0);
  const [pinned, setPinned] = useState(false);

  const items = useMemo<Item[]>(() => {
    if (!playing) return [];
    if (playing.weapons.length) {
      const out: Item[] = [];
      playing.weapons.forEach((w) => {
        w.steps.forEach((s, i) => out.push({ header: i === 0 ? `${w.weaponName}` : undefined, step: s }));
      });
      return out;
    }
    return playing.steps.map((s) => ({ step: s }));
  }, [playing]);

  useEffect(() => {
    setShown(0);
    setPinned(false);
  }, [playing?.seq]);

  useEffect(() => {
    if (!playing) return;
    if (shown < items.length) {
      const prev = items[shown - 1];
      const delay = shown === 0 ? 200 : (450 + Math.min(20, prev?.step.dice.length ?? 0) * 30) / speed;
      const t = setTimeout(() => setShown((n) => n + 1), delay);
      return () => clearTimeout(t);
    }
    revealNow();
    if (pinned) return;
    const t = setTimeout(finish, (coach ? 2400 : 1500) / speed);
    return () => clearTimeout(t);
  }, [shown, items, playing, pinned, speed, finish, revealNow, coach]);

  if (!playing || !game) return null;
  const done = shown >= items.length;
  const color = PLAYER_COLORS[playing.player];

  return (
    <div className="tray panel" onMouseEnter={() => setPinned(true)} onMouseLeave={() => setPinned(false)} style={{ borderTop: `3px solid ${color}` }}>
      <div className="tray-head">
        <h3>{playing.title}</h3>
        {!done && (
          <button
            className="btn small ghost"
            onClick={() => {
              setShown(items.length);
              revealNow();
            }}
          >
            Skip ▸▸
          </button>
        )}
        <button className="btn small" onClick={finish}>
          {done ? 'Continue' : 'Close'}
        </button>
      </div>
      {items.slice(0, shown).map((it, i) => (
        <div key={i}>
          {it.header && <div className="tray-weapon">⚔ {it.header}</div>}
          <div className="step">
            <div className="sl">{it.step.label}</div>
            <div className="sr">{it.step.rule}</div>
            {it.step.dice.length > 0 && (
              <div className="dice-row">
                {it.step.dice.slice(0, 60).map((d, k) => (
                  <DieFace key={k} die={d} delay={k * 18} />
                ))}
                {it.step.dice.length > 60 && <span className="muted">+{it.step.dice.length - 60} more</span>}
              </div>
            )}
            <div className="sres">{it.step.result}</div>
          </div>
        </div>
      ))}
      {done && playing.summary && <div className={`tray-summary ${playing.success ? 'good' : 'bad'}`}>{playing.summary}</div>}
      {done && coach && LEARN[playing.kind] && <div className="tray-learn">📖 {LEARN[playing.kind]}</div>}
    </div>
  );
}
