import { parsePaletteToken, type PaletteToken } from './palette.js';
import {
    DEFAULT_BOUNDS,
    parseTransform,
    type Transform,
    type TransformBounds,
} from './transform.js';

/**
 * `connecting` until the room's channel is joined for the first time, then
 * `online`, or `offline` (solo mode) when the connection or the join fails.
 * From offline it keeps retrying quietly; the room keeps working meanwhile.
 */
export type PresenceState = 'connecting' | 'online' | 'offline';

/** Someone in the room, as `forehall/laravel` describes them. */
export type Member = { id: string; label: string; name?: string };

/** A saved move, from the server. */
export type ObjectMove = {
    objectId: number;
    transform: Transform;
    revision: number;
    sender: string | null;
};

/**
 * A saved colour change, from the server. It shares the object's revision
 * with moves, so the two are ordered together.
 */
export type ObjectColour = {
    objectId: number;
    colour: PaletteToken;
    revision: number;
    sender: string | null;
};

/** Another client's drag in progress. Not saved; the move will follow. */
export type ObjectPreview = {
    objectId: number;
    transform: Transform;
    sender: string | null;
};

/**
 * The parts of a Laravel Echo presence channel this package uses. Echo's
 * own `PresenceChannel` fits.
 */
export interface PresenceChannelLike {
    here(callback: (members: unknown[]) => void): unknown;
    joining(callback: (member: unknown) => void): unknown;
    leaving(callback: (member: unknown) => void): unknown;
    listen(event: string, callback: (payload: unknown) => void): unknown;
    listenForWhisper(
        event: string,
        callback: (payload: unknown, metadata?: unknown) => void,
    ): unknown;
    whisper(event: string, data: Record<string, unknown>): unknown;
    error(callback: (error: unknown) => void): unknown;
}

/**
 * The parts of a Laravel Echo instance this package uses. Pass your app's
 * Echo; this package never creates one or reads a global.
 */
export interface EchoLike {
    join(channel: string): PresenceChannelLike;
    leave(channel: string): void;
    socketId(): string | undefined;
    connector: {
        onConnectionChange?(callback: (status: string) => void): () => void;
        /** Pusher-protocol connectors: used by `retry()` to reconnect now. */
        pusher?: {
            connect?(): void;
            disconnect?(): void;
            connection?: { state?: string };
        };
    };
}

export type RoomPresenceOptions = {
    /** Your app's Echo, or null to run solo (for example with no Reverb key). */
    echo: EchoLike | null;
    /** The room's presence channel, without `presence-`: `forehall.rooms.{slug}`. */
    channel: string;
    /** How long to wait for the first join before going offline. Default 8000 ms. */
    connectTimeoutMs?: number;
    /** The most drag previews sent a second. Default 20. */
    previewsPerSecond?: number;
    /** Retry delays while offline: doubling from base, capped at max. */
    backoff?: { baseMs?: number; maxMs?: number };
    /** Bounds incoming transforms are clamped to. */
    bounds?: TransformBounds;
    onState?: (state: PresenceState) => void;
    onMembers?: (members: Member[]) => void;
    /**
     * A saved move newer than any move this client holds for that object.
     * It may be older than a colour change already held; it still lands,
     * since colour changes leave the transform alone.
     */
    onMove?: (move: ObjectMove) => void;
    /**
     * A saved colour change newer than any colour change this client holds
     * for that object. It may be older than a move already held; it still
     * lands, since moves leave the colour alone.
     */
    onColour?: (colour: ObjectColour) => void;
    /** Another client's drag, newer than this client's state. */
    onPreview?: (preview: ObjectPreview) => void;
    /**
     * Fetch the room's state from the server again. Called after every
     * reconnect, and by `resync()`. Then pass the result to `seed()`.
     */
    onResync?: () => void;
};

export type RoomPresence = {
    state(): PresenceState;
    members(): Member[];
    /** Record the revisions the client holds, from the page or a refetch. */
    seed(objects: ReadonlyArray<{ id: number; revision: number }>): void;
    /**
     * Apply a saved move, from the server's broadcast or the client's own
     * move response. Returns false, and changes nothing, when it is no
     * newer than the transform's revision already held (from a move or a
     * seed). A newer colour change does not block it.
     */
    acceptMove(move: ObjectMove): boolean;
    /**
     * Apply a saved colour change, from the server's broadcast or the
     * client's own response. Returns false, and changes nothing, when it
     * is no newer than the colour's revision already held (from a colour
     * change or a seed), or the colour is not a palette token. A newer move
     * does not block it.
     */
    acceptColour(colour: ObjectColour): boolean;
    /** Send a drag preview to the others. Throttled; dropped while offline. */
    sendPreview(objectId: number, transform: Transform): void;
    /** Drop a queued preview, for example when the drag ends. */
    cancelPreview(objectId: number): void;
    /** Ask the app to fetch the room's state again (`onResync`). */
    resync(): void;
    /**
     * Try to join again now, rather than at the next retry, for a "Try
     * again" button. Resolves true once online, false when this attempt
     * fails (or there is no Echo, or it is closed). Quiet retries go on
     * either way.
     */
    retry(): Promise<boolean>;
    /** For the `X-Socket-ID` header on move requests, so the mover is left out. */
    socketId(): string | undefined;
    close(): void;
};

const MOVED_EVENT = '.object.moved';
const COLOURED_EVENT = '.object.coloured';
const PREVIEW_WHISPER = 'preview';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isCount(value: unknown): value is number {
    return (
        typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    );
}

function parseMember(value: unknown): Member | null {
    if (!isRecord(value)) {
        return null;
    }

    const { id, label, name } = value;

    if (typeof id !== 'string' || id === '' || typeof label !== 'string') {
        return null;
    }

    return typeof name === 'string' ? { id, label, name } : { id, label };
}

function newSessionId(): string {
    const bytes = new Uint8Array(8);

    if (typeof globalThis.crypto?.getRandomValues === 'function') {
        globalThis.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) {
            bytes[i] = Math.floor(Math.random() * 256);
        }
    }

    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function senderOf(metadata: unknown): string | null {
    if (isRecord(metadata) && typeof metadata.user_id === 'string') {
        return metadata.user_id;
    }

    return null;
}

/**
 * Joins a room's presence channel and keeps track of who is here and which
 * revision of each object this client holds. The server is the truth:
 * moves are saved over HTTP first, then broadcast, and anything older than
 * what the client holds is ignored.
 */
export function createRoomPresence(options: RoomPresenceOptions): RoomPresence {
    const echo = options.echo;
    const name = options.channel;
    const connectTimeoutMs = options.connectTimeoutMs ?? 8000;
    const previewInterval = 1000 / Math.max(1, options.previewsPerSecond ?? 20);
    const baseMs = options.backoff?.baseMs ?? 1000;
    const maxMs = options.backoff?.maxMs ?? 30_000;
    const bounds = options.bounds ?? DEFAULT_BOUNDS;

    let state: PresenceState = 'connecting';
    let members = new Map<string, Member>();
    // The newest revision held per object, of a move or a colour change.
    const revisions = new Map<number, number>();
    // The revision each field was last set at, per object.
    const transformRevisions = new Map<number, number>();
    const colourRevisions = new Map<number, number>();
    const previewSeqs = new Map<string, number>();
    const pendingPreviews = new Map<number, Transform>();
    let previewSeq = 0;
    // Tells this instance's previews apart from an earlier one of the same
    // user (a reload or another tab), whose sequence numbers were higher.
    const session = newSessionId();
    let lastPreviewAt = Number.NEGATIVE_INFINITY;
    let previewTimer: ReturnType<typeof setTimeout> | undefined;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let channel: PresenceChannelLike | null = null;
    let closed = false;
    let unbindConnection: (() => void) | undefined;
    // retry() callers waiting for the current attempt to end.
    let waiting: Array<(online: boolean) => void> = [];

    function settle(online: boolean): void {
        const done = waiting;
        waiting = [];
        for (const resolve of done) {
            resolve(online);
        }
    }

    function setState(next: PresenceState): void {
        if (state !== next) {
            state = next;
            options.onState?.(next);
        }
    }

    function emitMembers(): void {
        options.onMembers?.([...members.values()]);
    }

    function goOffline(): void {
        clearTimeout(connectTimer);
        connectTimer = undefined;
        setState('offline');

        if (members.size > 0) {
            members = new Map();
            emitMembers();
        }

        settle(false);
    }

    function goOnline(list: unknown[]): void {
        if (closed) {
            return;
        }

        clearTimeout(connectTimer);
        clearTimeout(retryTimer);
        connectTimer = undefined;
        retryTimer = undefined;
        attempt = 0;

        members = new Map();
        for (const value of Array.isArray(list) ? list : []) {
            const member = parseMember(value);
            if (member !== null) {
                members.set(member.id, member);
            }
        }

        setState('online');
        emitMembers();
        settle(true);

        // Moves saved before this join never reach this client: between
        // the page load and the first join, or while the connection was
        // down. Fetch the room again on every join.
        options.onResync?.();
    }

    function fail(): void {
        if (closed) {
            return;
        }

        goOffline();
        scheduleRetry();
    }

    function scheduleRetry(): void {
        if (closed || retryTimer !== undefined || echo === null) {
            return;
        }

        const delay = Math.min(maxMs, baseMs * 2 ** attempt);
        attempt += 1;

        retryTimer = setTimeout(() => {
            retryTimer = undefined;

            if (closed || state === 'online') {
                return;
            }

            leaveChannel();
            join();
        }, delay);
    }

    function onMoved(payload: unknown): void {
        if (!isRecord(payload)) {
            return;
        }

        const transform = parseTransform(payload.transform, bounds);

        if (
            !isCount(payload.object_id) ||
            !isCount(payload.revision) ||
            transform === null
        ) {
            return;
        }

        const move: ObjectMove = {
            objectId: payload.object_id,
            transform,
            revision: payload.revision,
            sender: typeof payload.sender === 'string' ? payload.sender : null,
        };

        if (acceptMove(move)) {
            options.onMove?.(move);
        }
    }

    function onColoured(payload: unknown): void {
        if (!isRecord(payload)) {
            return;
        }

        const colour = parsePaletteToken(payload.colour);

        if (
            !isCount(payload.object_id) ||
            !isCount(payload.revision) ||
            colour === null
        ) {
            return;
        }

        const change: ObjectColour = {
            objectId: payload.object_id,
            colour,
            revision: payload.revision,
            sender: typeof payload.sender === 'string' ? payload.sender : null,
        };

        if (acceptColour(change)) {
            options.onColour?.(change);
        }
    }

    function onPreview(payload: unknown, metadata?: unknown): void {
        if (!isRecord(payload)) {
            return;
        }

        const transform = parseTransform(payload.transform, bounds);
        const objectId = payload.object_id;

        if (
            !isCount(objectId) ||
            !isCount(payload.based_on) ||
            !isCount(payload.seq) ||
            transform === null
        ) {
            return;
        }

        // A drag that started before the latest saved move is stale.
        if (payload.based_on < (revisions.get(objectId) ?? 0)) {
            return;
        }

        const sender = senderOf(metadata);
        const from =
            typeof payload.session === 'string' && payload.session.length <= 64
                ? payload.session
                : '';
        const key = `${sender ?? '?'}:${from}:${objectId}`;

        if (payload.seq <= (previewSeqs.get(key) ?? -1)) {
            return; // Out of order.
        }

        previewSeqs.set(key, payload.seq);
        options.onPreview?.({ objectId, transform, sender });
    }

    function join(): void {
        if (echo === null) {
            goOffline();
            return;
        }

        clearTimeout(connectTimer);
        connectTimer = setTimeout(() => {
            connectTimer = undefined;
            if (state !== 'online') {
                fail();
            }
        }, connectTimeoutMs);

        try {
            const joined = echo.join(name);
            channel = joined;
            joined.here((list) => goOnline(list));
            joined.joining((value) => {
                const member = parseMember(value);
                if (member !== null) {
                    members.set(member.id, member);
                    emitMembers();
                }
            });
            joined.leaving((value) => {
                const member = parseMember(value);
                if (member !== null && members.delete(member.id)) {
                    emitMembers();
                }
            });
            joined.listen(MOVED_EVENT, onMoved);
            joined.listen(COLOURED_EVENT, onColoured);
            joined.listenForWhisper(PREVIEW_WHISPER, onPreview);
            joined.error(() => fail());
        } catch {
            fail();
        }
    }

    function leaveChannel(): void {
        if (channel !== null && echo !== null) {
            try {
                echo.leave(name);
            } catch {
                // Leaving a channel that never joined is fine.
            }
        }

        channel = null;
    }

    function flushPreview(): void {
        previewTimer = undefined;

        const next = pendingPreviews.entries().next();

        if (next.done === true) {
            return;
        }

        const [objectId, transform] = next.value;
        pendingPreviews.delete(objectId);

        if (state === 'online' && channel !== null) {
            previewSeq += 1;
            lastPreviewAt = Date.now();

            try {
                channel.whisper(PREVIEW_WHISPER, {
                    object_id: objectId,
                    transform,
                    based_on: revisions.get(objectId) ?? 0,
                    seq: previewSeq,
                    session,
                });
            } catch {
                // A preview is best effort; the saved move follows.
            }
        }

        if (pendingPreviews.size > 0) {
            previewTimer = setTimeout(flushPreview, previewInterval);
        }
    }

    /**
     * Moves and colour changes count up the same revision per object, but
     * each carries only its own field. So each field keeps the revision it
     * was last set at: a late move still lands after a newer colour change
     * (the colour change left the transform alone), and the other way
     * round. `revisions` keeps the newest of both, for previews.
     */
    function acceptField(
        fieldRevisions: Map<number, number>,
        objectId: number,
        revision: number,
    ): boolean {
        if (revision <= (fieldRevisions.get(objectId) ?? -1)) {
            return false;
        }

        fieldRevisions.set(objectId, revision);
        revisions.set(
            objectId,
            Math.max(revision, revisions.get(objectId) ?? -1),
        );

        return true;
    }

    function acceptMove(move: ObjectMove): boolean {
        return acceptField(transformRevisions, move.objectId, move.revision);
    }

    function acceptColour(change: ObjectColour): boolean {
        return (
            parsePaletteToken(change.colour) !== null &&
            acceptField(colourRevisions, change.objectId, change.revision)
        );
    }

    if (echo !== null && echo.connector.onConnectionChange !== undefined) {
        try {
            unbindConnection = echo.connector.onConnectionChange((status) => {
                // Once online, any status but `connected` means the socket
                // dropped. Pusher goes back to `connecting` straight away
                // and only reports `failed` (unavailable) seconds later.
                if (status !== 'connected' && state === 'online') {
                    fail();
                }
            });
        } catch {
            unbindConnection = undefined;
        }
    }

    join();

    return {
        state: () => state,
        members: () => [...members.values()],
        seed(objects) {
            // A fetched object holds both fields as of its revision.
            for (const { id, revision } of objects) {
                for (const map of [
                    revisions,
                    transformRevisions,
                    colourRevisions,
                ]) {
                    map.set(id, Math.max(revision, map.get(id) ?? -1));
                }
            }
        },
        acceptMove,
        acceptColour,
        sendPreview(objectId, transform) {
            if (closed || state !== 'online' || channel === null) {
                return;
            }

            pendingPreviews.set(objectId, transform);

            if (previewTimer !== undefined) {
                return;
            }

            const wait = lastPreviewAt + previewInterval - Date.now();

            if (wait <= 0) {
                flushPreview();
            } else {
                previewTimer = setTimeout(flushPreview, wait);
            }
        },
        cancelPreview(objectId) {
            pendingPreviews.delete(objectId);
        },
        resync() {
            if (!closed) {
                options.onResync?.();
            }
        },
        retry() {
            if (closed || echo === null) {
                return Promise.resolve(false);
            }

            if (state === 'online') {
                return Promise.resolve(true);
            }

            const result = new Promise<boolean>((resolve) => {
                waiting.push(resolve);
            });

            // A join already under way (connecting, or a retry in flight)
            // answers this call too.
            if (connectTimer !== undefined) {
                return result;
            }

            clearTimeout(retryTimer);
            retryTimer = undefined;
            attempt = 0;

            try {
                // After an outage Pusher keeps a stale attempt running (or
                // waits out its back-off), and connect() does nothing while
                // one runs. So unless the socket is connected, drop that
                // attempt and connect afresh. Pusher keeps the channels and
                // subscribes them again once connected.
                const pusher = echo.connector.pusher;

                if (pusher?.connection?.state !== 'connected') {
                    pusher?.disconnect?.();
                    pusher?.connect?.();
                }
            } catch {
                // The join below still times out and settles this call.
            }

            leaveChannel();
            join();

            return result;
        },
        socketId() {
            try {
                return echo?.socketId() ?? undefined;
            } catch {
                return undefined;
            }
        },
        close() {
            closed = true;
            clearTimeout(connectTimer);
            clearTimeout(retryTimer);
            clearTimeout(previewTimer);
            pendingPreviews.clear();
            unbindConnection?.();
            leaveChannel();
            settle(false);
        },
    };
}
