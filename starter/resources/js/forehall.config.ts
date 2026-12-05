import { DEFAULT_ACCENT, type ColorPair } from './lib/room-palette';

// How the starter's room looks. Starter-local on purpose: @forehall/space
// has no room config API in 0.1.0. (A relative import, so the Vitest tests
// under lib/ can load this file without the `@/` alias.)

export type RoomLook = {
    /**
     * The Nexence signature piece. `false` is the plain studio: shell,
     * plinth and vessel, with no signature in the scene. The signature
     * itself (the arch) is a later slice.
     */
    signature: false;
    /**
     * One accent per scheme: the selection outline, and later focus rings
     * and buttons. It stays when the signature is off. A pair that fails
     * the contrast checks prints a warning in the console; the room still
     * renders.
     */
    accent: ColorPair;
};

export const roomLook: RoomLook = {
    signature: false,
    accent: DEFAULT_ACCENT,
};
