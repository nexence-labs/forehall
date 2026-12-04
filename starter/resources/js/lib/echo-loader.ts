import type Echo from 'laravel-echo';

/**
 * The Reverb app key, or null when there is none (solo mode) or no window
 * (the server). Cheap: it doesn't load Echo.
 */
export function reverbKey(): string | null {
    const key = import.meta.env.VITE_REVERB_APP_KEY;

    if (
        typeof window === 'undefined' ||
        typeof key !== 'string' ||
        key === ''
    ) {
        return null;
    }

    return key;
}

/**
 * The app's Echo, loaded with import() so laravel-echo and pusher-js (about
 * 25 KB gzipped) are not part of what a page loads before it paints. Null in
 * solo mode, or when the chunk can't load or Echo can't start.
 */
export async function loadEcho(): Promise<Echo<'reverb'> | null> {
    if (reverbKey() === null) {
        return null;
    }

    try {
        const { getEcho } = await import('@/lib/echo');

        return getEcho();
    } catch {
        return null;
    }
}
