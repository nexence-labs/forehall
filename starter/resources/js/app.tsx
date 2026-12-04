import { initializeTheme } from '@/hooks/use-appearance';
import { listenForFlashToasts } from '@/hooks/use-flash-toast';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { createInertiaApp } from '@inertiajs/react';
import { lazy, Suspense } from 'react';

const appName = import.meta.env.VITE_APP_NAME || 'Forehall';

// Everything imported above is in every page's first paint, and the room
// page's shell has a budget (#1299: 150 KB gzipped, `pnpm size:room`). Keep
// what a page doesn't need to paint behind import(): the toaster here, and
// the sidebar's sheet, tooltips and user menu (see components/ui/sidebar.tsx
// and components/nav-user.tsx).
const Toaster = lazy(() =>
    import('@/components/ui/sonner').then((m) => ({ default: m.Toaster })),
);

listenForFlashToasts();

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'welcome':
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <>
                {app}
                <Suspense fallback={null}>
                    <Toaster />
                </Suspense>
            </>
        );
    },
    progress: {
        color: '#4B5563',
    },
});

// This will set light / dark mode on load...
initializeTheme();
