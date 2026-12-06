import { parsePaletteToken, type PaletteToken } from '@forehall/presence';

// The vessel's six colours (room look v2, section 6). The server stores the
// token only; this is what each one looks like, the same in light and dark.

export type Swatch = { token: PaletteToken; label: string; hex: string };

export const VESSEL_SWATCHES: readonly Swatch[] = [
    { token: 'clay', label: 'Clay', hex: '#C8745A' },
    { token: 'moss', label: 'Moss', hex: '#6E8F5A' },
    { token: 'ink', label: 'Ink', hex: '#2B3A55' },
    { token: 'sand', label: 'Sand', hex: '#D9C7A0' },
    { token: 'rose', label: 'Rose', hex: '#D9879A' },
    { token: 'chalk', label: 'Chalk', hex: '#EDEAE3' },
];

/** The swatch for a token. Every palette token has one. */
export function swatchFor(token: PaletteToken): Swatch {
    return (
        VESSEL_SWATCHES.find((swatch) => swatch.token === token) ??
        VESSEL_SWATCHES[0]!
    );
}

/**
 * The colour to show: this browser's own choice while it is being saved,
 * then the newest saved colour this page has seen, if it is newer than the
 * page's props, then the props.
 */
export function shownColour(
    props: { colour: PaletteToken; revision: number },
    saved: { colour: PaletteToken; revision: number } | undefined,
    own: PaletteToken | undefined,
): PaletteToken {
    if (own !== undefined) {
        return own;
    }

    return saved !== undefined && saved.revision > props.revision
        ? saved.colour
        : props.colour;
}

export type SavedColour = {
    id: number;
    colour: PaletteToken;
    revision: number;
};

/** The saved colour in the server's reply, or null if it isn't one. */
export function parseSavedColour(body: unknown): SavedColour | null {
    const object = (body as { object?: Record<string, unknown> } | null)
        ?.object;
    const colour = parsePaletteToken(object?.colour);

    if (
        typeof object?.id !== 'number' ||
        typeof object.revision !== 'number' ||
        colour === null
    ) {
        return null;
    }

    return { id: object.id, colour, revision: object.revision };
}
