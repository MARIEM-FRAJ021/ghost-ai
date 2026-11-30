"use client";

import { MessageSquare, Send, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AiSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AiSidebar({ isOpen, onClose }: AiSidebarProps) {
  return (
    <aside
      id="ai-sidebar"
      aria-label="AI assistant"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={cn(
        "absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-surface-border-subtle bg-surface/95 backdrop-blur-md transition-transform duration-200 ease-out md:w-80 md:max-w-none lg:w-96",
        isOpen ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-surface-border-subtle px-4">
        <div className="flex flex-col leading-tight">
          <h2 className="text-sm font-semibold text-copy-primary">AI Chat</h2>
          <p className="text-xs text-copy-muted">Your AI assistant</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-accent-ai-text" />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close AI sidebar"
            onClick={onClose}
            className="h-8 w-8 text-copy-muted hover:text-copy-primary md:hidden"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-between p-4">
        {/* Chat surface pending card matching reference */}
        <div className="flex items-start gap-3 rounded-2xl border border-surface-border bg-elevated/80 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-ai/20 text-accent-ai-text">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-copy-primary">
              Chat surface pending
            </p>
            <p className="mt-1 text-xs leading-relaxed text-copy-muted">
              The toggle is wired. Messaging and generation are intentionally out
              of scope here.
            </p>
          </div>
        </div>

        {/* Input and suggestions area matching reference */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between rounded-xl border border-surface-border bg-elevated px-3.5 py-2.5 text-xs text-copy-muted">
            <span>Ask something...</span>
            <Send className="h-4 w-4 text-copy-faint" />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-xl border border-surface-border bg-elevated/40 px-2.5 py-1 text-xs text-copy-secondary">
              Generate spec
            </span>
            <span className="rounded-xl border border-surface-border bg-elevated/40 px-2.5 py-1 text-xs text-copy-secondary">
              Explain this
            </span>
            <span className="rounded-xl border border-surface-border bg-elevated/40 px-2.5 py-1 text-xs text-copy-secondary">
              Add diagram
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
