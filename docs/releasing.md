# Releasing Forehall

One tag in this repository publishes all four packages at one shared version:

- `@forehall/space` and `@forehall/presence` on npm, with provenance, through
  trusted publishing (no npm token exists).
- `forehall/laravel` and `forehall/starter` on Packagist, through the
  read-only mirrors
  [forehall-laravel](https://github.com/nexence-labs/forehall-laravel) and
  [forehall-starter](https://github.com/nexence-labs/forehall-starter).

The workflow is [`.github/workflows/release.yml`](../.github/workflows/release.yml).
The scripts it runs are in [`scripts/release/`](../scripts/release).

## Steps

1. **Bump the version in a PR.** Set `version` in
   `packages/space/package.json` and `packages/presence/package.json` to the
   new version, for example `0.1.0-beta.1`. Composer reads its version from
   the tag, so there's nothing to change for the PHP packages. Merge the PR.
2. **Dry run on main.** Actions → release → Run workflow, mode `dry-run`, and
   in `tag` put the tag you're about to push (`v0.1.0-beta.1`). It builds
   everything, installs the starter from those files, smoke-tests it, and
   lists exactly what would be published and pushed. It writes nowhere
   public and needs no approval.
3. **Push the tag** from an up-to-date `main`:
   `git tag v0.1.0-beta.1 && git push origin v0.1.0-beta.1`. Only an org
   admin can push `v*` tags.
4. **Approve twice.** The run first re-runs every CI check. Then:
    - `publish-npm` waits for approval in the `npm` environment.
    - `mirrors` waits for approval in the `release` environment.
5. **Watch the smoke test.** It waits for Packagist (up to 20 minutes), then
   installs the published starter and checks it boots and serves the room.

## Prereleases

A version with a prerelease part (`0.1.0-beta.1`) is published under that
dist-tag (`beta`), so `latest` doesn't move until a final release. Composer
skips prereleases unless the exact version is asked for:

```bash
composer create-project forehall/starter my-app 0.1.0-beta.1
```

## Rehearsal

Mode `rehearsal` publishes only the npm packages, at the version in
`package.json`, through the real trusted-publishing path. Use it once
trusted publishing is set up, with a throwaway prerelease such as
`0.1.0-alpha.1`. It runs from `main`, needs the `npm` approval, and never
publishes under `latest`.

## When something fails

- **Before `publish-npm`:** nothing was published. Fix it in a PR and tag
  again (delete the unused tag first, as an org admin).
- **After `publish-npm`:** npm versions can't be unpublished and tags never
  move. Fix forward: fix it in a PR, bump to the next prerelease (`beta.2`),
  and release that. Every publishing step skips work that's already done, so
  re-running a failed job is safe.
- **Packagist was slow:** press Update on the package's Packagist page, then
  re-run the `smoke` job.

## Setup (done 3 Dec 2026)

- Ruleset "release tags": only org admins create, move or delete `v*` tags.
- Environments `npm` and `release`, each with a required reviewer, deployable
  from `main` and `v*` tags only.
- The `forehall-release` GitHub App, installed on the two mirrors only with
  Contents write. Its key is the `release` environment secret
  `MIRROR_APP_PRIVATE_KEY`, and its Client ID is the variable
  `MIRROR_APP_CLIENT_ID`. Deploy keys aren't allowed in this organisation.
- Packagist packages `forehall/laravel` and `forehall/starter`, auto-updated
  by GitHub webhooks on the mirrors.
- npm trusted publishers for both packages (set on Wed 9 Dec 2026, tasks 258
  and 262; an unused one expires after 2 days): repository
  `nexence-labs/forehall`, workflow `release.yml`, environment `npm`.
