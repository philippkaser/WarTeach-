import { Suspense, useState } from 'react';
import { DATASHEETS, FACTION_UNITS, FACTIONS } from '../game/data/factions';
import type { FactionId } from '../game/types';
import { useStore } from '../store';
import { UnitPreview } from '../three/Showcase';
import { DatasheetBody } from './UnitCard';

export function Datasheets() {
  const setScreen = useStore((s) => s.setScreen);
  const [fid, setFid] = useState<FactionId>('ashen');
  const [dsId, setDsId] = useState(FACTION_UNITS.ashen[0]);
  const f = FACTIONS[fid];
  const ds = DATASHEETS[dsId];
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <button className="btn ghost" onClick={() => setScreen('menu')}>
            ◂ Back
          </button>
          <h1>Datasheets</h1>
          <div className="spacer" />
          <div className="tabs">
            {(Object.keys(FACTIONS) as FactionId[]).map((id) => (
              <button
                key={id}
                className={`tab ${fid === id ? 'on' : ''}`}
                onClick={() => {
                  setFid(id);
                  setDsId(FACTION_UNITS[id][0]);
                }}
              >
                {FACTIONS[id].name.replace('The ', '')}
              </button>
            ))}
          </div>
        </div>
        <div className="card" style={{ marginBottom: 16, borderLeft: `4px solid ${f.colors.glow}` }}>
          <h2 style={{ margin: 0, color: 'var(--gold-2)' }}>{f.name}</h2>
          <p style={{ margin: '6px 0', fontStyle: 'italic' }}>{f.tagline}</p>
          <p className="muted" style={{ margin: '6px 0', lineHeight: 1.6 }}>
            {f.lore}
          </p>
          <p style={{ margin: '6px 0' }}>
            <b style={{ color: 'var(--gold-2)' }}>Playstyle:</b> {f.playstyle}
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {FACTION_UNITS[fid].map((id) => {
              const d = DATASHEETS[id];
              return (
                <button key={id} className={`menu-item ${dsId === id ? 'featured' : ''}`} style={{ gridTemplateColumns: '1fr', padding: '10px 14px' }} onClick={() => setDsId(id)}>
                  <span className="t" style={{ fontSize: 14 }}>
                    {d.name}
                  </span>
                  <span className="d">
                    {d.role} · {d.models} model{d.models > 1 ? 's' : ''} · {d.points} pts
                  </span>
                </button>
              );
            })}
          </div>
          <div className="panel ds-card">
            <div className="ds-preview" style={{ height: 300 }}>
              <Suspense fallback={null}>
                <UnitPreview dsId={dsId} />
              </Suspense>
            </div>
            <div className="up-head">
              <div className="stripe" style={{ background: f.colors.glow }} />
              <h3>{ds.name}</h3>
              <div className="sub">
                {ds.role} · {ds.models} model{ds.models > 1 ? 's' : ''} · {ds.points} pts · max {ds.maxPerArmy} per army
              </div>
            </div>
            <p className="lore">{ds.lore}</p>
            <DatasheetBody ds={ds} />
          </div>
        </div>
      </div>
    </div>
  );
}
