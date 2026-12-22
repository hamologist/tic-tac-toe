<script lang="ts">
  import type { Snapshot } from '../client.ts';
  import type { Game } from '../game.svelte.ts';
  import { me, opponent, opponentName, otherMark, resultHeading, roundLine } from '../wording.ts';
  import Board from './Board.svelte';
  import Button from './Button.svelte';
  import PlayerCard from './PlayerCard.svelte';

  let { game, snapshot }: { game: Game; snapshot: Snapshot } = $props();

  const view = $derived(game.view);
  const name = $derived(opponentName(snapshot));
  const heading = $derived(
    view === 'my_turn' ? 'Your turn' : view === 'their_turn' ? `${name}'s turn` : resultHeading(snapshot),
  );
  const theirStatus = $derived.by(() => {
    if (game.opponentOffline) {
      return 'Offline';
    }
    switch (view) {
      case 'my_turn': return 'Waiting';
      case 'their_turn': return 'Thinking…';
      case 'rematch_offered': return 'Wants a rematch';
      default: return 'Online';
    }
  });
</script>

<div class="layout">
  <div class="center">
    <div class="heading">
      <h1 class={{ long: heading.length > 20 }} tabindex="-1" data-focus>{heading}</h1>
      <p>{roundLine(snapshot)}</p>
    </div>
    <div class="card sheet">
      <Board
        {snapshot}
        pick={game.pick}
        active={view === 'my_turn' && game.ready}
        choose={(cell) => game.choose(cell)}
      />
      <div class="foot">
        {#if view === 'my_turn'}
          <div class="wide">
            <Button disabled={game.pick === null || !game.ready} onclick={() => game.lockIn()}>
              {game.pick === null ? 'Pick a square first' : 'Lock in'}
            </Button>
          </div>
        {:else if view === 'their_turn'}
          <p>{game.opponentOffline ? 'Your game is saved.' : `Waiting for ${name} to move…`}</p>
        {:else if view === 'rematch_asked'}
          <p>Waiting for {name} to accept the rematch…</p>
        {:else if view === 'rematch_offered'}
          <Button disabled={!game.ready} onclick={() => game.rematch()}>Accept rematch</Button>
          <Button kind="second" disabled={!game.ready} onclick={() => game.declineRematch()}>Decline</Button>
        {:else if view === 'rematch_declined'}
          <p>{name} declined the rematch.</p>
          <Button disabled={!game.ready} onclick={() => game.rematch()}>Ask again</Button>
        {:else}
          <div class="wide">
            <Button disabled={!game.ready} onclick={() => game.rematch()}>Rematch</Button>
          </div>
          <p class="next">You'll be {otherMark(me(snapshot).mark)} next.</p>
        {/if}
      </div>
    </div>
  </div>
  <div class="me"><PlayerCard player={me(snapshot)} color="blue" status="You" /></div>
  <div class="them"><PlayerCard player={opponent(snapshot)!} color="orange" status={theirStatus} /></div>
</div>

<style>
  /* Cells are 1.5 or 2 times the size of a tile, which keeps the pixels even. */
  .layout {
    --cell: 96px;
    display: grid;
    grid-template: 'me them' auto 'center center' 1fr / 1fr 1fr;
    align-items: center;
    align-self: stretch;
    gap: 16px 12px;
    width: min(100%, 560px);
  }
  .center {
    grid-area: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    min-width: 0;
  }
  .me {
    grid-area: me;
    align-self: start;
    min-width: 0;
  }
  .them {
    grid-area: them;
    align-self: start;
    min-width: 0;
  }
  .heading {
    font-size: 15px;
    line-height: 22px;
    text-align: center;
  }
  .heading p {
    margin-top: 4px;
  }
  h1 {
    font-size: 38px;
  }
  /* Usernames can be 32 letters long. */
  h1.long {
    font-size: 24px;
  }
  .sheet {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    /* 320 pixels is the narrowest phone, where the board touches the edges. */
    padding: 24px clamp(0px, (100vw - 328px) / 2, 20px) 16px;
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: calc(var(--cell) * 3);
    min-height: 56px;
    font-size: 17px;
    line-height: 24px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .foot :global(button) {
    padding: 0 14px;
  }
  .wide {
    display: grid;
    flex: 1;
  }
  .next {
    display: none;
  }

  @media (width >= 30rem) and (height >= 52rem) {
    .layout {
      --cell: 128px;
    }
    .sheet {
      padding: 40px 40px 24px;
    }
  }
  @media (width >= 70rem) {
    .layout {
      grid-template: 'me center them' / minmax(0, 220px) auto minmax(0, 220px);
      align-self: center;
      gap: 56px;
      width: auto;
    }
    .me, .them {
      align-self: center;
    }
    .sheet {
      padding: 32px 40px 24px;
    }
    .foot {
      width: 384px;
    }
    .wide {
      flex: 0 1 220px;
    }
    .next {
      display: block;
    }
    h1 {
      font-size: 48px;
    }
  }
  @media (width >= 70rem) and (height >= 46rem) {
    .layout {
      --cell: 128px;
    }
  }
</style>
