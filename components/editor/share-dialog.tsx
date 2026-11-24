"use client";

import Image from "next/image";
import { Copy, Share2, Trash2, UserRound, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { EditorDialog } from "@/components/editor/editor-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Collaborator, CollaboratorList } from "@/lib/collaborators";

const GENERIC_ERROR = "Something went wrong. Please try again.";

interface SearchUser {
  id: string;
  name: string | null;
  email: string;
  imageUrl: string;
}

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store" });
  if (!response.ok) {
    const body: { error?: string } = await response.json().catch(() => ({}));
    throw new Error(body.error || GENERIC_ERROR);
  }
  return response;
}

async function searchUsers(projectId: string, query: string): Promise<SearchUser[]> {
  if (query.trim().length < 2) return [];
  const response = await request(`/api/projects/${encodeURIComponent(projectId)}/collaborators/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const result: { users: SearchUser[] } = await response.json();
  return result.users;
}

export function ShareProjectButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5 rounded-xl border border-surface-border bg-elevated px-3 text-xs text-copy-secondary hover:bg-subtle hover:text-copy-primary"
        aria-label="Share project"
        onClick={() => setOpen(true)}
      >
        <Share2 className="h-4 w-4" />
        <span className="hidden sm:inline">Share</span>
      </Button>
      {open ? (
        <ShareDialog projectId={projectId} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function ShareDialog({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<CollaboratorList | null>(null);
  const [email, setEmail] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = `/api/projects/${encodeURIComponent(projectId)}/collaborators`;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await request(url, { signal: controller.signal });
        const result: CollaboratorList = await response.json();
        setData(result);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : GENERIC_ERROR);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [url]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        clearTimeout(copyTimer.current);
      }
    };
  }, []);

  async function invite() {
    if (saving || !data) return;
    setSaving(true);
    setError(null);
    try {
      const response = await request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result: { collaborator: Pick<Collaborator, "id" | "email"> } =
        await response.json();
      setData((current) => current && {
        ...current,
        collaborators: [
          ...current.collaborators,
          { ...result.collaborator, name: null, imageUrl: null },
        ],
      });
      setEmail("");
      const listResponse = await request(url);
      const list: CollaboratorList = await listResponse.json();
      setData(list);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : GENERIC_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function remove(collaboratorId: string) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await request(`${url}/${encodeURIComponent(collaboratorId)}`, {
        method: "DELETE",
      });
      setData((current) => current && {
        ...current,
        collaborators: current.collaborators.filter(
          (collaborator) => collaborator.id !== collaboratorId,
        ),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : GENERIC_ERROR);
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    setError(null);
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/editor/${encodeURIComponent(projectId)}`,
      );
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the project link. Please try again.");
    }
  }

  const isOwner = data?.role === "owner";

  return (
    <EditorDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Share project"
      description={isOwner
        ? "Manage who can access this project."
        : "People with access to this project."}
    >
      {isOwner ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="collaborator-search" className="text-sm font-medium text-copy-secondary">
            Invite collaborator
          </label>
          <div className="relative">
            <Input
              id="collaborator-search"
              type="search"
              autoComplete="email"
              maxLength={254}
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(event) => {
                const value = event.target.value;
                setSearchQuery(value);
                setShowSearchResults(true);
                if (searchTimer.current) clearTimeout(searchTimer.current);
                searchTimer.current = setTimeout(() => {
                  void searchUsers(projectId, value).then(setSearchResults);
                }, 150);
              }}
              onFocus={() => searchQuery.trim().length >= 2 && setShowSearchResults(true)}
              onBlur={() => {
                if (searchTimer.current) clearTimeout(searchTimer.current);
                searchTimer.current = setTimeout(() => setShowSearchResults(false), 200);
              }}
              disabled={saving}
              className="text-copy-primary placeholder:text-copy-muted"
            />
            {searchQuery.trim().length >= 2 && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-copy-muted">
                {searchResults.length > 0 ? (
                  <Search className="h-4 w-4" />
                ) : (
                  <span className="text-xs">No users found</span>
                )}
              </div>
            )}
          </div>
          {showSearchResults && searchQuery.trim().length >= 2 && (
            <ul className="absolute z-10 w-full max-h-40 overflow-y-auto rounded-xl border border-surface-border bg-elevated shadow-lg">
              {searchResults.length === 0 ? (
                <li className="px-3 py-2 text-sm text-copy-muted">No matching users</li>
              ) : (
                searchResults.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-subtle cursor-pointer"
                    onClick={() => {
                      setSearchQuery(user.email);
                      setShowSearchResults(false);
                      setEmail(user.email);
                    }}
                  >
                    {user.imageUrl ? (
                      <Image
                        src={user.imageUrl}
                        alt=""
                        width={28}
                        height={28}
                        unoptimized
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle text-copy-muted">
                        <UserRound className="h-3.5 w-3.5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      {user.name ? (
                        <p className="truncate text-sm text-copy-primary">{user.name}</p>
                      ) : null}
                      <p className="truncate text-xs text-copy-muted">{user.email}</p>
                    </div>
                  </li>
                ))
              )}
            </ul>
          )}
          <div className="flex gap-2">
            <Input
              id="collaborator-email"
              type="hidden"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <Button type="button" disabled={saving || !email.trim()} onClick={invite}>
              Invite
            </Button>
          </div>
          <p className="text-xs text-copy-muted">
            Access is granted to this email. Share the project link separately.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="collaborators-heading" className="min-w-0">
        <h3 id="collaborators-heading" className="mb-2 text-sm font-medium text-copy-secondary">
          Collaborators
        </h3>
        {loading ? (
          <p className="text-sm text-copy-muted">Loading collaborators...</p>
        ) : data?.collaborators.length === 0 ? (
          <p className="text-sm text-copy-muted">No collaborators yet.</p>
        ) : (
          <ul className="max-h-60 space-y-2 overflow-y-auto">
            {data?.collaborators.map((collaborator) => (
              <li key={collaborator.id} className="flex items-center gap-3">
                {collaborator.imageUrl ? (
                  <Image
                    src={collaborator.imageUrl}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-subtle text-copy-muted">
                    <UserRound className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {collaborator.name ? (
                    <p className="truncate text-sm text-copy-primary">{collaborator.name}</p>
                  ) : null}
                  <p className="truncate text-xs text-copy-muted">{collaborator.email}</p>
                </div>
                {isOwner ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${collaborator.email}`}
                    disabled={saving}
                    onClick={() => void remove(collaborator.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {error ? <p role="alert" className="text-sm text-state-error">{error}</p> : null}
      {isOwner ? (
        <div className="border-t border-surface-border pt-4">
          <Button type="button" variant="outline" onClick={() => void copyLink()}>
            <Copy className="h-4 w-4" />
            <span aria-live="polite">{copied ? "Copied!" : "Copy project link"}</span>
          </Button>
        </div>
      ) : null}
    </EditorDialog>
  );
}
