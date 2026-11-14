"use client";

import { createContext, useContext, type ReactNode } from "react";

import {
  useProjectActions,
  type ProjectActions,
} from "@/hooks/use-project-actions";

const ProjectDialogsContext = createContext<ProjectActions | null>(null);

export function ProjectDialogsProvider({ children }: { children: ReactNode }) {
  const projectActions = useProjectActions();

  return (
    <ProjectDialogsContext.Provider value={projectActions}>
      {children}
    </ProjectDialogsContext.Provider>
  );
}

export function useProjectDialogs() {
  const context = useContext(ProjectDialogsContext);

  if (!context) {
    throw new Error(
      "useProjectDialogs must be used within a ProjectDialogsProvider",
    );
  }

  return context;
}
