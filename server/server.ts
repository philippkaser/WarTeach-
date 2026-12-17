/**
 * WarTeach online server (Bun).
 *
 * - Rooms are identified by a short code. Seat 0 hosts, seat 1 joins.
 * - The server runs the same deterministic rules engine as the client: every
 *   action is validated here before it is broadcast, so a modified client can't cheat.
 * - Clients may reconnect with their seat token and receive the full game state.
 * - In production (`bun run start`) it also serves the built client from ./dist.
 */
import type { ServerWebSocket } from 'bun';
import { ARMY_SIZES, FACTIONS, RECOMMENDED, rosterProblems } from '../src/game/data/factions';
import { MAPS, PLAYABLE_MAPS } from '../src/game/data/maps';
import { applyAction, createGame } from '../src/game/engine';
import { actorFor } from '../src/game/queries';
import type { FactionId, GameConfig, GameState, PlayerId } from '../src/game/types';
import type { ClientMsg, RoomView, ServerMsg, SizeId } from '../src/net/protocol';

const PORT = Number(process.env.WARTEACH_PORT ?? process.env.PORT ?? 8787);
const DEV = process.argv.includes('--dev');
const DIST = new URL('../dist/', import.meta.url).pathname;

interface WSData {
  code: string | null;
  seat: PlayerId | null;
}
type Sock = ServerWebSocket<WSData>;

interface Seat {
  name: string;
  faction: FactionId;
  roster: string[];
  ready: boolean;
  token: string;
  ws: Sock | null;
}

interface Room {
  code: string;
  sizeId: SizeId;
  mapId: string;
  seats: [Seat | null, Seat | null];
  config: GameConfig | null;
  state: GameState | null;
  n: number;
  touched: number;
}

const rooms = new Map<string, Room>();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}
const newToken = () => crypto.randomUUID();
const cleanName = (n: unknown, fallback: string) => (typeof n === 'string' && n.trim() ? n.trim().slice(0, 24) : fallback);

function view(r: Room): RoomView {
  return {
    code: r.code,
    sizeId: r.sizeId,
    mapId: r.mapId,
    started: !!r.state,
    seats: r.seats.map((s) => (s ? { name: s.name, faction: s.faction, roster: s.roster, ready: s.ready, connected: !!s.ws } : null)) as RoomView['seats'],
  };
}

function send(ws: Sock | null | undefined, msg: ServerMsg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}
function broadcast(r: Room, msg: ServerMsg) {
  for (const s of r.seats) send(s?.ws, msg);
}
function seatFor(r: Room, seat: PlayerId, name: string): Seat {
  const faction: FactionId = seat === 0 ? 'ashen' : 'maw';
  return { name, faction, roster: RECOMMENDED[faction][r.sizeId], ready: false, token: newToken(), ws: null };
}
function attach(r: Room, seat: PlayerId, ws: Sock) {
  const s = r.seats[seat]!;
  if (s.ws && s.ws !== ws) {
    send(s.ws, { t: 'error', error: 'You connected from another window.' });
    s.ws.data.code = null;
    s.ws.close();
  }
  s.ws = ws;
  ws.data.code = r.code;
  ws.data.seat = seat;
  r.touched = Date.now();
  send(ws, { t: 'joined', code: r.code, seat, token: s.token });
  broadcast(r, { t: 'room', room: view(r) });
  const otherSeat = r.seats[seat === 0 ? 1 : 0];
  send(otherSeat?.ws, { t: 'peer', seat, connected: true });
  if (r.state && r.config) send(ws, { t: 'sync', config: r.config, state: r.state, n: r.n });
}

function handle(ws: Sock, msg: ClientMsg) {
  const r = ws.data.code ? rooms.get(ws.data.code) : undefined;
  const seat = ws.data.seat;
  switch (msg.t) {
    case 'ping':
      return send(ws, { t: 'pong' });
    case 'create': {
      const room: Room = { code: newCode(), sizeId: 'skirmish', mapId: 'ashfall', seats: [null, null], config: null, state: null, n: 0, touched: Date.now() };
      room.seats[0] = seatFor(room, 0, cleanName(msg.name, 'Host'));
      rooms.set(room.code, room);
      return attach(room, 0, ws);
    }
    case 'join': {
      const room = rooms.get(String(msg.code ?? '').toUpperCase().trim());
      if (!room) return send(ws, { t: 'error', error: 'No room with that code.' });
      if (room.seats[1]) return send(ws, { t: 'error', error: 'That room is full.' });
      room.seats[1] = seatFor(room, 1, cleanName(msg.name, 'Challenger'));
      return attach(room, 1, ws);
    }
    case 'rejoin': {
      const room = rooms.get(String(msg.code ?? '').toUpperCase());
      const idx = room?.seats.findIndex((s) => s?.token === msg.token) ?? -1;
      if (!room || idx < 0) return send(ws, { t: 'error', error: 'That game no longer exists.' });
      return attach(room, idx as PlayerId, ws);
    }
  }
  if (!r || seat === null) return send(ws, { t: 'error', error: 'You are not in a room.' });
  r.touched = Date.now();
  const me = r.seats[seat]!;
  switch (msg.t) {
    case 'draft': {
      if (r.state) return;
      if (!(msg.faction in FACTIONS) || !Array.isArray(msg.roster)) return;
      me.name = cleanName(msg.name, me.name);
      me.faction = msg.faction;
      me.roster = msg.roster.slice(0, 40).map(String);
      me.ready = !!msg.ready && rosterProblems(me.roster, ARMY_SIZES.find((s) => s.id === r.sizeId)!.points).length === 0;
      return broadcast(r, { t: 'room', room: view(r) });
    }
    case 'settings': {
      if (seat !== 0 || r.state) return;
      if (ARMY_SIZES.some((s) => s.id === msg.sizeId)) {
        if (r.sizeId !== msg.sizeId) {
          r.sizeId = msg.sizeId;
          for (const s of r.seats) if (s) {
            s.roster = RECOMMENDED[s.faction][r.sizeId];
            s.ready = false;
          }
        }
      }
      if (PLAYABLE_MAPS.includes(msg.mapId) && MAPS[msg.mapId]) r.mapId = msg.mapId;
      return broadcast(r, { t: 'room', room: view(r) });
    }
    case 'start': {
      if (seat !== 0) return send(ws, { t: 'error', error: 'Only the host can start the battle.' });
      if (r.state) return;
      const [a, b] = r.seats;
      if (!a || !b) return send(ws, { t: 'error', error: 'Waiting for an opponent to join.' });
      if (!a.ready || !b.ready) return send(ws, { t: 'error', error: 'Both players must be ready.' });
      const size = ARMY_SIZES.find((s) => s.id === r.sizeId)!;
      const config: GameConfig = {
        seed: (Math.random() * 2 ** 31) >>> 0,
        mapId: r.mapId,
        maxRounds: size.rounds,
        players: [
          { name: a.name, faction: a.faction, roster: a.roster, ai: false },
          { name: b.name, faction: b.faction, roster: b.roster, ai: false },
        ],
      };
      r.config = config;
      r.state = createGame(config);
      r.n = 0;
      broadcast(r, { t: 'start', config });
      return broadcast(r, { t: 'room', room: view(r) });
    }
    case 'action': {
      if (!r.state) return send(ws, { t: 'reject', error: 'The battle has not started.' });
      const by = actorFor(r.state, msg.action);
      if (by !== seat) return send(ws, { t: 'reject', error: 'It is not your turn.' });
      const res = applyAction(r.state, { by, action: msg.action });
      if (res.error) return send(ws, { t: 'reject', error: res.error });
      r.state = res.state;
      r.n++;
      return broadcast(r, { t: 'action', by, action: msg.action, n: r.n });
    }
    case 'leave': {
      detach(ws);
      return;
    }
  }
}

function detach(ws: Sock) {
  const r = ws.data.code ? rooms.get(ws.data.code) : undefined;
  const seat = ws.data.seat;
  ws.data.code = null;
  ws.data.seat = null;
  if (!r || seat === null) return;
  const s = r.seats[seat];
  if (s && s.ws === ws) s.ws = null;
  r.touched = Date.now();
  // Before the battle, leaving the lobby frees the seat (or closes the room for the host).
  if (!r.state && s) {
    if (seat === 0) {
      broadcast(r, { t: 'error', error: 'The host closed the room.' });
      rooms.delete(r.code);
      return;
    }
    r.seats[1] = null;
  }
  send(r.seats[seat === 0 ? 1 : 0]?.ws, { t: 'peer', seat, connected: false });
  broadcast(r, { t: 'room', room: view(r) });
}

// Forget rooms nobody has touched for 2 hours.
setInterval(() => {
  const cutoff = Date.now() - 2 * 3600_000;
  for (const [code, r] of rooms) if (r.touched < cutoff && !r.seats.some((s) => s?.ws)) rooms.delete(code);
}, 60_000);

async function serveStatic(pathname: string): Promise<Response> {
  const clean = decodeURIComponent(pathname).replace(/\\/g, '/');
  if (clean.includes('..')) return new Response('Bad path', { status: 400 });
  const file = Bun.file(DIST + (clean === '/' ? 'index.html' : clean.replace(/^\//, '')));
  if (await file.exists()) return new Response(file);
  const index = Bun.file(DIST + 'index.html');
  if (await index.exists()) return new Response(index, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  return new Response('Client not built. Run `bun run build` first, or use `bun run dev`.', { status: 404 });
}

const server = Bun.serve({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (srv.upgrade(req, { data: { code: null, seat: null } })) return undefined;
      return new Response('WebSocket upgrade failed', { status: 400 });
    }
    if (url.pathname === '/health') return Response.json({ ok: true, rooms: rooms.size });
    if (DEV) return new Response('WarTeach game server is running. Open the Vite dev URL (http://localhost:5173).', { status: 200 });
    return serveStatic(url.pathname);
  },
  websocket: {
    data: {} as WSData,
    message(ws, raw) {
      let msg: ClientMsg;
      try {
        msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
      } catch {
        return send(ws, { t: 'error', error: 'Malformed message.' });
      }
      try {
        handle(ws, msg);
      } catch (e) {
        console.error(e);
        send(ws, { t: 'error', error: 'Server error.' });
      }
    },
    close(ws) {
      detach(ws);
    },
  },
});

console.log(`⚔  WarTeach server listening on http://localhost:${server.port}${DEV ? ' (websocket only — dev mode)' : ''}`);
