import * as React from "react"

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

// The mobile sidebar width (the desktop widths live in sidebar.tsx).
const SIDEBAR_WIDTH_MOBILE = "18rem"

// The mobile sidebar, in a sheet. Loaded with import() by sidebar.tsx, so
// the Radix dialog code stays out of every page's first paint.
export default function SidebarSheet({
  open,
  onOpenChange,
  side,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  side: "left" | "right"
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} {...props}>
      <SheetHeader className="sr-only">
        <SheetTitle>Sidebar</SheetTitle>
        <SheetDescription>Displays the mobile sidebar.</SheetDescription>
      </SheetHeader>
      <SheetContent
        data-sidebar="sidebar"
        data-slot="sidebar"
        data-mobile="true"
        className="bg-sidebar text-sidebar-foreground w-(--sidebar-width) p-0 [&>button]:hidden"
        style={
          {
            "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
          } as React.CSSProperties
        }
        side={side}
      >
        <div className="flex h-full w-full flex-col">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
