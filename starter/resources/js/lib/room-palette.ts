// The studio room's colour tokens and light rig, light and dark (room look
// v2, section 3). Plain data and maths: no three.js, so it can be tested
// without a canvas. The scene reads it through rooms/default.tsx.

export type Scheme = 'light' | 'dark';

/** A colour for each scheme, as `#RRGGBB`. */
export type ColorPair = { light: string; dark: string };

type SurfaceToken = ColorPair & { roughness: number };

/**
 * The scene's surfaces. Every material is a MeshStandardMaterial with
 * metalness 0; the one exception is the selection outline (drei Outlines).
 */
export const STUDIO_TOKENS = {
    /** The shell's floor (its lower vertex colour). */
    floor: { light: '#E4E0D9', dark: '#1F2024', roughness: 0.9 },
    /** The cove and wall; also the canvas clear colour. */
    wall: { light: '#F0EEEA', dark: '#2A2B30', roughness: 0.95 },
    plinth: { light: '#D6D2CB', dark: '#35363C', roughness: 0.8 },
    /** The shared object. Clay, the same in both schemes. */
    vessel: { light: '#C8745A', dark: '#C8745A', roughness: 0.35 },
} as const satisfies Record<string, SurfaceToken>;

/** The arch takes the accent's colour; this is its surface. */
export const ARCH_ROUGHNESS = 0.45;

/** The default accent: selection outline, and later UI focus and buttons. */
export const DEFAULT_ACCENT: ColorPair = { light: '#2F4BDB', dark: '#8FA3FF' };

/** Text drawn on the accent (buttons), per scheme. */
export const ON_ACCENT: ColorPair = { light: '#FFFFFF', dark: '#0B0C10' };

/** WCAG 2.x AA minimums. */
export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_UI_CONTRAST = 3;

/** Floor and wall are one mesh with one material, so one roughness. */
export const SHELL_ROUGHNESS =
    (STUDIO_TOKENS.floor.roughness + STUDIO_TOKENS.wall.roughness) / 2;

/** Light and dark share the rig; dark is dimmer, with a cooler key. */
export type LightRig = {
    environmentIntensity: number;
    keyIntensity: number;
    keyColor: string;
    /** How strongly the shell's vertex AO darkens (1 = full). */
    aoStrength: number;
};

export const LIGHT_RIGS: Readonly<Record<Scheme, LightRig>> = {
    light: {
        environmentIntensity: 0.9,
        keyIntensity: 1.2,
        keyColor: '#FFFFFF',
        aoStrength: 1,
    },
    dark: {
        environmentIntensity: 0.45,
        keyIntensity: 0.7,
        keyColor: '#E6ECFF',
        aoStrength: 0.8,
    },
};

export type StudioPalette = {
    floor: string;
    wall: string;
    plinth: string;
    vessel: string;
    accent: string;
    rig: LightRig;
};

/** Every colour the scene needs, for one scheme. */
export function studioPalette(
    scheme: Scheme,
    accent: ColorPair = DEFAULT_ACCENT,
): StudioPalette {
    return {
        floor: STUDIO_TOKENS.floor[scheme],
        wall: STUDIO_TOKENS.wall[scheme],
        plinth: STUDIO_TOKENS.plinth[scheme],
        vessel: STUDIO_TOKENS.vessel[scheme],
        accent: accent[scheme],
        rig: LIGHT_RIGS[scheme],
    };
}

const HEX = /^#[0-9a-f]{6}$/i;

function channel(value: number): number {
    const c = value / 255;

    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a `#RRGGBB` colour. */
export function relativeLuminance(hex: string): number {
    if (!HEX.test(hex)) {
        throw new Error(`Not a #RRGGBB colour: ${hex}`);
    }

    const part = (i: number) => channel(parseInt(hex.slice(i, i + 2), 16));

    return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}

/** WCAG contrast ratio between two `#RRGGBB` colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);

    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * What is wrong with an accent pair, as readable lines; empty when it
 * passes. The selection outline (and later the focus ring) needs 3:1 on the
 * wall; text on the accent needs 4.5:1. A failing accent is a warning, not
 * an error: the room still renders.
 */
export function accentWarnings(accent: ColorPair): string[] {
    const warnings: string[] = [];

    for (const scheme of ['light', 'dark'] as const) {
        const color = accent[scheme];

        if (!HEX.test(color)) {
            warnings.push(`The ${scheme} accent ${color} is not #RRGGBB.`);
            continue;
        }

        const ring = contrastRatio(color, STUDIO_TOKENS.wall[scheme]);
        if (ring < MIN_UI_CONTRAST) {
            warnings.push(
                `The ${scheme} accent ${color} has ${ring.toFixed(2)}:1 on the wall; outlines and focus rings need ${MIN_UI_CONTRAST}:1.`,
            );
        }

        const text = contrastRatio(ON_ACCENT[scheme], color);
        if (text < MIN_TEXT_CONTRAST) {
            warnings.push(
                `Text ${ON_ACCENT[scheme]} on the ${scheme} accent ${color} has ${text.toFixed(2)}:1; text needs ${MIN_TEXT_CONTRAST}:1.`,
            );
        }
    }

    return warnings;
}
