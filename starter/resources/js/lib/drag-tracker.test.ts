import { describe, expect, it } from 'vitest';
import { createDragTracker } from './drag-tracker';

describe('createDragTracker', () => {
    it('returns where a drag moved the object when it ends', () => {
        const drags = createDragTracker<string>();
        const token = drags.start(1);
        drags.move(1, 'a');
        drags.move(1, 'b');

        expect(drags.end(1)).toEqual({ token, value: 'b' });
    });

    it('has nothing to save for a click', () => {
        const drags = createDragTracker<string>();
        drags.start(1);

        expect(drags.end(1)).toBeNull();
    });

    it('keeps an earlier save from clearing a later drag', () => {
        const drags = createDragTracker<string>();

        // Drag 1 ends and its save is in flight.
        drags.start(1);
        drags.move(1, 'first');
        const first = drags.end(1)!;

        // Drag 2 starts before that save finishes.
        drags.start(1);
        drags.move(1, 'second');

        expect(drags.finish(1, first.token)).toBe(false);
        expect(drags.isLatest(1, first.token)).toBe(false);
        // Drag 2 still has its own value to save.
        expect(drags.end(1)?.value).toBe('second');
    });

    it("doesn't re-save the previous drag when a click follows it", () => {
        const drags = createDragTracker<string>();
        drags.start(1);
        drags.move(1, 'first');
        drags.end(1);

        drags.start(1); // a click while the first save is in flight

        expect(drags.end(1)).toBeNull();
    });

    it('lets a pending save clear its drag after a click during it', () => {
        const drags = createDragTracker<string>();
        drags.start(1);
        drags.move(1, 'first');
        const first = drags.end(1)!;

        drags.start(1); // a click, no movement
        drags.end(1);

        // The first save finishes: its drag is still the latest, so the
        // page clears it and shows the saved and remote state again.
        expect(drags.isLatest(1, first.token)).toBe(true);
        expect(drags.finish(1, first.token)).toBe(true);
    });

    it('forgets a drag once its own save is done', () => {
        const drags = createDragTracker<string>();
        drags.start(1);
        drags.move(1, 'a');
        const { token } = drags.end(1)!;

        expect(drags.finish(1, token)).toBe(true);
        expect(drags.end(1)).toBeNull();
    });

    it('keeps objects apart', () => {
        const drags = createDragTracker<string>();
        const one = drags.start(1);
        drags.move(1, 'a');
        drags.start(2);
        drags.move(2, 'b');

        expect(drags.finish(1, one)).toBe(true);
        expect(drags.end(2)?.value).toBe('b');
    });
});
