import { create } from 'zustand';
import { useStore } from '../store';
import type { FactionId, PlayerId } from '../game/types';
import type { ClientMsg, RoomView, ServerMsg, SizeId } from './protocol';

const SESSION_KEY = 'warteach.online.v1';

interface Saved {
  code: string;
  token: string;
}

export type NetStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline';

interface NetState {
  status: NetStatus;
  code: string | null;
  seat: PlayerId | null;
  room: RoomView | null;
  error: string | null;
  n: number;
}

export const useNet = create<NetState>(() => ({ status: 'idle', code: null, seat: null, room: null, error: null, n: 0 }));

let ws: WebSocket | null = null;
let wantOpen = false;
let retry = 0;
let pending: ClientMsg[] = [];
let heartbeat: ReturnType<typeof setInterval> | null = null;

export function savedSession(): Saved | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}
function save(s: Saved | null) {
  try {
    if (s) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    /* ignore */
  }
}

function wsUrl() {
  const override = (import.meta as { env?: Record<string, string> }).env?.VITE_WARTEACH_SERVER;
  if (override) return override;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function rawSend(msg: ClientMsg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  else pending.push(msg);
}

function open() {
  wantOpen = true;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  useNet.setState({ status: retry > 0 ? 'reconnecting' : 'connecting', error: null });
  const sock = new WebSocket(wsUrl());
  ws = sock;
  sock.onopen = () => {
    retry = 0;
    useNet.setState({ status: 'online', error: null });
    const q = pending;
    pending = [];
    q.forEach((m) => sock.send(JSON.stringify(m)));
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = setInterval(() => rawSend({ t: 'ping' }), 25_000);
  };
  sock.onmessage = (e) => {
    try {
      onMessage(JSON.parse(String(e.data)) as ServerMsg);
    } catch (err) {
      console.error(err);
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    if (heartbeat) clearInterval(heartbeat);
    if (!wantOpen) {
      useNet.setState({ status: 'idle' });
      return;
    }
    const saved = savedSession();
    if (!saved) {
      useNet.setState({ status: 'offline', error: 'Lost connection to the server.' });
      return;
    }
    // Reconnect with backoff and reclaim our seat.
    retry++;
    useNet.setState({ status: 'reconnecting' });
    const delay = Math.min(8000, 500 * 2 ** Math.min(retry, 4));
    setTimeout(() => {
      if (!wantOpen) return;
      pending = [{ t: 'rejoin', code: saved.code, token: saved.token }];
      open();
    }, delay);
  };
  sock.onerror = () => {
    if (retry === 0 && useNet.getState().status === 'connecting')
      useNet.setState({ error: 'Could not reach the game server. Start it with `bun run dev` (or `bun run start`).' });
  };
}

function onMessage(m: ServerMsg) {
  const store = useStore.getState();
  switch (m.t) {
    case 'joined':
      save({ code: m.code, token: m.token });
      useNet.setState({ code: m.code, seat: m.seat, error: null });
      return;
    case 'room':
      useNet.setState({ room: m.room });
      return;
    case 'start': {
      const seat = useNet.getState().seat;
      if (seat === null) return;
      useNet.setState({ n: 0 });
      store.startGame(m.config, 'online', [seat]);
      store.setNet(hooks);
      return;
    }
    case 'sync': {
      const seat = useNet.getState().seat;
      if (seat === null) return;
      useNet.setState({ n: m.n });
      const cur = store.game;
      // Fresh state from the server (after reconnecting or a desync).
      if (!cur || store.mode !== 'online' || cur.actionCount !== m.state.actionCount || cur.seq !== m.state.seq) {
        store.startGame(m.config, 'online', [seat], m.state);
      }
      store.setNet(hooks);
      return;
    }
    case 'action': {
      const st = useNet.getState();
      if (m.n <= st.n) return;
      useNet.setState({ n: m.n });
      const err = store.applyRemote(m.by, m.action);
      if (err) {
        console.warn('desync, resyncing', err);
        const saved = savedSession();
        if (saved) rawSend({ t: 'rejoin', code: saved.code, token: saved.token });
      }
      return;
    }
    case 'reject':
      store.toast(m.error, 'error');
      return;
    case 'error':
      useNet.setState({ error: m.error });
      if (/closed the room|no longer exists|another window/.test(m.error)) {
        save(null);
        useNet.setState({ room: null, code: null, seat: null });
      }
      store.toast(m.error, 'error');
      return;
    case 'peer':
      store.toast(m.connected ? 'Your opponent is connected.' : 'Your opponent disconnected — they can rejoin with the same link.', m.connected ? 'success' : 'info');
      return;
    case 'pong':
      return;
  }
}

const hooks = {
  send: (action: import('../game/types').Action) => rawSend({ t: 'action', action }),
  leave: () => leaveOnline(),
};

export function createRoom(name: string) {
  save(null);
  pending = [];
  open();
  rawSend({ t: 'create', name });
}
export function joinRoom(code: string, name: string) {
  save(null);
  pending = [];
  open();
  rawSend({ t: 'join', code: code.toUpperCase().trim(), name });
}
export function rejoinRoom() {
  const s = savedSession();
  if (!s) return;
  open();
  rawSend({ t: 'rejoin', code: s.code, token: s.token });
}
export function sendDraft(d: { name: string; faction: FactionId; roster: string[]; ready: boolean }) {
  rawSend({ t: 'draft', ...d });
}
export function sendSettings(sizeId: SizeId, mapId: string) {
  rawSend({ t: 'settings', sizeId, mapId });
}
export function startBattle() {
  rawSend({ t: 'start' });
}
export function leaveOnline() {
  rawSend({ t: 'leave' });
  save(null);
  wantOpen = false;
  const sock = ws;
  ws = null;
  pending = [];
  if (heartbeat) clearInterval(heartbeat);
  setTimeout(() => sock?.close(), 50);
  useNet.setState({ status: 'idle', code: null, seat: null, room: null, error: null, n: 0 });
}
export function forgetSession() {
  save(null);
}
