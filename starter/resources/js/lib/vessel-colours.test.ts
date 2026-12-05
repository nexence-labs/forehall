import { PALETTE } from '@forehall/presence';
import { describe, expect, it } from 'vitest';
import {
    parseSavedColour,
    shownColour,
    swatchFor,
    VESSEL_SWATCHES,
} from './vessel-colours';

describe('VESSEL_SWATCHES', () => {
    it('has one swatch per palette token, in the palette order', () => {
        expect(VESSEL_SWATCHES.map((swatch) => swatch.token)).toEqual([
            ...PALETTE,
        ]);
    });

    it('uses the colours and names from the room look', () => {
        expect(
            VESSEL_SWATCHES.map(({ label, hex }) => `${label} ${hex}`),
        ).toEqual([
            'Clay #C8745A',
            'Moss #6E8F5A',
            'Ink #2B3A55',
            'Sand #D9C7A0',
            'Rose #D9879A',
            'Chalk #EDEAE3',
        ]);
    });

    it('finds the swatch for a token', () => {
        expect(swatchFor('moss').label).toBe('Moss');
        expect(swatchFor('chalk').hex).toBe('#EDEAE3');
    });
});

describe('shownColour', () => {
    const props = { colour: 'clay' as const, revision: 3 };

    it('shows the props when nothing newer is held', () => {
        expect(shownColour(props, undefined, undefined)).toBe('clay');
    });

    it('shows a saved colour newer than the props', () => {
        expect(
            shownColour(props, { colour: 'ink', revision: 4 }, undefined),
        ).toBe('ink');
    });

    it('keeps the props over a saved colour that is not newer', () => {
        // A resync brought props at revision 3; the colour change seen
        // earlier at revision 3 or below is already in them.
        expect(
            shownColour(props, { colour: 'ink', revision: 3 }, undefined),
        ).toBe('clay');
        expect(
            shownColour(props, { colour: 'ink', revision: 2 }, undefined),
        ).toBe('clay');
    });

    it("shows this browser's own choice while it is being saved", () => {
        expect(shownColour(props, { colour: 'ink', revision: 9 }, 'rose')).toBe(
            'rose',
        );
    });
});

describe('parseSavedColour', () => {
    it("reads the server's reply", () => {
        expect(
            parseSavedColour({
                object: { id: 7, colour: 'moss', revision: 5 },
            }),
        ).toEqual({ id: 7, colour: 'moss', revision: 5 });
    });

    it.each([
        ['no body', null],
        ['no object', {}],
        [
            'a colour outside the palette',
            { object: { id: 7, colour: 'teal', revision: 5 } },
        ],
        ['a display name', { object: { id: 7, colour: 'Moss', revision: 5 } }],
        ['a string id', { object: { id: '7', colour: 'moss', revision: 5 } }],
        ['no revision', { object: { id: 7, colour: 'moss' } }],
    ])('refuses %s', (_name, body) => {
        expect(parseSavedColour(body)).toBeNull();
    });
});
