"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bot, Download, FileText, Send, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface AiSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
}

const starterPrompts = [
  "Design an e-commerce backend",
  "Create a chat app architecture",
  "Build a CI/CD pipeline",
] as const;

export function AiSidebar({ isOpen, onClose }: AiSidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "72px";
    textarea.style.height = `${Math.min(
      Math.max(textarea.scrollHeight, 72),
      160,
    )}px`;
  }, [draft]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function submitMessage() {
    const content = draft.trim();
    if (!content) return;

    setMessages((current) => [
      ...current,
      {
        id: Date.now(),
        role: "user",
        content,
      },
    ]);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitMessage();
    }
  }

  function applyStarterPrompt(prompt: string) {
    setDraft(prompt);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  return (
    <aside
      id="ai-sidebar"
      aria-label="AI assistant"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={cn(
        "absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-surface-border-subtle bg-surface/95 shadow-2xl backdrop-blur-md transition-transform duration-200 ease-out md:w-80 md:max-w-none lg:w-96",
        isOpen ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-surface-border-subtle px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent-ai/30 bg-accent-ai/15 text-accent-ai-text">
            <Bot className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <h2 className="truncate text-sm font-semibold text-copy-primary">
              AI Workspace
            </h2>
            <p className="text-xs text-copy-muted">
              Collaborate with ghost AI
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close AI sidebar"
          onClick={onClose}
          className="h-8 w-8 shrink-0 text-copy-muted hover:text-copy-primary"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <Tabs defaultValue="architect" className="min-h-0 flex-1 gap-0">
        <div className="shrink-0 px-4 pt-3">
          <TabsList
            className="h-8 w-fit gap-0.5 rounded-full bg-subtle p-1"
          >
            <TabsTrigger
              value="architect"
              className="h-6 rounded-full px-3 text-xs text-copy-muted data-[state=active]:bg-accent-ai data-[state=active]:text-copy-primary dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent-ai dark:data-[state=active]:text-copy-primary"
            >
              AI Architect
            </TabsTrigger>
            <TabsTrigger
              value="specs"
              className="h-6 rounded-full px-3 text-xs text-copy-muted data-[state=active]:bg-accent-ai data-[state=active]:text-copy-primary dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent-ai dark:data-[state=active]:text-copy-primary"
            >
              Specs
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="architect"
          className="min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col"
        >
          <ScrollArea className="min-h-0 flex-1 px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex min-h-full flex-col items-center justify-center px-2 pb-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent-ai/30 bg-accent-ai/15 text-accent-ai-text">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-copy-primary">
                  Architect your next system
                </h3>
                <p className="mt-1 max-w-64 text-xs leading-relaxed text-copy-muted">
                  Describe what you want to build and shape the architecture with ghost AI.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => applyStarterPrompt(prompt)}
                      className="rounded-full bg-subtle px-3 py-1.5 text-xs text-accent-ai-text transition-colors hover:bg-elevated"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-full flex-col gap-3">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "flex w-full",
                      message.role === "user"
                        ? "justify-end"
                        : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                        message.role === "user"
                          ? "border-2 border-brand/50 bg-accent-dim text-copy-primary"
                          : "border border-surface-border bg-elevated text-accent-ai-text",
                      )}
                    >
                      {message.content}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </ScrollArea>

          <div className="shrink-0 border-t border-surface-border-subtle p-4">
            <div className="flex items-end gap-2 rounded-2xl border border-surface-border bg-elevated p-2">
              <Textarea
                ref={textareaRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask ghost AI..."
                rows={1}
                className="min-h-[72px] max-h-[160px] resize-none border-0 bg-transparent px-2 py-2 text-sm leading-5 text-copy-primary placeholder:text-copy-muted focus-visible:ring-0"
              />
              <Button
                type="button"
                size="icon"
                aria-label="Send message"
                disabled={!draft.trim()}
                onClick={submitMessage}
                className="mb-1 h-9 w-9 shrink-0 rounded-xl bg-accent-ai text-copy-primary hover:bg-accent-ai/90"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent
          value="specs"
          className="min-h-0 flex-1 data-[state=active]:block"
        >
          <div className="flex h-full flex-col gap-4 p-4">
            <Button
              type="button"
              className="h-9 w-full rounded-xl bg-accent-ai text-copy-primary hover:bg-accent-ai/90"
            >
              <Sparkles className="h-4 w-4" />
              Generate Spec
            </Button>

            <div className="rounded-2xl border border-surface-border bg-elevated p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-subtle text-accent-ai-text">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-copy-primary">
                    System Architecture Spec
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-copy-muted">
                    A technical overview of services, data flows, infrastructure, and implementation requirements.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled
                  aria-label="Download spec"
                  className="h-8 w-8 shrink-0 text-copy-muted"
                >
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
