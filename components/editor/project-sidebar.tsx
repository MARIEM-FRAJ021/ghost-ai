"use client";

import { Pencil, Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useProjectDialogs,
  type Project,
} from "@/components/editor/use-project-dialogs";
import { cn } from "@/lib/utils";

interface ProjectSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function ProjectList({
  projects,
  emptyMessage,
  onRename,
  onDelete,
}: {
  projects: Project[];
  emptyMessage: string;
  onRename: (project: Project) => void;
  onDelete: (project: Project) => void;
}) {
  if (projects.length === 0) {
    return <EmptyProjects message={emptyMessage} />;
  }

  return (
    <ul className="flex flex-col gap-1 overflow-y-auto p-2">
      {projects.map((project) => (
        <li
          key={project.id}
          className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-3 py-1.5 hover:bg-subtle"
        >
          <span className="min-w-0 flex-1 truncate text-sm text-copy-secondary">
            {project.name}
          </span>
          {project.ownership === "owned" ? (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Rename ${project.name}`}
                onClick={() => onRename(project)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${project.name}`}
                onClick={() => onDelete(project)}
              >
                <Trash2 className="h-4 w-4 text-state-error" />
              </Button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function EmptyProjects({ message }: { message: string }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 text-center">
      <p className="text-sm text-copy-muted">{message}</p>
    </div>
  );
}

export function ProjectSidebar({ isOpen, onClose }: ProjectSidebarProps) {
  const {
    openCreateDialog,
    openDeleteDialog,
    openRenameDialog,
    projects,
  } = useProjectDialogs();
  const ownedProjects = projects.filter(
    (project) => project.ownership === "owned",
  );
  const sharedProjects = projects.filter(
    (project) => project.ownership === "shared",
  );

  return (
    <aside
      id="project-sidebar"
      aria-label="Projects"
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={cn(
        "absolute inset-y-0 left-0 z-30 flex w-80 max-w-full flex-col border-r border-surface-border-subtle bg-surface/95 backdrop-blur-md transition-transform duration-200 ease-out",
        isOpen ? "translate-x-0" : "pointer-events-none -translate-x-full",
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-surface-border-subtle px-4">
        <h2 className="text-sm font-medium text-copy-primary">Projects</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close projects sidebar"
          onClick={onClose}
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      <Tabs defaultValue="mine" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList className="mx-4 mt-4 grid w-[calc(100%-2rem)] grid-cols-2">
          <TabsTrigger value="mine">My Projects</TabsTrigger>
          <TabsTrigger value="shared">Shared</TabsTrigger>
        </TabsList>
        <TabsContent value="mine" className="flex min-h-0 flex-1 flex-col">
          <ProjectList
            projects={ownedProjects}
            emptyMessage="No projects yet."
            onRename={openRenameDialog}
            onDelete={openDeleteDialog}
          />
        </TabsContent>
        <TabsContent value="shared" className="flex min-h-0 flex-1 flex-col">
          <ProjectList
            projects={sharedProjects}
            emptyMessage="No shared projects yet."
            onRename={openRenameDialog}
            onDelete={openDeleteDialog}
          />
        </TabsContent>
      </Tabs>

      <div className="shrink-0 border-t border-surface-border-subtle p-4">
        <Button type="button" className="w-full" onClick={openCreateDialog}>
          <Plus className="h-4 w-4" />
          New Project
        </Button>
      </div>
    </aside>
  );
}
