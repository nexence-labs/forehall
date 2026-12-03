// Builds everything a release would publish, without publishing anything:
// the two npm tarballs, the two mirror trees with the starter's dev links
// rewritten, and a plan of what goes where. Fails if the versions disagree
// or anything monorepo-only is left (spec R2, R4, R8).
//
//   node scripts/release/prepare.ts --out <dir> [--tag v0.1.0-beta.1]
//                                   [--ref <monorepo commit>] [--skip-pack]
//
// --skip-pack leaves out the tarballs (they need `pnpm build` first). The
// release workflow always packs.
import { execFileSync } from 'node:child_process';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
    checkVersions,
    distTagFor,
    findLeftovers,
    MIRRORS,
    NPM_PACKAGES,
    type ReleaseFile,
    rewriteMirrorReadme,
    rewriteStarterComposer,
    rewriteStarterPackage,
    STARTER_PNPM_WORKSPACE,
} from './lib.ts';

type Json = Record<string, unknown>;

export type Plan = {
    version: string;
    distTag: string;
    tag: string | null;
    ref: string;
    /** Paths are relative to the --out folder. */
    npm: { name: string; version: string; tarball: string | null }[];
    mirrors: { name: string; repo: string; tree: string; tag: string | null }[];
};

const readJson = (path: string) =>
    JSON.parse(readFileSync(path, 'utf8')) as Json;

// Composer and the repo's Prettier both use four spaces.
const writeJson = (path: string, value: unknown) =>
    writeFileSync(path, `${JSON.stringify(value, null, 4)}\n`);

function git(...args: string[]): string {
    return execFileSync('git', args, { encoding: 'utf8' });
}

function filesUnder(dir: string): string[] {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

/** Copies the tracked files of one package folder into a mirror tree. */
function buildMirrorTree(
    mirror: (typeof MIRRORS)[number],
    out: string,
    version: string,
    ref: string,
    root: Json,
): void {
    const tracked = git('ls-files', '-z', '--', mirror.dir)
        .split('\0')
        .filter(Boolean);

    for (const file of tracked) {
        const path = relative(mirror.dir, file);
        // The starter's lockfile pins forehall/laravel to the monorepo's
        // local path. The mirror ships without one, like laravel/laravel.
        if (mirror.name === 'forehall/starter' && path === 'composer.lock') {
            continue;
        }
        const target = join(out, path);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(file, target); // Keeps the mode (artisan stays executable).
    }

    const readme = join(out, 'README.md');
    if (existsSync(readme)) {
        writeFileSync(
            readme,
            rewriteMirrorReadme(readFileSync(readme, 'utf8'), mirror.dir, ref),
        );
    }

    if (mirror.name === 'forehall/starter') {
        writeJson(
            join(out, 'composer.json'),
            rewriteStarterComposer(
                readJson(join(out, 'composer.json')),
                version,
            ),
        );
        writeJson(
            join(out, 'package.json'),
            rewriteStarterPackage(
                readJson(join(out, 'package.json')),
                version,
                {
                    packageManager: root.packageManager as string,
                    engines: root.engines as Json | undefined,
                },
            ),
        );
        writeFileSync(join(out, 'pnpm-workspace.yaml'), STARTER_PNPM_WORKSPACE);
    }
}

/** Files from one npm tarball that the leftover check reads. */
function tarballFiles(tarball: string): ReleaseFile[] {
    const where = tarball.split('/').pop() ?? tarball;
    const listed = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean);

    return listed
        .filter((path) =>
            /(^|\/)(package\.json|README\.md|[^/]*\.lock|pnpm-lock\.yaml)$/.test(
                path,
            ),
        )
        .map((path) => ({
            where,
            path,
            content: execFileSync('tar', ['-xzOf', tarball, path], {
                encoding: 'utf8',
            }),
        }));
}

export function prepare(options: {
    out: string;
    tag?: string;
    ref: string;
    pack: boolean;
}): Plan {
    const { out, tag, ref, pack } = options;
    const root = readJson('package.json');

    const versions = Object.fromEntries(
        NPM_PACKAGES.map((p) => [
            p.name,
            readJson(join(p.dir, 'package.json')).version as string,
        ]),
    );
    const { version, problems } = checkVersions(versions, tag);
    if (problems.length > 0) {
        throw new Error(problems.join('\n'));
    }
    const distTag = distTagFor(version);

    rmSync(out, { recursive: true, force: true });
    const files: ReleaseFile[] = [];
    const missingLicence: string[] = [];

    const mirrors = MIRRORS.map((mirror) => {
        const tree = join(out, 'mirrors', mirror.repo.replace(/^.*\//, ''));
        buildMirrorTree(mirror, tree, version, ref, root);
        for (const path of filesUnder(tree)) {
            const full = join(tree, path);
            // Text only: the marker scan has no business in images or fonts.
            if (
                statSync(full).size > 1024 * 1024 ||
                /\.(png|jpe?g|gif|webp|ico|glb|ktx2|woff2?)$/i.test(path)
            ) {
                continue;
            }
            files.push({
                where: mirror.repo,
                path,
                content: readFileSync(full, 'utf8'),
            });
        }
        if (!existsSync(join(tree, 'LICENSE'))) {
            missingLicence.push(mirror.repo);
        }
        return {
            name: mirror.name,
            repo: mirror.repo,
            tree: relative(out, tree),
            tag: tag ?? null,
        };
    });

    const npmDir = join(out, 'npm');
    mkdirSync(npmDir, { recursive: true });
    const npm = NPM_PACKAGES.map((p) => {
        if (!pack) return { name: p.name, version, tarball: null };
        const before = new Set(readdirSync(npmDir));
        execFileSync(
            'pnpm',
            ['--filter', p.name, 'pack', '--pack-destination', npmDir],
            { stdio: ['ignore', 'ignore', 'inherit'] },
        );
        const made = readdirSync(npmDir).filter((f) => !before.has(f));
        const [file] = made;
        if (made.length !== 1 || file === undefined) {
            throw new Error(
                `Expected one tarball for ${p.name}, got ${made.join(', ') || 'none'}.`,
            );
        }
        const tarball = join(npmDir, file);
        files.push(...tarballFiles(tarball));
        const listed = execFileSync('tar', ['-tzf', tarball], {
            encoding: 'utf8',
        }).split('\n');
        if (!listed.includes('package/LICENSE')) {
            missingLicence.push(file);
        }
        return { name: p.name, version, tarball: relative(out, tarball) };
    });

    // Spec R10: every published tarball and mirror carries the MIT LICENSE.
    if (missingLicence.length > 0) {
        throw new Error(`No LICENSE in: ${missingLicence.join(', ')}.`);
    }

    const leftovers = findLeftovers(files);
    if (leftovers.length > 0) {
        throw new Error(
            `Monorepo-only content would be released:\n${leftovers.map((l) => `  ${l}`).join('\n')}`,
        );
    }

    const plan: Plan = {
        version,
        distTag,
        tag: tag ?? null,
        ref,
        npm,
        mirrors,
    };
    writeJson(join(out, 'plan.json'), plan);
    return plan;
}

export function describe(plan: Plan): string {
    const lines = [
        `Release ${plan.version} from ${plan.ref}${plan.tag ? ` (tag ${plan.tag})` : ' (no tag)'}`,
        '',
        'npm (public, with provenance):',
        ...plan.npm.map(
            (p) =>
                `  ${p.name}@${p.version} under dist-tag "${plan.distTag}"${p.tarball ? `  ← ${p.tarball}` : '  (not packed)'}`,
        ),
        '',
        'Mirrors (fast-forward only, never forced):',
        ...plan.mirrors.map(
            (m) =>
                `  ${m.name} → github.com/${m.repo} main${m.tag ? ` + tag ${m.tag}` : ' (no tag: nothing is pushed without one)'}`,
        ),
        '',
        '✓ No monorepo-only links, markers or lockfiles left; every tarball and mirror has its LICENSE.',
    ];
    return lines.join('\n');
}

function main(): void {
    const { values } = parseArgs({
        options: {
            out: { type: 'string' },
            tag: { type: 'string' },
            ref: { type: 'string' },
            'skip-pack': { type: 'boolean', default: false },
        },
    });
    if (!values.out) {
        console.error(
            'Usage: node scripts/release/prepare.ts --out <dir> [--tag vX.Y.Z] [--ref <sha>] [--skip-pack]',
        );
        process.exit(2);
    }

    try {
        const plan = prepare({
            out: values.out,
            tag: values.tag || undefined,
            ref: values.ref ?? git('rev-parse', 'HEAD').trim(),
            pack: !values['skip-pack'],
        });
        console.log(describe(plan));
    } catch (error) {
        console.error(`✗ ${(error as Error).message}`);
        process.exit(1);
    }
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    main();
}
