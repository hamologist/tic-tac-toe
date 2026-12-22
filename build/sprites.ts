// Turns the PNG files in app/sprites into what the app draws, as the module
// `virtual:sprites`: X and O in each player's color, and one board made of the
// nine tiles, because separate tiles show seams at some zoom levels.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import type { Plugin } from 'vite';

const FOLDER = join(import.meta.dirname, '../app/sprites');
const TILE = 64;

// The same colors as --blue and --orange in app.css.
const BLUE = [0x1d, 0x4e, 0xd8];
const ORANGE = [0xc2, 0x41, 0x0c];

const read = (name: string) => PNG.sync.read(readFileSync(join(FOLDER, `${name}.png`)));
const toUrl = (image: PNG) => `data:image/png;base64,${PNG.sync.write(image).toString('base64')}`;

function board(): PNG {
  const whole = new PNG({ width: TILE * 3, height: TILE * 3 });
  const names = [
    ['top-left', 'top-middle', 'top-right'],
    ['middle-left', 'middle', 'middle-right'],
    ['bottom-left', 'bottom-middle', 'bottom-right'],
  ];
  names.forEach((row, y) => row.forEach((name, x) => {
    PNG.bitblt(read(`board-${name}`), whole, 0, 0, TILE, TILE, x * TILE, y * TILE);
  }));
  return whole;
}

function colored(name: string, color: number[]): PNG {
  const image = read(name);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.set(color, i); // leaves the transparency alone
  }
  return image;
}

export function sprites(): Plugin {
  const id = 'virtual:sprites';
  return {
    name: 'sprites',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(loaded) {
      if (loaded !== `\0${id}`) {
        return;
      }
      const marks = (name: string) => ({ blue: toUrl(colored(name, BLUE)), orange: toUrl(colored(name, ORANGE)) });
      const lines = {
        row: toUrl(read('horizontal-line')),
        column: toUrl(read('vertical-line')),
        down: toUrl(read('diagonal-line-1')),
        up: toUrl(read('diagonal-line-2')),
      };
      return `export const board = ${JSON.stringify(toUrl(board()))};
export const marks = ${JSON.stringify({ X: marks('x'), O: marks('o') })};
export const lines = ${JSON.stringify(lines)};`;
    },
  };
}
