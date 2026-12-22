import { describe, expect, it } from 'vitest';
import {
  close, declineRematch, join, markOf, newState, parseCell, playMove, rematch, turn, type State,
} from '../server/rules.ts';

const code = (code: string) => expect.objectContaining({ code });

// Plays the cells in order, each by whoever's turn it is.
const play = (state: State, ...cells: number[]) =>
  cells.reduce((current, cell) => playMove(current, turn(current)!, cell), state);

const nextRound = (state: State) => rematch(rematch(state, 'HOST'), 'GUEST');

const active = join(newState());
const complete = play(active, 0, 3, 1, 4, 2); // the host wins on the top row

it('only accepts real cells', () => {
  expect(parseCell(0)).toBe(0);
  expect(parseCell(8)).toBe(8);
  for (const bad of [-1, 9, 1.5, NaN, '4', null, undefined, [4]]) {
    expect(() => parseCell(bad)).toThrow(code('invalid_move'));
  }
});

it('only lets a guest join once', () => {
  expect(active.status).toBe('ACTIVE');
  expect(() => join(active)).toThrow(code('invalid_state'));
});

describe('turns', () => {
  it('alternate, starting with the host as X', () => {
    expect(turn(active)).toBe('HOST');
    const once = playMove(active, 'HOST', 4);
    expect(once).toMatchObject({ status: 'ACTIVE', result: 'WAITING_FOR_MOVES', lastMove: 4 });
    expect(once.board).toEqual([null, null, null, null, 'X', null, null, null, null]);
    expect(turn(once)).toBe('GUEST');
    expect(playMove(once, 'GUEST', 0).board[0]).toBe('O');
  });

  it("are nobody's unless a round is being played", () => {
    for (const state of [newState(), complete, close(active)]) {
      expect(turn(state)).toBeNull();
      expect(() => playMove(state, 'HOST', 8)).toThrow(code('invalid_state'));
    }
  });

  it('cannot be taken by the other player, or on a taken cell', () => {
    expect(() => playMove(active, 'GUEST', 0)).toThrow(code('not_your_turn'));
    const once = play(active, 4);
    expect(() => playMove(once, 'HOST', 0)).toThrow(code('not_your_turn'));
    expect(() => playMove(once, 'GUEST', 4)).toThrow(code('cell_taken'));
  });
});

describe('the end of a round', () => {
  it.each([
    [[0, 1, 2]], [[3, 4, 5]], [[6, 7, 8]],
    [[0, 3, 6]], [[1, 4, 7]], [[2, 5, 8]],
    [[0, 4, 8]], [[2, 4, 6]],
  ])('is a win on %j, for X or O', (line) => {
    const [a, b, ...rest] = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((cell) => !line.includes(cell));
    const asX = play(active, line[0], a, line[1], b, line[2]);
    expect(asX).toMatchObject({ status: 'COMPLETE', result: 'HOST_WON', winningLines: [line], lastMove: line[2] });

    // A third X that doesn't win first.
    const c = rest.find((cell) => play(active, a, line[0], b, line[1], cell).status === 'ACTIVE')!;
    const asO = play(active, a, line[0], b, line[1], c, line[2]);
    expect(asO).toMatchObject({ status: 'COMPLETE', result: 'GUEST_WON', winningLines: [line] });
  });

  it('can complete two lines at once', () => {
    const won = play(active, 1, 4, 2, 5, 3, 7, 6, 8, 0);
    expect(won).toMatchObject({ result: 'HOST_WON', winningLines: [[0, 1, 2], [0, 3, 6]], wins: { HOST: 1 } });
  });

  it('is a draw when the board is full', () => {
    const drawn = play(active, 0, 1, 2, 4, 3, 5, 7, 6, 8);
    expect(drawn).toMatchObject({ status: 'COMPLETE', result: 'DRAW', winningLines: [], draws: 1 });
    expect(drawn.wins).toEqual({ HOST: 0, GUEST: 0 });
  });

  it('is a win, not a draw, when the last cell completes a line', () => {
    const won = play(active, 0, 1, 2, 3, 4, 5, 7, 6, 8);
    expect(won).toMatchObject({ result: 'HOST_WON', winningLines: [[0, 4, 8]], draws: 0 });
    expect(won.board).not.toContain(null);
  });
});

describe('a rematch', () => {
  it('starts once both players agree, with marks swapped and scores kept', () => {
    const asked = rematch(complete, 'GUEST');
    expect(asked.status).toBe('GUEST_ISSUED_REMATCH');
    expect(() => rematch(asked, 'GUEST')).toThrow(code('rematch_already_issued'));
    const second = rematch(asked, 'HOST');
    expect(second).toEqual({ ...active, round: 2, wins: { HOST: 1, GUEST: 0 } });
    expect([markOf(second, 'HOST'), markOf(second, 'GUEST')]).toEqual(['O', 'X']);
    expect(turn(second)).toBe('GUEST');
    expect(() => rematch(active, 'HOST')).toThrow(code('invalid_state'));
  });

  it('keeps score by player, not by mark', () => {
    const second = play(nextRound(complete), 0, 3, 1, 4, 2);
    expect(second).toMatchObject({ result: 'GUEST_WON', wins: { HOST: 1, GUEST: 1 } });
    const third = nextRound(second);
    expect(markOf(third, 'HOST')).toBe('X');
  });

  it('can be declined only by the opponent', () => {
    const asked = rematch(complete, 'HOST');
    expect(declineRematch(asked, 'GUEST')).toEqual(complete);
    expect(() => declineRematch(asked, 'HOST')).toThrow(code('invalid_state'));
    expect(() => declineRematch(complete, 'HOST')).toThrow(code('invalid_state'));
  });
});
