/**
 * Keeps track of drags per object, so a save that finishes late only
 * clears its own drag. Each drag gets a token; a later drag of the same
 * object replaces it.
 */
export type DragTracker<T> = {
    /** A drag starts. Returns its token. */
    start(id: number): number;
    /** The drag moved the object to `value`. */
    move(id: number, value: T): void;
    /**
     * The drag ends. Returns its token and where it moved the object, or
     * null when it didn't move (a click), so there is nothing to save.
     */
    end(id: number): { token: number; value: T } | null;
    /** Whether `token` is still the object's latest drag. */
    isLatest(id: number, token: number): boolean;
    /** Forget the drag once its save is done; false if a newer one started. */
    finish(id: number, token: number): boolean;
};

export function createDragTracker<T>(): DragTracker<T> {
    let next = 0;
    const latest = new Map<number, number>();
    const values = new Map<number, T>();

    return {
        start(id) {
            next += 1;
            latest.set(id, next);
            values.delete(id);
            return next;
        },
        move(id, value) {
            if (latest.has(id)) {
                values.set(id, value);
            }
        },
        end(id) {
            const token = latest.get(id);
            if (token === undefined || !values.has(id)) {
                return null;
            }
            return { token, value: values.get(id) as T };
        },
        isLatest(id, token) {
            return latest.get(id) === token;
        },
        finish(id, token) {
            if (latest.get(id) !== token) {
                return false;
            }
            latest.delete(id);
            values.delete(id);
            return true;
        },
    };
}
