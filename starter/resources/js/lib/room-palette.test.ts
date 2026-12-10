import { describe, expect, it } from 'vitest';
import { roomLook } from '../forehall.config';
import {
    accentWarnings,
    contrastRatio,
    DEFAULT_ACCENT,
    LIGHT_RIGS,
    MIN_TEXT_CONTRAST,
    MIN_UI_CONTRAST,
    ON_ACCENT,
    relativeLuminance,
    STUDIO_TOKENS,
    studioPalette,
} from './room-palette';

const SCHEMES = ['light', 'dark'] as const;

describe('contrastRatio', () => {
    it('follows WCAG: 21:1 for black on white, 1:1 for a colour on itself', () => {
        expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
        expect(contrastRatio('#C8745A', '#C8745A')).toBeCloseTo(1, 5);
    });

    it('does not depend on the order of the colours', () => {
        expect(contrastRatio('#2F4BDB', '#F0EEEA')).toBeCloseTo(
            contrastRatio('#F0EEEA', '#2F4BDB'),
            10,
        );
    });

    it('matches a known value: #767676 on white is just over 4.5:1', () => {
        expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
    });

    it('rejects anything but #RRGGBB', () => {
        expect(() => relativeLuminance('red')).toThrow();
        expect(() => relativeLuminance('#fff')).toThrow();
    });
});

describe('studio tokens', () => {
    it('are #RRGGBB colours with a roughness between 0 and 1', () => {
        for (const token of Object.values(STUDIO_TOKENS)) {
            for (const scheme of SCHEMES) {
                expect(token[scheme]).toMatch(/^#[0-9A-F]{6}$/);
            }
            expect(token.roughness).toBeGreaterThanOrEqual(0);
            expect(token.roughness).toBeLessThanOrEqual(1);
        }
    });

    it('give the default accent 3:1 on the wall, for the selection outline', () => {
        for (const scheme of SCHEMES) {
            const accent = DEFAULT_ACCENT[scheme];
            const wall = STUDIO_TOKENS.wall[scheme];

            expect(contrastRatio(accent, wall)).toBeGreaterThanOrEqual(
                MIN_UI_CONTRAST,
            );
        }
    });

    it('give text on the default accent 4.5:1', () => {
        for (const scheme of SCHEMES) {
            const accent = DEFAULT_ACCENT[scheme];
            const text = ON_ACCENT[scheme];

            expect(contrastRatio(text, accent)).toBeGreaterThanOrEqual(
                MIN_TEXT_CONTRAST,
            );
        }
    });

    it('keep the vessel the same in both schemes', () => {
        expect(STUDIO_TOKENS.vessel.light).toBe(STUDIO_TOKENS.vessel.dark);
    });
});

describe('studioPalette', () => {
    it('picks each token for the scheme', () => {
        for (const scheme of SCHEMES) {
            const palette = studioPalette(scheme);

            expect(palette.floor).toBe(STUDIO_TOKENS.floor[scheme]);
            expect(palette.wall).toBe(STUDIO_TOKENS.wall[scheme]);
            expect(palette.plinth).toBe(STUDIO_TOKENS.plinth[scheme]);
            expect(palette.vessel).toBe(STUDIO_TOKENS.vessel[scheme]);
            expect(palette.accent).toBe(DEFAULT_ACCENT[scheme]);
            expect(palette.rig).toBe(LIGHT_RIGS[scheme]);
        }
    });

    it('uses a replacement accent', () => {
        const accent = { light: '#0F766E', dark: '#5EEAD4' };

        expect(studioPalette('light', accent).accent).toBe('#0F766E');
        expect(studioPalette('dark', accent).accent).toBe('#5EEAD4');
    });

    it('lights the dark scheme less, with gentler AO', () => {
        const { light, dark } = LIGHT_RIGS;

        expect(dark.environmentIntensity).toBeLessThan(
            light.environmentIntensity,
        );
        expect(dark.keyIntensity).toBeLessThan(light.keyIntensity);
        expect(dark.aoStrength).toBeLessThan(light.aoStrength);
    });
});

describe('accentWarnings', () => {
    it('has nothing to say about the default accent', () => {
        expect(accentWarnings(DEFAULT_ACCENT)).toEqual([]);
    });

    it('warns, without throwing, about an accent that fails contrast', () => {
        const warnings = accentWarnings({
            light: STUDIO_TOKENS.wall.light,
            dark: STUDIO_TOKENS.wall.dark,
        });

        expect(warnings.some((w) => w.includes('on the wall'))).toBe(true);
        expect(warnings.some((w) => w.includes('light'))).toBe(true);
        expect(warnings.some((w) => w.includes('dark'))).toBe(true);
    });

    it('warns about an accent that is not #RRGGBB', () => {
        expect(accentWarnings({ light: 'blue', dark: '#8FA3FF' })).toEqual([
            'The light accent blue is not #RRGGBB.',
        ]);
    });
});

describe('roomLook', () => {
    it('ships the arch and the intro on', () => {
        expect(roomLook.signature).toEqual({ kind: 'arch' });
        expect(roomLook.intro).toBe(true);
    });

    it('keeps an accent that passes the contrast checks', () => {
        expect(accentWarnings(roomLook.accent)).toEqual([]);
    });
});
