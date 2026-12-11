import { CoachCard } from '@/components/room/coach-card';
import { ColourPanel } from '@/components/room/colour-panel';
import { OBJECT_LIST_ID, ObjectList } from '@/components/room/object-list';
import { PresenceBanner } from '@/components/room/presence-banner';
import type {
    DragHandlers,
    SelectRequest,
} from '@/components/room/room-canvas';
import { RoomPoster } from '@/components/room/room-poster';
import { roomLook } from '@/forehall.config';
import { createAnnouncer } from '@/lib/announcer';
import {
    nextTips,
    rememberTipsDone,
    tipsDone,
    type Tips,
    type TipsEvent,
} from '@/lib/coach-tips';
import {
    colourObject,
    type SavedColour as SavedColourReply,
} from '@/lib/colour-object';
import { createDragTracker } from '@/lib/drag-tracker';
import { loadEcho, reverbKey } from '@/lib/echo-loader';
import { moveObject, type SavedMove } from '@/lib/move-object';
import {
    bannerDismissed,
    PRESENCE_BANNER,
    RECONNECTED_MS,
    rememberBannerDismissed,
} from '@/lib/presence-banner';
import { markerCount } from '@/lib/presence-markers';
import {
    createLoadGate,
    initialHold,
    readGateFacts,
    readRoomQuery,
    type Hold,
    type RoomQuery,
} from '@/lib/room-gate';
import {
    createLoadAnnouncement,
    objectLines,
    roomHasLoaded,
} from '@/lib/room-objects';
import { resolveSignature } from '@/lib/room-signature';
import { createSaveQueue } from '@/lib/save-queue';
import { shownColour, swatchFor } from '@/lib/vessel-colours';
import { show } from '@/routes/forehall/rooms';
import {
    useRoomPresence,
    type Member,
    type PaletteToken,
    type PresenceState,
    type Transform,
} from '@forehall/presence';
import { Head, router, usePage } from '@inertiajs/react';
import {
    Component,
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';

// The room page is a light shell (presence, the poster, the object list)
// that paints first. The 3D view (three.js, R3F, drei, @forehall/space) is
// a separate chunk, loaded with import() once the shell is up. Keep it that
// way: a static import of any of those here puts them back in the shell.
const RoomCanvas = lazy(() => import('@/components/room/room-canvas'));

type RoomObject = {
    id: number;
    name: string;
    transform: Transform;
    colour: PaletteToken;
    revision: number;
};

type Props = {
    room: { slug: string; name: string };
    objects: RoomObject[];
};

/** How long another client's drag preview stays without an update. */
const PREVIEW_TTL_MS = 3000;

/** Whether the room's signature piece renders, for the object list. */
const signatureKind = resolveSignature(roomLook.signature, () => {}).kind;

/**
 * Query options for checking the room by hand:
 *   ?webgl=off   behave as if the device has no WebGL2 (poster, no 3D chunk)
 *   ?savedata=1  behave as if Save-Data is on (poster, click to load)
 *   ?overlay=1   show the dev overlay: tier, draw calls, triangles, texture
 *                count and estimated GPU bytes, steady-state p75 frame time,
 *                idle and selected
 */
function readQuery(): RoomQuery {
    return readRoomQuery(
        typeof window === 'undefined' ? '' : window.location.search,
    );
}

/**
 * Where the 3D view is: waiting for the browser to be read, held on the
 * poster (and why), loading (gated: the 5 s gate is running), or settled
 * (first frame drawn, or the renderer policy chose the poster).
 */
type Stage =
    | { kind: 'pending' }
    | { kind: 'held'; hold: Hold }
    | { kind: 'loading'; gated: boolean }
    | { kind: 'settled' };

function firstStage(query: RoomQuery): Stage {
    if (typeof window === 'undefined') {
        return { kind: 'pending' };
    }

    const hold = initialHold(readGateFacts(window, query));

    return hold === null
        ? { kind: 'loading', gated: true }
        : { kind: 'held', hold };
}

/** Turns a 3D chunk that fails to download into the held poster. */
class ChunkBoundary extends Component<
    { children: ReactNode; onError: () => void },
    { failed: boolean }
> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override componentDidCatch() {
        this.props.onError();
    }

    override render() {
        return this.state.failed ? null : this.props.children;
    }
}

function sessionStore(): Storage | undefined {
    try {
        return window.sessionStorage;
    } catch {
        return undefined;
    }
}

function PresenceBar({
    state,
    members,
    error,
    onTryAgain,
}: {
    state: PresenceState;
    members: Member[];
    error: string | null;
    onTryAgain: () => Promise<boolean>;
}) {
    const { isLocal } = usePage().props;
    const [dismissed, setDismissed] = useState(() =>
        bannerDismissed(sessionStore()),
    );
    // "Presence is on." for a few seconds after coming back from offline
    // (not on the first connect). No animation, so nothing to reduce.
    const [reconnected, setReconnected] = useState(false);
    const [seen, setSeen] = useState({
        state,
        wasOffline: state === 'offline',
    });

    if (state !== seen.state) {
        const back = state === 'online' && seen.wasOffline;
        setSeen({
            state,
            wasOffline: state === 'offline' || (seen.wasOffline && !back),
        });
        setReconnected(back);
    }

    useEffect(() => {
        if (!reconnected) {
            return;
        }

        const timer = window.setTimeout(
            () => setReconnected(false),
            RECONNECTED_MS,
        );

        return () => window.clearTimeout(timer);
    }, [reconnected]);

    return (
        <div className="flex flex-col gap-2 text-sm">
            {state === 'offline' && !dismissed ? (
                <PresenceBanner
                    onTryAgain={onTryAgain}
                    onDismiss={() => {
                        rememberBannerDismissed(sessionStore());
                        setDismissed(true);
                    }}
                    devHint={isLocal === true}
                />
            ) : null}
            {/* Always mounted, so screen readers hear it when it fills. */}
            <p role="status" className={reconnected ? undefined : 'sr-only'}>
                {reconnected ? PRESENCE_BANNER.reconnected : ''}
            </p>
            {state === 'online' ? (
                <p className="text-muted-foreground">
                    {members.length === 1
                        ? 'Only you are here.'
                        : `${members.length} people here: ${members.map((m) => m.name ?? m.label).join(', ')}.`}
                </p>
            ) : null}
            {error !== null ? (
                <p role="alert" className="text-destructive">
                    {error}
                </p>
            ) : null}
        </div>
    );
}

type Saved = { transform: Transform; revision: number };
type SavedColour = { colour: PaletteToken; revision: number };
type Pending = {
    transform: Transform;
    socketId: () => string | undefined;
};
type PendingColour = {
    colour: PaletteToken;
    socketId: () => string | undefined;
};

export default function ShowRoom({ room, objects }: Props) {
    const [query] = useState(readQuery);
    // Echo (laravel-echo, pusher-js) loads with import() after the shell
    // paints. Until it is in, presence counts as connecting, not offline.
    const [echo, setEcho] =
        useState<Awaited<ReturnType<typeof loadEcho>>>(null);
    const [echoLoading, setEchoLoading] = useState(() => reverbKey() !== null);
    const [stage, setStage] = useState<Stage>(() => firstStage(query));
    // What the renderer policy chose once the 3D chunk is in. The controls
    // hint only makes sense while the canvas runs.
    const [decided, setDecided] = useState<'canvas' | 'poster' | null>(null);
    // Set by the "Load the 3D view" button: the visitor chose the 3D view,
    // so Save-Data no longer holds it back (in this page or in Space).
    const [consented, setConsented] = useState(false);
    const gate = useRef<ReturnType<typeof createLoadGate> | null>(null);
    const [error, setError] = useState<string | null>(null);

    // What is shown for each object, most specific first: this browser's
    // drag, another client's drag preview, the newest saved move this page
    // has seen, then the page's props.
    const [ownDrag, setOwnDrag] = useState<Map<number, Transform>>(new Map());
    const [previews, setPreviews] = useState<Map<number, Transform>>(new Map());
    const [saved, setSaved] = useState<Map<number, Saved>>(new Map());
    const dragging = useRef<number | null>(null);
    const [drags] = useState(() => createDragTracker<Transform>());
    const previewTimers = useRef(new Map<number, number>());

    // Colours, most specific first: this browser's choice while it is being
    // saved, the newest saved colour this page has seen, then the props.
    const [ownColour, setOwnColour] = useState<Map<number, PaletteToken>>(
        new Map(),
    );
    const [savedColours, setSavedColours] = useState<Map<number, SavedColour>>(
        new Map(),
    );
    // Counts this browser's colour choices per object, so only the newest
    // choice's save clears what it shows.
    const colourChoices = useRef(new Map<number, number>());

    // The "Make it yours" panel: the object it colours, or null when shut.
    const [panelFor, setPanelFor] = useState<number | null>(null);
    const selectedId = useRef<number | null>(null);

    // The room's one polite live region.
    const [announcer] = useState(() => createAnnouncer());
    const [announcement, setAnnouncement] = useState('');
    const announce = useCallback(
        (message: string) => {
            const said = announcer.announce(message);
            if (said !== null) {
                setAnnouncement(said);
            }
        },
        [announcer],
    );
    const [announceLoad] = useState(() => createLoadAnnouncement(announce));

    // The object list: always in the page, on screen once "List objects"
    // is on. Its Select asks the 3D view to select, as a click does.
    const [listOpen, setListOpen] = useState(false);
    const [selectRequest, setSelectRequest] = useState<SelectRequest | null>(
        null,
    );

    // The coach card: waits for the scene, then three steps, then put away.
    // Only "done" is remembered, in this browser.
    const [tips, setTips] = useState<Tips>(() =>
        tipsDone(browserStorage()) ? { kind: 'done' } : { kind: 'waiting' },
    );
    const tipsRef = useRef(tips);
    useEffect(() => {
        tipsRef.current = tips;
        if (tips.kind === 'done') {
            rememberTipsDone(browserStorage());
        }
    }, [tips]);
    const tipsEvent = useCallback(
        (event: TipsEvent) => setTips((current) => nextTips(current, event)),
        [],
    );

    const dropPreview = useCallback((id: number) => {
        window.clearTimeout(previewTimers.current.get(id));
        previewTimers.current.delete(id);
        setPreviews((current) => {
            if (!current.has(id)) {
                return current;
            }
            const next = new Map(current);
            next.delete(id);
            return next;
        });
    }, []);

    const applySaved = useCallback(
        (id: number, move: Saved) => {
            setSaved((current) => new Map(current).set(id, move));
            dropPreview(id);
        },
        [dropPreview],
    );

    const applyColour = useCallback((id: number, change: SavedColour) => {
        setSavedColours((current) => new Map(current).set(id, change));
    }, []);

    useEffect(() => {
        let live = true;

        void loadEcho().then((loaded) => {
            if (live) {
                setEcho(loaded);
                setEchoLoading(false);
            }
        });

        return () => {
            live = false;
        };
    }, []);

    const presenceNow = useRoomPresence({
        echo,
        channel: `forehall.rooms.${room.slug}`,
        onMove: (move) =>
            applySaved(move.objectId, {
                transform: move.transform,
                revision: move.revision,
            }),
        onColour: (change) =>
            applyColour(change.objectId, {
                colour: change.colour,
                revision: change.revision,
            }),
        onPreview: (preview) => {
            if (dragging.current === preview.objectId) {
                return; // This browser's own drag wins locally.
            }
            setPreviews((current) =>
                new Map(current).set(preview.objectId, preview.transform),
            );
            window.clearTimeout(previewTimers.current.get(preview.objectId));
            previewTimers.current.set(
                preview.objectId,
                window.setTimeout(
                    () => dropPreview(preview.objectId),
                    PREVIEW_TTL_MS,
                ),
            );
        },
        onResync: () => {
            for (const id of [...previewTimers.current.keys()]) {
                dropPreview(id);
            }
            router.reload({ only: ['objects'] });
        },
    });
    const { members, presence } = presenceNow;
    const state: PresenceState = echoLoading ? 'connecting' : presenceNow.state;

    // The banner's "Try again". With no Echo (its chunk failed to load, or
    // it couldn't start), load it again. A new Echo makes useRoomPresence
    // start a new presence, so the answer is that presence's first join:
    // `rejoin` waits for it, and meanwhile the banner stays up ("Trying…")
    // rather than going while it connects. With no Reverb key there is
    // nothing to try.
    const [rejoining, setRejoining] = useState(false);
    const rejoin = useRef<((online: boolean) => void) | null>(null);

    useEffect(() => {
        const resolve = rejoin.current;

        // Only `presence` as a dependency: when `echo` changes, this render
        // still holds the old, closed presence; the new one comes next.
        if (resolve === null || presence === null) {
            return;
        }

        rejoin.current = null;
        void presence.retry().then((online) => {
            setRejoining(false);
            resolve(online);
        });
    }, [presence]);

    const tryPresenceAgain = useCallback(async (): Promise<boolean> => {
        if (echo !== null) {
            return presence?.retry() ?? false;
        }

        const loaded = await loadEcho();

        if (loaded === null) {
            return false;
        }

        const joined = new Promise<boolean>((resolve) => {
            rejoin.current = resolve;
        });
        setRejoining(true);
        setEcho(loaded);

        return joined;
    }, [echo, presence]);
    const barState: PresenceState =
        rejoining && state === 'connecting' ? 'offline' : state;

    // One save in flight per object, so the server numbers this browser's
    // drags in the order they happened. The socket id is read when a save
    // actually goes out.
    const [saves] = useState(() =>
        createSaveQueue<Pending, SavedMove>((id, pending) =>
            moveObject(room.slug, id, pending.transform, pending.socketId()),
        ),
    );
    // The same for colour changes: quick choices go out one at a time, so
    // the server numbers them in the order they were made, and only the
    // newest waiting choice is sent.
    const [colourSaves] = useState(() =>
        createSaveQueue<PendingColour, SavedColourReply>((id, pending) =>
            colourObject(room.slug, id, pending.colour, pending.socketId()),
        ),
    );

    // Every load of the props (first visit or a resync) tells presence which
    // revisions this page holds.
    useEffect(() => {
        presence?.seed(objects);
    }, [presence, objects]);

    // The 5 s gate: from starting the 3D chunk until its first frame. On a
    // timeout the poster stays, with a button; it never retries by itself.
    useEffect(() => {
        if (stage.kind !== 'loading' || !stage.gated) {
            return;
        }

        const current = createLoadGate(() =>
            setStage({ kind: 'held', hold: 'timeout' }),
        );
        gate.current = current;
        current.start();

        return () => {
            current.cancel();
            gate.current = null;
        };
    }, [stage]);

    const onReady = useCallback(() => {
        gate.current?.settle();
        setStage({ kind: 'settled' });
    }, []);

    const onDecision = useCallback((decision: { kind: string }) => {
        const kind = decision.kind === 'canvas' ? 'canvas' : 'poster';
        setDecided(kind);
        if (kind === 'poster') {
            // The policy chose the poster (reduced motion, Motion off, or
            // the canvas failed): settled, nothing more to wait for.
            gate.current?.settle();
            setStage((current) =>
                current.kind === 'loading' ? { kind: 'settled' } : current,
            );
        }
    }, []);

    // The card appears a second after the 3D scene can be used. The poster
    // has nothing to drag or pick, so it gets no card.
    const sceneReady = stage.kind === 'settled' && decided === 'canvas';
    useEffect(() => {
        if (!sceneReady || tips.kind !== 'waiting') {
            return;
        }
        const timer = window.setTimeout(
            () => tipsEvent({ type: 'show' }),
            TIPS_DELAY_MS,
        );
        return () => window.clearTimeout(timer);
    }, [sceneReady, tips.kind, tipsEvent]);

    const onChunkError = useCallback(
        () => setStage({ kind: 'held', hold: 'failed' }),
        [],
    );

    useEffect(() => {
        const timers = previewTimers.current;
        return () => {
            for (const timer of timers.values()) {
                window.clearTimeout(timer);
            }
        };
    }, []);

    const shown = objects.map((object) => {
        const newer = saved.get(object.id);
        const base =
            newer !== undefined && newer.revision > object.revision
                ? newer.transform
                : object.transform;

        return {
            id: object.id,
            name: object.name,
            transform:
                ownDrag.get(object.id) ?? previews.get(object.id) ?? base,
            colour: shownColour(
                object,
                savedColours.get(object.id),
                ownColour.get(object.id),
            ),
        };
    });

    const colourOf = (id: number): PaletteToken =>
        shown.find((object) => object.id === id)?.colour ?? 'clay';

    // Read inside onSelect, which stays the same function across renders.
    const colourOfRef = useRef(colourOf);
    useEffect(() => {
        colourOfRef.current = colourOf;
    });

    const onSelect = useCallback(
        (id: number | null) => {
            const was = selectedId.current;
            if (id !== null && id === was) {
                return; // Already selected (the list asked first).
            }
            selectedId.current = id;

            if (id !== null) {
                setPanelFor(id);
                const tipsNow = tipsRef.current;
                if (tipsNow.kind === 'step' && tipsNow.step === 2) {
                    // Step 2 asked for this: move the card on, not focus.
                    tipsEvent({ type: 'vessel-selected' });
                    announce('Vessel selected. Step 3 of 3.');
                } else {
                    announce(
                        `Vessel selected. Colour ${swatchFor(colourOfRef.current(id)).label}.`,
                    );
                }
            } else if (was !== null) {
                setPanelFor(null);
                announce('Selection cleared.');
            }
        },
        [announce, tipsEvent],
    );

    const lines = objectLines(shown, signatureKind);
    const objectCount = lines.length;

    // Said once, when the room has loaded (the 3D view, the poster the
    // renderer policy chose, or the no-WebGL poster).
    const loaded = roomHasLoaded(stage);
    useEffect(() => {
        if (loaded) {
            announceLoad(objectCount);
        }
    }, [loaded, objectCount, announceLoad]);

    /** The list's Select: the same as clicking the vessel. */
    const selectFromList = (id: number) => {
        if (selectedId.current === id) {
            setPanelFor(id); // Selected already: open the panel again.
        } else {
            onSelect(id);
        }
        setSelectRequest((current) => ({ id, seq: (current?.seq ?? 0) + 1 }));
    };

    const chooseColour = (id: number, colour: PaletteToken) => {
        const choice = (colourChoices.current.get(id) ?? 0) + 1;
        colourChoices.current.set(id, choice);
        setOwnColour((current) => new Map(current).set(id, colour));
        setError(null);
        announce(`Colour changed to ${swatchFor(colour).label}.`);
        tipsEvent({ type: 'colour-chosen' });

        // Only the newest choice for this object may clear what it shows.
        const clear = () => {
            if (colourChoices.current.get(id) !== choice) {
                return;
            }
            setOwnColour((current) => {
                const next = new Map(current);
                next.delete(id);
                return next;
            });
        };

        colourSaves
            .save(id, { colour, socketId: () => presence?.socketId() })
            .then((saved) => {
                if (saved === null) {
                    return; // A newer choice for this object replaced it.
                }
                if (
                    presence === null ||
                    presence.acceptColour({
                        objectId: saved.id,
                        colour: saved.colour,
                        revision: saved.revision,
                        sender: null,
                    })
                ) {
                    applyColour(saved.id, {
                        colour: saved.colour,
                        revision: saved.revision,
                    });
                }
            })
            .catch((reason: unknown) => {
                setError(
                    reason instanceof Error
                        ? reason.message
                        : "The colour wasn't saved.",
                );
            })
            .finally(clear);
    };

    const onDragStart = (id: number) => {
        dragging.current = id;
        drags.start(id);
        setError(null);
        dropPreview(id);
    };

    const onDrag = (id: number, transform: Transform) => {
        drags.move(id, transform);
        setOwnDrag((current) => new Map(current).set(id, transform));
        presence?.sendPreview(id, transform);
    };

    const onDrop = (id: number) => {
        dragging.current = null;
        presence?.cancelPreview(id);
        const ended = drags.end(id);

        if (ended === null) {
            return; // A click, not a drag.
        }

        // Only this drag's own save may clear what it shows: a newer drag
        // of the same object may have started while it was in flight.
        const clear = () => {
            if (!drags.finish(id, ended.token)) {
                return;
            }
            setOwnDrag((current) => {
                const next = new Map(current);
                next.delete(id);
                return next;
            });
        };

        saves
            .save(id, {
                transform: ended.value,
                socketId: () => presence?.socketId(),
            })
            .then((move) => {
                if (move === null) {
                    return; // A newer drag of this object replaced it.
                }
                if (
                    presence === null ||
                    presence.acceptMove({
                        objectId: move.id,
                        transform: move.transform,
                        revision: move.revision,
                        sender: null,
                    })
                ) {
                    applySaved(move.id, {
                        transform: move.transform,
                        revision: move.revision,
                    });
                }
            })
            .catch((reason: unknown) => {
                setError(
                    reason instanceof Error
                        ? reason.message
                        : "The move wasn't saved.",
                );
            })
            .finally(clear);
    };

    const handlers: DragHandlers = { onDragStart, onDrag, onDrop };

    const loadNow = () => {
        if (stage.kind === 'held' && stage.hold === 'failed') {
            window.location.reload();
            return;
        }
        // The visitor asked for it: no gate this time, and Save-Data no
        // longer counts against the canvas.
        setConsented(true);
        setStage({ kind: 'loading', gated: false });
    };

    const poster = (hold: Hold | null) => (
        <RoomPoster
            name={room.name}
            objects={shown}
            hold={hold}
            onLoad={loadNow}
        />
    );

    return (
        <>
            <Head title={room.name} />
            <div className="flex h-full flex-1 flex-col gap-4 p-4">
                <PresenceBar
                    state={barState}
                    members={members}
                    error={error}
                    onTryAgain={tryPresenceAgain}
                />
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        aria-expanded={panelFor !== null}
                        onClick={() => {
                            const opening = panelFor === null;
                            setPanelFor(
                                opening
                                    ? (selectedId.current ??
                                          objects[0]?.id ??
                                          null)
                                    : null,
                            );
                            // The keyboard way through step 2 of the tips.
                            if (
                                opening &&
                                tips.kind === 'step' &&
                                tips.step === 2
                            ) {
                                tipsEvent({ type: 'vessel-selected' });
                                announce('Colour panel open. Step 3 of 3.');
                            }
                        }}
                        disabled={objects.length === 0}
                        className="min-h-11 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent disabled:opacity-50"
                    >
                        Make it yours
                    </button>
                    <button
                        type="button"
                        aria-expanded={listOpen}
                        aria-controls={OBJECT_LIST_ID}
                        onClick={() => setListOpen((open) => !open)}
                        className="min-h-11 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent"
                    >
                        List objects
                    </button>
                    {tips.kind === 'done' && sceneReady ? (
                        <button
                            type="button"
                            onClick={() => tipsEvent({ type: 'show' })}
                            className="min-h-11 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent"
                        >
                            Show tips
                        </button>
                    ) : null}
                </div>
                {/* The panel docks beside the 3D view (below it on small
                    screens), so it never covers the vessel it colours. */}
                <div className="flex h-[70vh] min-h-80 flex-col overflow-hidden rounded-xl border border-sidebar-border/70 md:flex-row dark:border-sidebar-border">
                    <div className="relative min-h-0 min-w-0 flex-1">
                        {stage.kind === 'loading' ||
                        stage.kind === 'settled' ? (
                            <ChunkBoundary onError={onChunkError}>
                                <Suspense fallback={poster(null)}>
                                    <RoomCanvas
                                        label={`${room.name}, a 3D room`}
                                        poster={poster(
                                            decided === 'poster'
                                                ? 'no-webgl'
                                                : null,
                                        )}
                                        objects={shown}
                                        markers={markerCount(state, members)}
                                        overlay={query.overlay}
                                        consented={consented}
                                        onDecision={onDecision}
                                        onReady={onReady}
                                        onSelect={onSelect}
                                        selectRequest={selectRequest}
                                        {...handlers}
                                    />
                                </Suspense>
                            </ChunkBoundary>
                        ) : (
                            poster(stage.kind === 'held' ? stage.hold : null)
                        )}
                        {tips.kind === 'step' && sceneReady ? (
                            <CoachCard
                                step={tips.step}
                                compact={tips.step === 3 && panelFor !== null}
                                onNext={() =>
                                    tipsEvent({
                                        type: 'next',
                                        picked:
                                            selectedId.current !== null ||
                                            panelFor !== null,
                                    })
                                }
                                onBack={() => tipsEvent({ type: 'back' })}
                                onSkip={() => tipsEvent({ type: 'skip' })}
                            />
                        ) : null}
                    </div>
                    {panelFor !== null ? (
                        <ColourPanel
                            colour={colourOf(panelFor)}
                            onChoose={(colour) =>
                                chooseColour(panelFor, colour)
                            }
                            onClose={() => setPanelFor(null)}
                        />
                    ) : null}
                </div>
                <ObjectList
                    lines={lines}
                    open={listOpen}
                    onSelect={selectFromList}
                />
                <div aria-live="polite" className="sr-only">
                    {announcement}
                </div>
                {stage.kind === 'settled' && decided === 'canvas' ? (
                    <p className="text-sm text-muted-foreground">
                        Drag the vessel or its plinth to move it; everyone in
                        the room sees the move. Drag empty space to look around.
                        Click an object to select it; click empty space or press
                        Escape to clear.
                    </p>
                ) : null}
            </div>
        </>
    );
}

/** How long after the scene is ready the coach card appears. */
const TIPS_DELAY_MS = 1000;

/** localStorage, or undefined where the browser refuses it. */
function browserStorage(): Storage | undefined {
    try {
        return typeof window === 'undefined' ? undefined : window.localStorage;
    } catch {
        return undefined;
    }
}

ShowRoom.layout = (props: Props) => ({
    breadcrumbs: [{ title: props.room.name, href: show(props.room.slug) }],
});
