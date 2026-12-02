// Quality tiers: which tier a device gets, what the visitor's Motion choice
// does to it, and when slow frames cost a tier. No browser globals and no
// three.js, so it unit-tests in Node and costs almost nothing in a bundle.
//
// Ported from nexence-labs/dhashin-com resources/js/stage/quality.ts. The
// site-specific settings there (stage.json: storage key, scenes, particle
// counts) are left out; an app passes its own settings as options instead.

/** What the visitor chose. */
export type Motion = 'full' | 'lite' | 'off';

/** What actually runs. `still` is the poster: no WebGL canvas at all. */
export type Tier = 'high' | 'standard' | 'lite' | 'still';

export type RunningTier = Exclude<Tier, 'still'>;

export const MOTIONS: readonly Motion[] = ['full', 'lite', 'off'];

/** Fastest first: dropping a tier moves one step right. */
export const TIER_ORDER: readonly Tier[] = [
    'high',
    'standard',
    'lite',
    'still',
];

/** What the renderer does at each running tier. */
export type TierSettings = {
    /** Device pixel ratio cap. */
    dpr: number;
    /** Frame rate cap. */
    fps: number;
};

export const DEFAULT_TIER_SETTINGS: Readonly<
    Record<RunningTier, TierSettings>
> = {
    high: { dpr: 2, fps: 60 },
    standard: { dpr: 1.5, fps: 60 },
    lite: { dpr: 1, fps: 30 },
};

export function parseMotion(raw: unknown, fallback: Motion = 'full'): Motion {
    return MOTIONS.includes(raw as Motion) ? (raw as Motion) : fallback;
}

export type DeviceFacts = {
    reducedMotion: boolean;
    saveData: boolean;
    /** navigator.connection.effectiveType, when the browser reports it. */
    effectiveType?: string;
    webgl2: boolean;
    /** The GPU name from WEBGL_debug_renderer_info, or the plain renderer string. */
    gpu: string;
    /** navigator.deviceMemory in GB, when reported (Chromium only). */
    memory?: number;
    cores: number;
    coarsePointer: boolean;
    smallScreen: boolean;
};

export type Detected = { tier: Tier; reason: string };

/** Picks a starting tier from what the browser tells us about the device. */
export function detectTier(facts: DeviceFacts): Detected {
    if (facts.reducedMotion) {
        return { tier: 'still', reason: 'Reduced motion is on' };
    }

    if (facts.saveData) {
        return { tier: 'still', reason: 'Data saver is on' };
    }

    if (/(^|-)2g|^3g/.test(facts.effectiveType ?? '')) {
        return {
            tier: 'still',
            reason: `Slow connection (${facts.effectiveType})`,
        };
    }

    if (!facts.webgl2) {
        return { tier: 'still', reason: 'No WebGL2' };
    }

    const gpu = facts.gpu;

    if (/SwiftShader|llvmpipe|Software/i.test(gpu)) {
        return { tier: 'still', reason: 'Software graphics' };
    }

    const reason = [
        `${facts.cores} cores`,
        facts.memory ? `${facts.memory} GB` : null,
        gpu.slice(0, 40) || 'GPU hidden',
    ]
        .filter(Boolean)
        .join(' · ');

    const weakGpu =
        /Mali-[GT]?[2-7]\d\b|Mali-4|Adreno \(TM\) [3-5]\d\d|PowerVR|Intel\(R\) HD Graphics [2-5]\d{3}|GMA/i.test(
            gpu,
        );

    if (
        weakGpu ||
        (facts.memory !== undefined && facts.memory <= 4) ||
        facts.cores <= 4
    ) {
        return { tier: 'lite', reason };
    }

    if (facts.coarsePointer || facts.smallScreen) {
        return { tier: 'standard', reason };
    }

    if (
        facts.cores >= 8 &&
        /Apple M\d|Apple GPU|RTX|GTX 1\d{3}|Radeon (RX|Pro)|Arc A/i.test(gpu)
    ) {
        return { tier: 'high', reason };
    }

    return { tier: 'standard', reason };
}

/** The slower of two tiers. */
export function slowerOf(a: Tier, b: Tier): Tier {
    return TIER_ORDER.indexOf(a) >= TIER_ORDER.indexOf(b) ? a : b;
}

/** One tier slower, or `still` at the bottom. */
export function lowerTier(tier: Tier): Tier {
    return TIER_ORDER[Math.min(TIER_ORDER.indexOf(tier) + 1, 3)] ?? 'still';
}

/**
 * What runs, given the visitor's choice and what the device can do. Lite
 * caps it at the lite tier, Off is always the poster, and Full never asks
 * more of the device than detection (and any slow-frame drops) allow.
 */
export function tierFor(motion: Motion, capable: Tier): Tier {
    if (motion === 'off') {
        return 'still';
    }

    return motion === 'lite' ? slowerOf(capable, 'lite') : capable;
}

/**
 * Caps the frame rate without losing time to the screen's refresh rate. It
 * schedules against when the next frame was due, not when the last one
 * drew, so the remainder carries over: a 75Hz screen capped at 60 draws four
 * callbacks in five (60fps) instead of every other one (37.5fps).
 */
export function createFrameCap() {
    let nextDue = 0;

    return {
        /** Whether to draw on this animation callback. */
        due(now: number, fps: number): boolean {
            const step = 1000 / fps;

            // 1ms of slack for callback jitter.
            if (nextDue && now < nextDue - 1) {
                return false;
            }

            // Fell a whole step behind (a pause, a slow frame): start afresh
            // rather than drawing a burst to catch up.
            nextDue =
                nextDue && now - nextDue < step ? nextDue + step : now + step;

            return true;
        },

        reset() {
            nextDue = 0;
        },
    };
}

export type FrameCap = ReturnType<typeof createFrameCap>;

/**
 * Watches the gaps between animation callbacks and says when to drop a
 * tier: the 75th percentile runs more than 35% over budget for three checks
 * in a row (about three seconds at 60fps), so one hitch never costs a tier.
 * Feed it every callback, drawn or not: the browser only stretches those gaps
 * when the device can't keep up, while the cap's skips say nothing about it.
 */
export function createFrameBudget(fps: number) {
    const budget = 1000 / fps;
    let samples: number[] = [];
    let sinceCheck = 0;
    let strikes = 0;

    const reset = () => {
        samples = [];
        sinceCheck = 0;
        strikes = 0;
    };

    return {
        /** Returns true when the tier should drop. */
        add(intervalMs: number): boolean {
            // A long gap is a paused tab or a debugger, not a slow GPU.
            if (intervalMs > 250) {
                return false;
            }

            samples.push(intervalMs);
            sinceCheck++;

            if (samples.length > 60) {
                samples.shift();
            }

            // Check every 15 frames once there's a window of 45 to look at.
            if (samples.length < 45 || sinceCheck < 15) {
                return false;
            }

            sinceCheck = 0;

            const sorted = [...samples].sort((a, b) => a - b);
            const p75 = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
            strikes = p75 > budget * 1.35 ? strikes + 1 : 0;

            if (strikes >= 3) {
                reset();

                return true;
            }

            return false;
        },

        reset,
    };
}

export type FrameBudget = ReturnType<typeof createFrameBudget>;
