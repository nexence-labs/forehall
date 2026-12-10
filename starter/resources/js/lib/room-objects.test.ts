import { describe, expect, it } from 'vitest';
import { createAnnouncer } from './announcer';
import {
    createLoadAnnouncement,
    lineText,
    loadAnnouncement,
    objectLines,
    roomHasLoaded,
} from './room-objects';

const vessel = { id: 7, name: 'Cube', colour: 'clay' as const };

describe('objectLines', () => {
    it('lists the vessel, the plinth and the arch', () => {
        expect(objectLines([vessel], 'arch').map(lineText)).toEqual([
            'Vessel: selectable. Colour: Clay.',
            'Plinth: decorative.',
            'Arch: decorative signature.',
        ]);
    });

    it('makes only the vessel selectable, by its object id', () => {
        const lines = objectLines([vessel], 'arch');

        expect(lines.filter((line) => line.kind === 'vessel')).toEqual([
            expect.objectContaining({ id: 7, label: 'Vessel' }),
        ]);
    });

    it('leaves the arch out when no signature renders', () => {
        expect(objectLines([vessel], 'none').map(lineText)).toEqual([
            'Vessel: selectable. Colour: Clay.',
            'Plinth: decorative.',
        ]);
    });

    it('leaves a custom signature out', () => {
        expect(objectLines([vessel], 'custom')).toHaveLength(2);
    });

    it('shows the current colour name', () => {
        const [line] = objectLines([{ ...vessel, colour: 'moss' }], 'arch');

        expect(lineText(line!)).toBe('Vessel: selectable. Colour: Moss.');
    });

    it('names each object when there is more than one', () => {
        const lines = objectLines(
            [vessel, { id: 8, name: 'Bowl', colour: 'ink' }],
            'none',
        );

        expect(lines.map((line) => line.label)).toEqual([
            'Vessel (Cube)',
            'Plinth (Cube)',
            'Vessel (Bowl)',
            'Plinth (Bowl)',
        ]);
    });
});

describe('loadAnnouncement', () => {
    it('says the room loaded, how many objects, and the help key', () => {
        expect(loadAnnouncement(3)).toBe(
            'Studio room loaded. 3 objects. Press ? for keyboard help.',
        );
    });

    it('says "1 object" for one', () => {
        expect(loadAnnouncement(1)).toBe(
            'Studio room loaded. 1 object. Press ? for keyboard help.',
        );
    });
});

describe('roomHasLoaded', () => {
    it('is loaded once the 3D view or the chosen poster settles', () => {
        expect(roomHasLoaded({ kind: 'settled' })).toBe(true);
    });

    it('is loaded on the no-WebGL poster, which never settles', () => {
        expect(roomHasLoaded({ kind: 'held', hold: 'no-webgl' })).toBe(true);
    });

    it('is not loaded while waiting, loading or after a failed download', () => {
        expect(roomHasLoaded({ kind: 'pending' })).toBe(false);
        expect(roomHasLoaded({ kind: 'loading' })).toBe(false);
        expect(roomHasLoaded({ kind: 'held', hold: 'save-data' })).toBe(false);
        expect(roomHasLoaded({ kind: 'held', hold: 'timeout' })).toBe(false);
        expect(roomHasLoaded({ kind: 'held', hold: 'failed' })).toBe(false);
    });
});

describe('createLoadAnnouncement', () => {
    it('posts the announcement once, through the room announcer', () => {
        let now = 0;
        const announcer = createAnnouncer(() => now);
        const region: string[] = [];
        const announceLoad = createLoadAnnouncement((message) => {
            const said = announcer.announce(message);
            if (said !== null) {
                region.push(said);
            }
        });

        announceLoad(3);
        now += 5000;
        announceLoad(3);
        announceLoad(2);

        expect(region).toEqual([
            'Studio room loaded. 3 objects. Press ? for keyboard help.',
        ]);
    });
});
