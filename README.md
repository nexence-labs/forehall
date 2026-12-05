# Forehall

Forehall is an open-source base for building 3D web apps with
[React Three Fiber](https://r3f.docs.pmnd.rs/) and Laravel. It gives you a
canvas that picks a quality tier for each device and falls back to a plain
HTML poster, a shared room where signed-in users see each other and move
objects live, and a starter app that puts the two together.

**Status:** beta, starting with `0.1.0-beta.1`. The APIs will change before
1.0, and the beta is meant for trying out, not for production yet.

## Packages

All four share one version.

| Package                                     | Where     | What it is                                                     |
| ------------------------------------------- | --------- | -------------------------------------------------------------- |
| [`@forehall/space`](./packages/space)       | npm       | The canvas: device tiers, slow-frame fallback, HTML poster     |
| [`@forehall/presence`](./packages/presence) | npm       | Who is in a room, live moves, and solo mode without a server   |
| [`forehall/laravel`](./packages/laravel)    | Packagist | Rooms, objects, the room route, the move endpoint and presence |
| [`forehall/starter`](./starter)             | Packagist | A Laravel 13, Inertia 3 and React 19 app using all three       |

The Composer packages are published from read-only mirrors
([forehall-laravel](https://github.com/nexence-labs/forehall-laravel),
[forehall-starter](https://github.com/nexence-labs/forehall-starter)). Issues
and pull requests go here.

## Try it

The starter is the quickest way in. You need Docker (for
[Sail](https://laravel.com/docs/sail), which runs Postgres and Reverb), PHP
8.4, Composer, Node 22.18 or newer and pnpm 10.

```bash
composer create-project forehall/starter my-room 0.1.0-beta.1
cd my-room
php artisan forehall:reverb-keys
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate --seed
pnpm install
pnpm dev
```

Composer skips prereleases unless you name the version, as above. Then open
http://localhost, register, and you're in the room. The
[starter's README](./starter/README.md) covers settings, presence and what to
check before deploying a copy.

To use the pieces in an app of your own: `npm install @forehall/space@beta`
for the canvas, and see the [`forehall/laravel`](./packages/laravel) and
[`@forehall/presence`](./packages/presence) READMEs for rooms and presence.

## How the renderer falls back

`@forehall/space` renders with WebGL2 at one of three tiers (`high`,
`standard`, `lite`), chosen from the device's GPU, cores, memory and screen.
If frames run slow it drops a tier, and after the last one it shows the
poster. The poster also shows with no WebGL2, software graphics, reduced
motion, data saver, a 2G or 3G connection, or if the canvas fails to start.
The starter's poster lists the room's objects as text.

## Known limits in the beta

- **One shared room.** Every signed-in user can enter every room and move its
  objects. There is no room membership. An app that adds a private room must
  replace the room policy first.
- **Participant ids are the same in every room.** They are pseudonyms, not
  anonymous: the app's operator can link them to accounts.
- **Presence needs a Pusher-protocol server.** The starter runs Laravel
  Reverb. Without it, rooms run in solo mode: moves still save, and others
  see them when they reload.
- **WebGL2 only.** WebGPU isn't used yet.
- **Bundle size.** The starter's room page paints a light shell first, then
  loads the 3D canvas (three.js, React Three Fiber, drei, `@forehall/space`)
  as a lazy chunk. The budget is 150 KB gzipped for the shell and 300 KB for
  the lazy 3D chunk. It is report-only: `pnpm size:room` (after
  `pnpm starter:build`) prints both sizes and warns when one is over, but CI
  won't fail on it until 0.1.0.
- **English only**, and the APIs will change before 1.0.

## Development

You need Node 22.18 or newer and pnpm 10 (`corepack enable` picks up the
version pinned in `package.json`).

```bash
pnpm install
pnpm test
```

Other scripts: `pnpm lint`, `pnpm types`, `pnpm format:check`, `pnpm build`,
`pnpm pack:dry` and `pnpm size` (the asset and texture budget check).

See [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request,
[SECURITY.md](./SECURITY.md) to report a vulnerability, and
[docs/releasing.md](./docs/releasing.md) for how releases are made.

## Licence

MIT. See [LICENSE](./LICENSE). The software is provided "as is", without
warranty of any kind.
