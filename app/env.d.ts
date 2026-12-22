/// <reference types="vite/client" />
/// <reference types="svelte" />

// Made by build/sprites.ts
declare module 'virtual:sprites' {
  type Colored = Record<'blue' | 'orange', string>;
  export const board: string;
  export const marks: Record<'X' | 'O', Colored>;
  export const lines: Record<'row' | 'column' | 'down' | 'up', string>;
}
