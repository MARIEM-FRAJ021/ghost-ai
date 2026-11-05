"use client";

import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useProjectDialogs } from "@/components/editor/use-project-dialogs";

export function EditorHome() {
  const { openCreateDialog } = useProjectDialogs();

  return (
    <section className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-copy-primary sm:text-3xl">
        Create a project or open an existing one
      </h1>
      <p className="mt-3 max-w-xl text-sm text-text-muted">
        Start a new architecture workspace, or choose a project from the sidebar.
      </p>
      <Button className="mt-6" onClick={openCreateDialog}>
        <Plus className="h-5 w-5" />
        New Project
      </Button>
    </section>
  );
}
