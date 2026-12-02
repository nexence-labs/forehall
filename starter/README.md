# forehall/starter

A Laravel 13, Inertia 3 and React 19 app that signs you in and puts you in a
3D room, rendered with [`@forehall/space`](../packages/space) and served by
[`forehall/laravel`](../packages/laravel).

**Status:** alpha. `composer create-project forehall/starter` is **not
available yet**: until the beta, the starter only runs from inside the
Forehall monorepo, where it uses the local packages.

## What you get

- Sign-in with [Fortify](https://laravel.com/docs/fortify): register, log in,
  log out and reset a password, with pages from Laravel's React starter kit
  (shadcn and Tailwind 4).
- After signing in you land on `/rooms/default`: one room, shared by every
  signed-in user, with one cube. Drag to look around, click the cube to select
  it, and click empty space or press Escape to clear.
- Where 3D can't or shouldn't run (no WebGL2, reduced motion, data saver, a
  slow connection, or frames too slow on every tier), the room shows a poster
  that lists what's in it as text.
- Postgres in [Sail](https://laravel.com/docs/sail), and database-backed
  sessions, cache and queue.

This is a solo room: there's no presence or live updates yet.

## Run it

From a clean checkout of the monorepo, with Docker, PHP 8.4, Composer, Node
22 and pnpm installed:

```bash
cd starter
composer install
cp .env.example .env
./vendor/bin/sail up -d
./vendor/bin/sail artisan key:generate
./vendor/bin/sail artisan migrate --seed
pnpm install
pnpm --filter @forehall/space build
pnpm dev
```

The `@forehall/space` build step compiles the workspace copy of the 3D
package, which the room page imports. Run it again after changing that
package.

Open http://localhost (set `APP_PORT` and `APP_URL` in `.env` to use another
port), register, and you're in the room. Mail goes to the log
(`storage/logs/laravel.log`), including password reset links.

Stop it with `./vendor/bin/sail down`.

To check the fallbacks by hand, add `?webgl=off` to the room's URL to see the
poster, or `?overlay=1` to see the tier, draw calls and triangles.

## Settings

All in `.env`:

| Setting                       | Default | What it does                                                                       |
| ----------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `FOREHALL_REGISTRATION`       | `true`  | The sign-up form. Turn it off on a deployed copy you don't want strangers to join. |
| `FOREHALL_EMAIL_VERIFICATION` | `false` | Asks new users to confirm their email address.                                     |
| `FOREHALL_TWO_FACTOR`         | `false` | Two-factor sign-in with an authenticator app.                                      |
| `FOREHALL_PASSKEYS`           | `false` | Passkey sign-in.                                                                   |
| `SENTRY_LARAVEL_DSN`          | blank   | Error reporting to Sentry; off while blank.                                        |

Sign-in attempts are throttled to five a minute per email address and IP. No
users are seeded: the first account is the one you register.

The room route, its middleware and the default room's name live in
`config/forehall.php` once you publish it:
`php artisan vendor:publish --tag=forehall-config`.

## Before you deploy a copy

The starter stores each user's name, email address and a password hash. If
you deploy it for other people, you are responsible for that data: add your
own privacy notice and terms, and decide whether registration should be open.
The starter sends nothing to third parties by default (no analytics, no
external fonts, Sentry off).

## Development

```bash
composer test   # Pint, then Pest (SQLite in memory)
composer lint   # Pint, fixing
pnpm types      # TypeScript (run `pnpm wayfinder` first on a fresh checkout)
pnpm build      # production assets (build @forehall/space first)
```

Inside the monorepo, `composer.json` reaches `forehall/laravel` through a
path repository and `package.json` uses `@forehall/space` from the workspace.
Both are listed under `extra.forehall.monorepo-only` and
`forehall.monorepoOnly`, so the release can swap them for published versions.

## Licence

MIT. See [LICENSE](./LICENSE), which also credits the parts that come from
Laravel's React starter kit. The software is provided "as is", without
warranty of any kind.
