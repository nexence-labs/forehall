import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Runs the real push-mirror.sh against a local bare repo standing in for a
// mirror on GitHub.

const SCRIPT = join(import.meta.dirname, 'push-mirror.sh');
const TAG = 'v0.1.0-beta.1';

const identity = {
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'test@example.test',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 'test@example.test',
};

let dir: string;
let remote: string;

const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, ...identity },
    }).trim();

function tree(name: string, files: Record<string, string>): string {
    const path = join(dir, name);
    for (const [file, content] of Object.entries(files)) {
        mkdirSync(join(path, file, '..'), { recursive: true });
        writeFileSync(join(path, file), content);
    }
    return path;
}

function push(treePath: string) {
    return spawnSync(
        'bash',
        [SCRIPT, treePath, 'nexence-labs/forehall-starter', TAG, 'abc123'],
        {
            encoding: 'utf8',
            env: { ...process.env, ...identity, MIRROR_REMOTE: remote },
        },
    );
}

const refs = () =>
    git(remote, 'for-each-ref', '--format=%(refname) %(objectname)');

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'forehall-mirror-'));
    remote = join(dir, 'mirror.git');
    git(dir, 'init', '--quiet', '--bare', '--initial-branch=main', remote);

    // The mirror's first content, as pushed by hand on 3 Dec.
    const seed = join(dir, 'seed');
    git(dir, 'init', '--quiet', '--initial-branch=main', seed);
    writeFileSync(join(seed, 'README.md'), 'first\n');
    git(seed, 'add', '.');
    git(seed, 'commit', '--quiet', '-m', 'first');
    git(seed, 'push', '--quiet', remote, 'main');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('push-mirror.sh', () => {
    it('adds one commit on top of main and tags it', () => {
        const first = git(remote, 'rev-parse', 'main');
        const result = push(
            tree('release', {
                'README.md': 'release\n',
                '.gitignore': 'vendor/\n',
                'vendor/kept.txt': 'x',
            }),
        );

        expect(result.status, result.stderr).toBe(0);
        expect(git(remote, 'rev-parse', 'main~1')).toBe(first);
        expect(git(remote, 'rev-parse', `${TAG}^{commit}`)).toBe(
            git(remote, 'rev-parse', 'main'),
        );
        // The tree is published exactly, even files its .gitignore matches.
        expect(
            git(remote, 'ls-tree', '-r', '--name-only', 'main')
                .split('\n')
                .sort(),
        ).toEqual(['.gitignore', 'README.md', 'vendor/kept.txt']);
    });

    it('changes nothing when the same tag runs again (R5)', () => {
        const release = tree('release', { 'README.md': 'release\n' });
        expect(push(release).status).toBe(0);
        const before = refs();

        const again = push(release);

        expect(again.status, again.stderr).toBe(0);
        expect(again.stdout).toContain('nothing to do');
        expect(refs()).toBe(before);
    });

    it('refuses to move a tag to different content', () => {
        expect(push(tree('release', { 'README.md': 'release\n' })).status).toBe(
            0,
        );
        const before = refs();

        const changed = push(
            tree('changed', { 'README.md': 'something else\n' }),
        );

        expect(changed.status).not.toBe(0);
        expect(changed.stderr).toContain('different content');
        expect(refs()).toBe(before);
    });
});
