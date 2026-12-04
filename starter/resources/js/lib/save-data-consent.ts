import type { RendererPolicy } from '@forehall/space';

// Type-only import, so this file adds nothing from @forehall/space to the
// room page's shell. Used by the lazy 3D chunk (room-canvas.tsx).

/**
 * Wraps a renderer policy for a visitor who clicked "Load the 3D view" with
 * Save-Data on: their click overrides Save-Data, and only Save-Data. Every
 * other check the policy makes (WebGL2, reduced motion, software GPU, slow
 * network types, slow frames) still applies.
 */
export function withSaveDataConsent(policy: RendererPolicy): RendererPolicy {
    return (input) =>
        policy({ ...input, facts: { ...input.facts, saveData: false } });
}
