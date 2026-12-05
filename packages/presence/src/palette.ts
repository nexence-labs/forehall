/**
 * The colours a room object can take, as `forehall/laravel` stores them.
 * Tokens only, not free colours: the app decides what each one looks like.
 */
export const PALETTE = [
    'clay',
    'moss',
    'ink',
    'sand',
    'rose',
    'chalk',
] as const;

export type PaletteToken = (typeof PALETTE)[number];

/** The colour of a new object. */
export const DEFAULT_COLOUR: PaletteToken = 'clay';

function isPaletteToken(value: unknown): value is PaletteToken {
    return (PALETTE as readonly unknown[]).includes(value);
}

/** The token, or null for anything outside the palette. */
export function parsePaletteToken(value: unknown): PaletteToken | null {
    return isPaletteToken(value) ? value : null;
}
