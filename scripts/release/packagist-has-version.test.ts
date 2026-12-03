import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The filter the smoke job polls Packagist with, run through real jq.
const FILTER = join(import.meta.dirname, 'packagist-has-version.jq');

function has(metadata: unknown, name: string, version: string): boolean {
    const result = spawnSync(
        'jq',
        ['-e', '--arg', 'name', name, '--arg', 'v', version, '-f', FILTER],
        { input: JSON.stringify(metadata), encoding: 'utf8' },
    );
    return result.status === 0;
}

// Shaped like https://repo.packagist.org/p2/<name>.json: Packagist keeps the
// tag's spelling, v and all, as `version`.
const p2 = {
    packages: {
        'forehall/starter': [
            { version: 'v0.1.0-beta.1', version_normalized: '0.1.0.0-beta1' },
            { version: 'v0.1.0-alpha.1', version_normalized: '0.1.0.0-alpha1' },
        ],
    },
};

describe('packagist-has-version.jq', () => {
    it('finds a release published from a v-prefixed tag', () => {
        expect(has(p2, 'forehall/starter', '0.1.0-beta.1')).toBe(true);
    });

    it('also accepts a tag without the v', () => {
        const bare = {
            packages: { 'forehall/starter': [{ version: '0.1.0-beta.1' }] },
        };
        expect(has(bare, 'forehall/starter', '0.1.0-beta.1')).toBe(true);
    });

    it('keeps waiting while the release is not there yet', () => {
        expect(has(p2, 'forehall/starter', '0.1.0-beta.2')).toBe(false);
        expect(has(p2, 'forehall/laravel', '0.1.0-beta.1')).toBe(false);
    });
});
