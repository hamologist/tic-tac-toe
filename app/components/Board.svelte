<script lang="ts">
  import { board as boardImage, lines as lineImages } from 'virtual:sprites';
  import type { Mark as MarkName, Snapshot } from '../client.ts';
  import { CELL_NAMES, me } from '../wording.ts';
  import Mark from './Mark.svelte';

  interface Props {
    snapshot: Snapshot;
    pick: number | null;
    // Whether the person can pick a cell.
    active: boolean;
    choose: (cell: number) => void;
  }

  let { snapshot, pick, active, choose }: Props = $props();

  const mine = $derived(me(snapshot).mark);
  // The board, with our own mark where we might put it.
  const shown = $derived(snapshot.board.map((taken, cell) => taken ?? (pick === cell ? mine : null)));
  const winning = $derived(new Set(snapshot.winning_lines.flat()));
  const colorOf = (mark: MarkName) => (mark === mine ? 'blue' : 'orange');

  // The sprite for a line, by the distance between its cells.
  const KINDS = { 1: 'row', 3: 'column', 4: 'down', 2: 'up' } as const;
  const kindOf = ([a, b]: number[]) => KINDS[(b - a) as keyof typeof KINDS];

  function label(cell: number): string {
    const name = CELL_NAMES[cell][0].toUpperCase() + CELL_NAMES[cell].slice(1);
    const state = snapshot.board[cell] ?? (pick === cell ? 'picked' : 'empty');
    return `${name}, ${state}${winning.has(cell) ? ', winning line' : ''}`;
  }
</script>

<div class="board" role="group" aria-label="Board">
  <img class="pixels tiles" src={boardImage} alt="" />
  {#each snapshot.board as taken, cell (`${snapshot.round} ${cell}`)}
    <button
      type="button"
      aria-label={label(cell)}
      aria-disabled={!active || taken !== null}
      class={{
        open: active && !taken,
        picked: !taken && pick === cell,
        lost: winning.size > 0 && !winning.has(cell),
      }}
      onclick={() => choose(cell)}
    >
      {#if shown[cell]}
        <span class="mark"><Mark mark={shown[cell]} color={colorOf(shown[cell])} /></span>
      {/if}
      {#each snapshot.winning_lines.filter((line) => line.includes(cell)) as line (line[0] + kindOf(line))}
        <img class="pixels line {kindOf(line)}" style:--step={line.indexOf(cell)} src={lineImages[kindOf(line)]} alt="" />
      {/each}
    </button>
  {/each}
</div>

<style>
  /* A cell is a 64-pixel tile. Its mark is 16 pixels, doubled to 32. */
  .board {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, var(--cell));
    grid-auto-rows: var(--cell);
  }
  .tiles {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  button {
    position: relative;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    cursor: default;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  button:focus-visible {
    z-index: 1;
    outline-offset: -6px;
  }
  .open {
    cursor: pointer;
  }
  button::before {
    content: '';
    position: absolute;
    inset: calc(var(--cell) / 12);
    border-radius: 6px;
  }
  .picked::before {
    background: var(--light-blue);
  }
  @media (hover: hover) {
    .open:not(.picked):hover::before {
      background: #f1f5f9;
    }
  }

  .mark {
    position: absolute;
    inset: 25%;
    transition: opacity 150ms;
    animation: appear 160ms steps(4);
  }
  .mark :global(img) {
    width: 100%;
    height: 100%;
  }
  .picked .mark {
    opacity: 0.55;
  }
  .lost .mark {
    opacity: 0.45;
  }

  /* The line draws itself across, one cell after another. */
  .line {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    animation: draw-down 140ms linear calc(200ms + var(--step) * 140ms) backwards;
  }
  .row {
    top: calc(50% - var(--cell) / 64);
    height: calc(var(--cell) / 32);
    animation-name: draw-across;
  }
  .column {
    left: calc(50% - var(--cell) / 64);
    width: calc(var(--cell) / 32);
  }

  @keyframes appear {
    from { transform: scale(0.5); }
  }
  @keyframes draw-across {
    from { clip-path: inset(0 100% 0 0); }
    to { clip-path: inset(0); }
  }
  @keyframes draw-down {
    from { clip-path: inset(0 0 100% 0); }
    to { clip-path: inset(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark, .line {
      animation: none;
      transition: none;
    }
  }
</style>
