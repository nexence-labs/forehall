import Echo from 'laravel-echo';
import Pusher, { type ChannelAuthorizationCallback } from 'pusher-js';

let instance: Echo<'reverb'> | null | undefined;

/** The XSRF-TOKEN cookie Laravel sets, for the X-XSRF-TOKEN header. */
export function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]!) : '';
}

/**
 * Signs presence channel joins with the session cookie. Echo's own default
 * looks for a csrf-token meta tag, which Inertia pages don't have.
 */
async function authorizeChannel(
    params: { socketId: string; channelName: string },
    callback: ChannelAuthorizationCallback,
): Promise<void> {
    try {
        const response = await fetch('/broadcasting/auth', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-XSRF-TOKEN': xsrfToken(),
            },
            body: JSON.stringify({
                socket_id: params.socketId,
                channel_name: params.channelName,
            }),
        });

        if (!response.ok) {
            throw new Error(
                `Channel auth failed with HTTP ${response.status}.`,
            );
        }

        callback(null, await response.json());
    } catch (error) {
        callback(
            error instanceof Error ? error : new Error(String(error)),
            null,
        );
    }
}

/**
 * The app's Echo, connected to Reverb. Null (solo mode) when no Reverb key
 * is configured, on the server, or if Echo can't start. Created once.
 */
export function getEcho(): Echo<'reverb'> | null {
    if (instance !== undefined) {
        return instance;
    }

    const key = import.meta.env.VITE_REVERB_APP_KEY;

    if (
        typeof window === 'undefined' ||
        typeof key !== 'string' ||
        key === ''
    ) {
        instance = null;

        return instance;
    }

    const scheme = import.meta.env.VITE_REVERB_SCHEME ?? 'https';
    const port = Number(
        import.meta.env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 80),
    );

    try {
        instance = new Echo({
            broadcaster: 'reverb',
            key,
            Pusher,
            wsHost:
                import.meta.env.VITE_REVERB_HOST ?? window.location.hostname,
            wsPort: port,
            wssPort: port,
            forceTLS: scheme === 'https',
            enabledTransports: ['ws', 'wss'],
            channelAuthorization: {
                customHandler: authorizeChannel,
                endpoint: '/broadcasting/auth',
                transport: 'ajax',
            },
        });
    } catch {
        instance = null;
    }

    return instance;
}
