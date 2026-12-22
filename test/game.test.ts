import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_TTL } from '../server/game.ts';
import { TOUCH_INTERVAL } from '../server/players.ts';
import {
  BASE, Client, gameCredentials, gameStub, newGame, newPlayer, playerCredentials, post, request, type Credentials,
} from './helpers.ts';

let alice: Credentials & { display_name: string };
let bob: Credentials & { display_name: string };
let game: Credentials;

beforeEach(async () => {
  [alice, bob] = await Promise.all([newPlayer('alice'), newPlayer('bob')]);
  game = await newGame(alice);
});

// Both players in the game, with every message so far read.
async function start(): Promise<[Client, Client]> {
  const host = await Client.join(game, alice);
  const guest = await Client.join(game, bob);
  await host.expect('game::opponent_connected');
  await host.expect('game::state');
  return [host, guest];
}

// Plays the cells in order, with X first, and returns the last snapshot each player got.
async function play(x: Client, o: Client, ...cells: number[]) {
  let states: any[] = [];
  for (const [i, cell] of cells.entries()) {
    await (i % 2 === 0 ? x : o).ok('game::move', { cell });
    states = [await x.expect('game::state'), await o.expect('game::state')];
  }
  return states;
}

const X_WINS = [0, 3, 1, 4, 2];
const EMPTY = Array(9).fill(null);

// Rewrites the stored game, as if it was last played `ms` ago.
async function ageGame(ms: number) {
  await runInDurableObject(gameStub(game), (_, { storage }) => {
    storage.kv.put('game', { ...storage.kv.get<any>('game'), lastActiveAt: Date.now() - ms });
  });
}

describe('a game', () => {
  it('plays a round', async () => {
    const host = await Client.open(game.id);
    expect(await host.ok('player::authenticate', playerCredentials(alice)))
      .toEqual({ player_id: alice.id, display_name: alice.display_name });
    expect(await host.ok('game::connect', { game_secret: game.secret })).toEqual({
      game_id: game.id,
      status: 'WAITING_FOR_GUEST_TO_JOIN',
      game_state: 'WAITING_FOR_MOVES',
      you: 'HOST',
      round: 1,
      turn: null,
      board: EMPTY,
      last_move: null,
      winning_lines: [],
      host: { player_id: alice.id, display_name: alice.display_name, connected: true, mark: 'X', wins: 0 },
      guest: null,
      draws: 0,
    });

    const guest = await Client.join(game, bob);
    expect(await host.expect('game::opponent_connected')).toEqual({ seat: 'GUEST' });
    expect(await host.expect('game::state')).toMatchObject({
      status: 'ACTIVE', you: 'HOST', turn: 'HOST', guest: { display_name: bob.display_name, connected: true, mark: 'O' },
    });

    expect(await guest.error('game::move', { cell: 4 })).toBe('not_your_turn');
    expect(await host.ok('game::move', { cell: 4 })).toEqual({});
    const moved = { turn: 'GUEST', board: EMPTY.with(4, 'X'), last_move: 4 };
    expect(await host.expect('game::state')).toMatchObject({ you: 'HOST', ...moved });
    expect(await guest.expect('game::state')).toMatchObject({ you: 'GUEST', ...moved });
    expect(await host.error('game::move', { cell: 0 })).toBe('not_your_turn');
    expect(await guest.error('game::move', { cell: 4 })).toBe('cell_taken');

    const states = await play(guest, host, 0, 2, 1, 6);
    for (const state of states) {
      expect(state).toMatchObject({
        status: 'COMPLETE', game_state: 'HOST_WON', turn: null,
        board: ['O', 'O', 'X', null, 'X', null, 'X', null, null], last_move: 6, winning_lines: [[2, 4, 6]],
        host: { wins: 1 }, guest: { wins: 0 },
      });
    }
    await host.expectQuiet();
    await guest.expectQuiet();
  });

  it('offers, declines and accepts a rematch', async () => {
    const [host, guest] = await start();
    await play(host, guest, ...X_WINS);

    await host.ok('game::rematch');
    expect(await host.expect('game::state')).toMatchObject({ status: 'HOST_ISSUED_REMATCH' });
    expect(await guest.expect('game::rematch_requested')).toEqual({ by: 'HOST' });
    await guest.expect('game::state');
    expect(await host.error('game::rematch')).toBe('rematch_already_issued');

    await guest.ok('game::rematch_decline');
    expect(await guest.expect('game::state')).toMatchObject({ status: 'COMPLETE' });
    expect(await host.expect('game::rematch_declined')).toEqual({ by: 'GUEST' });
    await host.expect('game::state');

    await guest.ok('game::rematch');
    await guest.expect('game::state');
    await host.expect('game::rematch_requested');
    await host.expect('game::state');
    await host.ok('game::rematch');
    const fresh = {
      status: 'ACTIVE', game_state: 'WAITING_FOR_MOVES', round: 2, turn: 'GUEST',
      board: EMPTY, last_move: null, winning_lines: [],
      host: { mark: 'O', wins: 1 }, guest: { mark: 'X', wins: 0 },
    };
    expect(await host.expect('game::state')).toMatchObject(fresh);
    expect(await guest.expect('game::state')).toMatchObject(fresh);
    expect(await host.error('game::move', { cell: 0 })).toBe('not_your_turn');
    await play(guest, host, 0);
    await guest.expectQuiet();
  });

  it('ends for both players when one leaves', async () => {
    const [host, guest] = await start();
    await guest.ok('game::leave');
    expect(await host.expect('game::closed')).toEqual({ reason: 'left', by: 'GUEST' });
    expect(await host.expect('game::state')).toMatchObject({ status: 'CLOSED', you: 'HOST' });
    expect(await host.closeCode()).toBe(4005);
    expect(await guest.closeCode()).toBe(4005);
    await host.expectQuiet();
    await guest.expectQuiet();

    expect(await (await Client.open(game.id)).closeCode()).toBe(4005);
    const verified = await post('/api/games/verify', gameCredentials(game));
    expect(await verified.json()).toMatchObject({ status: 'CLOSED' });
  });

  it('is independent of other games', async () => {
    const other = await newGame(alice);
    const [host, guest] = await start();
    const elsewhere = await Client.join(other, alice);
    await host.ok('game::move', { cell: 0 });
    await host.expect('game::state');
    await guest.expect('game::state');
    expect(await elsewhere.error('game::move', { cell: 0 })).toBe('invalid_state');
    await elsewhere.expectQuiet();
  });

  it('survives sleeping in the middle of a round', async () => {
    const [host, guest] = await start();
    await play(host, guest, 4);
    await evictDurableObject(gameStub(game));
    await guest.ok('game::move', { cell: 0 });
    expect(await host.expect('game::state'))
      .toMatchObject({ turn: 'HOST', board: EMPTY.with(4, 'X').with(0, 'O'), guest: { connected: true } });
  });
});

describe('connections', () => {
  it('resume after a disconnect', async () => {
    const [host, guest] = await start();
    await play(host, guest, 4);
    host.ws.close(1000);
    expect(await guest.expect('game::opponent_disconnected')).toEqual({ seat: 'HOST' });
    await guest.ok('game::move', { cell: 0 });
    expect(await guest.expect('game::state')).toMatchObject({ turn: 'HOST', host: { connected: false } });

    const again = await Client.open(game.id);
    await again.ok('player::authenticate', playerCredentials(alice));
    expect(await again.ok('game::connect', { game_secret: game.secret }))
      .toMatchObject({ you: 'HOST', turn: 'HOST', board: EMPTY.with(4, 'X').with(0, 'O'), last_move: 0 });
    expect(await guest.expect('game::opponent_connected')).toEqual({ seat: 'HOST' });
    expect(await guest.expect('game::state')).toMatchObject({ host: { connected: true } });
    await guest.expectQuiet();
  });

  it('are replaced when the player connects again', async () => {
    const [host, guest] = await start();
    const newer = await Client.join(game, alice);
    await host.expect('connection::replaced');
    expect(await host.closeCode()).toBe(4000);
    await guest.expect('game::opponent_disconnected');
    await guest.expect('game::opponent_connected');
    expect(await guest.expect('game::state')).toMatchObject({ host: { connected: true } });
    await newer.ok('game::move', { cell: 0 });
    await guest.expect('game::state');
    await guest.expectQuiet();
  });

  it('get a fresh snapshot when they connect twice', async () => {
    const [host, guest] = await start();
    expect(await host.ok('game::connect', { game_secret: game.secret })).toMatchObject({ status: 'ACTIVE' });
    await guest.expectQuiet();
  });

  it('are refused if the game does not exist', async () => {
    for (const id of ['nonsense', '0'.repeat(64), exports.TicTacToeGame.newUniqueId().toString()]) {
      expect(await (await Client.open(id)).closeCode()).toBe(4006);
    }
  });

  it('are refused from other websites', async () => {
    const open = (origin: string) =>
      request(`/ws/${game.id}`, { headers: { Upgrade: 'websocket', Origin: origin } });
    expect((await open('https://evil.example')).status).toBe(403);
    const response = await open(BASE);
    expect(response.status).toBe(101);
    response.webSocket!.accept();
    response.webSocket!.close();
  });

  it('close if nobody authenticates', { timeout: 15_000 }, async () => {
    const silent = await Client.open(game.id);
    const active = await Client.join(game, alice);
    await new Promise((resolve) => setTimeout(resolve, 9_000));
    expect(await silent.closeCode()).toBe(4001);
    await active.ok('game::connect', { game_secret: game.secret });
  });
});

describe('errors', () => {
  it('reject the wrong people', async () => {
    const [host] = await start();
    const carol = await Client.open(game.id);
    expect(await carol.error('game::connect', { game_secret: game.secret })).toBe('not_authenticated');
    expect(await carol.error('game::move', { cell: 0 })).toBe('not_authenticated');
    expect(await carol.error('player::authenticate', { player_id: alice.id, player_secret: 'wrong' }))
      .toBe('invalid_credentials');
    await carol.ok('player::authenticate', playerCredentials(await newPlayer('carol')));
    expect(await carol.error('player::authenticate', playerCredentials(alice))).toBe('already_authenticated');
    expect(await carol.error('game::move', { cell: 0 })).toBe('not_in_game');
    expect(await carol.error('game::connect', { game_secret: 'wrong' })).toBe('invalid_game_credentials');
    expect(await carol.error('game::connect', { game_secret: game.secret })).toBe('game_full');
    await host.expectQuiet();
  });

  it('keep the connection open', async () => {
    const host = await Client.join(game, alice);
    for (const bad of ['{', '5', 'null', '{}', '{"action":5}', '{"action":"game::move","payload":"x"}',
      '{"action":"game::move","request_id":5}', new Uint8Array([1])]) {
      host.ws.send(bad);
      expect(await host.expect('error')).toMatchObject({ code: 'bad_request' });
    }
    expect(await host.error('game::nope')).toBe('unknown_action');
    expect(await host.error('game::connect', { game_secret: 5 })).toBe('bad_request');
    expect(await host.error('game::move', { cell: 0 })).toBe('invalid_state');
    for (const cell of [9, -1, '4', undefined]) {
      expect(await host.error('game::move', { cell })).toBe('invalid_move');
    }
    expect(await host.error('game::rematch')).toBe('invalid_state');
    expect(await host.error('game::rematch_decline')).toBe('invalid_state');
  });

  it('close the connection if a message is too big', async () => {
    const host = await Client.join(game, alice);
    host.ws.send(JSON.stringify({ action: 'é'.repeat(2050) }));
    expect(await host.closeCode()).toBe(1009);
  });

  it('come back in order, without waiting for replies', async () => {
    const host = await Client.open(game.id);
    host.send('player::authenticate', playerCredentials(alice), '1');
    host.send('game::connect', { game_secret: game.secret }, '2');
    host.send('game::move', { cell: 0 });
    expect(await host.next()).toMatchObject({ type: 'player::authenticate::ok', request_id: '1' });
    expect(await host.next()).toMatchObject({ type: 'game::connect::ok', request_id: '2' });
    const last = await host.next();
    expect(last).toMatchObject({ type: 'error', payload: { code: 'invalid_state' } });
    expect(last).not.toHaveProperty('request_id');
  });
});

describe('expiry', () => {
  it('deletes an idle game and closes its connections', async () => {
    const [host, guest] = await start();
    await ageGame(GAME_TTL);
    expect(await runDurableObjectAlarm(gameStub(game))).toBe(true);
    expect(await host.closeCode()).toBe(4003);
    expect(await guest.closeCode()).toBe(4003);
    await guest.expectQuiet();

    expect((await post('/api/games/verify', gameCredentials(game))).status).toBe(401);
    expect(await (await Client.open(game.id)).closeCode()).toBe(4006);
    await runInDurableObject(gameStub(game), async (_, { storage }) => {
      expect([...storage.kv.list()]).toEqual([]);
      expect(await storage.getAlarm()).toBeNull();
    });
  });

  it('keeps a game that was played since its alarm was set', async () => {
    const [host] = await start();
    await ageGame(GAME_TTL / 2);
    expect(await runDurableObjectAlarm(gameStub(game))).toBe(true);
    await host.ok('game::move', { cell: 0 });
    const alarm = await runInDurableObject(gameStub(game), (_, { storage }) => storage.getAlarm());
    expect(Math.abs(alarm! - Date.now() - GAME_TTL / 2)).toBeLessThan(5000);
  });

  it('saves activity to D1 occasionally, and notices an expired player', async () => {
    const [host, guest] = await start();
    // As if the connections were authenticated a while ago.
    await runInDurableObject(gameStub(game), (_, state) => {
      for (const ws of state.getWebSockets()) {
        ws.serializeAttachment({ ...ws.deserializeAttachment(), touchedAt: Date.now() - TOUCH_INTERVAL - 1000 });
      }
    });
    await env.DB.prepare('UPDATE players SET last_active_at = 0 WHERE id = ?').bind(alice.id).run();
    await env.DB.prepare('DELETE FROM players WHERE id = ?').bind(bob.id).run();

    await play(host, guest, 0);
    await expect.poll(() =>
      env.DB.prepare('SELECT last_active_at FROM players WHERE id = ?').bind(alice.id).first('last_active_at'),
    ).toBeGreaterThan(0);

    await guest.ok('game::move', { cell: 1 });
    expect(await guest.closeCode()).toBe(4002);
    await host.expect('game::state');
    expect(await host.expect('game::opponent_disconnected')).toEqual({ seat: 'GUEST' });
  });
});
