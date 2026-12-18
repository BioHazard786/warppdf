import { IconHistory, IconLayoutDashboard } from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { GROUPS, toolsIn } from "@/tools";

/** Pixel wordmark with a steady dot: nothing is sent anywhere, so there is nothing to pulse. */
function Wordmark() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 px-2 py-1.5 group-data-[collapsible=icon]:hidden"
    >
      <span aria-hidden className="size-2 rounded-full bg-up" />
      <span className="font-pixel text-lg leading-none tracking-wide">warppdf</span>
    </Link>
  );
}

export function AppSidebar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <Wordmark />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={path === "/"}
              render={<Link to="/" onClick={close} />}
              tooltip="All tools"
            >
              <IconLayoutDashboard />
              <span>All tools</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={path === "/history"}
              render={<Link to="/history" onClick={close} />}
              tooltip="History"
            >
              <IconHistory />
              <span>History</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {GROUPS.map((g) => (
          <SidebarGroup key={g.name}>
            <SidebarGroupLabel className="font-mono tracking-wider uppercase">
              {g.name}
            </SidebarGroupLabel>
            <SidebarMenu>
              {toolsIn(g.name).map((t) => (
                <SidebarMenuItem key={t.slug}>
                  <SidebarMenuButton
                    isActive={path === `/${t.slug}`}
                    render={<Link to="/$tool" params={{ tool: t.slug }} onClick={close} />}
                    tooltip={t.name}
                  >
                    <t.icon className={g.tint} />
                    <span>{t.name}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
