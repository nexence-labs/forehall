import { useEffect, useRef, useState } from 'react';
import {
    createRoomPresence,
    type EchoLike,
    type Member,
    type PresenceState,
    type RoomPresence,
    type RoomPresenceOptions,
} from './presence.js';

export type UseRoomPresence = {
    state: PresenceState;
    members: Member[];
    /** Null until the effect has run (and on the server). */
    presence: RoomPresence | null;
};

/**
 * Joins the room's presence channel while the component is mounted. It
 * rejoins when `echo` or `channel` changes. The callbacks can change on
 * every render. When the tab comes back from the background, or the page
 * from the back-forward cache, it calls `onResync`, so the room is fetched
 * again with the server as the truth.
 */
export function useRoomPresence(
    options: Omit<RoomPresenceOptions, 'onState' | 'onMembers'>,
): UseRoomPresence {
    // The state, with the Echo and channel it belongs to. Between a change
    // of either and the effect that joins again, the old presence's state
    // (say `offline`, while Echo was still loading) is stale: report what a
    // new presence starts as instead.
    const [tagged, setTagged] = useState<{
        echo: EchoLike | null;
        channel: string;
        state: PresenceState;
    }>(() => ({
        echo: options.echo,
        channel: options.channel,
        state: initialState(options.echo),
    }));
    const [members, setMembers] = useState<Member[]>([]);
    const [presence, setPresence] = useState<RoomPresence | null>(null);
    const latest = useRef(options);

    useEffect(() => {
        latest.current = options;
    });

    const { echo, channel } = options;

    useEffect(() => {
        const current = latest.current;
        const created = createRoomPresence({
            ...current,
            echo,
            channel,
            onState: (next) => setTagged({ echo, channel, state: next }),
            onMembers: setMembers,
            onMove: (move) => latest.current.onMove?.(move),
            onColour: (colour) => latest.current.onColour?.(colour),
            onPreview: (preview) => latest.current.onPreview?.(preview),
            onResync: () => latest.current.onResync?.(),
        });

        setTagged({ echo, channel, state: created.state() });
        setMembers(created.members());
        setPresence(created);

        let hiddenAt: number | null = null;

        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                hiddenAt = Date.now();
            } else if (hiddenAt !== null) {
                hiddenAt = null;
                created.resync();
            }
        };

        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) {
                created.resync();
            }
        };

        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pageshow', onPageShow);

        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pageshow', onPageShow);
            created.close();
            setPresence(null);
        };
    }, [echo, channel]);

    const state =
        tagged.echo === echo && tagged.channel === channel
            ? tagged.state
            : initialState(echo);

    return { state, members, presence };
}

function initialState(echo: EchoLike | null): PresenceState {
    return echo === null ? 'offline' : 'connecting';
}
