"use client";

import { useState, type ReactNode } from "react";

import { EditorNavbar } from "@/components/editor/editor-navbar";
import { ProjectDialogs } from "@/components/editor/project-dialogs";
import { ProjectSidebar } from "@/components/editor/project-sidebar";
import { ProjectDialogsProvider } from "@/components/editor/use-project-dialogs";
import type { Project } from "@/lib/projects";

interface EditorShellProps {
  children: ReactNode;
  ownedProjects: Project[];
  sharedProjects: Project[];
}

export function EditorShell({
  children,
  ownedProjects,
  sharedProjects,
}: EditorShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <ProjectDialogsProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-base">
        <EditorNavbar
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((open) => !open)}
        />
        <div className="relative min-h-0 flex-1">
          {isSidebarOpen ? (
            <button
              type="button"
              aria-label="Close projects sidebar"
              className="absolute inset-0 z-20 bg-base/70 backdrop-blur-sm md:hidden"
              onClick={() => setIsSidebarOpen(false)}
            />
          ) : null}
          <ProjectSidebar
            isOpen={isSidebarOpen}
            ownedProjects={ownedProjects}
            sharedProjects={sharedProjects}
            onClose={() => setIsSidebarOpen(false)}
          />
          <main className="h-full w-full">{children}</main>
        </div>
        <ProjectDialogs />
      </div>
    </ProjectDialogsProvider>
  );
}
