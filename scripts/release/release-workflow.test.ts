import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The release jobs run in a chain. In a dry run `checks` is skipped on
// purpose, and GitHub skips every job downstream of a skipped one unless
// its `if:` says otherwise. So each job after `gate` must name the job
// before it explicitly, or a dry run quietly does nothing and still shows
// green (it did, before this test).

const WORKFLOW = readFileSync(
    join(import.meta.dirname, '../../.github/workflows/release.yml'),
    'utf8',
);

const CHAIN = [
    'gate',
    'prepare',
    'dry-install',
    'publish-npm',
    'mirrors',
    'github-release',
    'smoke',
] as const;

/** The job's block of YAML, from its name to the next job. */
function job(name: string): string {
    const jobs = WORKFLOW.slice(WORKFLOW.indexOf('\njobs:\n'));
    const start = jobs.indexOf(`\n  ${name}:\n`);
    if (start === -1) throw new Error(`No job ${name} in release.yml`);
    const rest = jobs.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/);
    return next === -1 ? rest : rest.slice(0, next + 1);
}

/** The job's `if:`, with a folded (>-) condition joined onto one line. */
function condition(name: string): string {
    const lines = job(name).split('\n');
    const at = lines.findIndex((line) => line.startsWith('    if:'));
    if (at === -1) return '';
    const parts = [lines[at]!.slice('    if:'.length).trim()];
    for (const line of lines.slice(at + 1)) {
        if (!line.startsWith('      ')) break;
        parts.push(line.trim());
    }
    return parts.join(' ').replace(/^>-\s*/, '');
}

describe('release.yml job chain', () => {
    it('lists the jobs in the order they run', () => {
        for (const name of CHAIN) {
            expect(job(name)).toContain(`  ${name}:`);
        }
    });

    it.each(CHAIN.slice(1).map((name, i) => [name, CHAIN[i]!]))(
        '%s runs only when %s succeeded, even after a skipped job',
        (name, previous) => {
            const needs = /\n {4}needs: \[([^\]]*)\]/.exec(job(name))?.[1];
            expect(needs?.split(',').map((n) => n.trim())).toContain(previous);

            const when = condition(name);
            expect(when).toContain('!cancelled()');
            expect(when).toContain(`needs.${previous}.result == 'success'`);
        },
    );

    it('lets the gate run after a skipped checks job, then decides itself', () => {
        expect(condition('gate')).toContain('!cancelled()');
        expect(job('gate')).toContain('The checks did not pass');
    });
});
