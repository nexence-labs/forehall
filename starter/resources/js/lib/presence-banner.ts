// The presence-offline banner (room look v2 appendix, section 7). The copy
// is the appendix's; the developer hint matches the README's Sail command.
// Dismissing it lasts for this browser session only (sessionStorage).

export const PRESENCE_BANNER = {
    text: "Presence is offline. You're exploring on your own, and other visitors can't see you right now.",
    tryAgain: 'Try again',
    trying: 'Trying…',
    stillOffline: 'Still offline.',
    dismiss: 'Dismiss',
    reconnected: 'Presence is on.',
} as const;

/** Shown only when APP_ENV is local. `code` parts render as code. */
export const PRESENCE_DEV_HINT: ReadonlyArray<{ text: string; code?: true }> = [
    { text: 'Start Reverb with ' },
    { text: './vendor/bin/sail up -d', code: true },
    { text: ' (Sail starts it by default), or ' },
    { text: 'php artisan reverb:start', code: true },
    { text: ' if you are not using Sail. See the README.' },
];

/** How long "Presence is on." stays after a reconnect. */
export const RECONNECTED_MS = 4000;

export const BANNER_DISMISSED_KEY = 'forehall.presence-banner.v1';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Whether the banner was dismissed in this browser session. */
export function bannerDismissed(storage: Storage | undefined): boolean {
    try {
        return storage?.getItem(BANNER_DISMISSED_KEY) === 'dismissed';
    } catch {
        // Storage can throw (blocked cookies, private modes): show it.
        return false;
    }
}

/** Remembers the dismissal for this session, if the browser lets us. */
export function rememberBannerDismissed(storage: Storage | undefined): void {
    try {
        storage?.setItem(BANNER_DISMISSED_KEY, 'dismissed');
    } catch {
        // The banner stays hidden until the page reloads.
    }
}
