# Forehall

Forehall is an open-source base for building 3D web apps with
[React Three Fiber](https://r3f.docs.pmnd.rs/). It is early work in progress:
nothing is published yet, and the APIs will change.

## Packages

| Path                                     | Package              | Status      |
| ---------------------------------------- | -------------------- | ----------- |
| [`packages/space`](./packages/space)     | `@forehall/space`    | In progress |
| [`packages/presence`](packages/presence) | `@forehall/presence` | Placeholder |
| [`packages/laravel`](packages/laravel)   | `forehall/laravel`   | Placeholder |
| [`starter`](./starter)                   | `forehall/starter`   | Placeholder |

## Development

You need Node 22.18 or newer and pnpm 10 (`corepack enable` picks up the
version pinned in `package.json`).

```bash
pnpm install
pnpm test
```

Other scripts: `pnpm lint`, `pnpm types`, `pnpm format:check`, `pnpm build`,
`pnpm pack:dry` and `pnpm size` (the asset and texture budget check).

See [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## Licence

MIT. See [LICENSE](./LICENSE). The software is provided "as is", without
warranty of any kind.
