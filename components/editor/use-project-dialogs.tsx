"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

export interface Project {
  id: string;
  name: string;
  ownership: "owned" | "shared";
}

export type ProjectDialogType = "create" | "rename" | "delete" | null;

interface ProjectDialogsContextValue {
  projects: Project[];
  activeDialog: ProjectDialogType;
  projectName: string;
  projectSlug: string;
  selectedProject: Project | null;
  isLoading: boolean;
  openCreateDialog: () => void;
  openRenameDialog: (project: Project) => void;
  openDeleteDialog: (project: Project) => void;
  closeDialog: () => void;
  setProjectName: (name: string) => void;
  submitProjectForm: (event: FormEvent<HTMLFormElement>) => void;
  confirmDelete: () => void;
}

const ProjectDialogsContext = createContext<ProjectDialogsContextValue | null>(
  null,
);

const MOCK_PROJECTS: Project[] = [
  { id: "my-project-1", name: "System Design Workspace", ownership: "owned" },
  { id: "my-project-2", name: "Payments Platform", ownership: "owned" },
  { id: "shared-project-1", name: "Realtime Collaboration", ownership: "shared" },
];

function createSlug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

function useProjectDialogsState(): ProjectDialogsContextValue {
  const [projects, setProjects] = useState(MOCK_PROJECTS);
  const [activeDialog, setActiveDialog] = useState<ProjectDialogType>(null);
  const [projectName, setProjectName] = useState("");
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const projectSlug = useMemo(() => createSlug(projectName), [projectName]);

  function closeDialog() {
    setActiveDialog(null);
    setProjectName("");
    setSelectedProject(null);
    setIsLoading(false);
  }

  function openCreateDialog() {
    setProjectName("");
    setSelectedProject(null);
    setActiveDialog("create");
  }

  function openRenameDialog(project: Project) {
    setProjectName(project.name);
    setSelectedProject(project);
    setActiveDialog("rename");
  }

  function openDeleteDialog(project: Project) {
    setSelectedProject(project);
    setActiveDialog("delete");
  }

  function submitProjectForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = projectName.trim();

    if (
      !name ||
      isLoading ||
      ((activeDialog === "create" || activeDialog === "rename") && !projectSlug)
    ) {
      return;
    }

    setIsLoading(true);

    if (activeDialog === "create") {
      setProjects((currentProjects) => [
        ...currentProjects,
        { id: crypto.randomUUID(), name, ownership: "owned" },
      ]);
    } else if (activeDialog === "rename" && selectedProject) {
      setProjects((currentProjects) =>
        currentProjects.map((project) =>
          project.id === selectedProject.id ? { ...project, name } : project,
        ),
      );
    }

    closeDialog();
  }

  function confirmDelete() {
    if (activeDialog !== "delete" || !selectedProject || isLoading) {
      return;
    }

    setIsLoading(true);
    setProjects((currentProjects) =>
      currentProjects.filter((project) => project.id !== selectedProject.id),
    );
    closeDialog();
  }

  return {
    projects,
    activeDialog,
    projectName,
    projectSlug,
    selectedProject,
    isLoading,
    openCreateDialog,
    openRenameDialog,
    openDeleteDialog,
    closeDialog,
    setProjectName,
    submitProjectForm,
    confirmDelete,
  };
}

export function ProjectDialogsProvider({ children }: { children: ReactNode }) {
  const projectDialogs = useProjectDialogsState();

  return (
    <ProjectDialogsContext.Provider value={projectDialogs}>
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
