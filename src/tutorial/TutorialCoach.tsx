import { useEffect } from 'react';
import { useStore } from '../store';
import { Coach } from '../ui/GameHUD';
import { STEPS, useTutorial } from './tutorial';

export function TutorialCoach() {
  const { step, done, ack, next, finish, acknowledge } = useTutorial();
  const game = useStore((s) => s.game);
  const selectedId = useStore((s) => s.selectedId);
  const last = useStore((s) => s.lastAction);
  const playing = useStore((s) => s.playing);
  const leave = useStore((s) => s.leaveGame);
  const s = STEPS[step];
  const complete = !!(game && s?.check && s.check({ g: game, selectedId, last, playing: !!playing }));

  useEffect(() => {
    if (done || !s || !complete || playing) return;
    if (s.holdAI && !ack && game?.active === 1) return;
    const t = setTimeout(() => useTutorial.getState().next(), 900);
    return () => clearTimeout(t);
  }, [complete, playing, done, s, ack, game?.active]);

  if (!game) return null;
  if (done || !s) return <Coach g={game} />;
  const waitingAck = s.holdAI && !ack;
  return (
    <div className="tut panel">
      <div className="step-no">
        Lesson {step + 1} of {STEPS.length}
      </div>
      <h3>{s.title}</h3>
      {s.body.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {s.task && (
        <div className={`task ${complete ? 'done' : ''}`}>
          <span>{complete ? '✅' : '🎯'}</span>
          <span>{s.task}</span>
        </div>
      )}
      <div className="row">
        <button className="btn small ghost" onClick={leave}>
          Exit
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          {s.task && !complete && !waitingAck && (
            <button className="btn small ghost" onClick={next}>
              Skip
            </button>
          )}
          {waitingAck && (
            <button className="btn small primary pulse" onClick={acknowledge}>
              Start enemy turn ▸
            </button>
          )}
          {!s.task && !s.final && (
            <button className="btn small primary pulse" onClick={next}>
              Next ▸
            </button>
          )}
          {s.final && (
            <button className="btn small primary pulse" onClick={finish}>
              Finish the battle ▸
            </button>
          )}
        </div>
      </div>
      <div className="progress">
        <div style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>
    </div>
  );
}
