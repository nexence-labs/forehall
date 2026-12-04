import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserMenuContent } from '@/components/user-menu-content';
import type { User } from '@/types';
import type { ReactElement } from 'react';

/**
 * The sidebar's user menu. NavUser loads it with import(), so the Radix
 * dropdown code stays out of every page's first paint; until it is in, the
 * same button shows without the menu.
 */
export default function NavUserMenu({
    trigger,
    user,
    side,
}: {
    trigger: ReactElement;
    user: User;
    side: 'bottom' | 'left';
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent
                className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
                align="end"
                side={side}
            >
                <UserMenuContent user={user} />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
