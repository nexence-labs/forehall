// @vitest-environment jsdom
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EchoLike, PresenceChannelLike } from './presence.js';
import { useRoomPresence, type UseRoomPresence } from './useRoomPresence.js';

// React only runs act() without warnings when this is set.
(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function quietEcho(): EchoLike & {
    here?: (m: unknown[]) => void;
    left: number;
} {
    const echo = {
        left: 0,
        here: undefined as ((m: unknown[]) => void) | undefined,
        join() {
            const channel: PresenceChannelLike = {
                here: (cb) => ((echo.here = cb), channel),
                joining: () => channel,
                leaving: () => channel,
                listen: () => channel,
                listenForWhisper: () => channel,
                whisper: () => channel,
                error: () => channel,
            };
            return channel;
        },
        leave() {
            echo.left += 1;
        },
        socketId: () => undefined,
        connector: {},
    };
    return echo;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
    container = document.createElement('div');
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
});

const seen: UseRoomPresence[] = [];

function Probe({
    echo,
    onResync,
}: {
    echo: EchoLike | null;
    onResync: () => void;
}) {
    const result = useRoomPresence({
        echo,
        channel: 'forehall.rooms.default',
        onResync,
    });
    useEffect(() => {
        seen.push(result);
    });
    return null;
}

function mount(echo: EchoLike | null, onResync: () => void) {
    seen.length = 0;
    act(() => root.render(<Probe echo={echo} onResync={onResync} />));

    return seen;
}

function setVisibility(state: 'hidden' | 'visible') {
    Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
    });
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('useRoomPresence', () => {
    it('reports offline at once without Echo', () => {
        const seen = mount(null, () => {});

        expect(seen.at(-1)!.state).toBe('offline');
    });

    it('goes online with the members when the channel joins', () => {
        const echo = quietEcho();
        const seen = mount(echo, () => {});

        expect(seen.at(-1)!.state).toBe('connecting');

        act(() => echo.here!([{ id: 'a1', label: 'Guest A1' }]));

        expect(seen.at(-1)!.state).toBe('online');
        expect(seen.at(-1)!.members).toEqual([{ id: 'a1', label: 'Guest A1' }]);
    });

    it('fetches the room again when the tab comes back from the background', () => {
        const onResync = vi.fn();
        mount(quietEcho(), onResync);

        act(() => setVisibility('hidden'));
        expect(onResync).not.toHaveBeenCalled();

        act(() => setVisibility('visible'));
        expect(onResync).toHaveBeenCalledTimes(1);
    });

    it('fetches the room again after a restore from the back-forward cache', () => {
        const onResync = vi.fn();
        mount(quietEcho(), onResync);

        act(() => {
            const event = new Event('pageshow') as PageTransitionEvent;
            Object.defineProperty(event, 'persisted', { value: true });
            window.dispatchEvent(event);
        });

        expect(onResync).toHaveBeenCalledTimes(1);
    });

    it('is connecting, never the old offline, once Echo arrives', () => {
        // Echo loads after the first paint: the page renders with null
        // first. The render that brings Echo must not report the old
        // Echo-less presence's offline (it would flash the banner).
        const onResync = () => {};
        mount(null, onResync);
        seen.length = 0;

        const echo = quietEcho();
        act(() => root.render(<Probe echo={echo} onResync={onResync} />));

        expect(seen.map((result) => result.state)).not.toContain('offline');
        expect(seen.at(-1)!.state).toBe('connecting');

        act(() => echo.here!([]));
        expect(seen.at(-1)!.state).toBe('online');
    });

    it('leaves the channel on unmount', () => {
        const echo = quietEcho();
        mount(echo, () => {});

        act(() => root.unmount());
        root = createRoot(container);

        expect(echo.left).toBe(1);
    });
});
