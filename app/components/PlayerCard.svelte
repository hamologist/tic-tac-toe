<script lang="ts">
  import type { PlayerView } from '../client.ts';
  import { splitName } from '../wording.ts';
  import Mark from './Mark.svelte';

  interface Props {
    player: PlayerView;
    color: 'blue' | 'orange';
    status: string;
  }

  let { player, color, status }: Props = $props();
  const [name, number] = $derived(splitName(player));
</script>

<section class={color} aria-label={color === 'blue' ? 'You' : 'Opponent'}>
  <div class="chip"><Mark mark={player.mark} {color} /></div>
  <div class="who">
    <p class="status">{status}</p>
    <p class="name"><strong>{name}</strong><span class="number">{number}</span></p>
  </div>
  <p class="score">{player.wins}<span class="sr-only">{player.wins === 1 ? ' win' : ' wins'}</span></p>
</section>

<style>
  /* On a phone, the name is above the mark and the score. */
  section {
    display: grid;
    grid-template: 'who who' auto 'chip score' auto / auto 1fr;
    align-items: center;
    gap: 8px 12px;
    min-width: 0;
    align-content: end;
  }
  .orange {
    grid-template: 'who who' auto 'score chip' auto / 1fr auto;
    text-align: right;
  }
  .who {
    grid-area: who;
  }
  .status {
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
  }
  .number {
    display: inline-block; /* keeps the number in one piece */
  }
  .name {
    font-size: 17px;
    line-height: 22px;
    overflow-wrap: anywhere;
  }
  .chip {
    grid-area: chip;
    padding: 8px;
    border-radius: 6px;
    background: #fff;
  }
  .chip :global(img) {
    width: 32px;
    height: 32px;
  }
  .score {
    grid-area: score;
    font-family: var(--display);
    font-size: 48px;
    line-height: 1;
    color: var(--score, var(--own));
  }
  .blue {
    --own: var(--blue);
  }
  .orange {
    --own: var(--orange);
  }
  @media (width >= 70rem) {
    section, .orange {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .blue {
      align-items: flex-end;
      text-align: right;
    }
    .orange {
      align-items: flex-start;
      text-align: left;
    }
    .status {
      font-size: 15px;
      line-height: 22px;
    }
    .name {
      font-size: 21px;
      line-height: 28px;
    }
    .chip {
      padding: 12px;
      border-radius: 8px;
    }
    .chip :global(img) {
      width: 64px;
      height: 64px;
    }
    .score {
      font-size: 104px;
      line-height: 0.9;
    }
  }
</style>
