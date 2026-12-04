"use client";

import { UserButton } from "@clerk/nextjs";
import { LayoutTemplate, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";

import { ShareProjectButton } from "@/components/editor/share-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useStarterTemplates } from "@/components/editor/starter-templates-modal";

export const EDITOR_NAVBAR_HEIGHT_CLASS = "h-14";

interface EditorNavbarProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  projectName?: string | null;
  projectId?: string;
  isAiSidebarOpen?: boolean;
  onToggleAiSidebar?: () => void;
}

export function EditorNavbar({
  isSidebarOpen,
  onToggleSidebar,
  projectName,
  projectId,
  isAiSidebarOpen,
  onToggleAiSidebar,
}: EditorNavbarProps) {
  const ToggleIcon = isSidebarOpen ? PanelLeftClose : PanelLeftOpen;
  const { openModal } = useStarterTemplates();

  return (
    <header
      className={`flex ${EDITOR_NAVBAR_HEIGHT_CLASS} shrink-0 items-center justify-between gap-3 border-b border-surface-border-subtle bg-surface px-3`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={isSidebarOpen ? "Close projects sidebar" : "Open projects sidebar"}
          aria-expanded={isSidebarOpen}
          aria-controls="project-sidebar"
          onClick={onToggleSidebar}
          className="h-9 w-9 rounded-xl border border-surface-border bg-elevated text-copy-secondary hover:bg-subtle hover:text-copy-primary"
        >
          <ToggleIcon className="h-5 w-5" />
        </Button>
        {projectName ? (
          <div className="flex min-w-0 flex-col leading-tight">
            <span
              title={projectName}
              className="truncate text-sm font-medium text-copy-primary"
            >
              {projectName}
            </span>
            <span className="text-xs text-copy-faint">Workspace</span>
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        {projectName ? (
          <>
            {projectId ? <ShareProjectButton key={projectId} projectId={projectId} /> : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Open starter templates"
              onClick={openModal}
              className="h-8 gap-1.5 rounded-xl border border-surface-border bg-elevated px-3 text-xs font-medium text-copy-secondary hover:bg-subtle hover:text-copy-primary"
            >
              <LayoutTemplate className="h-4 w-4" />
              <span className="hidden sm:inline">Templates</span>
            </Button>

            {onToggleAiSidebar && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={isAiSidebarOpen ? "Close AI sidebar" : "Open AI sidebar"}
                aria-expanded={isAiSidebarOpen}
                aria-controls="ai-sidebar"
                onClick={onToggleAiSidebar}
                className={cn(
                  "h-8 gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors",
                  isAiSidebarOpen
                    ? "bg-brand text-primary-foreground hover:bg-brand/90 hover:text-primary-foreground"
                    : "border border-surface-border bg-elevated text-copy-secondary hover:bg-subtle hover:text-copy-primary",
                )}
              >
                <Sparkles className="h-4 w-4" />
                <span>AI</span>
              </Button>
            )}
          </>
        ) : null}
        <UserButton />
      </div>
    </header>
  );
}
