import AppLogoIcon from '@/components/app-logo-icon';
import { login } from '@/routes';
import { Head, Link, usePage } from '@inertiajs/react';
/* @chisel-registration */
import { register } from '@/routes';
/* @end-chisel-registration */
import { show as showRoom } from '@/routes/forehall/rooms';

const linkClass =
    'inline-block rounded-sm border border-neutral-300 px-5 py-1.5 text-sm leading-normal hover:border-neutral-500 dark:border-neutral-700 dark:hover:border-neutral-500';

export default function Welcome({
    canRegister = true,
}: {
    canRegister?: boolean;
}) {
    const { auth, name } = usePage().props;

    return (
        <>
            <Head title="Welcome" />
            <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-neutral-50 p-6 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
                <AppLogoIcon className="size-16 fill-current" />
                <div className="max-w-md text-center">
                    <h1 className="text-2xl font-semibold">{name}</h1>
                    <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                        Sign in to enter the room: a shared 3D space you can
                        look around and select things in.
                    </p>
                </div>
                <nav className="flex items-center gap-4">
                    {auth.user ? (
                        <Link href={showRoom('default')} className={linkClass}>
                            Enter the room
                        </Link>
                    ) : (
                        <>
                            <Link href={login()} className={linkClass}>
                                Log in
                            </Link>
                            {/* @chisel-registration */}
                            {canRegister ? (
                                <Link href={register()} className={linkClass}>
                                    Register
                                </Link>
                            ) : null}
                            {/* @end-chisel-registration */}
                        </>
                    )}
                </nav>
            </div>
        </>
    );
}
