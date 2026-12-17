import { useState } from 'react';
import { ARMY_SIZES, RECOMMENDED, rosterProblems } from '../game/data/factions';
import { MAPS, PLAYABLE_MAPS } from '../game/data/maps';
import type { GameConfig } from '../game/types';
import { useStore, type Mode } from '../store';
import { ArmyEditor, type PlayerDraft } from './ArmyEditor';
import { PLAYER_COLORS } from './theme';

export function Setup() {
  const preset = useStore((s) => s.setupPreset);
  const setScreen = useStore((s) => s.setScreen);
  const startGame = useStore((s) => s.startGame);
  const [mode, setMode] = useState<Mode>(preset.mode ?? 'ai');
  const [sizeId, setSizeId] = useState<'skirmish' | 'clash'>('skirmish');
  const [mapId, setMapId] = useState('ashfall');
  const [p0, setP0] = useState<PlayerDraft>({ name: 'Player 1', faction: 'ashen', roster: RECOMMENDED.ashen.skirmish, ai: false });
  const [p1, setP1] = useState<PlayerDraft>({ name: mode === 'ai' ? 'AI General' : 'Player 2', faction: 'maw', roster: RECOMMENDED.maw.skirmish, ai: mode === 'ai' });
  const size = ARMY_SIZES.find((s) => s.id === sizeId)!;
  const ok = rosterProblems(p0.roster, size.points).length === 0 && rosterProblems(p1.roster, size.points).length === 0;

  const changeMode = (m: Mode) => {
    setMode(m);
    setP1({ ...p1, ai: m === 'ai', name: m === 'ai' ? 'AI General' : p1.name === 'AI General' ? 'Player 2' : p1.name });
  };
  const changeSize = (id: 'skirmish' | 'clash') => {
    setSizeId(id);
    setP0({ ...p0, roster: RECOMMENDED[p0.faction][id] });
    setP1({ ...p1, roster: RECOMMENDED[p1.faction][id] });
  };
  const start = () => {
    const config: GameConfig = {
      seed: (Math.random() * 2 ** 31) >>> 0,
      mapId,
      maxRounds: size.rounds,
      players: [
        { ...p0, ai: false },
        { ...p1, ai: mode === 'ai' },
      ],
    };
    startGame(config, mode, mode === 'ai' ? [0] : [0, 1]);
  };

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <button className="btn ghost" onClick={() => setScreen('menu')}>
            ◂ Back
          </button>
          <h1>Muster Your Armies</h1>
          <div className="spacer" />
          <button className="btn primary big" disabled={!ok} onClick={start}>
            To Battle ▸
          </button>
        </div>
        <div className="grid3">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Opponent</h3>
            <div className="tabs">
              <button className={`tab ${mode === 'ai' ? 'on' : ''}`} onClick={() => changeMode('ai')}>
                vs AI
              </button>
              <button className={`tab ${mode === 'hotseat' ? 'on' : ''}`} onClick={() => changeMode('hotseat')}>
                Hot-seat
              </button>
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>
              {mode === 'ai' ? 'You command Player 1. The AI general plays Player 2.' : 'Both players share this device and take turns.'}
            </p>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Battle size</h3>
            <div className="tabs">
              {ARMY_SIZES.map((s) => (
                <button key={s.id} className={`tab ${sizeId === s.id ? 'on' : ''}`} onClick={() => changeSize(s.id)}>
                  {s.name} · {s.points}
                </button>
              ))}
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>
              {size.desc} {size.rounds} battle rounds.
            </p>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Battlefield</h3>
            <div className="tabs">
              {PLAYABLE_MAPS.map((id) => (
                <button key={id} className={`tab ${mapId === id ? 'on' : ''}`} onClick={() => setMapId(id)}>
                  {MAPS[id].name}
                </button>
              ))}
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>
              {MAPS[mapId].desc}
            </p>
          </div>
        </div>
        <div className="grid2" style={{ marginTop: 18 }}>
          <ArmyEditor draft={p0} onChange={setP0} sizeId={sizeId} color={PLAYER_COLORS[0]} title="Player 1" />
          <ArmyEditor draft={p1} onChange={setP1} sizeId={sizeId} color={PLAYER_COLORS[1]} title={mode === 'ai' ? 'AI Opponent' : 'Player 2'} />
        </div>
      </div>
    </div>
  );
}
