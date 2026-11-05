"use client";

import { UserButton } from "@clerk/nextjs";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { Button } from "@/components/ui/button";

export const EDITOR_NAVBAR_HEIGHT_CLASS = "h-14";

interface EditorNavbarProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
}

export function EditorNavbar({
  isSidebarOpen,
  onToggleSidebar,
}: EditorNavbarProps) {
  const ToggleIcon = isSidebarOpen ? PanelLeftClose : PanelLeftOpen;

  return (
    <header
      className={`flex ${EDITOR_NAVBAR_HEIGHT_CLASS} shrink-0 items-center border-b border-surface-border-subtle bg-surface px-3`}
    >
      <div className="flex w-10 items-center justify-start">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={isSidebarOpen ? "Close projects sidebar" : "Open projects sidebar"}
          aria-expanded={isSidebarOpen}
          aria-controls="project-sidebar"
          onClick={onToggleSidebar}
        >
          <ToggleIcon className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center" />
      <div className="flex w-10 items-center justify-end">
        <UserButton />
      </div>
    </header>
  );
}
