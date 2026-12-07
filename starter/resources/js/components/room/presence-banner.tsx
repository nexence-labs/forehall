import { PRESENCE_BANNER, PRESENCE_DEV_HINT } from '@/lib/presence-banner';
import { X } from 'lucide-react';
import { useState } from 'react';

// The presence-offline banner (room look v2 appendix, section 7): solo mode,
// on an opaque surface above the room, so it never covers the scene, the
// coach card or the colour panel. A polite status, so "Still offline." is
// read out after a failed try.

const focusRing =
    'outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-700 focus-visible:ring-offset-amber-50 dark:focus-visible:ring-amber-300 dark:focus-visible:ring-offset-amber-950';

export type PresenceBannerProps = {
    /** Try to reconnect now. Resolves true once online. */
    onTryAgain: () => Promise<boolean>;
    onDismiss: () => void;
    /** APP_ENV is local: say how to start Reverb. */
    devHint: boolean;
};

export function PresenceBanner({
    onTryAgain,
    onDismiss,
    devHint,
}: PresenceBannerProps) {
    const [attempt, setAttempt] = useState<'idle' | 'trying' | 'failed'>(
        'idle',
    );

    const tryAgain = () => {
        if (attempt === 'trying') {
            return;
        }

        setAttempt('trying');
        onTryAgain().then(
            (online) => setAttempt(online ? 'idle' : 'failed'),
            () => setAttempt('failed'),
        );
    };

    return (
        <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 py-2 pr-1 pl-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
        >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p>{PRESENCE_BANNER.text}</p>
                {devHint ? (
                    <p className="text-xs">
                        {PRESENCE_DEV_HINT.map((part) =>
                            part.code ? (
                                <code key={part.text}>{part.text}</code>
                            ) : (
                                part.text
                            ),
                        )}
                    </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={tryAgain}
                        // Not `disabled`: that would drop keyboard focus.
                        aria-disabled={attempt === 'trying'}
                        className={`min-h-11 rounded-md border border-amber-400 px-4 font-medium hover:bg-amber-100 aria-disabled:opacity-70 dark:border-amber-600 dark:hover:bg-amber-900 ${focusRing}`}
                    >
                        {attempt === 'trying'
                            ? PRESENCE_BANNER.trying
                            : PRESENCE_BANNER.tryAgain}
                    </button>
                    {attempt === 'failed' ? (
                        <span>{PRESENCE_BANNER.stillOffline}</span>
                    ) : null}
                </div>
            </div>
            <button
                type="button"
                aria-label={PRESENCE_BANNER.dismiss}
                onClick={onDismiss}
                className={`flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-amber-100 dark:hover:bg-amber-900 ${focusRing}`}
            >
                <X aria-hidden className="size-5" />
            </button>
        </div>
    );
}
