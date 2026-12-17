import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { RECOMMENDED } from '../src/game/data/factions';
import type { ClientMsg, ServerMsg } from '../src/net/protocol';

const PORT = 18787 + Math.floor(Math.random() * 1000);

class Client {
  ws: WebSocket;
  inbox: ServerMsg[] = [];
  waiters: { pred: (m: ServerMsg) => boolean; resolve: (m: ServerMsg) => void }[] = [];
  constructor() {
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    this.ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as ServerMsg;
      const i = this.waiters.findIndex((w) => w.pred(m));
      if (i >= 0) this.waiters.splice(i, 1)[0].resolve(m);
      else this.inbox.push(m);
    };
  }
  open() {
    return new Promise<void>((r) => (this.ws.readyState === WebSocket.OPEN ? r() : (this.ws.onopen = () => r())));
  }
  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m));
  }
  next<T extends ServerMsg['t']>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true): Promise<Extract<ServerMsg, { t: T }>> {
    const p = (m: ServerMsg) => m.t === t && pred(m as Extract<ServerMsg, { t: T }>);
    const i = this.inbox.findIndex(p);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0] as Extract<ServerMsg, { t: T }>);
    return new Promise((resolve) => this.waiters.push({ pred: p, resolve: resolve as (m: ServerMsg) => void }));
  }
}

beforeAll(async () => {
  process.env.WARTEACH_PORT = String(PORT);
  await import('../server/server');
});

const clients: Client[] = [];
afterAll(() => clients.forEach((c) => c.ws.close()));

describe('online server', () => {
  test('room lifecycle, validation and relaying', async () => {
    const a = new Client();
    const b = new Client();
    clients.push(a, b);
    await Promise.all([a.open(), b.open()]);

    a.send({ t: 'create', name: 'Alice' });
    const joinedA = await a.next('joined');
    expect(joinedA.seat).toBe(0);
    expect(joinedA.code).toMatch(/^[A-Z0-9]{5}$/);

    b.send({ t: 'join', code: joinedA.code.toLowerCase(), name: 'Bob' });
    const joinedB = await b.next('joined');
    expect(joinedB.seat).toBe(1);

    // A third player is turned away.
    const c = new Client();
    clients.push(c);
    await c.open();
    c.send({ t: 'join', code: joinedA.code, name: 'Eve' });
    expect((await c.next('error')).error).toContain('full');

    // Starting before both are ready fails; an invalid roster can't be readied.
    a.send({ t: 'start' });
    expect((await a.next('error')).error).toContain('ready');
    b.send({ t: 'draft', name: 'Bob', faction: 'gilded', roster: [...RECOMMENDED.gilded.skirmish, 'colossus', 'colossus'], ready: true });
    const over = await b.next('room', (m) => m.room.seats[1]?.faction === 'gilded');
    expect(over.room.seats[1]?.ready).toBe(false); // over the points limit → cannot be ready
    b.send({ t: 'draft', name: 'Bob', faction: 'gilded', roster: RECOMMENDED.gilded.skirmish, ready: true });
    a.send({ t: 'draft', name: 'Alice', faction: 'ashen', roster: RECOMMENDED.ashen.skirmish, ready: true });
    await a.next('room', (m) => !!m.room.seats[0]?.ready && !!m.room.seats[1]?.ready);

    // Only the host can start.
    b.send({ t: 'start' });
    expect((await b.next('error')).error).toContain('host');
    a.send({ t: 'start' });
    const [sa, sb] = await Promise.all([a.next('start'), b.next('start')]);
    expect(sa.config).toEqual(sb.config);
    expect(sa.config.players[1].faction).toBe('gilded');

    // Deployment begins with player 0. Player 1 acting out of turn is rejected.
    b.send({ t: 'action', action: { type: 'autoDeploy', player: 1 } });
    expect((await b.next('reject')).error).toContain('not your turn');

    // A legal action is broadcast to both players with a sequence number.
    a.send({ t: 'action', action: { type: 'autoDeploy', player: 0 } });
    const [ra, rb] = await Promise.all([a.next('action'), b.next('action')]);
    expect(ra).toEqual(rb);
    expect(ra.n).toBe(1);
    expect(ra.by).toBe(0);

    // Reconnecting with the seat token returns the authoritative state.
    const b2 = new Client();
    clients.push(b2);
    await b2.open();
    b2.send({ t: 'rejoin', code: joinedA.code, token: joinedB.token });
    const sync = await b2.next('sync');
    expect(sync.n).toBe(1);
    expect(sync.state.units.filter((u) => u.owner === 0).every((u) => u.deployed)).toBe(true);
  });
});
