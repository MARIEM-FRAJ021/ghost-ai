"use client";

import { useRouter, usePathname } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

import type { Project } from "@/lib/projects";

export type ProjectDialogType = "create" | "rename" | "delete" | null;

const MAX_SLUG_LENGTH = 60;
const GENERIC_ERROR = "Something went wrong. Please try again.";

export function createSlug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-$/, "");
}

function createSuffix() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 6);
}

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function requestProjects(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
  const data: { error?: string; project?: { id: string } } | null =
    await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(data?.error ?? GENERIC_ERROR, response.status);
  }

  return data;
}

export function useProjectActions() {
  const router = useRouter();
  const pathname = usePathname();
  const [activeDialog, setActiveDialog] = useState<ProjectDialogType>(null);
  const [projectName, setProjectNameState] = useState("");
  const [suffix, setSuffix] = useState("");
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projectSlug = useMemo(() => createSlug(projectName), [projectName]);
  const roomId = projectSlug && suffix ? `${projectSlug}-${suffix}` : "";

  function reset() {
    setActiveDialog(null);
    setProjectNameState("");
    setSuffix("");
    setSelectedProject(null);
    setIsLoading(false);
    setError(null);
  }

  function closeDialog() {
    if (!isLoading) {
      reset();
    }
  }

  function setProjectName(name: string) {
    setProjectNameState(name);
    setError(null);
  }

  function openCreateDialog() {
    reset();
    setSuffix(createSuffix());
    setActiveDialog("create");
  }

  function openRenameDialog(project: Project) {
    reset();
    setProjectNameState(project.name);
    setSelectedProject(project);
    setActiveDialog("rename");
  }

  function openDeleteDialog(project: Project) {
    reset();
    setSelectedProject(project);
    setActiveDialog("delete");
  }

  function failWith(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 409) {
      setSuffix(createSuffix());
    }
    setError(cause instanceof ApiError ? cause.message : GENERIC_ERROR);
    setIsLoading(false);
  }

  async function submitProjectForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = projectName.trim();

    if (!name || isLoading) {
      return;
    }

    if (activeDialog === "create" && roomId) {
      setIsLoading(true);
      setError(null);

      try {
        const data = await requestProjects("/api/projects", {
          method: "POST",
          body: JSON.stringify({ id: roomId, name }),
        });
        const id = data?.project?.id ?? roomId;

        reset();
        router.push(`/editor/${encodeURIComponent(id)}`);
        router.refresh();
      } catch (cause) {
        failWith(cause);
      }
    } else if (activeDialog === "rename" && selectedProject) {
      setIsLoading(true);
      setError(null);

      try {
        await requestProjects(
          `/api/projects/${encodeURIComponent(selectedProject.id)}`,
          { method: "PATCH", body: JSON.stringify({ name }) },
        );

        reset();
        router.refresh();
      } catch (cause) {
        failWith(cause);
      }
    }
  }

  async function confirmDelete() {
    if (activeDialog !== "delete" || !selectedProject || isLoading) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await requestProjects(
        `/api/projects/${encodeURIComponent(selectedProject.id)}`,
        { method: "DELETE" },
      );

      const workspacePath = `/editor/${encodeURIComponent(selectedProject.id)}`;
      const isActiveWorkspace =
        pathname === workspacePath || pathname.startsWith(`${workspacePath}/`);

      reset();
      if (isActiveWorkspace) {
        router.replace("/editor");
      }
      router.refresh();
    } catch (cause) {
      failWith(cause);
    }
  }

  return {
    activeDialog,
    projectName,
    roomId,
    selectedProject,
    isLoading,
    error,
    openCreateDialog,
    openRenameDialog,
    openDeleteDialog,
    closeDialog,
    setProjectName,
    submitProjectForm,
    confirmDelete,
  };
}

export type ProjectActions = ReturnType<typeof useProjectActions>;
