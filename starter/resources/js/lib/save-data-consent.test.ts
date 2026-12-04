import type {
    DeviceFacts,
    RendererDecision,
    RendererPolicyInput,
} from '@forehall/space';
import { describe, expect, it, vi } from 'vitest';
import { withSaveDataConsent } from './save-data-consent';

const facts: DeviceFacts = {
    reducedMotion: true,
    saveData: true,
    webgl2: true,
    gpu: 'Apple M4 Pro',
    cores: 12,
    coarsePointer: false,
    smallScreen: false,
};

const decision = {
    kind: 'poster',
    tier: 'still',
    reason: 'test',
} as RendererDecision;

describe('withSaveDataConsent', () => {
    it('clears Save-Data only, and passes everything else through', () => {
        const base = vi.fn((input: RendererPolicyInput) => {
            void input;
            return decision;
        });
        const input: RendererPolicyInput = {
            facts,
            motion: 'lite',
            capable: 'standard',
        };

        expect(withSaveDataConsent(base)(input)).toBe(decision);
        expect(base).toHaveBeenCalledWith({
            facts: { ...facts, saveData: false },
            motion: 'lite',
            capable: 'standard',
        });
        // The caller's facts are not changed.
        expect(input.facts.saveData).toBe(true);
    });
});
