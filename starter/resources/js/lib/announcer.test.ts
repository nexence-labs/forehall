import { describe, expect, it } from 'vitest';
import { createAnnouncer, REPEAT_WINDOW_MS } from './announcer';

function clock() {
    let now = 0;

    return {
        now: () => now,
        advance: (ms: number) => {
            now += ms;
        },
    };
}

describe('createAnnouncer', () => {
    it('says a new message', () => {
        const announcer = createAnnouncer(clock().now);

        expect(announcer.announce('Vessel selected. Colour Clay.')).toBe(
            'Vessel selected. Colour Clay.',
        );
    });

    it('does not repeat a message within two seconds', () => {
        const time = clock();
        const announcer = createAnnouncer(time.now);

        announcer.announce('Colour changed to Moss.');
        time.advance(REPEAT_WINDOW_MS - 1);

        expect(announcer.announce('Colour changed to Moss.')).toBeNull();
    });

    it('says the same message again after two seconds', () => {
        const time = clock();
        const announcer = createAnnouncer(time.now);

        announcer.announce('Colour changed to Moss.');
        time.advance(REPEAT_WINDOW_MS);

        expect(announcer.announce('Colour changed to Moss.')).toBe(
            'Colour changed to Moss.',
        );
    });

    it('lets a different message replace the last one at once', () => {
        const time = clock();
        const announcer = createAnnouncer(time.now);

        announcer.announce('Colour changed to Moss.');
        time.advance(10);

        expect(announcer.announce('Colour changed to Ink.')).toBe(
            'Colour changed to Ink.',
        );
        // The window follows the newest message.
        expect(announcer.announce('Colour changed to Moss.')).toBe(
            'Colour changed to Moss.',
        );
    });
});
