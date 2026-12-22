import { describe, expect, it } from 'vitest';
import type { Snapshot } from './client.ts';
import { describeChange, finalScore, opponentName, resultHeading, roundLine, usernameProblem } from './wording.ts';

// As alice sees it, unless `you` says otherwise.
function snapshot(changes: Partial<Snapshot> = {}): Snapshot {
  return {
    game_id: 'g', status: 'ACTIVE', game_state: 'WAITING_FOR_MOVES', you: 'HOST', round: 1, turn: 'HOST',
    board: Array(9).fill(null), last_move: null, winning_lines: [],
    host: { player_id: 'a', display_name: 'alice#0007', connected: true, mark: 'X', wins: 0 },
    guest: { player_id: 'b', display_name: 'bob#4120', connected: true, mark: 'O', wins: 0 },
    draws: 0,
    ...changes,
  };
}

const board = (cells: string) => [...cells].map((c) => (c === '.' ? null : (c as 'X' | 'O')));

describe('describeChange', () => {
  const before = snapshot({ board: board('X........'), last_move: 0, turn: 'GUEST' });
  const after = snapshot({ board: board('X...O....'), last_move: 4, turn: 'HOST' });

  it("reports the opponent's move, but not our own", () => {
    expect(describeChange(before, after, false)).toBe("bob took center. It's your turn.");
    expect(describeChange({ ...before, you: 'GUEST' }, { ...after, you: 'GUEST' }, false)).toBe('');
  });

  it('reports the result and the score', () => {
    const last = snapshot({ board: board('OOX.X.X..'), last_move: 6, status: 'COMPLETE', game_state: 'HOST_WON', turn: null });
    last.host.wins = 1;
    const news = describeChange({ ...after, you: 'GUEST' }, { ...last, you: 'GUEST' }, false);
    expect(news).toBe('alice took bottom left. alice wins! The score is you 0, alice 1, draws 0.');
  });

  it('reports a friend joining, a new round and rematches', () => {
    expect(describeChange(snapshot({ status: 'WAITING_FOR_GUEST_TO_JOIN', guest: null, turn: null }), snapshot(), false))
      .toBe("bob joined the game. You are X. It's your turn.");
    const complete = snapshot({ status: 'COMPLETE', game_state: 'DRAW', turn: null });
    const asked = { ...complete, status: 'GUEST_ISSUED_REMATCH' as const };
    expect(describeChange(complete, asked, false)).toBe('bob wants a rematch.');
    expect(describeChange(asked, snapshot({ round: 2, turn: 'GUEST' }), false)).toContain("Round 2.");
    expect(describeChange(asked, complete, true)).toBe('bob declined the rematch.');
  });
});

it('tells players with the same name apart', () => {
  const same = snapshot();
  same.guest!.display_name = 'alice#0042';
  expect(opponentName(same)).toBe('alice#0042');
  expect(opponentName(snapshot())).toBe('bob');
});

it('words results from both sides', () => {
  const won = snapshot({ status: 'COMPLETE', game_state: 'GUEST_WON', turn: null, draws: 2 });
  won.guest!.wins = 1;
  expect(resultHeading(won)).toBe('bob wins!');
  expect(resultHeading({ ...won, you: 'GUEST' })).toBe('You win!');
  expect(finalScore(won)).toBe('The final score was 0 to 1. bob won.');
  expect(finalScore(snapshot())).toBe('');
  expect(roundLine(won)).toBe('Round 1 · 2 draws');
});

it('explains bad usernames', () => {
  expect(usernameProblem('a.b-C_1')).toBeNull();
  expect(usernameProblem('a b')).toMatch(/^Spaces/);
  expect(usernameProblem('')).not.toBeNull();
  expect(usernameProblem('x'.repeat(33))).not.toBeNull();
});
