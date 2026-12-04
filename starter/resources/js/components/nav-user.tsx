import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { UserInfo } from '@/components/user-info';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePage } from '@inertiajs/react';
import { ChevronsUpDown } from 'lucide-react';
import { lazy, Suspense } from 'react';

// The menu (Radix dropdown) loads with import() once the sidebar renders.
const NavUserMenu = lazy(() => import('@/components/nav-user-menu'));

export function NavUser() {
    const { auth } = usePage().props;
    const { state } = useSidebar();
    const isMobile = useIsMobile();

    if (!auth.user) {
        return null;
    }

    const trigger = (
        <SidebarMenuButton
            size="lg"
            className="group text-sidebar-accent-foreground data-[state=open]:bg-sidebar-accent"
            data-test="sidebar-menu-button"
        >
            <UserInfo user={auth.user} />
            <ChevronsUpDown className="ml-auto size-4" />
        </SidebarMenuButton>
    );

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <Suspense fallback={trigger}>
                    <NavUserMenu
                        trigger={trigger}
                        user={auth.user}
                        side={
                            isMobile
                                ? 'bottom'
                                : state === 'collapsed'
                                  ? 'left'
                                  : 'bottom'
                        }
                    />
                </Suspense>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
