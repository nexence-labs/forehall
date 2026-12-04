import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEcho, reverbKey } from './echo-loader';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('reverbKey', () => {
    it('is null on the server, where there is no window', () => {
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');

        expect(reverbKey()).toBeNull();
    });

    it('is null in solo mode, with no key', () => {
        vi.stubGlobal('window', {});
        vi.stubEnv('VITE_REVERB_APP_KEY', '');

        expect(reverbKey()).toBeNull();
    });

    it('is the key in a browser with Reverb set up', () => {
        vi.stubGlobal('window', {});
        vi.stubEnv('VITE_REVERB_APP_KEY', 'key');

        expect(reverbKey()).toBe('key');
    });
});

describe('loadEcho', () => {
    it('resolves to null in solo mode without loading Echo', async () => {
        vi.stubGlobal('window', {});
        vi.stubEnv('VITE_REVERB_APP_KEY', '');

        await expect(loadEcho()).resolves.toBeNull();
    });
});
