# forehall/starter

A Laravel 13, Inertia 3 and React 19 app that signs you in and puts you in a
3D room, rendered with [`@forehall/space`](../packages/space) and served by
[`forehall/laravel`](../packages/laravel).

**Status:** beta, starting with `0.1.0-beta.1`. The APIs will change before
1.0.

## What you get

- Sign-in with [Fortify](https://laravel.com/docs/fortify): register, log in,
  log out and reset a password, with pages from Laravel's React starter kit
  (shadcn and Tailwind 4).
- After signing in you land on `/rooms/default`: one room, shared by every
  signed-in user. It is a plain studio: a curved floor-to-wall shell and a
  vessel on a plinth. Drag the vessel (or its plinth) to move it, drag empty
  space to look around, click it to select it, and click empty space or press
  Escape to clear. See [The studio look](#the-studio-look).
- **Presence**, with [`@forehall/presence`](../packages/presence) and
  [Reverb](https://reverb.laravel.com): you see who else is in the room, and
  when someone drags the vessel everyone sees it move. Each move is saved on the
  server first, and the server's copy wins.
- **Solo mode.** If Reverb isn't running, a banner says presence is offline
  and the room keeps working: moves still save, and others see them when they
  next load the room. It reconnects on its own when Reverb is back, or at once
  with the banner's Try again. Locally (`APP_ENV=local`) the banner also says
  how to start Reverb.
- Where 3D can't or shouldn't run (no WebGL2, reduced motion, data saver, a
  slow connection, or frames too slow on every tier), the room shows a poster
  that lists what's in it as text.
- Postgres in [Sail](https://laravel.com/docs/sail), and database-backed
  sessions, cache and queue.

## Run it

You need Docker (for Sail), PHP 8.4, Composer, Node 22.18 or newer and
pnpm 10.

```bash
composer create-project forehall/starter my-room 0.1.0-beta.1
cd my-room
php artisan forehall:reverb-keys
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate --seed
pnpm install
pnpm dev
```

Composer skips prereleases unless you name the version, as above.
`create-project` copies `.env.example` to `.env` and sets the app key.

`forehall:reverb-keys` writes a new Reverb app id, key and secret into your
`.env`; `.env.example` ships none. Run it before `sail up`, because the
Reverb container reads them when it starts.

To work on the starter inside the Forehall monorepo instead, see
[Development](#development).

Open http://localhost (set `APP_PORT` and `APP_URL` in `.env` to use another
port), register, and you're in the room. Mail goes to the log
(`storage/logs/laravel.log`), including password reset links.

Stop it with `./vendor/bin/sail down`.

To check the fallbacks by hand, add `?webgl=off` to the room's URL to see the
poster, or `?overlay=1` to see the tier, draw calls and triangles.

### Presence

Sail runs Reverb as its own service, `reverb`, on port 8080
(`FORWARD_REVERB_PORT` changes the port on your machine; keep
`VITE_REVERB_PORT` pointing at it). To see presence, sign in as two
different users, for example in a normal and a private window, and drag the
vessel in one.

To see solo mode, stop Reverb with `./vendor/bin/sail stop reverb`: the
banner appears and moves still save. Start it again with
`./vendor/bin/sail start reverb` and the room reconnects without a reload.

To try it from a phone on the same network, set `VITE_REVERB_HOST` to your
computer's LAN address, add that address to `REVERB_ALLOWED_ORIGINS`, and
open the app by that address too (with `APP_URL` to match).

In production, put Reverb behind a proxy that terminates TLS so browsers
connect over `wss`, set `VITE_REVERB_SCHEME=https`, and list only your real
host in `REVERB_ALLOWED_ORIGINS`. This starter doesn't deploy anything for
you; see Laravel's Reverb documentation.

## Settings

All in `.env`:

| Setting                        | Default | What it does                                                                       |
| ------------------------------ | ------- | ---------------------------------------------------------------------------------- |
| `FOREHALL_REGISTRATION`        | `true`  | The sign-up form. Turn it off on a deployed copy you don't want strangers to join. |
| `FOREHALL_EMAIL_VERIFICATION`  | `false` | Asks new users to confirm their email address.                                     |
| `FOREHALL_TWO_FACTOR`          | `false` | Two-factor sign-in with an authenticator app.                                      |
| `FOREHALL_PASSKEYS`            | `false` | Passkey sign-in.                                                                   |
| `FOREHALL_PRESENCE_SHOW_NAMES` | `false` | Shows each user's name to others in a room. Off, they appear as "Guest XXXX".      |
| `FORWARD_REVERB_PORT`          | `8080`  | The port Reverb listens on, on your machine.                                       |
| `SENTRY_LARAVEL_DSN`           | blank   | Error reporting to Sentry; off while blank.                                        |

Sign-in attempts are throttled to five a minute per email address and IP. No
users are seeded: the first account is the one you register. Anyone who can
register can also move the shared vessel; moves are limited to 120 a minute per
user.

Every signed-in user can enter every room: there is no room membership.
Before you add a room that isn't meant for everyone, replace
`forehall/laravel`'s `RoomPolicy` with your own
(`Gate::policy(Room::class, ...)`). Otherwise every signed-in user can open
that room, join its presence channel and move its objects.

The room route, its middleware and the default room's name live in
`config/forehall.php` once you publish it:
`php artisan vendor:publish --tag=forehall-config`.

## The studio look

The default room is drawn in code, with no models or texture files:

- **Shell:** floor, a 2 m cove and the wall in one mesh, 12 by 6.5 by 4.5 m.
  Floor and wall share one material; their colours, and a soft darkening
  where the floor curves up into the wall, are vertex colours.
- **Plinth and vessel:** each room object is a plinth (0.45 m radius, 0.60 m
  tall) with the vessel on it, and a soft contact blob under the vessel whose
  texture is made at runtime.
- **Light:** an environment of three soft panels, rendered once at mount (no
  HDR download), and one directional light. No shadow maps, no
  post-processing.
- **Camera:** it looks at the vessel and orbits within limits, so you can't
  go behind the wall or under the floor. Panning is off.

Light and dark follow the appearance setting. The colours are in
`resources/js/lib/room-palette.ts`, the sizes in
`resources/js/lib/studio-geometry.ts` and the scene in
`resources/js/rooms/default.tsx`. The look's options live in
`resources/js/forehall.config.ts`:

- **`signature`**: the piece that makes the room yours. On by default:
  `{ kind: 'arch' }` is the Nexence arch, 2.6 m wide, 3.1 m to the crown,
  0.25 m deep, standing 0.7 m in front of the wall, in the accent colour
  (one mesh, about 1,100 triangles, one draw call). Pass
  `arch: { width, height, thickness, depth, z }` to resize or move it. To
  turn it off, set `signature: false` (or `{ kind: 'none' }`) for the plain
  studio, with no signature piece.
  `{ kind: 'custom', component }` renders your own R3F component inside the
  scene, given the current `accent`; wrap it in `React.lazy` so three.js
  stays out of the page shell. The arch is decorative: it takes no clicks.
- **`accent`**: the colour that marks a selection, colours the arch, and
  styles the room's panels. It stays when the signature is off. An accent
  pair without enough contrast (3:1 on the wall, 4.5:1 for text on it)
  prints a warning in the browser console; the room still renders.
- **`intro`**: on by default (`true`), it eases the camera in when the room
  first appears: it starts 1.3 times further out and settles on the default
  view over 1.5 s. It's skipped for visitors who prefer reduced motion, and
  stops as soon as the visitor presses on the room or zooms. Set
  `intro: false` to turn it off.

Every material is a `MeshStandardMaterial` with metalness 0, with one
exception: the selection outline is drei's `<Outlines>` (an inverted hull
with a basic material), drawn only while the vessel is selected. Selecting
never changes the vessel's colour.

## Before you deploy a copy

The starter stores each user's name, email address and a password hash. If
you deploy it for other people, you are responsible for that data: add your
own privacy notice and terms, and decide whether registration should be open.
The starter has no privacy page of its own, on purpose: a placeholder would
look finished without saying anything true about your deployment.

The starter sends nothing to third parties by default: no analytics, no
external fonts, and Sentry is off while `SENTRY_LARAVEL_DSN` is blank.

- **Sentry.** With `SENTRY_SEND_DEFAULT_PII=false`, the SDK doesn't attach
  the user and IP address on its own, but URLs and stack traces can still
  hold personal data. Sentry is a third party, usually outside South Africa:
  don't turn it on without a written operator agreement and a check of
  cross-border transfers (section 72 of POPIA, or your own law's
  equivalent).
- **Broadcaster.** Stay on self-hosted Reverb unless you have the same kind
  of agreement. Switching to Pusher, Ably or another hosted service sends
  presence and moves to that provider, which is an operator relationship and
  usually a cross-border transfer. The starter doesn't come with those
  agreements.
- **Logs.** `.env.example` logs to one file that is never rotated. In
  production, use `LOG_STACK=daily` with a short `LOG_DAILY_DAYS`, so logs
  don't keep traces of people indefinitely.
- **Deleting an account** removes the user's row and ends their session.
  Server logs and backups can still hold traces of them for a while.

Presence shows who is in a room right now; nothing about it is stored. By
default others see each user as a participant id and a "Guest" label, never
an email address. The id is a pseudonym: other users can't turn it back into
an account, but you, as the operator, can, so treat it as personal data. A
person currently has the same id in every room, and changing `APP_KEY`
changes every id. If you turn on `FOREHALL_PRESENCE_SHOW_NAMES`, users'
names are shown to everyone in the room: tell your users so.

## Development

```bash
composer test   # Pint, then Pest (SQLite in memory)
composer lint   # Pint, fixing
pnpm types      # TypeScript (run `pnpm wayfinder` first on a fresh checkout)
pnpm build      # production assets
```

### Inside the Forehall monorepo

The starter is developed in
[nexence-labs/forehall](https://github.com/nexence-labs/forehall), where it
uses the local packages instead of the published ones: `composer.json`
reaches `forehall/laravel` through a path repository, and `package.json`
takes `@forehall/space` and `@forehall/presence` from the workspace. The
release workflow swaps those for the released versions.

From a clean checkout of the monorepo:

```bash
cd starter
composer install
cp .env.example .env
php artisan key:generate
php artisan forehall:reverb-keys
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate --seed
pnpm install
pnpm --filter @forehall/space --filter @forehall/presence build
pnpm dev
```

The build step compiles the workspace copies of `@forehall/space` and
`@forehall/presence`, which the room page imports. Run it again after
changing either package.

## Licence

MIT. See [LICENSE](./LICENSE), which also credits the parts that come from
Laravel's React starter kit. The software is provided "as is", without
warranty of any kind.
