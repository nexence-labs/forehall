import { describe, expect, it } from 'vitest';
import {
    nextTips,
    rememberTipsDone,
    TIP_STEPS,
    TIPS_STORAGE_KEY,
    tipsDone,
    type Tips,
} from './coach-tips';

const step = (n: 1 | 2 | 3): Tips => ({ kind: 'step', step: n });

describe('TIP_STEPS', () => {
    it('uses the headings from the room look', () => {
        expect([1, 2, 3].map((n) => TIP_STEPS[n as 1 | 2 | 3].heading)).toEqual(
            ['Look around', 'Pick the vessel', 'Make it yours'],
        );
    });
});

describe('TIP_STEPS keyboard promises', () => {
    it('names no key the room does not handle in 0.1', () => {
        // @forehall/space handles only Escape for now (keyboard.ts); Tab to
        // the vessel, Enter to select and + / − to zoom are not built yet.
        for (const { body } of Object.values(TIP_STEPS)) {
            expect(body).not.toMatch(/\bTab\b|\bEnter\b|\+|−/);
        }
    });
});

describe('nextTips', () => {
    it('starts on step 1 when shown, including again after it was done', () => {
        expect(nextTips({ kind: 'waiting' }, { type: 'show' })).toEqual(
            step(1),
        );
        expect(nextTips({ kind: 'done' }, { type: 'show' })).toEqual(step(1));
    });

    it('goes forward and back through the steps', () => {
        expect(nextTips(step(1), { type: 'next' })).toEqual(step(2));
        expect(nextTips(step(2), { type: 'next' })).toEqual(step(3));
        expect(nextTips(step(3), { type: 'back' })).toEqual(step(2));
        expect(nextTips(step(1), { type: 'back' })).toEqual(step(1));
    });

    it('skips step 2 when the vessel is already picked', () => {
        expect(nextTips(step(1), { type: 'next', picked: true })).toEqual(
            step(3),
        );
        expect(nextTips(step(1), { type: 'next', picked: false })).toEqual(
            step(2),
        );
        // Back from step 3 still shows step 2, and Next from there goes on.
        expect(nextTips(step(3), { type: 'back' })).toEqual(step(2));
        expect(nextTips(step(2), { type: 'next', picked: true })).toEqual(
            step(3),
        );
        // On step 3, Next is Done whatever is picked.
        expect(nextTips(step(3), { type: 'next', picked: true })).toEqual({
            kind: 'done',
        });
    });

    it('finishes on Done or Skip tips', () => {
        expect(nextTips(step(3), { type: 'next' })).toEqual({ kind: 'done' });
        expect(nextTips(step(1), { type: 'skip' })).toEqual({ kind: 'done' });
    });

    it('moves on from step 2 when the vessel is selected, and only then', () => {
        expect(nextTips(step(2), { type: 'vessel-selected' })).toEqual(step(3));
        expect(nextTips(step(1), { type: 'vessel-selected' })).toEqual(step(1));
        expect(nextTips(step(3), { type: 'vessel-selected' })).toEqual(step(3));
    });

    it('finishes step 3 when a colour is chosen, and only then', () => {
        expect(nextTips(step(3), { type: 'colour-chosen' })).toEqual({
            kind: 'done',
        });
        expect(nextTips(step(2), { type: 'colour-chosen' })).toEqual(step(2));
    });

    it('ignores steps while the card is not showing', () => {
        expect(nextTips({ kind: 'waiting' }, { type: 'next' })).toEqual({
            kind: 'waiting',
        });
        expect(nextTips({ kind: 'done' }, { type: 'colour-chosen' })).toEqual({
            kind: 'done',
        });
    });
});

function memoryStorage() {
    const items = new Map<string, string>();

    return {
        items,
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
            items.set(key, value);
        },
    };
}

describe('tips storage', () => {
    it('remembers that the tips are done under its own key', () => {
        const storage = memoryStorage();

        expect(tipsDone(storage)).toBe(false);
        rememberTipsDone(storage);

        expect(storage.items.get(TIPS_STORAGE_KEY)).toBe('done');
        expect(tipsDone(storage)).toBe(true);
    });

    it('shows the tips when storage is missing or throws', () => {
        const throwing = {
            getItem: () => {
                throw new Error('blocked');
            },
            setItem: () => {
                throw new Error('blocked');
            },
        };

        expect(tipsDone(undefined)).toBe(false);
        expect(tipsDone(throwing)).toBe(false);
        expect(() => rememberTipsDone(throwing)).not.toThrow();
    });
});
