import { Suspense } from 'react';
import { useStore } from '../store';
import { MenuScene } from '../three/Showcase';
import { startTutorial } from '../tutorial/tutorial';

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const setPreset = useStore((s) => s.setSetupPreset);
  const items = [
    { ico: '🎓', t: 'Learn to Play', d: 'A guided battle that teaches every rule step by step.', on: () => startTutorial(), featured: true },
    { ico: '⚔️', t: 'Battle the AI', d: 'Practise against a computer general — with the coach at your side.', on: () => { setPreset({ mode: 'ai' }); setScreen('setup'); } },
    { ico: '👥', t: 'Hot-seat Battle', d: 'Two players, one screen. Pass the device between turns.', on: () => { setPreset({ mode: 'hotseat' }); setScreen('setup'); } },
    { ico: '🌐', t: 'Online Battle', d: 'Create a room and send the code to a friend.', on: () => setScreen('online') },
    { ico: '📜', t: 'Rules Codex', d: 'Every rule explained, with an interactive odds calculator.', on: () => setScreen('codex') },
    { ico: '🛡️', t: 'Datasheets', d: 'Browse every unit, its stats, weapons and abilities.', on: () => setScreen('datasheets') },
  ];
  return (
    <div className="menu-screen">
      <Suspense fallback={null}>
        <MenuScene />
      </Suspense>
      <div className="menu-overlay">
        <div className="menu-left">
          <div>
            <div className="logo">WARTEACH</div>
            <div className="logo-sub">Grimdark Tabletop Academy</div>
          </div>
          <p className="muted" style={{ lineHeight: 1.6, fontSize: 14, margin: 0 }}>
            Learn the art of tabletop wargaming — moving, shooting, charging and holding the line — one dice roll at a time.
          </p>
          <div className="menu-items">
            {items.map((it) => (
              <button key={it.t} className={`menu-item ${it.featured ? 'featured' : ''}`} onClick={it.on}>
                <span className="ico">{it.ico}</span>
                <span className="t">{it.t}</span>
                <span className="d">{it.d}</span>
              </button>
            ))}
          </div>
          <div className="menu-foot">
            Three original factions · Hit → Wound → Save → Damage combat · Objectives, Command Points & Stratagems.
            <br />
            An independent fan-style trainer for the grimdark miniatures genre — all factions, units and rules are original.
          </div>
        </div>
      </div>
    </div>
  );
}
