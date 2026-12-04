import { describe, expect, it, vi } from 'vitest';
import {
    createLoadGate,
    GATE_MS,
    holdNotice,
    initialHold,
    readGateFacts,
    readRoomQuery,
} from './room-gate';

type FakeContext = { getExtension: (name: string) => unknown };

function browser({
    saveData,
    context,
}: {
    saveData?: boolean;
    context: FakeContext | null | 'throws';
}) {
    const loseContext = vi.fn();
    const getContext = vi.fn(() => {
        if (context === 'throws') {
            throw new Error('blocked');
        }
        return context;
    });

    return {
        loseContext,
        getContext,
        env: {
            navigator: {
                connection: saveData === undefined ? undefined : { saveData },
            } as unknown as Navigator,
            document: {
                createElement: () => ({ getContext }),
            } as unknown as Document,
        },
    };
}

const webgl2 = (loseContext = vi.fn()): FakeContext => ({
    getExtension: (name) =>
        name === 'WEBGL_lose_context' ? { loseContext } : null,
});

describe('readRoomQuery', () => {
    it('reads the hand-check switches', () => {
        expect(readRoomQuery('?webgl=off&savedata=1&overlay=1')).toEqual({
            webglOff: true,
            saveData: true,
            overlay: true,
        });
        expect(readRoomQuery('')).toEqual({
            webglOff: false,
            saveData: false,
            overlay: false,
        });
        expect(readRoomQuery('?webgl=on&savedata=0')).toMatchObject({
            webglOff: false,
            saveData: false,
        });
    });
});

describe('readGateFacts', () => {
    const none = readRoomQuery('');

    it('reads WebGL2 and gives the probe context back', () => {
        const loseContext = vi.fn();
        const { env } = browser({ context: webgl2(loseContext) });

        expect(readGateFacts(env, none)).toEqual({
            saveData: false,
            webgl2: true,
        });
        expect(loseContext).toHaveBeenCalledOnce();
    });

    it('reports no WebGL2 when the context is missing or throws', () => {
        expect(readGateFacts(browser({ context: null }).env, none).webgl2).toBe(
            false,
        );
        expect(
            readGateFacts(browser({ context: 'throws' }).env, none).webgl2,
        ).toBe(false);
    });

    it('reads Save-Data from the connection', () => {
        const { env } = browser({ saveData: true, context: webgl2() });

        expect(readGateFacts(env, none).saveData).toBe(true);
    });

    it('?webgl=off skips the probe; ?savedata=1 stands in for Save-Data', () => {
        const { env, getContext } = browser({ context: webgl2() });

        expect(readGateFacts(env, readRoomQuery('?webgl=off'))).toEqual({
            saveData: false,
            webgl2: false,
        });
        expect(getContext).not.toHaveBeenCalled();
        expect(readGateFacts(env, readRoomQuery('?savedata=1')).saveData).toBe(
            true,
        );
    });
});

describe('initialHold', () => {
    it('loads the 3D chunk only with WebGL2 and without Save-Data', () => {
        expect(initialHold({ saveData: false, webgl2: true })).toBeNull();
        expect(initialHold({ saveData: true, webgl2: true })).toBe('save-data');
        expect(initialHold({ saveData: false, webgl2: false })).toBe(
            'no-webgl',
        );
        // No WebGL2 wins: a button that can't work isn't offered.
        expect(initialHold({ saveData: true, webgl2: false })).toBe('no-webgl');
    });
});

describe('holdNotice', () => {
    it('offers click-to-load for Save-Data and a timeout only', () => {
        expect(holdNotice('save-data').action).toBe('load');
        expect(holdNotice('timeout').action).toBe('load');
        expect(holdNotice('failed').action).toBe('reload');
        expect(holdNotice('no-webgl').action).toBeNull();
        expect(holdNotice(null).action).toBeNull();
    });
});

describe('createLoadGate (the 5 s gate)', () => {
    it('times out once after 5 s and never restarts by itself', () => {
        vi.useFakeTimers();
        const onTimeout = vi.fn();
        const gate = createLoadGate(onTimeout, GATE_MS, globalThis as never);

        gate.start();
        vi.advanceTimersByTime(GATE_MS - 1);
        expect(onTimeout).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(onTimeout).toHaveBeenCalledOnce();

        // No retry loop: starting again does nothing.
        gate.start();
        vi.advanceTimersByTime(GATE_MS * 3);
        expect(onTimeout).toHaveBeenCalledOnce();
        vi.useRealTimers();
    });

    it('does not time out once settled', () => {
        vi.useFakeTimers();
        const onTimeout = vi.fn();
        const gate = createLoadGate(onTimeout, GATE_MS, globalThis as never);

        gate.start();
        vi.advanceTimersByTime(4000);
        gate.settle();
        vi.advanceTimersByTime(GATE_MS);

        expect(onTimeout).not.toHaveBeenCalled();
        vi.useRealTimers();
    });

    it('stops without deciding when cancelled', () => {
        vi.useFakeTimers();
        const onTimeout = vi.fn();
        const gate = createLoadGate(onTimeout, GATE_MS, globalThis as never);

        gate.start();
        gate.cancel();
        vi.advanceTimersByTime(GATE_MS);

        expect(onTimeout).not.toHaveBeenCalled();
        vi.useRealTimers();
    });
});
