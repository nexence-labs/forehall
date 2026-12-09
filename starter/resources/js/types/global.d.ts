import type { Auth } from '@/types/auth';

declare module 'react' {
    // The type parameter must match React's own declaration to merge.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            sidebarOpen: boolean;
            /** APP_ENV is local: show developer hints. */
            isLocal: boolean;
            [key: string]: unknown;
        };
    }
}
