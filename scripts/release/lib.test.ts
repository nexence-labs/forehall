import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    checkVersions,
    distTagFor,
    findLeftovers,
    type ReleaseFile,
    rewriteMirrorReadme,
    rewriteStarterComposer,
    rewriteStarterPackage,
} from './lib.ts';

const json = (value: unknown) => JSON.stringify(value, null, 4);
const read = (path: string) =>
    JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
const ROOT = { packageManager: 'pnpm@10.33.4' };

describe('distTagFor', () => {
    it('keeps prereleases off latest', () => {
        expect(distTagFor('0.1.0-beta.1')).toBe('beta');
        expect(distTagFor('0.1.0-alpha.1')).toBe('alpha');
        expect(distTagFor('0.1.0')).toBe('latest');
    });

    it('refuses a prerelease with no name to tag it by', () => {
        expect(() => distTagFor('0.1.0-1')).toThrow(/name before its number/);
        expect(() => distTagFor('v0.1.0')).toThrow(/Not a version/);
    });
});

describe('checkVersions', () => {
    const both = (space: string, presence: string) => ({
        '@forehall/space': space,
        '@forehall/presence': presence,
    });

    it('accepts one shared version that matches the tag', () => {
        expect(
            checkVersions(
                both('0.1.0-beta.1', '0.1.0-beta.1'),
                'v0.1.0-beta.1',
            ),
        ).toEqual({ version: '0.1.0-beta.1', problems: [] });
    });

    it('fails a tag that does not match the packages (R8)', () => {
        const { problems } = checkVersions(
            both('0.1.0-alpha.1', '0.1.0-alpha.1'),
            'v0.1.0-beta.1',
        );
        expect(problems).toEqual([
            expect.stringContaining(
                "doesn't match the package version 0.1.0-alpha.1",
            ),
        ]);
    });

    it('fails packages on different versions', () => {
        const { problems } = checkVersions(
            both('0.1.0-beta.1', '0.1.0-alpha.0'),
        );
        expect(problems[0]).toMatch(/must share one version/);
    });
});

describe("the starter's release rewrite (R4)", () => {
    const composer = read('starter/composer.json');
    const pkg = read('starter/package.json');

    it('requires the released forehall/laravel instead of the local path', () => {
        const out = rewriteStarterComposer(composer, '0.1.0-beta.1');

        expect(out.repositories).toBeUndefined();
        expect(
            (out.require as Record<string, string>)['forehall/laravel'],
        ).toBe('0.1.0-beta.1');
        expect(out.extra).toEqual({ laravel: { 'dont-discover': [] } });
        // The input is left alone.
        expect(
            (composer.require as Record<string, string>)['forehall/laravel'],
        ).toBe('@dev');
    });

    it('pins the Forehall npm packages and pnpm', () => {
        const out = rewriteStarterPackage(pkg, '0.1.0-beta.1', ROOT);
        const deps = out.dependencies as Record<string, string>;

        expect(deps['@forehall/space']).toBe('0.1.0-beta.1');
        expect(deps['@forehall/presence']).toBe('0.1.0-beta.1');
        expect(out.forehall).toBeUndefined();
        expect(out.packageManager).toBe('pnpm@10.33.4');
    });

    it('refuses a workspace package that is not released', () => {
        expect(() =>
            rewriteStarterPackage(
                { dependencies: { '@forehall/other': 'workspace:*' } },
                '0.1.0',
                ROOT,
            ),
        ).toThrow(/isn't a package a release publishes/);
    });

    it('leaves nothing for the leftover check to find', () => {
        expect(
            findLeftovers([
                {
                    where: 'starter',
                    path: 'composer.json',
                    content: json(
                        rewriteStarterComposer(composer, '0.1.0-beta.1'),
                    ),
                },
                {
                    where: 'starter',
                    path: 'package.json',
                    content: json(
                        rewriteStarterPackage(pkg, '0.1.0-beta.1', ROOT),
                    ),
                },
            ]),
        ).toEqual([]);
    });
});

describe('rewriteMirrorReadme', () => {
    it('adds the read-only notice and points ../ links at the monorepo', () => {
        const out = rewriteMirrorReadme(
            'Uses [space](../packages/space) and [docs](./docs/x.md).\n',
            'starter',
            'abc123',
        );

        expect(out).toMatch(/^> \*\*Read-only mirror\.\*\*/);
        expect(out).toContain(
            '[space](https://github.com/nexence-labs/forehall/tree/abc123/packages/space)',
        );
        // Links inside the package still work in the mirror.
        expect(out).toContain('[docs](./docs/x.md)');
    });
});

describe('findLeftovers', () => {
    // A deliberately bad fixture: every monorepo-only thing the check must
    // catch, as the starter has them inside the monorepo.
    const bad: ReleaseFile[] = [
        {
            where: 'starter',
            path: 'composer.json',
            content: readFileSync('starter/composer.json', 'utf8'),
        },
        {
            where: 'starter',
            path: 'package.json',
            content: readFileSync('starter/package.json', 'utf8'),
        },
        { where: 'starter', path: 'composer.lock', content: '{}' },
        {
            where: 'forehall-space-0.1.0.tgz',
            path: 'package/package.json',
            content: json({ dependencies: { a: 'link:../a', b: 'file:../b' } }),
        },
        {
            where: 'starter',
            path: 'README.md',
            content: 'See [x](../packages/x).',
        },
    ];

    it('fails the release on each leftover', () => {
        const problems = findLeftovers(bad);

        for (const expected of [
            'starter: composer.json: path repository',
            'starter: composer.json: forehall/laravel requires @dev',
            'starter: composer.json: monorepo-only marker',
            'starter: package.json: monorepo-only marker',
            'starter: package.json: @forehall/space is workspace:*',
            'starter: package.json: @forehall/presence is workspace:*',
            'starter: composer.lock: lockfile from the monorepo',
            'forehall-space-0.1.0.tgz: package/package.json: a is link:../a',
            'forehall-space-0.1.0.tgz: package/package.json: b is file:../b',
            'starter: README.md: link out of the package folder',
        ]) {
            expect(problems).toContain(expected);
        }
    });

    it("lets a README describe the markers (it's prose, not a manifest)", () => {
        expect(
            findLeftovers([
                {
                    where: 'starter',
                    path: 'README.md',
                    content: 'Listed under `extra.forehall.monorepo-only`.',
                },
            ]),
        ).toEqual([]);
    });
});
