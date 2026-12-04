
"use client";

import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";

import { AiSidebar } from "@/components/editor/ai-sidebar";
import { EditorNavbar } from "@/components/editor/editor-navbar";
import { ProjectDialogs } from "@/components/editor/project-dialogs";
import { ProjectSidebar } from "@/components/editor/project-sidebar";
import { ProjectDialogsProvider } from "@/components/editor/use-project-dialogs";
import { StarterTemplatesProvider } from "@/components/editor/starter-templates-modal";
import type { Project } from "@/lib/projects";
import { decodeRoomId } from "@/lib/room-id";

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
  const params = useParams<{ roomId?: string }>();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAiSidebarOpen, setIsAiSidebarOpen] = useState(false);

  function toggleProjectSidebar() {
    setIsSidebarOpen((open) => !open);
  }

  function toggleAiSidebar() {
    setIsAiSidebarOpen((open) => !open);
  }

  function closeProjectSidebar() {
    setIsSidebarOpen(false);
  }

  function closeAiSidebar() {
    setIsAiSidebarOpen(false);
  }

  const activeRoomId = params.roomId
    ? decodeRoomId(params.roomId)
    : undefined;

  const activeProject = activeRoomId
    ? [...ownedProjects, ...sharedProjects].find(
        (project) => project.id === activeRoomId,
      )
    : undefined;

  // Reset AI sidebar state when not on a project page
  if (!activeProject && isAiSidebarOpen) {
    setIsAiSidebarOpen(false);
  }

  return (
    <StarterTemplatesProvider roomId={activeRoomId}>
      <ProjectDialogsProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-base">
        <EditorNavbar
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={toggleProjectSidebar}
          projectName={activeProject?.name}
          projectId={activeProject?.id}
          isAiSidebarOpen={activeProject ? isAiSidebarOpen : undefined}
          onToggleAiSidebar={activeProject ? toggleAiSidebar : undefined}
        />

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {isSidebarOpen && (
            <button
              type="button"
              aria-label="Close projects sidebar"
              className="absolute inset-0 z-20 bg-base/70 backdrop-blur-sm md:hidden"
              onClick={closeProjectSidebar}
            />
          )}

          {isAiSidebarOpen && (
            <button
              type="button"
              aria-label="Close AI sidebar"
              className="absolute inset-0 z-20 bg-base/70 backdrop-blur-sm md:hidden"
              onClick={closeAiSidebar}
            />
          )}

          <ProjectSidebar
            isOpen={isSidebarOpen}
            ownedProjects={ownedProjects}
            sharedProjects={sharedProjects}
            activeRoomId={activeRoomId}
            onClose={closeProjectSidebar}
          />

          <main className="relative h-full w-full min-w-0 flex-1 overflow-hidden">
            {children}
          </main>

          <AiSidebar
            isOpen={isAiSidebarOpen}
            onClose={closeAiSidebar}
          />
        </div>

        <ProjectDialogs />
      </div>
      </ProjectDialogsProvider>
    </StarterTemplatesProvider>
  );
}