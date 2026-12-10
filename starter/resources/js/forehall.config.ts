import type { ComponentType } from 'react';
import { DEFAULT_ACCENT, type ColorPair } from './lib/room-palette';
import type { ArchSize } from './lib/studio-geometry';

export type { ArchSize };

// How the starter's room looks. Starter-local on purpose: @forehall/space
// has no room config API in 0.1.0. (A relative import, so the Vitest tests
// under lib/ can load this file without the `@/` alias.)

/** What a custom signature piece is given. */
export type SignatureProps = {
    /** The accent for the current scheme, as `#RRGGBB`. */
    accent: string;
};

export type Signature =
    | {
          /** The Nexence arch, in the accent colour. */
          kind: 'arch';
          /** Defaults to DEFAULT_ARCH in lib/studio-geometry.ts. */
          arch?: ArchSize;
      }
    | {
          /** No signature piece: the same as `signature: false`. */
          kind: 'none';
      }
    | {
          /** Your own piece, rendered inside the studio scene. */
          kind: 'custom';
          /**
           * An R3F component. The room's panels load this file too, so
           * wrap it in React.lazy (`lazy(() => import('./my-signature'))`)
           * to keep three.js out of the page shell.
           */
          component: ComponentType<SignatureProps>;
      };

export type RoomLook = {
    /**
     * The signature piece. `{ kind: 'arch' }` (the default) adds the
     * Nexence arch in the accent colour. `false` (or `{ kind: 'none' }`)
     * turns it off: the plain studio, with shell, plinth and vessel and no
     * signature in the scene.
     */
    signature: false | Signature;
    /**
     * One accent per scheme: the selection outline, the arch, and the
     * panels' focus rings and buttons. It stays when the signature is off.
     * A pair that fails the contrast checks prints a warning in the
     * console; the room still renders.
     */
    accent: ColorPair;
    /**
     * A 1.5 s camera ease into the default view when the room first
     * appears. On by default; `false` turns it off. Skipped for visitors
     * who prefer reduced motion, and as soon as the visitor drags or zooms.
     */
    intro: boolean;
};

export const roomLook: RoomLook = {
    signature: { kind: 'arch' },
    accent: DEFAULT_ACCENT,
    intro: true,
};
