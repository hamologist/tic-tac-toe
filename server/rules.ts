// The rules of tic-tac-toe: turns, rounds, scores and rematches. Nothing in here
// knows about Cloudflare, storage or connections.

export type Mark = 'X' | 'O';

export type Seat = 'HOST' | 'GUEST';

export type Status =
  | 'WAITING_FOR_GUEST_TO_JOIN'
  | 'ACTIVE'
  | 'COMPLETE'
  | 'HOST_ISSUED_REMATCH'
  | 'GUEST_ISSUED_REMATCH'
  | 'CLOSED';

export type Result = 'WAITING_FOR_MOVES' | 'DRAW' | 'HOST_WON' | 'GUEST_WON';

export interface State {
  status: Status;
  result: Result;
  round: number; // counts from 1
  board: (Mark | null)[]; // nine cells, left to right and top to bottom
  lastMove: number | null;
  winningLines: number[][]; // one move can complete two lines at once
  wins: Record<Seat, number>;
  draws: number;
}

// An action the rules don't allow. `code` is part of the API.
export class RuleError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

const invalidState = () => new RuleError('invalid_state', 'action not allowed in the current game status');

const CELLS = 9;

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const otherSeat = (seat: Seat): Seat => (seat === 'HOST' ? 'GUEST' : 'HOST');

// What every round starts with.
const newRound = () => ({
  result: 'WAITING_FOR_MOVES' as const,
  board: Array<Mark | null>(CELLS).fill(null),
  lastMove: null,
  winningLines: [],
});

export function newState(): State {
  return {
    status: 'WAITING_FOR_GUEST_TO_JOIN',
    ...newRound(),
    round: 1,
    wins: { HOST: 0, GUEST: 0 },
    draws: 0,
  };
}

// The host is X in round 1, and the players swap every round.
export function markOf({ round }: State, seat: Seat): Mark {
  return (round % 2 === 1) === (seat === 'HOST') ? 'X' : 'O';
}

// Whose turn it is, or null if nobody can move. X always goes first.
export function turn(state: State): Seat | null {
  if (state.status !== 'ACTIVE') {
    return null;
  }
  const mark = state.board.filter(Boolean).length % 2 === 0 ? 'X' : 'O';
  return markOf(state, 'HOST') === mark ? 'HOST' : 'GUEST';
}

export function parseCell(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= CELLS) {
    throw new RuleError('invalid_move', 'cell must be a whole number from 0 to 8');
  }
  return value;
}

export function join(state: State): State {
  if (state.status !== 'WAITING_FOR_GUEST_TO_JOIN') {
    throw invalidState();
  }
  return { ...state, status: 'ACTIVE' };
}

export function playMove(state: State, seat: Seat, cell: number): State {
  if (state.status !== 'ACTIVE') {
    throw invalidState();
  }
  if (turn(state) !== seat) {
    throw new RuleError('not_your_turn', "it is your opponent's turn");
  }
  if (state.board[cell]) {
    throw new RuleError('cell_taken', 'that cell already has a mark');
  }
  const mark = markOf(state, seat);
  const board = state.board.with(cell, mark);
  const winningLines = LINES.filter((line) => line.every((c) => board[c] === mark));
  const moved = { ...state, board, lastMove: cell, winningLines };
  if (winningLines.length > 0) {
    return {
      ...moved,
      status: 'COMPLETE',
      result: seat === 'HOST' ? 'HOST_WON' : 'GUEST_WON',
      wins: { ...state.wins, [seat]: state.wins[seat] + 1 },
    };
  }
  if (board.every(Boolean)) {
    return { ...moved, status: 'COMPLETE', result: 'DRAW', draws: state.draws + 1 };
  }
  return moved;
}

function rematchIssuer({ status }: State): Seat | null {
  switch (status) {
    case 'HOST_ISSUED_REMATCH':
      return 'HOST';
    case 'GUEST_ISSUED_REMATCH':
      return 'GUEST';
    default:
      return null;
  }
}

// Asks for a rematch, or accepts the opponent's, which starts the next round.
export function rematch(state: State, seat: Seat): State {
  if (state.status === 'COMPLETE') {
    return { ...state, status: seat === 'HOST' ? 'HOST_ISSUED_REMATCH' : 'GUEST_ISSUED_REMATCH' };
  }
  const issuer = rematchIssuer(state);
  if (!issuer) {
    throw invalidState();
  }
  if (issuer === seat) {
    throw new RuleError('rematch_already_issued', 'you have already issued a rematch');
  }
  return { ...state, status: 'ACTIVE', ...newRound(), round: state.round + 1 };
}

export function declineRematch(state: State, seat: Seat): State {
  if (rematchIssuer(state) !== otherSeat(seat)) {
    throw invalidState();
  }
  return { ...state, status: 'COMPLETE' };
}

export function close(state: State): State {
  return { ...state, status: 'CLOSED' };
}
