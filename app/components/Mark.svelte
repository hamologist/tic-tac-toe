<script lang="ts">
  import { marks } from 'virtual:sprites';
  import type { Mark } from '../client.ts';

  // `size` is in pixels, and a multiple of 16 to keep the pixels even. Leave it
  // out to set the size with CSS instead.
  let { mark, color, size }: { mark: Mark; color: 'blue' | 'orange'; size?: number } = $props();
</script>

<img class="pixels" src={marks[mark][color]} alt="" width={size} height={size} />
