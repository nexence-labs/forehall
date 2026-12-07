import { describe, expect, it } from 'vitest';
import {
    BANNER_DISMISSED_KEY,
    bannerDismissed,
    PRESENCE_BANNER,
    PRESENCE_DEV_HINT,
    rememberBannerDismissed,
} from './presence-banner';

describe('PRESENCE_BANNER', () => {
    it('uses the copy from the room look', () => {
        expect(PRESENCE_BANNER.text).toBe(
            "Presence is offline. You're exploring on your own, and other visitors can't see you right now.",
        );
        expect([
            PRESENCE_BANNER.tryAgain,
            PRESENCE_BANNER.trying,
            PRESENCE_BANNER.stillOffline,
            PRESENCE_BANNER.reconnected,
        ]).toEqual([
            'Try again',
            'Trying…',
            'Still offline.',
            'Presence is on.',
        ]);
    });

    it('promises nothing about saving or syncing while offline', () => {
        expect(PRESENCE_BANNER.text).not.toMatch(/sav|sync/i);
    });
});

describe('PRESENCE_DEV_HINT', () => {
    it("names the README's Sail command and the artisan fallback as code", () => {
        const code = PRESENCE_DEV_HINT.filter((part) => part.code).map(
            (part) => part.text,
        );

        expect(code).toEqual([
            './vendor/bin/sail up -d',
            'php artisan reverb:start',
        ]);
        expect(PRESENCE_DEV_HINT.map((part) => part.text).join('')).toBe(
            'Start Reverb with ./vendor/bin/sail up -d (Sail starts it by default), or php artisan reverb:start if you are not using Sail. See the README.',
        );
    });
});

function memoryStorage() {
    const items = new Map<string, string>();

    return {
        items,
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
            items.set(key, value);
        },
    };
}

describe('banner dismissal', () => {
    it('is remembered under its own key', () => {
        const storage = memoryStorage();

        expect(bannerDismissed(storage)).toBe(false);
        rememberBannerDismissed(storage);

        expect(storage.items.get(BANNER_DISMISSED_KEY)).toBe('dismissed');
        expect(bannerDismissed(storage)).toBe(true);
    });

    it('shows the banner when storage is missing or throws', () => {
        const throwing = {
            getItem: () => {
                throw new Error('blocked');
            },
            setItem: () => {
                throw new Error('blocked');
            },
        };

        expect(bannerDismissed(undefined)).toBe(false);
        expect(bannerDismissed(throwing)).toBe(false);
        expect(() => rememberBannerDismissed(throwing)).not.toThrow();
    });
});
