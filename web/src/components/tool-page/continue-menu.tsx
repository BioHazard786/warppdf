import { IconArrowRight } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";

import { setHandoff, toolsFor } from "./files";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Slug } from "@/tools";

/** Opens `files` in another tool, without downloading and picking them again. */
export function ContinueMenu({
  files,
  exclude,
  label = "Continue in…",
  size,
}: {
  files: File[];
  exclude?: Slug;
  label?: string;
  size?: "sm";
}) {
  const navigate = useNavigate();
  const choices = toolsFor(files).filter((t) => t.slug !== exclude);
  if (!choices.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size={size} />}>
        {label}
        <IconArrowRight data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {choices.map((t) => (
          <DropdownMenuItem
            key={t.slug}
            onClick={() => {
              setHandoff(files);
              void navigate({ to: "/$tool", params: { tool: t.slug } });
            }}
          >
            <t.icon />
            {t.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
