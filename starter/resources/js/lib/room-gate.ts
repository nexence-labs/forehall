// When the room page loads its 3D chunk (three.js, R3F, @forehall/space).
// The page paints a poster first; this decides whether the chunk loads on
// its own, waits for a click, or never loads. Nothing here imports three.js,
// so it stays in the page's light shell.

/** Why the poster is held instead of loading the 3D view. */
export type Hold =
    /** Save-Data is on: the visitor asked for less data. Click to load. */
    | 'save-data'
    /** No WebGL2 (or `?webgl=off`): the 3D view can't run. No button. */
    | 'no-webgl'
    /** The 3D view wasn't ready within GATE_MS. Click to load. */
    | 'timeout'
    /** The 3D chunk failed to download. Click reloads the page. */
    | 'failed';

/**
 * How long the 3D view gets, from starting the chunk download until its
 * first frame is drawn (orbit works), before the page keeps the poster.
 */
export const GATE_MS = 5000;

export type RoomQuery = {
    /** `?webgl=off`: behave as if the device has no WebGL2. */
    webglOff: boolean;
    /** `?savedata=1`: behave as if Save-Data is on. */
    saveData: boolean;
    /** `?overlay=1`: show the dev overlay. */
    overlay: boolean;
};

export function readRoomQuery(search: string): RoomQuery {
    const params = new URLSearchParams(search);

    return {
        webglOff: params.get('webgl') === 'off',
        saveData: params.get('savedata') === '1',
        overlay: params.get('overlay') === '1',
    };
}

export type GateFacts = { saveData: boolean; webgl2: boolean };

type GateEnvironment = {
    navigator: Navigator;
    document: Pick<Document, 'createElement'>;
};

/**
 * Reads Save-Data and WebGL2 from the browser, with the query's overrides.
 * The WebGL2 probe hands its context back at once.
 */
export function readGateFacts(
    env: GateEnvironment,
    query: RoomQuery,
): GateFacts {
    const connection = (
        env.navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    const saveData = query.saveData || connection?.saveData === true;

    if (query.webglOff) {
        return { saveData, webgl2: false };
    }

    let webgl2 = false;

    try {
        const gl = env.document.createElement('canvas').getContext('webgl2');

        if (gl) {
            webgl2 = true;
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
    } catch {
        webgl2 = false;
    }

    return { saveData, webgl2 };
}

/** Null to load the 3D chunk now, or why the poster is held. */
export function initialHold(facts: GateFacts): Hold | null {
    if (!facts.webgl2) {
        return 'no-webgl';
    }

    return facts.saveData ? 'save-data' : null;
}

/** What the poster says while held, and whether it offers a button. */
export function holdNotice(hold: Hold | null): {
    text: string;
    action: 'load' | 'reload' | null;
} {
    switch (hold) {
        case 'save-data':
            return {
                text: 'Data saver is on, so the 3D view waits for you.',
                action: 'load',
            };
        case 'timeout':
            return {
                text: 'The 3D view is taking a while on this connection.',
                action: 'load',
            };
        case 'failed':
            return {
                text: "The 3D view didn't download.",
                action: 'reload',
            };
        case 'no-webgl':
            return {
                text: "The 3D view isn't running on this device.",
                action: null,
            };
        default:
            return { text: 'Loading the 3D view…', action: null };
    }
}

type Timers = {
    setTimeout: (fn: () => void, ms: number) => number;
    clearTimeout: (id: number) => void;
};

/**
 * The 5 s gate: once started, calls onTimeout unless settled in time. It
 * fires at most once and never restarts on its own: a later load is the
 * visitor's click, not a retry loop.
 */
export function createLoadGate(
    onTimeout: () => void,
    ms = GATE_MS,
    timers: Timers = window,
) {
    let timer: number | null = null;
    let done = false;

    const stop = () => {
        if (timer !== null) {
            timers.clearTimeout(timer);
            timer = null;
        }
    };

    return {
        start() {
            if (done || timer !== null) {
                return;
            }
            timer = timers.setTimeout(() => {
                timer = null;
                done = true;
                onTimeout();
            }, ms);
        },
        /** The 3D view is ready (or the policy chose the poster). */
        settle() {
            stop();
            done = true;
        },
        /** Unmounted: stop without deciding. */
        cancel() {
            stop();
        },
    };
}
