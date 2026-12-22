"use client";

import Image from "next/image";
import { Copy, Share2, Trash2, UserRound, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EditorDialog } from "@/components/editor/editor-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Collaborator, CollaboratorList } from "@/lib/collaborators";
import { cn } from "@/lib/utils";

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

// Copies text through a temporary selection, for browsers where
// `navigator.clipboard` is unavailable or refused. Throws if the copy fails.
function copyWithSelection(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  try {
    textarea.select();
    if (!document.execCommand("copy")) {
      throw new Error("Copy command was rejected");
    }
  } finally {
    textarea.remove();
  }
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
  const [completedSearchQuery, setCompletedSearchQuery] = useState<string | null>(null);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchResultsMaxHeight, setSearchResultsMaxHeight] = useState(240);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // ... inside ShareDialog function

  const handleSelect = (user: SearchUser) => {
    setSearchQuery(user.email);
    setShowSearchResults(false);
    setEmail(user.email);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSearchResults) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (searchQuery.trim().length >= 2) setShowSearchResults(true);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) => Math.min(prev + 1, searchResults.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
        break;
      case "Enter":
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < searchResults.length) {
          handleSelect(searchResults[highlightedIndex]);
        }
        break;
      case "Escape":
        e.preventDefault();
        setShowSearchResults(false);
        setHighlightedIndex(-1);
        break;
      case "Tab":
        // Let focus move naturally between the input and results.
        // The container's onBlur handler closes the popup only when focus leaves
        // the entire container, so we don't close here.
        break;
    }
  };

  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRequestIdRef = useRef(0);
  const url = `/api/projects/${encodeURIComponent(projectId)}/collaborators`;

  useEffect(() => {
    if (!showSearchResults) return;

    const updateSearchResultsMaxHeight = () => {
      const inputTop = searchContainerRef.current?.getBoundingClientRect().top ?? 0;
      setSearchResultsMaxHeight(Math.max(0, Math.min(240, inputTop - 8)));
    };

    updateSearchResultsMaxHeight();
    window.addEventListener("resize", updateSearchResultsMaxHeight);
    window.addEventListener("scroll", updateSearchResultsMaxHeight, true);

    return () => {
      window.removeEventListener("resize", updateSearchResultsMaxHeight);
      window.removeEventListener("scroll", updateSearchResultsMaxHeight, true);
    };
  }, [showSearchResults]);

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
      if (searchTimer.current) {
        clearTimeout(searchTimer.current);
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
      // Clear the search too, so the invited address does not stay in the
      // box looking as if it still has to be sent.
      setSearchQuery("");
      setSearchResults([]);
      setCompletedSearchQuery(null);
      setShowSearchResults(false);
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
    const link = `${window.location.origin}/editor/${encodeURIComponent(projectId)}`;
    try {
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        // The Clipboard API is missing outside secure contexts and can be
        // refused by the browser; fall back to the older copy command.
        copyWithSelection(link);
      }
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the project link. Please try again.");
    }
  }

  const isOwner = data?.role === "owner";
  const searchResultsVisible =
    showSearchResults &&
    searchQuery.trim().length >= 2 &&
    completedSearchQuery === searchQuery;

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
        <div className="flex flex-col gap-3">
          <label htmlFor="collaborator-search" className="text-sm font-medium text-copy-secondary">
            Invite collaborator
          </label>
          <div
            ref={searchContainerRef}
            className="relative"
            onBlur={(e) => {
              // Only close if focus moves outside the container
              if (!searchContainerRef.current?.contains(e.relatedTarget as Node)) {
                setShowSearchResults(false);
                setHighlightedIndex(-1);
              }
            }}
          >
            <div className="relative">
              <Input
                id="collaborator-search"
                type="search"
                autoComplete="off"
                maxLength={254}
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(event) => {
                  const value = event.target.value;
                  const requestId = ++searchRequestIdRef.current;
                  setSearchQuery(value);
                  setSearchResults([]);
                  setCompletedSearchQuery(null);
                  setHighlightedIndex(-1);
                  setEmail(""); // Clear explicit email when searching
                  if (searchTimer.current) clearTimeout(searchTimer.current);
                  searchTimer.current = null;

                  if (value.trim().length < 2) {
                    setShowSearchResults(false);
                    setSearching(false);
                    return;
                  }

                  setShowSearchResults(true);
                  setSearching(true);
                  searchTimer.current = setTimeout(() => {
                    searchUsers(projectId, value)
                      .then((results) => {
                        if (requestId !== searchRequestIdRef.current) return;
                        setSearchResults(results);
                        setCompletedSearchQuery(value);
                        setSearching(false);
                      })
                      .catch((err) => {
                        if (requestId !== searchRequestIdRef.current) return;
                        setError(err instanceof Error ? err.message : GENERIC_ERROR);
                        setSearching(false);
                      });
                  }, 150);
                }}
                onFocus={() => searchQuery.trim().length >= 2 && setShowSearchResults(true)}
                onKeyDown={handleKeyDown}
                disabled={saving}
                className="text-copy-primary placeholder:text-copy-muted pr-10"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchResultsVisible}
                aria-haspopup="listbox"
                aria-controls="search-results-list"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-copy-muted pointer-events-none">
                {searching ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
              </div>
            </div>

            {searchResultsVisible && (
              <ul
                id="search-results-list"
                className="absolute bottom-[calc(100%+4px)] left-0 right-0 z-50 overflow-y-auto rounded-xl border border-surface-border bg-elevated py-1 shadow-xl animate-in fade-in zoom-in-95 duration-100"
                style={{ maxHeight: searchResultsMaxHeight }}
                role="listbox"
                aria-label="User search results"
              >
                {!searching && searchResults.length === 0 ? (
                  <li className="px-4 py-3 text-center text-sm text-copy-muted">
                    No users found matching &ldquo;{searchQuery}&rdquo;
                  </li>
                ) : (
                  searchResults.map((user, index) => (
                    <li
                      key={user.id}
                      role="option"
                      tabIndex={0}
                      aria-selected={highlightedIndex === index}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors outline-none",
                        highlightedIndex === index ? "bg-subtle" : "hover:bg-subtle"
                      )}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onFocus={() => setHighlightedIndex(index)}
                      onClick={() => handleSelect(user)}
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
                        {user.name && (
                          <p className="truncate text-sm font-medium text-copy-primary">{user.name}</p>
                        )}
                        <p className="truncate text-xs text-copy-muted">{user.email}</p>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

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
