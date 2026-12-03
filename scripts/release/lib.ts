// The pure parts of a Forehall release: version rules, the rewrite of the
// starter's monorepo-only links, the README changes for the mirrors, and the
// check that nothing monorepo-only is left. prepare.ts does the file work.

export const MONOREPO = 'nexence-labs/forehall';

/** The npm packages a release publishes, by workspace folder. */
export const NPM_PACKAGES = [
    { dir: 'packages/space', name: '@forehall/space' },
    { dir: 'packages/presence', name: '@forehall/presence' },
] as const;

/** The Composer packages a release mirrors, by monorepo folder. */
export const MIRRORS = [
    {
        dir: 'packages/laravel',
        repo: 'nexence-labs/forehall-laravel',
        name: 'forehall/laravel',
    },
    {
        dir: 'starter',
        repo: 'nexence-labs/forehall-starter',
        name: 'forehall/starter',
    },
] as const;

const SEMVER =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function isVersion(version: string): boolean {
    return SEMVER.test(version);
}

/**
 * The npm dist-tag for a version: a prerelease goes under its own name
 * (0.1.0-beta.1 → beta), so `latest` only moves on a final release.
 */
export function distTagFor(version: string): string {
    const match = SEMVER.exec(version);
    if (!match) throw new Error(`Not a version: ${version}`);
    const prerelease = match[4];
    if (prerelease === undefined) return 'latest';

    const name = prerelease.split('.')[0] ?? '';
    if (!/^[A-Za-z][A-Za-z-]*$/.test(name)) {
        throw new Error(
            `A prerelease needs a name before its number, like 0.1.0-beta.1: ${version}`,
        );
    }
    return name;
}

/**
 * The one version every package shares until 1.0 (plan v3). Returns it, or
 * the reasons it can't be released: the npm packages disagree, it isn't a
 * version, or it doesn't match the tag being released.
 */
export function checkVersions(
    versions: Record<string, string>,
    tag?: string,
): { version: string; problems: string[] } {
    const problems: string[] = [];
    const distinct = [...new Set(Object.values(versions))];

    if (distinct.length !== 1) {
        problems.push(
            `The npm packages must share one version: ${Object.entries(versions)
                .map(([name, version]) => `${name} ${version}`)
                .join(', ')}.`,
        );
    }

    const version = distinct[0] ?? '';
    if (!isVersion(version)) {
        problems.push(`Not a version: "${version}".`);
    }

    if (tag !== undefined && tag !== `v${version}`) {
        problems.push(
            `Tag ${tag} doesn't match the package version ${version}: bump package.json in a PR, or tag v${version}.`,
        );
    }

    return { version, problems };
}

type Json = Record<string, unknown>;

function object(value: unknown): Json | undefined {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Json)
        : undefined;
}

/**
 * The starter's composer.json as released: the path repository to
 * ../packages/laravel goes, and `forehall/laravel` requires the version
 * being released instead of `@dev`.
 */
export function rewriteStarterComposer(composer: Json, version: string): Json {
    const out = structuredClone(composer);

    const repositories = object(out.repositories);
    if (repositories) {
        delete repositories['forehall-laravel'];
        if (Object.keys(repositories).length === 0) delete out.repositories;
    }

    const require = object(out.require);
    if (!require || !('forehall/laravel' in require)) {
        throw new Error(
            "The starter's composer.json doesn't require forehall/laravel.",
        );
    }
    require['forehall/laravel'] = version;

    const extra = object(out.extra);
    if (extra) {
        delete extra.forehall;
        if (Object.keys(extra).length === 0) delete out.extra;
    }

    return out;
}

/**
 * The starter's package.json as released: `workspace:*` on the Forehall
 * packages becomes the version being released, the monorepo-only notes go,
 * and pnpm is pinned the way the monorepo pins it (the mirror has no
 * workspace root to inherit that from).
 */
export function rewriteStarterPackage(
    pkg: Json,
    version: string,
    root: { packageManager: string; engines?: Json },
): Json {
    const out = structuredClone(pkg);

    for (const field of ['dependencies', 'devDependencies'] as const) {
        const deps = object(out[field]);
        if (!deps) continue;
        for (const [name, range] of Object.entries(deps)) {
            if (typeof range === 'string' && range.startsWith('workspace:')) {
                if (!NPM_PACKAGES.some((p) => p.name === name)) {
                    throw new Error(
                        `${name} uses ${range} but isn't a package a release publishes.`,
                    );
                }
                deps[name] = version;
            }
        }
    }

    delete out.forehall;
    out.packageManager = root.packageManager;
    if (root.engines) out.engines = root.engines;

    return out;
}

/**
 * The pnpm settings the starter gets from the monorepo's
 * pnpm-workspace.yaml today. Its types augment @inertiajs/core, which must
 * be resolvable from the app.
 */
export const STARTER_PNPM_WORKSPACE = `# The starter's types augment @inertiajs/core, so it must be resolvable from
# the app (as in Laravel's React starter kit).
publicHoistPattern:
  - '@inertiajs/core'
`;

/**
 * A mirror's README: a read-only notice on top, and links that climb out of
 * the package folder (../) pointed at the monorepo instead, where they
 * still lead somewhere.
 */
export function rewriteMirrorReadme(
    readme: string,
    dir: string,
    ref: string,
): string {
    const base = `https://github.com/${MONOREPO}`;
    const notice =
        `> **Read-only mirror.** This repository is published from ` +
        `[\`${dir}\`](${base}/tree/${ref}/${dir}) in [${MONOREPO}](${base}) ` +
        `by its release workflow. Issues and pull requests go to the monorepo.\n\n`;

    const linked = readme.replace(
        /\]\((\.\.\/[^)\s]*)\)/g,
        (_match, target: string) => {
            const resolved = new URL(
                target,
                `https://x/${dir}/`,
            ).pathname.slice(1);
            return `](${base}/tree/${ref}/${resolved})`;
        },
    );

    return notice + linked;
}

/** A file in a mirror tree or an npm tarball, for the leftover check. */
export type ReleaseFile = { where: string; path: string; content: string };

/**
 * Everything monorepo-only that must not reach a mirror or a tarball (spec
 * R4). Returns one line per problem; empty means clean.
 */
export function findLeftovers(files: ReleaseFile[]): string[] {
    const problems: string[] = [];
    const say = (file: ReleaseFile, what: string) =>
        problems.push(`${file.where}: ${file.path}: ${what}`);

    for (const file of files) {
        const name = file.path.split('/').pop();

        if (name === 'composer.lock' || name === 'pnpm-lock.yaml') {
            say(file, 'lockfile from the monorepo');
            continue;
        }

        // In the manifests only: a README may describe the markers.
        if (
            (name === 'composer.json' || name === 'package.json') &&
            /monorepo-?only/i.test(file.content)
        ) {
            say(file, 'monorepo-only marker');
        }

        if (name === 'composer.json') {
            const composer = JSON.parse(file.content) as Json;
            const repositories = object(composer.repositories);
            const list = Array.isArray(composer.repositories)
                ? (composer.repositories as unknown[])
                : Object.values(repositories ?? {});
            for (const repository of list) {
                if (object(repository)?.type === 'path') {
                    say(file, 'path repository');
                }
            }
            for (const field of ['require', 'require-dev']) {
                for (const [dep, constraint] of Object.entries(
                    object(composer[field]) ?? {},
                )) {
                    if (
                        typeof constraint === 'string' &&
                        /@dev\b|dev-/.test(constraint)
                    ) {
                        say(file, `${dep} requires ${constraint}`);
                    }
                }
            }
        }

        if (name === 'package.json') {
            const pkg = JSON.parse(file.content) as Json;
            for (const field of [
                'dependencies',
                'devDependencies',
                'peerDependencies',
                'optionalDependencies',
            ]) {
                for (const [dep, range] of Object.entries(
                    object(pkg[field]) ?? {},
                )) {
                    if (
                        typeof range === 'string' &&
                        /^(workspace|link|file|portal):/.test(range)
                    ) {
                        say(file, `${dep} is ${range}`);
                    }
                }
            }
        }

        if (name === 'README.md' && /\]\(\.\.\//.test(file.content)) {
            say(file, 'link out of the package folder');
        }
    }

    return problems;
}
