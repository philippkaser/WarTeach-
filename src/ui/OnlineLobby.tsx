import { useEffect, useRef, useState } from 'react';
import { ARMY_SIZES, FACTIONS, rosterPoints, rosterProblems } from '../game/data/factions';
import { MAPS, PLAYABLE_MAPS } from '../game/data/maps';
import { createRoom, forgetSession, joinRoom, leaveOnline, rejoinRoom, savedSession, sendDraft, sendSettings, startBattle, useNet } from '../net/client';
import type { SeatView } from '../net/protocol';
import { useStore } from '../store';
import { ArmyEditor, type PlayerDraft } from './ArmyEditor';
import { PLAYER_COLORS } from './theme';

const NAME_KEY = 'warteach.name';

export function OnlineLobby() {
  const setScreen = useStore((s) => s.setScreen);
  const { status, room, seat, error } = useNet();
  const back = () => {
    leaveOnline();
    setScreen('menu');
  };
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <button className="btn ghost" onClick={back}>
            ◂ Back
          </button>
          <h1>Online Battle</h1>
          <div className="spacer" />
          <span className={`chip ${status === 'online' ? 'good' : status === 'idle' ? '' : 'gold'}`}>
            {status === 'online' ? '● connected' : status === 'idle' ? 'not connected' : status === 'offline' ? 'offline' : 'connecting…'}
          </span>
        </div>
        {error && (
          <div className="card" style={{ borderColor: 'var(--bad)', marginBottom: 14 }}>
            ⚠ {error}
          </div>
        )}
        {room && seat !== null ? <Room /> : <Entry />}
      </div>
    </div>
  );
}

function Entry() {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [code, setCode] = useState('');
  const saved = savedSession();
  const status = useNet((s) => s.status);
  const busy = status === 'connecting';
  const nm = () => {
    const n = name.trim() || 'Commander';
    localStorage.setItem(NAME_KEY, n);
    return n;
  };
  return (
    <div className="grid2">
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Your name</h3>
        <input className="input" value={name} maxLength={24} placeholder="Commander" onChange={(e) => setName(e.target.value)} />
        <h3>Host a battle</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          Create a room and send the 5-letter code to your opponent. You pick the battle size and battlefield.
        </p>
        <button className="btn primary" disabled={busy} onClick={() => createRoom(nm())}>
          Create room
        </button>
        <h3>Join a battle</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            value={code}
            placeholder="CODE"
            maxLength={5}
            style={{ textTransform: 'uppercase', letterSpacing: '0.25em', fontFamily: 'ui-monospace, monospace' }}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && code.length === 5 && joinRoom(code, nm())}
          />
          <button className="btn primary" disabled={busy || code.length !== 5} onClick={() => joinRoom(code, nm())}>
            Join
          </button>
        </div>
        {saved && (
          <div style={{ marginTop: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="btn" onClick={rejoinRoom}>
              Rejoin room {saved.code}
            </button>
            <button className="btn small ghost" onClick={() => { forgetSession(); setCode(''); }}>
              Forget
            </button>
          </div>
        )}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>How online play works</h3>
        <ol className="muted" style={{ lineHeight: 1.7, fontSize: 13.5, paddingLeft: 18 }}>
          <li>Both players open WarTeach in a browser that can reach the same game server.</li>
          <li>One player creates a room and shares the code.</li>
          <li>Each player musters an army, then presses <b>Ready</b>.</li>
          <li>The host starts the battle. Every action is checked by the server's copy of the rules, so both screens always agree.</li>
          <li>Lost connection? Reload the page — you will be offered to rejoin your seat.</li>
        </ol>
        <p className="muted" style={{ fontSize: 12.5 }}>
          Playing across the internet: run <code>bun run start</code> on a machine your friend can reach (or behind a tunnel), and both open its address.
        </p>
      </div>
    </div>
  );
}

function Room() {
  const room = useNet((s) => s.room)!;
  const seat = useNet((s) => s.seat)!;
  const me = room.seats[seat];
  const them = room.seats[seat === 0 ? 1 : 0];
  const host = seat === 0;
  const size = ARMY_SIZES.find((s) => s.id === room.sizeId)!;
  const [draft, setDraft] = useState<PlayerDraft | null>(null);
  const sizeRef = useRef(room.sizeId);

  // Take the server's copy on first join and whenever the battle size changes (rosters reset).
  useEffect(() => {
    if (!me) return;
    if (!draft || sizeRef.current !== room.sizeId) {
      sizeRef.current = room.sizeId;
      setDraft({ name: me.name, faction: me.faction, roster: me.roster, ai: false });
    }
  }, [me, room.sizeId, draft]);

  if (!me || !draft) return null;
  const valid = rosterProblems(draft.roster, size.points).length === 0;
  const change = (d: PlayerDraft) => {
    setDraft(d);
    sendDraft({ name: d.name, faction: d.faction, roster: d.roster, ready: false });
  };
  const toggleReady = () => sendDraft({ name: draft.name, faction: draft.faction, roster: draft.roster, ready: !me.ready });
  const canStart = host && !!them && me.ready && them.ready;
  const copy = () => navigator.clipboard?.writeText(room.code).then(() => useStore.getState().toast('Code copied', 'success'));

  return (
    <>
      <div className="grid3">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Room code</h3>
          <div className="code-big" onClick={copy} title="Click to copy" style={{ cursor: 'copy' }}>
            {room.code}
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
            {them ? 'Your opponent has joined.' : 'Send this code to your opponent: Online Battle → Join.'}
          </p>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Battle size</h3>
          <div className="tabs">
            {ARMY_SIZES.map((s) => (
              <button key={s.id} disabled={!host} className={`tab ${room.sizeId === s.id ? 'on' : ''}`} onClick={() => sendSettings(s.id, room.mapId)}>
                {s.name} · {s.points}
              </button>
            ))}
          </div>
          <h3>Battlefield</h3>
          <div className="tabs">
            {PLAYABLE_MAPS.map((id) => (
              <button key={id} disabled={!host} className={`tab ${room.mapId === id ? 'on' : ''}`} onClick={() => sendSettings(room.sizeId, id)}>
                {MAPS[id].name}
              </button>
            ))}
          </div>
          {!host && <p className="muted" style={{ fontSize: 12 }}>The host chooses the size and battlefield.</p>}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Muster</h3>
          <SeatLine label="You" s={me} color={PLAYER_COLORS[seat]} />
          <SeatLine label="Opponent" s={them} color={PLAYER_COLORS[seat === 0 ? 1 : 0]} />
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className={`btn ${me.ready ? '' : 'primary'}`} disabled={!valid} onClick={toggleReady}>
              {me.ready ? 'Not ready' : 'Ready'}
            </button>
            {host && (
              <button className={`btn primary ${canStart ? 'pulse' : ''}`} disabled={!canStart} onClick={startBattle}>
                Start battle ▸
              </button>
            )}
          </div>
          {!host && me.ready && <p className="muted" style={{ fontSize: 12 }}>Waiting for the host to start…</p>}
        </div>
      </div>
      <div className="grid2" style={{ marginTop: 18 }}>
        <ArmyEditor draft={draft} onChange={change} sizeId={room.sizeId} color={PLAYER_COLORS[seat]} title={`Your army (Player ${seat + 1})`} />
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Opponent's army</h3>
          {them ? (
            <>
              <p>
                <b>{them.name}</b> — {FACTIONS[them.faction].name}
              </p>
              <p className="muted" style={{ fontSize: 13 }}>
                <i>{FACTIONS[them.faction].tagline}</i>
              </p>
              <p className="muted" style={{ fontSize: 13 }}>
                {rosterPoints(them.roster)} / {size.points} pts · {them.roster.length} units
              </p>
              <p className="muted" style={{ fontSize: 12.5 }}>Their unit choices stay secret until deployment.</p>
            </>
          ) : (
            <p className="muted">Nobody here yet.</p>
          )}
        </div>
      </div>
    </>
  );
}

function SeatLine({ label, s, color }: { label: string; s: SeatView | null; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', fontSize: 13.5 }}>
      <span style={{ width: 10, height: 10, borderRadius: 5, background: color, boxShadow: `0 0 8px ${color}` }} />
      <span className="muted" style={{ width: 70 }}>
        {label}
      </span>
      <b style={{ flex: 1 }}>{s ? s.name : '—'}</b>
      {s && !s.connected && <span className="chip">away</span>}
      {s && <span className={`chip ${s.ready ? 'good' : ''}`}>{s.ready ? 'READY' : 'mustering'}</span>}
    </div>
  );
}
