# tic-tac-toe

Tic Tac Toe for two friends in real time. Players pick a username, share a link and play, with no accounts or sign-up. It runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/).

The app is written in [Svelte](https://svelte.dev/), and one Worker serves both it and the API. The [API guide](docs/API.md) describes how they talk to each other.

## Development

You need [Node.js](https://nodejs.org/) 22.19 or later, but no Cloudflare account.

```sh
npm install
npm run dev         # run on port 8080, with a local database
npm test
npm run typecheck
```

Open http://localhost:8080 and start a game, then open the invite link in another tab. Each tab is its own player.

All settings are in `cloudflare.config.ts`.

## Deployment

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), Cloudflare's own CI, is connected to this repository:

- **Every merge to `main` is deployed** once the type checks and tests pass: first the changes to the database, then the Worker. If a build fails, the previous version stays up.
- **Every other branch gets a preview**, a separate copy of the game at its own address, which Cloudflare posts on the pull request. All previews share one database, and it isn't the real one.

Its settings are in the Cloudflare dashboard, under the Worker's Settings > Build:

| Setting | Value |
|---|---|
| Build command | `npm run typecheck && npm test` |
| Deploy command | `npm run deploy` |
| Preview build command | None, because GitHub already tests pull requests |
| Preview command | `npm run deploy:preview` |
| API token | Needs D1 edit access, which the tokens that Cloudflare creates for builds don't have |

To deploy from your own computer instead:

```sh
npx cf auth login   # once
npm run deploy      # update the database, then the Worker
```

The game is at https://tictactoe.hamologist.com. To use another address, change `domains` in `cloudflare.config.ts`.

To deploy to an account of your own, create a database with `npx cf d1 create --name tic-tac-toe` and another for previews, and put their IDs in `cloudflare.config.ts` and `package.json`.

`GET /api/healthz` returns `200` when the server and its database are working.

## How it works

```
             ┌────────┐  players   ┌────┐
 browser ──► │ Worker │ ─────────► │ D1 │
             └───┬────┘            └────┘
                 │ /ws/{game_id}      ▲ checks the player
                 ▼                    │
          ┌─────────────┐             │
          │TicTacToeGame│ ────────────┘
          │ (one each)  │
          └─────────────┘
```

- **Every game is its own [Durable Object](https://developers.cloudflare.com/durable-objects/)**, a small server with its own storage. It holds the game's state and both players' WebSockets, so games can't affect each other.
- **Players are in [D1](https://developers.cloudflare.com/d1/)**, a shared SQL database, because they exist before they join a game and can play in several. A game keeps a copy of its players' names.
- **Games sleep.** Between messages the object is removed from memory, with its WebSockets still open, and costs nothing. Anything it needs later must be in its storage or in a WebSocket's attachment.
- **Games delete themselves.** Each one sets an alarm when it is created, and wipes its storage after 24 hours without a move. Expired players are deleted by an hourly job.

| Path | Contents |
|---|---|
| `app/App.svelte`, `app/components/` | The screens |
| `app/game.svelte.ts` | Which screen to show, and everything a player can do |
| `app/client.ts` | HTTP, the WebSocket and reconnecting |
| `app/storage.ts` | What the browser remembers: the player, the game and an opened invite |
| `app/wording.ts` | Names and sentences, including what screen readers hear |
| `app/sprites/` | The art, from [godot-tic-tac-toe](https://github.com/hamologist/godot-tic-tac-toe) |
| `build/sprites.ts` | Colors X and O and joins the board tiles, during the build |
| `server/index.ts` | HTTP endpoints, and passing WebSockets to their game |
| `server/game.ts` | The Durable Object: connections, actions, events and expiry |
| `server/rules.ts` | The rules of the game, which know nothing about Cloudflare |
| `server/players.ts` | Players in D1 |
| `server/secrets.ts` | Creating and hashing secrets |
| `migrations/` | Changes to the D1 database, in order |

The server is based on [rps-backend](https://github.com/hamologist/rps-backend), and the app's connection code on the Rock Paper Scissors page in [hamologist-website](https://github.com/hamologist/hamologist-website). Two rules keep the server working when you change it:

- Save the state before you reply, and don't `await` between loading and saving it. Then two actions can never overlap.
- Don't use `setInterval` or long timers, which stop the object from sleeping. Use its alarm.
