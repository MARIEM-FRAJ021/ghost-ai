"use client";

import { useEffect, useState } from "react";
import { Download, FileText, LoaderCircle, RotateCw } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ProjectSpecSummary } from "@/lib/specs";

const GENERIC_ERROR = "Something went wrong. Please try again.";

type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

/** A finished load, tagged with the request it answered. */
type LoadResult<T> = Exclude<LoadState<T>, { status: "loading" }> & {
  requestKey: string;
};

/** Any result for an older request means the current one is still loading. */
function currentState<T>(
  result: LoadResult<T> | null,
  requestKey: string,
): LoadState<T> {
  return result && result.requestKey === requestKey
    ? result
    : { status: "loading" };
}

async function request(url: string, signal: AbortSignal) {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) {
    const body: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(body.error || GENERIC_ERROR);
  }
  return response;
}

function isSpecSummary(value: unknown): value is ProjectSpecSummary {
  if (typeof value !== "object" || value === null) return false;
  const spec = value as Record<string, unknown>;
  return (
    typeof spec.id === "string" &&
    typeof spec.filename === "string" &&
    typeof spec.createdAt === "string"
  );
}

function specsUrl(projectId: string) {
  return `/api/projects/${encodeURIComponent(projectId)}/specs`;
}

function downloadUrl(projectId: string, specId: string) {
  return `${specsUrl(projectId)}/${encodeURIComponent(specId)}/download`;
}

function formatCreatedAt(createdAt: string) {
  return new Date(createdAt).toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

interface SpecListProps {
  projectId: string;
  /** Changing this value reloads the list (e.g. after a new spec is generated). */
  refreshKey: number;
}

export function SpecList({ projectId, refreshKey }: SpecListProps) {
  const [result, setResult] = useState<LoadResult<
    ProjectSpecSummary[]
  > | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${projectId}:${refreshKey}:${reloadCount}`;
  const state = currentState(result, requestKey);
  const [selectedSpec, setSelectedSpec] = useState<ProjectSpecSummary | null>(
    null,
  );

  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      try {
        const response = await request(specsUrl(projectId), controller.signal);
        const body: unknown = await response.json();
        const specs =
          typeof body === "object" && body !== null && "specs" in body
            ? (body as { specs: unknown }).specs
            : undefined;
        if (!Array.isArray(specs) || !specs.every(isSpecSummary)) {
          throw new Error("Spec list response was invalid");
        }
        setResult({ requestKey, status: "ready", data: specs });
      } catch (error) {
        if (isAbortError(error)) return;
        console.error("Failed to load project specs", error);
        setResult({
          requestKey,
          status: "error",
          message: error instanceof Error ? error.message : GENERIC_ERROR,
        });
      }
    })();

    return () => controller.abort();
  }, [projectId, requestKey]);

  return (
    <>
      <ScrollArea className="min-h-0 flex-1">
        {state.status === "loading" ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 py-6 text-xs text-copy-muted"
          >
            <LoaderCircle className="h-4 w-4 animate-spin text-accent-ai-text" />
            Loading specs...
          </div>
        ) : state.status === "error" ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 py-6 text-center"
          >
            <p className="text-sm text-state-error">Unable to load specs.</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setReloadCount((count) => count + 1)}
              className="h-8 rounded-full bg-subtle px-3 text-xs text-accent-ai-text hover:bg-elevated"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : state.data.length === 0 ? (
          <p className="py-6 text-center text-xs text-copy-muted">
            No specs yet. Generate one from the current canvas.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Project specs">
            {state.data.map((spec) => (
              <li
                key={spec.id}
                className="flex items-center gap-2 rounded-xl border border-surface-border bg-elevated pr-1 transition-colors hover:bg-subtle"
              >
                <button
                  type="button"
                  onClick={() => setSelectedSpec(spec)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-ai"
                >
                  <FileText className="h-4 w-4 shrink-0 text-accent-ai-text" />
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-xs font-medium text-copy-primary">
                      {spec.filename}
                    </span>
                    <time
                      dateTime={spec.createdAt}
                      className="mt-0.5 text-[11px] text-copy-muted"
                    >
                      {formatCreatedAt(spec.createdAt)}
                    </time>
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Download ${spec.filename}`}
                  className="h-8 w-8 shrink-0 text-copy-muted hover:text-copy-primary"
                  asChild
                >
                  <a href={downloadUrl(projectId, spec.id)} download>
                    <Download className="h-4 w-4" />
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>

      <SpecPreviewDialog
        projectId={projectId}
        spec={selectedSpec}
        onClose={() => setSelectedSpec(null)}
      />
    </>
  );
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mt-6 mb-3 text-xl font-semibold text-copy-primary first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-8 mb-3 border-b border-surface-border pb-1 text-lg font-semibold text-copy-primary first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-6 mb-2 text-base font-semibold text-copy-primary">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-4 mb-1 text-sm font-semibold text-copy-primary">
      {children}
    </h4>
  ),
  p: ({ children }) => <p className="my-3 leading-7">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-3 list-disc space-y-1.5 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-5">{children}</ol>
  ),
  li: ({ children }) => <li className="pl-1 leading-7 marker:text-copy-muted">{children}</li>,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent-ai-text underline underline-offset-2"
    >
      {children}
    </a>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-copy-primary">{children}</strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-accent-ai pl-3 text-copy-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-4 border-surface-border" />,
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-xl border border-surface-border bg-base p-3 font-mono text-xs leading-relaxed text-copy-primary [overflow-wrap:normal] [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  code: ({ children }) => (
    <code className="rounded bg-subtle px-1 py-0.5 font-mono text-xs break-words text-copy-primary">
      {children}
    </code>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-xs [overflow-wrap:normal]">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-surface-border bg-subtle px-2 py-1 text-left font-semibold text-copy-primary">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-surface-border px-2 py-1 align-top">
      {children}
    </td>
  ),
};

interface SpecPreviewDialogProps {
  projectId: string;
  spec: ProjectSpecSummary | null;
  onClose: () => void;
}

function SpecPreviewDialog({ projectId, spec, onClose }: SpecPreviewDialogProps) {
  return (
    <Dialog open={spec !== null} onOpenChange={(open) => !open && onClose()}>
      {/* A definite height (not only max-height) lets the body's flex-1
          ScrollArea resolve its viewport height and scroll internally,
          so the header and footer actions always stay visible. */}
      <DialogContent className="flex h-[min(85vh,52rem)] flex-col gap-0 overflow-hidden rounded-3xl border border-surface-border bg-surface p-0 text-copy-secondary ring-0 sm:max-w-3xl">
        {spec ? (
          <>
            <div className="flex shrink-0 items-start gap-3 border-b border-surface-border px-5 py-4 pr-12">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-subtle text-accent-ai-text">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-sm font-semibold text-copy-primary">
                  {spec.filename}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-copy-muted">
                  Generated {formatCreatedAt(spec.createdAt)}
                </DialogDescription>
              </div>
            </div>
            {/* Keyed by spec so switching specs starts a fresh load. */}
            <SpecPreviewBody key={spec.id} projectId={projectId} specId={spec.id} />
            <div className="relative z-10 flex shrink-0 justify-end gap-2 rounded-b-3xl border-t border-surface-border bg-surface px-5 py-3">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                className="h-9 rounded-xl border border-surface-border bg-elevated px-4 text-copy-primary hover:bg-subtle hover:text-copy-primary"
              >
                Close
              </Button>
              <Button
                type="button"
                asChild
                className="h-9 rounded-xl bg-accent-ai px-4 text-copy-primary hover:bg-accent-ai/90"
              >
                <a href={downloadUrl(projectId, spec.id)} download>
                  <Download className="h-4 w-4" />
                  Download
                </a>
              </Button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface SpecPreviewBodyProps {
  projectId: string;
  specId: string;
}

function SpecPreviewBody({ projectId, specId }: SpecPreviewBodyProps) {
  const [result, setResult] = useState<LoadResult<string> | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${projectId}:${specId}:${reloadCount}`;
  const state = currentState(result, requestKey);

  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      try {
        const response = await request(
          downloadUrl(projectId, specId),
          controller.signal,
        );
        const markdown = await response.text();
        setResult({ requestKey, status: "ready", data: markdown });
      } catch (error) {
        if (isAbortError(error)) return;
        console.error("Failed to load spec content", error);
        setResult({
          requestKey,
          status: "error",
          message: error instanceof Error ? error.message : GENERIC_ERROR,
        });
      }
    })();

    return () => controller.abort();
  }, [projectId, specId, requestKey]);

  return (
    <ScrollArea className="min-h-0 flex-1 overflow-hidden [&_[data-slot=scroll-area-viewport]>div]:block!">
      <div className="mx-auto w-full max-w-[72ch] min-w-0 px-6 py-5 text-sm leading-relaxed break-words [overflow-wrap:anywhere]">
        {state.status === "loading" ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 py-12 text-xs text-copy-muted"
          >
            <LoaderCircle className="h-4 w-4 animate-spin text-accent-ai-text" />
            Loading spec...
          </div>
        ) : state.status === "error" ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 py-12 text-center"
          >
            <p className="text-sm text-state-error">{state.message}</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setReloadCount((count) => count + 1)}
              className="h-8 rounded-full bg-subtle px-3 text-xs text-accent-ai-text hover:bg-elevated"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {state.data}
          </ReactMarkdown>
        )}
      </div>
    </ScrollArea>
  );
}
