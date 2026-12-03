/**
 * Sends saves one at a time per object. The server numbers revisions in the
 * order requests arrive, so two saves of the same object in flight at once
 * could land in the wrong order and leave the older drag on top for
 * everyone. While a save is in flight, only the newest waiting value is kept:
 * it goes out once the current save is done, and any value it replaced
 * resolves to null (superseded, never sent).
 */
export type SaveQueue<T, R> = {
    /** Resolves with the save's result, or null if a newer value replaced it. */
    save(id: number, value: T): Promise<R | null>;
};

type Waiting<T, R> = {
    value: T;
    resolve: (result: R | null) => void;
    reject: (reason: unknown) => void;
};

export function createSaveQueue<T, R>(
    send: (id: number, value: T) => Promise<R>,
): SaveQueue<T, R> {
    const inFlight = new Set<number>();
    const waiting = new Map<number, Waiting<T, R>>();

    const run = (id: number, value: T): Promise<R> => {
        inFlight.add(id);

        const next = () => {
            inFlight.delete(id);
            const queued = waiting.get(id);
            if (queued !== undefined) {
                waiting.delete(id);
                run(id, queued.value).then(queued.resolve, queued.reject);
            }
        };

        return send(id, value).finally(next);
    };

    return {
        save(id, value) {
            if (!inFlight.has(id)) {
                return run(id, value);
            }

            waiting.get(id)?.resolve(null);

            return new Promise((resolve, reject) => {
                waiting.set(id, { value, resolve, reject });
            });
        },
    };
}
