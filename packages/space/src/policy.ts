import {
    DEFAULT_TIER_SETTINGS,
    detectTier,
    slowerOf,
    tierFor,
    type DeviceFacts,
    type Motion,
    type RunningTier,
    type Tier,
    type TierSettings,
} from './quality.js';

// The renderer policy: canvas or poster, and if canvas, which backend at which
// tier. WebGL2 is the only backend in 0.1. The backend field is the seam for
// WebGPU: a later policy can return 'webgpu' without changing callers.

export type RendererBackend = 'webgl2';

export type RendererDecision =
    | {
          kind: 'canvas';
          backend: RendererBackend;
          tier: RunningTier;
          settings: TierSettings;
          reason: string;
      }
    | { kind: 'poster'; tier: 'still'; reason: string };

export type RendererPolicyInput = {
    facts: DeviceFacts;
    motion: Motion;
    /** The ceiling after slow-frame drops; omit for a fresh start. */
    capable?: Tier;
    tierSettings?: Readonly<Record<RunningTier, TierSettings>>;
};

export type RendererPolicy = (input: RendererPolicyInput) => RendererDecision;

export const defaultRendererPolicy: RendererPolicy = ({
    facts,
    motion,
    capable,
    tierSettings = DEFAULT_TIER_SETTINGS,
}) => {
    const detected = detectTier(facts);
    const ceiling = capable ? slowerOf(detected.tier, capable) : detected.tier;
    const tier = tierFor(motion, ceiling);

    if (tier === 'still') {
        let reason = detected.reason;

        if (detected.tier !== 'still') {
            reason =
                motion === 'off'
                    ? 'Motion is off'
                    : 'Frames were too slow at every tier';
        }

        return { kind: 'poster', tier: 'still', reason };
    }

    return {
        kind: 'canvas',
        backend: 'webgl2',
        tier,
        settings: tierSettings[tier],
        reason: detected.reason,
    };
};
