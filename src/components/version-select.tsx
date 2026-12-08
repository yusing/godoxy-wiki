"use client";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "fumadocs-ui/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { latestVersion, versionCookie } from "@/lib/versions";

export type VersionOption = {
  id: string;
  /** Shown in the list, e.g. "v0.34" or "Latest". */
  label: string;
  /** Secondary detail, e.g. the newest release of the line. */
  detail?: string;
};

// A year, so a reader's choice survives between visits.
const cookieMaxAge = 60 * 60 * 24 * 365;

function selectVersion(id: string) {
  // biome-ignore lint/suspicious/noDocumentCookie: the proxy reads this cookie on the next request
  document.cookie =
    id === latestVersion
      ? `${versionCookie}=; path=/; max-age=0; samesite=lax`
      : `${versionCookie}=${encodeURIComponent(id)}; path=/; max-age=${cookieMaxAge}; samesite=lax`;
  // The same URL now serves the selected version's page.
  window.location.reload();
}

export function VersionSelect({
  current,
  options,
}: {
  current: string;
  options: VersionOption[];
}) {
  const selected = options.find(({ id }) => id === current) ?? options[0];

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Docs version"
        className="flex w-full items-center gap-2 rounded-lg bg-fd-secondary/50 px-2 py-1.5 text-start text-sm text-fd-secondary-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
      >
        <span className="font-medium">{selected?.label}</span>
        {selected?.detail && (
          <span className="text-fd-muted-foreground">{selected.detail}</span>
        )}
        <ChevronsUpDown className="ms-auto size-4 text-fd-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="flex w-(--anchor-width) flex-col p-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => option.id !== current && selectVersion(option.id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-md p-2 text-start text-sm hover:bg-fd-accent hover:text-fd-accent-foreground",
              option.id === current && "text-fd-primary",
            )}
          >
            <span className="font-medium">{option.label}</span>
            {option.detail && (
              <span className="text-fd-muted-foreground">{option.detail}</span>
            )}
            {option.id === current && <Check className="ms-auto size-4" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
