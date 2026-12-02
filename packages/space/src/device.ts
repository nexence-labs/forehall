import type { DeviceFacts } from './quality.js';

// Reads what the browser says about the device, for detectTier. Every read is
// defensive: a missing API counts as "not reported", never as a crash. The
// WebGL2 probe gives its context back at once, since browsers cap how many
// are live.

type Connection = { saveData?: boolean; effectiveType?: string };

export type DeviceEnvironment = Pick<
    Window,
    'matchMedia' | 'navigator' | 'screen' | 'document'
>;

export function readDeviceFacts(
    env: DeviceEnvironment | undefined = typeof window === 'undefined'
        ? undefined
        : window,
): DeviceFacts {
    if (!env) {
        // Server render or a worker: nothing to draw on.
        return {
            reducedMotion: false,
            saveData: false,
            webgl2: false,
            gpu: '',
            cores: 0,
            coarsePointer: false,
            smallScreen: false,
        };
    }

    const navigator = env.navigator as Navigator & {
        connection?: Connection;
        deviceMemory?: number;
    };
    const media = (query: string) => {
        try {
            return env.matchMedia(query).matches;
        } catch {
            return false;
        }
    };

    let webgl2 = false;
    let gpu = '';

    try {
        const gl = env.document.createElement('canvas').getContext('webgl2');

        if (gl) {
            webgl2 = true;
            const info = gl.getExtension('WEBGL_debug_renderer_info');
            gpu = String(
                gl.getParameter(
                    info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER,
                ),
            );
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
    } catch {
        webgl2 = false;
    }

    return {
        reducedMotion: media('(prefers-reduced-motion: reduce)'),
        saveData: navigator.connection?.saveData === true,
        effectiveType: navigator.connection?.effectiveType,
        webgl2,
        gpu,
        memory: navigator.deviceMemory,
        cores: navigator.hardwareConcurrency || 4,
        coarsePointer: media('(pointer: coarse)'),
        smallScreen: Math.min(env.screen.width, env.screen.height) < 560,
    };
}
