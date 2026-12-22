<!-- A card between a big X and a big O, for every screen outside a game. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Mark from './Mark.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="layout">
  <div class="x"><Mark mark="X" color="blue" /></div>
  <div class="o"><Mark mark="O" color="orange" /></div>
  <div class="card content">{@render children()}</div>
</div>

<style>
  .layout {
    display: grid;
    grid-template: 'x o' 'card card' / 1fr 1fr;
    justify-items: center;
    align-items: center;
    gap: 24px 0;
    width: min(100%, 440px);
  }
  .x { grid-area: x; }
  .o { grid-area: o; }
  .x :global(img), .o :global(img) {
    width: 96px;
    height: 96px;
  }
  .content {
    grid-area: card;
    display: flex;
    flex-direction: column;
    gap: 22px;
    width: 100%;
    padding: 28px 20px 24px;
  }
  @media (width >= 70rem) {
    .layout {
      grid-template: 'x card o' / auto minmax(0, 440px) auto;
      gap: 56px;
      width: auto;
    }
    .x :global(img), .o :global(img) {
      width: 256px;
      height: 256px;
    }
    .content {
      padding: 40px 32px 32px;
    }
  }
</style>
