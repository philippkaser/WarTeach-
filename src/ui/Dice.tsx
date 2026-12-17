import type { Die as DieT } from '../game/types';

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function DieFace({ die, delay = 0 }: { die: DieT; delay?: number }) {
  const pips = PIPS[die.v] ?? [];
  return (
    <div className={`die ${die.o}`} style={{ animationDelay: `${delay}ms` }} title={die.rr ? `Re-rolled from ${die.rr}` : undefined}>
      {Array.from({ length: 9 }, (_, i) => (pips.includes(i) ? <i key={i} /> : <span key={i} />))}
      {die.rr !== undefined && <span className="rr">↻{die.rr}</span>}
    </div>
  );
}
