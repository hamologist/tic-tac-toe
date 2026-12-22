# tic-tac-toe

Tic Tac Toe for two friends in real time. Players pick a username, share a link and play, with no accounts or sign-up. It runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/).

**So far this repository holds only the server.** The app comes next, and will be served from the same address.

The [API guide](docs/API.md) describes how to talk to the server, and starts with a complete working example.

## Development

You need [Node.js](https://nodejs.org/) 22.19 or later, but no Cloudflare account.

```sh
npm install
npm run dev         # run on port 8080, with a local database
npm test
npm run typecheck
```

Create a player to check that it works:

```sh
curl -X POST localhost:8080/api/players -d '{"username":"alice"}'
```

All settings are in `cloudflare.config.ts`.

## Deployment

This isn't set up yet. The first deploy needs a D1 database, whose ID replaces the placeholder in `cloudflare.config.ts` and `package.json`.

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
| `server/index.ts` | HTTP endpoints, and passing WebSockets to their game |
| `server/game.ts` | The Durable Object: connections, actions, events and expiry |
| `server/rules.ts` | The rules of the game, which know nothing about Cloudflare |
| `server/players.ts` | Players in D1 |
| `server/secrets.ts` | Creating and hashing secrets |
| `migrations/` | Changes to the D1 database, in order |

The server is based on [rps-backend](https://github.com/hamologist/rps-backend). Two rules keep it working when you change it:

- Save the state before you reply, and don't `await` between loading and saving it. Then two actions can never overlap.
- Don't use `setInterval` or long timers, which stop the object from sleeping. Use its alarm.
