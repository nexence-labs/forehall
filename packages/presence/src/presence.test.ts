import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createRoomPresence,
    type EchoLike,
    type PresenceChannelLike,
    type RoomPresenceOptions,
} from './presence.js';
import type { Transform } from './transform.js';

type Handlers = {
    here?: (members: unknown[]) => void;
    joining?: (member: unknown) => void;
    leaving?: (member: unknown) => void;
    error?: (error: unknown) => void;
    listen: Map<string, (payload: unknown) => void>;
    whisper: Map<string, (payload: unknown, metadata?: unknown) => void>;
};

/** A stand-in for Laravel Echo with a Reverb (Pusher) connector. */
function fakeEcho() {
    const joins: Handlers[] = [];
    const whispers: Array<{
        event: string;
        data: Record<string, unknown>;
        at: number;
    }> = [];
    const left: string[] = [];
    let onStatus: ((status: string) => void) | undefined;
    let unbound = false;
    // The socket as Pusher sees it: `retry()` reconnects only when it isn't connected.
    const socket = { state: 'unavailable', calls: [] as string[] };

    const echo: EchoLike = {
        join() {
            const handlers: Handlers = {
                listen: new Map(),
                whisper: new Map(),
            };
            joins.push(handlers);
            const channel: PresenceChannelLike = {
                here: (cb) => ((handlers.here = cb), channel),
                joining: (cb) => ((handlers.joining = cb), channel),
                leaving: (cb) => ((handlers.leaving = cb), channel),
                listen: (event, cb) => (
                    handlers.listen.set(event, cb),
                    channel
                ),
                listenForWhisper: (event, cb) => (
                    handlers.whisper.set(event, cb),
                    channel
                ),
                whisper: (event, data) => (
                    whispers.push({ event, data, at: Date.now() }),
                    channel
                ),
                error: (cb) => ((handlers.error = cb), channel),
            };
            return channel;
        },
        leave(name) {
            left.push(name);
        },
        socketId: () => '1234.5678',
        connector: {
            onConnectionChange(cb) {
                onStatus = cb;
                return () => {
                    unbound = true;
                };
            },
            pusher: {
                connection: socket,
                connect() {
                    socket.calls.push('connect');
                },
                disconnect() {
                    socket.calls.push('disconnect');
                },
            },
        },
    };

    return {
        echo,
        joins,
        whispers,
        left,
        latest: () => joins[joins.length - 1]!,
        status: (s: string) => onStatus?.(s),
        unbound: () => unbound,
        socket,
    };
}

const ada = { id: 'a1b2c3', label: 'Guest A1B2' };
const bo = { id: 'd4e5f6', label: 'Guest D4E5' };

function transform(x: number): Transform {
    return { position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
}

function setup(overrides: Partial<RoomPresenceOptions> = {}) {
    const fake = fakeEcho();
    const calls = {
        states: [] as string[],
        members: [] as unknown[][],
        moves: [] as unknown[],
        colours: [] as unknown[],
        previews: [] as unknown[],
        resyncs: 0,
    };

    const presence = createRoomPresence({
        echo: fake.echo,
        channel: 'forehall.rooms.default',
        onState: (s) => calls.states.push(s),
        onMembers: (m) => calls.members.push(m),
        onMove: (m) => calls.moves.push(m),
        onColour: (c) => calls.colours.push(c),
        onPreview: (p) => calls.previews.push(p),
        onResync: () => (calls.resyncs += 1),
        ...overrides,
    });

    return { fake, calls, presence };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('connection states', () => {
    it('starts connecting and goes online when the channel is joined', () => {
        const { fake, calls, presence } = setup();

        expect(presence.state()).toBe('connecting');

        fake.latest().here!([ada, bo]);

        expect(presence.state()).toBe('online');
        expect(calls.states).toEqual(['online']);
        expect(presence.members()).toEqual([ada, bo]);
        // Moves saved between the page load and this join were missed.
        expect(calls.resyncs).toBe(1);
    });

    it('goes offline (solo) when the first join times out', () => {
        const { calls, presence } = setup({ connectTimeoutMs: 5000 });

        vi.advanceTimersByTime(4999);
        expect(presence.state()).toBe('connecting');

        vi.advanceTimersByTime(1);
        expect(presence.state()).toBe('offline');
        expect(calls.states).toEqual(['offline']);
    });

    it('is offline straight away with no Echo', () => {
        const { presence } = setup({ echo: null });

        expect(presence.state()).toBe('offline');
        vi.advanceTimersByTime(60_000);
        expect(presence.state()).toBe('offline');
    });

    it('goes offline when the channel join is refused', () => {
        const { fake, presence } = setup();

        fake.latest().error!({ status: 500 });

        expect(presence.state()).toBe('offline');
    });

    it('goes offline when the connection drops, and clears the members', () => {
        const { fake, calls, presence } = setup();
        fake.latest().here!([ada]);

        fake.status('disconnected');

        expect(presence.state()).toBe('offline');
        expect(presence.members()).toEqual([]);
        expect(calls.members.at(-1)).toEqual([]);
    });

    it.each(['connecting', 'failed', 'reconnecting'])(
        'goes offline at once when the socket drops and Pusher reports %s',
        (status) => {
            const { fake, presence } = setup();
            fake.latest().here!([ada, bo]);

            fake.status('connected');
            expect(presence.state()).toBe('online');

            fake.status(status);
            expect(presence.state()).toBe('offline');
            expect(presence.members()).toEqual([]);
        },
    );

    it('ignores connection changes before the first join', () => {
        const { fake, presence } = setup();

        fake.status('connecting');

        expect(presence.state()).toBe('connecting');
    });

    it('goes offline when Echo throws on join', () => {
        const { fake, presence } = setup({
            echo: {
                ...fakeEcho().echo,
                join() {
                    throw new Error('no socket');
                },
            },
        });

        expect(presence.state()).toBe('offline');
        expect(fake.joins).toHaveLength(0);
    });
});

describe('reconnecting', () => {
    it('retries with doubling delays, capped', () => {
        const { fake } = setup({
            connectTimeoutMs: 100,
            backoff: { baseMs: 1000, maxMs: 4000 },
        });

        vi.advanceTimersByTime(100); // timeout: offline, retry in 1 s
        expect(fake.joins).toHaveLength(1);

        vi.advanceTimersByTime(1000);
        expect(fake.joins).toHaveLength(2);
        expect(fake.left).toEqual(['forehall.rooms.default']);

        vi.advanceTimersByTime(100 + 2000); // timeout, then 2 s
        expect(fake.joins).toHaveLength(3);

        vi.advanceTimersByTime(100 + 4000); // timeout, then 4 s (the cap)
        expect(fake.joins).toHaveLength(4);

        vi.advanceTimersByTime(100 + 4000); // still 4 s
        expect(fake.joins).toHaveLength(5);
    });

    it('comes back online and fetches the room again', () => {
        const { fake, calls, presence } = setup({ connectTimeoutMs: 100 });

        vi.advanceTimersByTime(100);
        expect(presence.state()).toBe('offline');

        vi.advanceTimersByTime(1000);
        fake.latest().here!([ada]);

        expect(presence.state()).toBe('online');
        expect(calls.states).toEqual(['offline', 'online']);
        expect(calls.resyncs).toBe(1);
    });

    it('fetches the room again when the transport re-joins after a drop', () => {
        const { fake, calls, presence } = setup();
        fake.latest().here!([ada]);

        fake.status('disconnected');
        // Pusher re-subscribes on its own when it reconnects.
        fake.latest().here!([ada, bo]);

        expect(presence.state()).toBe('online');
        expect(presence.members()).toEqual([ada, bo]);
        // Once for the first join, once for the re-join.
        expect(calls.resyncs).toBe(2);
    });

    it('stops retrying once closed', () => {
        const { fake, presence } = setup({ connectTimeoutMs: 100 });

        vi.advanceTimersByTime(100);
        presence.close();
        vi.advanceTimersByTime(60_000);

        expect(fake.joins).toHaveLength(1);
        expect(fake.unbound()).toBe(true);
    });
});

describe('retry', () => {
    it('joins again at once, and resolves true when online', async () => {
        const { fake, calls, presence } = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100); // offline; the quiet retry is 1 s away

        const result = presence.retry();
        expect(fake.joins).toHaveLength(2);
        expect(fake.left).toEqual(['forehall.rooms.default']);
        // A stale attempt is dropped first: connect() alone does nothing
        // while one runs.
        expect(fake.socket.calls).toEqual(['disconnect', 'connect']);

        fake.latest().here!([ada]);
        await expect(result).resolves.toBe(true);
        expect(calls.states).toEqual(['offline', 'online']);

        // The quiet retry it replaced never fires.
        vi.advanceTimersByTime(60_000);
        expect(fake.joins).toHaveLength(2);
    });

    it('resolves false when the attempt times out, and quiet retries go on from the start', async () => {
        const { fake, presence } = setup({
            connectTimeoutMs: 100,
            backoff: { baseMs: 1000, maxMs: 30_000 },
        });
        vi.advanceTimersByTime(100 + 1000 + 100 + 2000 + 100); // well into back-off
        const before = fake.joins.length;

        const result = presence.retry();
        vi.advanceTimersByTime(100);
        await expect(result).resolves.toBe(false);
        expect(presence.state()).toBe('offline');

        vi.advanceTimersByTime(1000); // back-off starts again at base
        expect(fake.joins).toHaveLength(before + 2);
    });

    it('leaves a connected socket alone and only rejoins the channel', async () => {
        const { fake, presence } = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100);
        fake.socket.state = 'connected';

        const result = presence.retry();
        expect(fake.socket.calls).toEqual([]);
        expect(fake.joins).toHaveLength(2);

        fake.latest().here!([ada]);
        await expect(result).resolves.toBe(true);
    });

    it('resolves false when the join is refused', async () => {
        const { fake, presence } = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100);

        const result = presence.retry();
        fake.latest().error!(new Error('403'));

        await expect(result).resolves.toBe(false);
    });

    it('waits for a join already under way instead of starting another', async () => {
        const { fake, presence } = setup();

        const first = presence.retry();
        const second = presence.retry();
        expect(fake.joins).toHaveLength(1);

        fake.latest().here!([ada]);
        await expect(first).resolves.toBe(true);
        await expect(second).resolves.toBe(true);
    });

    it('resolves at once when online, with no Echo, or closed', async () => {
        const online = setup();
        online.fake.latest().here!([ada]);
        await expect(online.presence.retry()).resolves.toBe(true);
        expect(online.fake.joins).toHaveLength(1);

        const solo = createRoomPresence({ echo: null, channel: 'x' });
        await expect(solo.retry()).resolves.toBe(false);

        const closed = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100);
        closed.presence.close();
        await expect(closed.presence.retry()).resolves.toBe(false);
        expect(closed.fake.joins).toHaveLength(1);
    });

    it('resolves false when closed mid-attempt', async () => {
        const { presence } = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100);

        const result = presence.retry();
        presence.close();

        await expect(result).resolves.toBe(false);
    });
});

describe('members', () => {
    it('adds and removes members, and drops malformed ones', () => {
        const { fake, presence } = setup();
        fake.latest().here!([ada, { id: 42 }, null, { label: 'x' }]);

        expect(presence.members()).toEqual([ada]);

        fake.latest().joining!(bo);
        fake.latest().joining!({ id: '', label: 'Empty' });
        expect(presence.members()).toEqual([ada, bo]);

        fake.latest().leaving!(ada);
        expect(presence.members()).toEqual([bo]);
    });

    it('keeps a name only when the server sends one', () => {
        const { fake, presence } = setup();
        fake.latest().here!([{ ...ada, name: 'Ada', email: 'a@example.test' }]);

        expect(presence.members()).toEqual([{ ...ada, name: 'Ada' }]);
    });
});

describe('saved moves', () => {
    function moved(revision: number, x: number, extra: object = {}) {
        return {
            object_id: 1,
            transform: transform(x),
            revision,
            sender: 'd4e5f6',
            ...extra,
        };
    }

    it('applies newer moves and ignores stale or repeated ones', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 3 }]);
        const listen = fake.latest().listen.get('.object.moved')!;

        listen(moved(2, 9)); // older than the page
        listen(moved(3, 9)); // the same as the page
        listen(moved(5, 5));
        listen(moved(4, 4)); // arrived out of order

        expect(calls.moves).toEqual([
            {
                objectId: 1,
                transform: transform(5),
                revision: 5,
                sender: 'd4e5f6',
            },
        ]);
    });

    it('drops malformed and non-finite moves', () => {
        const { fake, calls } = setup();
        const listen = fake.latest().listen.get('.object.moved')!;

        listen(null);
        listen(moved(1, Number.NaN));
        listen(moved(1, Number.POSITIVE_INFINITY));
        listen(moved(1, 0, { object_id: '1' }));
        listen(moved(1, 0, { revision: -1 }));
        listen(moved(1, 0, { revision: 1.5 }));
        listen({ ...moved(1, 0), transform: { position: [0, 0] } });
        listen({ ...moved(1, 0), transform: 'up' });

        expect(calls.moves).toEqual([]);
    });

    it('clamps a transform beyond the bounds', () => {
        const { fake, calls } = setup({
            bounds: { maxPosition: 10, maxScale: 2 },
        });

        fake.latest().listen.get('.object.moved')!({
            object_id: 1,
            transform: {
                position: [50, -50, 3],
                rotation: [0, 7, 0],
                scale: [5, 1, -9],
            },
            revision: 1,
            sender: 'x',
        });

        expect(calls.moves).toEqual([
            {
                objectId: 1,
                transform: {
                    position: [10, -10, 3],
                    rotation: [0, 7, 0],
                    scale: [2, 1, -2],
                },
                revision: 1,
                sender: 'x',
            },
        ]);
    });

    it("takes the client's own move response, so its broadcast echo is ignored", () => {
        const { fake, calls, presence } = setup();

        expect(
            presence.acceptMove({
                objectId: 1,
                transform: transform(2),
                revision: 1,
                sender: null,
            }),
        ).toBe(true);

        fake.latest().listen.get('.object.moved')!(moved(1, 2));

        expect(calls.moves).toEqual([]);
    });

    it('never lowers a revision when seeded with older state', () => {
        const { presence } = setup();
        presence.seed([{ id: 1, revision: 4 }]);
        presence.seed([{ id: 1, revision: 2 }]);

        expect(
            presence.acceptMove({
                objectId: 1,
                transform: transform(0),
                revision: 3,
                sender: null,
            }),
        ).toBe(false);
    });
});

describe('saved colour changes', () => {
    function coloured(revision: number, colour: unknown, extra: object = {}) {
        return {
            object_id: 1,
            colour,
            revision,
            sender: 'd4e5f6',
            ...extra,
        };
    }

    it('applies a newer colour change', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 3 }]);

        fake.latest().listen.get('.object.coloured')!(coloured(4, 'moss'));

        expect(calls.colours).toEqual([
            { objectId: 1, colour: 'moss', revision: 4, sender: 'd4e5f6' },
        ]);
    });

    it('ignores stale or repeated colour changes', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 3 }]);
        const listen = fake.latest().listen.get('.object.coloured')!;

        listen(coloured(2, 'ink')); // older than the page
        listen(coloured(3, 'ink')); // the same as the page
        listen(coloured(5, 'rose'));
        listen(coloured(4, 'sand')); // arrived out of order

        expect(calls.colours).toEqual([
            { objectId: 1, colour: 'rose', revision: 5, sender: 'd4e5f6' },
        ]);
    });

    function moved(revision: number, n: number) {
        return {
            object_id: 1,
            transform: transform(n),
            revision,
            sender: 'x',
        };
    }

    it('keeps a late move after a newer colour change', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 0 }]);
        const move = fake.latest().listen.get('.object.moved')!;
        const colour = fake.latest().listen.get('.object.coloured')!;

        colour(coloured(2, 'moss')); // saved second, arrives first
        move(moved(1, 5)); // saved first, arrives late

        expect(calls.colours).toEqual([
            { objectId: 1, colour: 'moss', revision: 2, sender: 'd4e5f6' },
        ]);
        expect(calls.moves).toEqual([
            {
                objectId: 1,
                transform: transform(5),
                revision: 1,
                sender: 'x',
            },
        ]);

        // Each field still drops its own stale or repeated events.
        move(moved(1, 6));
        colour(coloured(1, 'ink'));
        colour(coloured(2, 'ink'));

        expect(calls.moves).toHaveLength(1);
        expect(calls.colours).toHaveLength(1);
    });

    it('keeps a late colour change after a newer move', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 0 }]);
        const move = fake.latest().listen.get('.object.moved')!;
        const colour = fake.latest().listen.get('.object.coloured')!;

        move(moved(2, 7)); // saved second, arrives first
        colour(coloured(1, 'chalk')); // saved first, arrives late

        expect(calls.moves).toEqual([
            {
                objectId: 1,
                transform: transform(7),
                revision: 2,
                sender: 'x',
            },
        ]);
        expect(calls.colours).toEqual([
            { objectId: 1, colour: 'chalk', revision: 1, sender: 'd4e5f6' },
        ]);

        move(moved(2, 8));
        move(moved(1, 8));
        colour(coloured(1, 'rose'));

        expect(calls.moves).toHaveLength(1);
        expect(calls.colours).toHaveLength(1);
    });

    it('takes a late response for one field after a newer event for the other', () => {
        const { fake, presence } = setup();
        fake.latest().listen.get('.object.coloured')!(coloured(4, 'sand'));

        expect(
            presence.acceptMove({
                objectId: 1,
                transform: transform(1),
                revision: 3,
                sender: null,
            }),
        ).toBe(true);
    });

    it('drops events for either field no newer than a seed', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 3 }]);

        fake.latest().listen.get('.object.moved')!(moved(3, 1));
        fake.latest().listen.get('.object.coloured')!(coloured(2, 'ink'));

        expect(calls.moves).toEqual([]);
        expect(calls.colours).toEqual([]);
    });

    it('stales previews against the newest revision of either field', () => {
        const { fake, calls } = setup();
        fake.latest().listen.get('.object.coloured')!(coloured(4, 'sand'));

        fake.latest().whisper.get('preview')!(
            { object_id: 1, transform: transform(1), based_on: 3, seq: 1 },
            { user_id: 'y' },
        );

        expect(calls.previews).toEqual([]);
    });

    it('keeps revisions per object', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 9 }]);

        fake.latest().listen.get('.object.coloured')!(
            coloured(1, 'sand', { object_id: 2 }),
        );

        expect(calls.colours).toEqual([
            { objectId: 2, colour: 'sand', revision: 1, sender: 'd4e5f6' },
        ]);
    });

    it('rejects a colour outside the palette, and malformed events', () => {
        const { fake, calls, presence } = setup();
        const listen = fake.latest().listen.get('.object.coloured')!;

        listen(null);
        listen(coloured(1, 'teal'));
        listen(coloured(1, '#ff0000'));
        listen(coloured(1, 'Clay'));
        listen(coloured(1, ''));
        listen(coloured(1, 1));
        listen(coloured(1, null));
        listen(coloured(1, ['clay']));
        listen(coloured(1, 'clay', { object_id: '1' }));
        listen(coloured(-1, 'clay'));
        listen(coloured(1.5, 'clay'));

        expect(calls.colours).toEqual([]);

        // A rejected change takes no revision, so the next valid one lands.
        listen(coloured(1, 'clay'));

        expect(calls.colours).toEqual([
            { objectId: 1, colour: 'clay', revision: 1, sender: 'd4e5f6' },
        ]);
        expect(
            presence.acceptColour({
                objectId: 1,
                colour: 'purple' as never,
                revision: 2,
                sender: null,
            }),
        ).toBe(false);
    });

    it("takes the client's own colour response, so its broadcast echo is ignored", () => {
        const { fake, calls, presence } = setup();

        expect(
            presence.acceptColour({
                objectId: 1,
                colour: 'ink',
                revision: 1,
                sender: null,
            }),
        ).toBe(true);

        fake.latest().listen.get('.object.coloured')!(coloured(1, 'ink'));

        expect(calls.colours).toEqual([]);
    });
});

describe('previews', () => {
    it('sends at most previewsPerSecond, and the latest one last', () => {
        const { fake, presence } = setup({ previewsPerSecond: 20 });
        fake.latest().here!([ada]);

        // 200 drag events over one second.
        for (let i = 0; i < 200; i++) {
            presence.sendPreview(1, transform(i));
            vi.advanceTimersByTime(5);
        }
        vi.advanceTimersByTime(100);

        expect(fake.whispers.length).toBeLessThanOrEqual(21);
        expect(fake.whispers.length).toBeGreaterThan(10);
        expect(fake.whispers.at(-1)!.data.transform).toEqual(transform(199));
        expect(fake.whispers.every((w) => w.event === 'preview')).toBe(true);
    });

    it('spaces previews at least 1000 / previewsPerSecond apart', () => {
        const { fake, presence } = setup({ previewsPerSecond: 10 });
        fake.latest().here!([ada]);
        for (let i = 0; i < 100; i++) {
            presence.sendPreview(1, transform(i));
            vi.advanceTimersByTime(7);
        }
        vi.advanceTimersByTime(200);

        const sentAt = fake.whispers.map((w) => w.at);
        const gaps = sentAt.slice(1).map((t, i) => t - sentAt[i]!);
        expect(gaps.length).toBeGreaterThan(3);
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(100);
    });

    it('sends the revision a drag is based on and a sequence number', () => {
        const { fake, presence } = setup();
        fake.latest().here!([ada]);
        presence.seed([{ id: 1, revision: 7 }]);

        presence.sendPreview(1, transform(1));

        expect(fake.whispers[0]!.data).toEqual({
            object_id: 1,
            transform: transform(1),
            based_on: 7,
            seq: 1,
            session: expect.stringMatching(/^[0-9a-f]{16}$/),
        });
    });

    it('sends nothing while offline', () => {
        const { fake, presence } = setup({ connectTimeoutMs: 100 });
        vi.advanceTimersByTime(100);

        presence.sendPreview(1, transform(1));
        vi.advanceTimersByTime(1000);

        expect(fake.whispers).toEqual([]);
    });

    it('drops a queued preview when the drag ends', () => {
        const { fake, presence } = setup({ previewsPerSecond: 10 });
        fake.latest().here!([ada]);

        presence.sendPreview(1, transform(1)); // sent now
        presence.sendPreview(1, transform(2)); // queued
        presence.cancelPreview(1);
        vi.advanceTimersByTime(1000);

        expect(fake.whispers).toHaveLength(1);
    });

    it('ignores previews that are stale, out of order or malformed', () => {
        const { fake, calls, presence } = setup();
        presence.seed([{ id: 1, revision: 5 }]);
        const preview = fake.latest().whisper.get('preview')!;
        const from = { user_id: 'd4e5f6' };
        const ok = (seq: number, x: number, basedOn = 5) => ({
            object_id: 1,
            transform: transform(x),
            based_on: basedOn,
            seq,
        });

        preview(ok(1, 1, 4), from); // based on an older save
        preview(ok(2, 2), from);
        preview(ok(1, 3), from); // older than seq 2
        preview({ ...ok(3, 0), transform: transform(Number.NaN) }, from);
        preview({ ...ok(4, 0), seq: '4' }, from);
        preview(ok(5, 5), from);
        preview(ok(1, 6), { user_id: 'other' }); // another sender's own order

        expect(calls.previews).toEqual([
            { objectId: 1, transform: transform(2), sender: 'd4e5f6' },
            { objectId: 1, transform: transform(5), sender: 'd4e5f6' },
            { objectId: 1, transform: transform(6), sender: 'other' },
        ]);
    });

    it("accepts a reloaded tab's previews although its count restarted", () => {
        const { fake, calls } = setup();
        const preview = fake.latest().whisper.get('preview')!;
        const from = { user_id: 'd4e5f6' };
        const ok = (seq: number, x: number, session: string) => ({
            object_id: 1,
            transform: transform(x),
            based_on: 0,
            seq,
            session,
        });

        preview(ok(40, 1, 'aaaa'), from);
        preview(ok(1, 2, 'bbbb'), from); // the same user, after a reload
        preview(ok(39, 3, 'aaaa'), from); // still out of order for 'aaaa'

        expect(calls.previews).toEqual([
            { objectId: 1, transform: transform(1), sender: 'd4e5f6' },
            { objectId: 1, transform: transform(2), sender: 'd4e5f6' },
        ]);
    });

    it('gives each instance its own session for its previews', () => {
        const first = setup();
        const second = setup();
        first.fake.latest().here!([ada]);
        second.fake.latest().here!([ada]);

        first.presence.sendPreview(1, transform(1));
        second.presence.sendPreview(1, transform(1));

        expect(first.fake.whispers[0]!.data.session).not.toBe(
            second.fake.whispers[0]!.data.session,
        );
    });
});

describe('resync and socket id', () => {
    it('asks the app to fetch the room on demand', () => {
        const { calls, presence } = setup();

        presence.resync();

        expect(calls.resyncs).toBe(1);
    });

    it("gives the socket id for the mover's request", () => {
        const { presence } = setup();

        expect(presence.socketId()).toBe('1234.5678');
        expect(setup({ echo: null }).presence.socketId()).toBeUndefined();
    });

    it('leaves the channel when closed', () => {
        const { fake, presence } = setup();

        presence.close();

        expect(fake.left).toEqual(['forehall.rooms.default']);
    });
});
