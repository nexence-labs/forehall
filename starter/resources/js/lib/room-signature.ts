import type { ComponentType } from 'react';
import type { RoomLook, SignatureProps } from '../forehall.config';
import { DEFAULT_ARCH, type ArchSize } from './studio-geometry';

// Which signature piece the studio mounts, from roomLook.signature. Plain
// data, so it can be tested without a canvas: rooms/default.tsx renders
// the result.

export type SignatureChoice =
    | { kind: 'none' }
    | { kind: 'arch'; arch: ArchSize }
    | { kind: 'custom'; component: ComponentType<SignatureProps> };

/**
 * `false` and `{ kind: 'none' }` mount nothing; `{ kind: 'arch' }` mounts
 * the arch at its configured (or default) size; `{ kind: 'custom' }` mounts
 * the given component. A custom signature without a component mounts
 * nothing and warns.
 */
export function resolveSignature(
    signature: RoomLook['signature'],
    warn: (message: string) => void = console.warn,
): SignatureChoice {
    if (signature === false || signature.kind === 'none') {
        return { kind: 'none' };
    }

    if (signature.kind === 'arch') {
        return { kind: 'arch', arch: signature.arch ?? DEFAULT_ARCH };
    }

    if (!signature.component) {
        warn(
            '[forehall] signature.kind is "custom" but no component is set; showing no signature.',
        );

        return { kind: 'none' };
    }

    return { kind: 'custom', component: signature.component };
}
