import { ARMY_SIZES, DATASHEETS, FACTION_UNITS, FACTIONS, RECOMMENDED, rosterPoints, rosterProblems } from '../game/data/factions';
import type { FactionId } from '../game/types';
import { Tip } from './Tooltip';

export interface PlayerDraft {
  name: string;
  faction: FactionId;
  roster: string[];
  ai: boolean;
}

export function FactionPicker({ value, onChange }: { value: FactionId; onChange: (f: FactionId) => void }) {
  return (
    <div className="faction-pick">
      {(Object.keys(FACTIONS) as FactionId[]).map((id) => {
        const f = FACTIONS[id];
        return (
          <Tip key={id} as="div" tip={<><b>{f.name}</b><br />{f.playstyle}</>}>
            <div className={`faction-card ${value === id ? 'on' : ''}`} onClick={() => onChange(id)}>
              <div className="swatch" style={{ background: `linear-gradient(90deg, ${f.colors.primary}, ${f.colors.secondary}, ${f.colors.glow})` }} />
              <div className="fn">{f.name.replace('The ', '')}</div>
              <div className="fs">{f.playstyle.split('.')[0]}</div>
            </div>
          </Tip>
        );
      })}
    </div>
  );
}

export function ArmyEditor({ draft, onChange, sizeId, color, title, readOnlyName }: { draft: PlayerDraft; onChange: (d: PlayerDraft) => void; sizeId: 'skirmish' | 'clash'; color: string; title: string; readOnlyName?: boolean }) {
  const size = ARMY_SIZES.find((s) => s.id === sizeId)!;
  const pts = rosterPoints(draft.roster);
  const problems = rosterProblems(draft.roster, size.points);
  const count = (id: string) => draft.roster.filter((x) => x === id).length;
  const add = (id: string) => onChange({ ...draft, roster: [...draft.roster, id] });
  const remove = (id: string) => {
    const i = draft.roster.lastIndexOf(id);
    if (i < 0) return;
    const r = draft.roster.slice();
    r.splice(i, 1);
    onChange({ ...draft, roster: r });
  };
  const f = FACTIONS[draft.faction];
  return (
    <div className="card">
      <div className="player-head" style={{ color }}>
        <span className="player-dot" />
        <h3 style={{ margin: 0, color: 'var(--text)', flex: 1 }}>{title}</h3>
        {draft.ai && <span className="chip gold">AI GENERAL</span>}
      </div>
      <input className="input" value={draft.name} disabled={readOnlyName} onChange={(e) => onChange({ ...draft, name: e.target.value.slice(0, 24) })} placeholder="Name" />
      <div style={{ height: 10 }} />
      <FactionPicker value={draft.faction} onChange={(fid) => onChange({ ...draft, faction: fid, roster: RECOMMENDED[fid][sizeId] })} />
      <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
        <i>{f.tagline}</i>
      </p>
      <div>
        {FACTION_UNITS[draft.faction].map((id) => {
          const d = DATASHEETS[id];
          const n = count(id);
          return (
            <div className="roster-row" key={id}>
              <div>
                <Tip tip={<><b>{d.name}</b> — {d.models} model{d.models > 1 ? 's' : ''}<br />{d.tip}</>}>
                  <b>{d.name}</b>
                </Tip>
                <div className="role">
                  {d.role} · {d.models} model{d.models > 1 ? 's' : ''} · max {d.maxPerArmy}
                </div>
              </div>
              <span className="muted">{d.points} pts</span>
              <span className="qty">
                <button onClick={() => remove(id)} disabled={n === 0}>
                  −
                </button>
                <b>{n}</b>
                <button onClick={() => add(id)} disabled={n >= d.maxPerArmy}>
                  +
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <div className={`points-bar ${pts > size.points ? 'over' : ''}`}>
        <div style={{ width: `${Math.min(100, (pts / size.points) * 100)}%` }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
        <span>
          <b>{pts}</b> / {size.points} pts
        </span>
        <button className="btn small ghost" onClick={() => onChange({ ...draft, roster: RECOMMENDED[draft.faction][sizeId] })}>
          Recommended list
        </button>
      </div>
      {problems.map((p) => (
        <div key={p} style={{ color: 'var(--bad)', fontSize: 12, marginTop: 4 }}>
          ⚠ {p}
        </div>
      ))}
    </div>
  );
}
