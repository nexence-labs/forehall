import { describe, expect, it } from 'vitest';
import { createSaveQueue } from './save-queue';

type Call = { id: number; value: string; done: (ok?: boolean) => void };

function fakeServer() {
    const calls: Call[] = [];
    const send = (id: number, value: string) =>
        new Promise<string>((resolve, reject) => {
            calls.push({
                id,
                value,
                done: (ok = true) =>
                    ok ? resolve(`saved ${value}`) : reject(new Error('down')),
            });
        });

    return { calls, send };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createSaveQueue', () => {
    it('sends a save straight away when none is in flight', async () => {
        const server = fakeServer();
        const queue = createSaveQueue(server.send);

        const result = queue.save(1, 'a');
        expect(server.calls.map((c) => c.value)).toEqual(['a']);

        server.calls[0].done();
        await expect(result).resolves.toBe('saved a');
    });

    it('waits for the first save before sending a second drag of the same object', async () => {
        const server = fakeServer();
        const queue = createSaveQueue(server.send);

        const first = queue.save(1, 'first');
        const second = queue.save(1, 'second');

        // Never two in flight for one object: the server would number them
        // in arrival order, which could put the first drag on top.
        expect(server.calls.map((c) => c.value)).toEqual(['first']);

        server.calls[0].done();
        await expect(first).resolves.toBe('saved first');
        await tick();
        expect(server.calls.map((c) => c.value)).toEqual(['first', 'second']);

        server.calls[1].done();
        await expect(second).resolves.toBe('saved second');
    });

    it('sends only the newest of several waiting drags', async () => {
        const server = fakeServer();
        const queue = createSaveQueue(server.send);

        queue.save(1, 'a');
        const b = queue.save(1, 'b');
        const c = queue.save(1, 'c');

        await expect(b).resolves.toBeNull();

        server.calls[0].done();
        await tick();
        expect(server.calls.map((call) => call.value)).toEqual(['a', 'c']);

        server.calls[1].done();
        await expect(c).resolves.toBe('saved c');
    });

    it('still sends the waiting drag when the first save fails', async () => {
        const server = fakeServer();
        const queue = createSaveQueue(server.send);

        const first = queue.save(1, 'first');
        const second = queue.save(1, 'second');

        server.calls[0].done(false);
        await expect(first).rejects.toThrow('down');
        await tick();

        server.calls[1].done();
        await expect(second).resolves.toBe('saved second');
    });

    it('keeps objects apart', () => {
        const server = fakeServer();
        const queue = createSaveQueue(server.send);

        queue.save(1, 'a');
        queue.save(2, 'b');

        expect(server.calls.map((c) => `${c.id}:${c.value}`)).toEqual([
            '1:a',
            '2:b',
        ]);
    });
});
