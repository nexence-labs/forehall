import { describe, expect, it, vi } from 'vitest';
import { roomLook } from '../forehall.config';
import { resolveSignature } from './room-signature';
import { DEFAULT_ARCH } from './studio-geometry';

const Custom = () => null;

describe('resolveSignature', () => {
    it('mounts the default arch for the shipped config', () => {
        expect(resolveSignature(roomLook.signature)).toEqual({
            kind: 'arch',
            arch: DEFAULT_ARCH,
        });
    });

    it('mounts nothing for false', () => {
        expect(resolveSignature(false)).toEqual({ kind: 'none' });
    });

    it("mounts nothing for kind 'none'", () => {
        expect(resolveSignature({ kind: 'none' })).toEqual({ kind: 'none' });
    });

    it('mounts the default arch when no size is given', () => {
        expect(resolveSignature({ kind: 'arch' })).toEqual({
            kind: 'arch',
            arch: DEFAULT_ARCH,
        });
    });

    it('mounts the arch at a configured size', () => {
        const arch = { ...DEFAULT_ARCH, z: -1.5 };

        expect(resolveSignature({ kind: 'arch', arch })).toEqual({
            kind: 'arch',
            arch,
        });
    });

    it('mounts a custom component', () => {
        expect(resolveSignature({ kind: 'custom', component: Custom })).toEqual(
            { kind: 'custom', component: Custom },
        );
    });

    it('warns and mounts nothing for a custom signature without a component', () => {
        const warn = vi.fn();
        const signature = { kind: 'custom', component: undefined } as never;

        expect(resolveSignature(signature, warn)).toEqual({ kind: 'none' });
        expect(warn).toHaveBeenCalledOnce();
    });
});
