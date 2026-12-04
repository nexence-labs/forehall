import type { FlashToast } from '@/types/ui';
import { router } from '@inertiajs/react';

/**
 * Shows the server's flash toasts. Registered once in app.tsx, before the
 * first page, so the first page's flash is not missed. Sonner loads with
 * import() on the first toast, and it keeps toasts made before the lazy
 * Toaster mounts and shows them once it does.
 */
export function listenForFlashToasts(): () => void {
    return router.on('flash', (event) => {
        const flash = (event as CustomEvent).detail?.flash;
        const data = flash?.toast as FlashToast | undefined;

        if (!data) {
            return;
        }

        void import('sonner').then(({ toast }) => {
            toast[data.type](data.message);
        });
    });
}
