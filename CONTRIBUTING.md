# Contributing to Forehall

Thanks for your interest. Forehall is in beta, so things move quickly and
the APIs still change.

## Before you start

- Open an issue before starting anything large, so we can agree on the shape
  first. Small fixes can go straight to a pull request.
- Issues labelled
  [good first issue](https://github.com/nexence-labs/forehall/labels/good%20first%20issue)
  are a good place to start.
- Security problems go through [SECURITY.md](./SECURITY.md), not a public
  issue.

## Where things live

Everything is in this one repository:

- `packages/space`: `@forehall/space`, the canvas (TypeScript, React Three
  Fiber).
- `packages/presence`: `@forehall/presence`, room presence (TypeScript).
- `packages/laravel`: `forehall/laravel`, rooms and the move endpoint (PHP).
- `starter`: `forehall/starter`, the app that uses all three.

`forehall-laravel` and `forehall-starter` on GitHub are read-only mirrors
that the release workflow publishes to. Pull requests go to `main` here.

## Checks

Before you push:

```bash
pnpm format:check
pnpm lint
pnpm types
pnpm test
```

For PHP changes, run `composer lint` and `composer test` in
`packages/laravel` (Pint, then Pest), or `composer test` in `starter` (both
in one).

CI runs once a maintainer has reviewed the pull request and added the
`ready-for-ci` label.

## Dependencies

Keep them permissively licensed (MIT, Apache-2.0, BSD or ISC). Say in the pull
request what any new dependency is for and what licence it has.

## Licence

By contributing, you agree that your contribution is licensed under the
project's MIT licence. The software is provided "as is", without warranty of
any kind.
