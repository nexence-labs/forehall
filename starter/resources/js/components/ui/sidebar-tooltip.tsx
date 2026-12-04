import * as React from "react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

// A collapsed sidebar menu button's tooltip. Loaded with import() by
// sidebar.tsx, so the Radix tooltip code stays out of every page's first
// paint.
export default function SidebarTooltip({
  content,
  children,
}: {
  content: React.ComponentProps<typeof TooltipContent>
  children: React.ReactElement
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" align="center" {...content} />
    </Tooltip>
  )
}
