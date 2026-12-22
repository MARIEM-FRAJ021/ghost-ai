"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EditorDialog } from "@/components/editor/editor-dialog";
import { useProjectDialogs } from "@/components/editor/use-project-dialogs";

export function ProjectDialogs() {
  const {
    activeDialog,
    closeDialog,
    confirmDelete,
    error,
    isLoading,
    projectName,
    roomId,
    selectedProject,
    setProjectName,
    submitProjectForm,
  } = useProjectDialogs();

  if (!activeDialog) {
    return null;
  }

  const isFormDialog = activeDialog === "create" || activeDialog === "rename";
  const title =
    activeDialog === "create"
      ? "Create Project"
      : activeDialog === "rename"
        ? "Rename Project"
        : "Delete Project";
  const description =
    activeDialog === "create"
      ? "Give your new project a name."
      : activeDialog === "rename"
        ? `Rename “${selectedProject?.name ?? ""}” to a new name.`
        : `Are you sure you want to delete “${selectedProject?.name ?? ""}”? This action cannot be undone.`;
  const canSubmit =
    projectName.trim().length > 0 &&
    (activeDialog === "rename" || roomId.length > 0);

  return (
    <EditorDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          closeDialog();
        }
      }}
      title={title}
      description={description}
      footerActions={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={isLoading}
            onClick={closeDialog}
          >
            Cancel
          </Button>
          {activeDialog === "delete" ? (
            <Button
              type="button"
              variant="destructive"
              disabled={isLoading}
              onClick={confirmDelete}
            >
              Delete Project
            </Button>
          ) : (
            <Button
              type="submit"
              form="project-dialog-form"
              disabled={!canSubmit || isLoading}
            >
              {activeDialog === "create"
                ? isLoading ? "Creating..." : "Create Project"
                : isLoading ? "Saving..." : "Save Changes"}
            </Button>
          )}
        </>
      }
    >
      {isFormDialog ? (
        <form
          id="project-dialog-form"
          className="flex flex-col gap-3"
          onSubmit={submitProjectForm}
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor="project-name"
              className="text-sm font-medium text-copy-secondary"
            >
              Project name
            </label>
            <Input
              id="project-name"
              name="projectName"
              autoFocus={activeDialog === "rename"}
              autoComplete="off"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="My architecture project"
              required
              disabled={isLoading}
              className="text-copy-primary placeholder:text-copy-muted"
            />
          </div>
          {activeDialog === "create" ? (
            <p
              className="text-sm text-copy-muted"
              aria-live="polite"
              aria-label="Room ID preview"
            >
              Room ID:{" "}
              <span className="font-mono text-copy-secondary">
                {roomId || "Your room ID will appear here"}
              </span>
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-state-error">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
      {activeDialog === "delete" && error ? (
        <p role="alert" className="text-sm text-state-error">
          {error}
        </p>
      ) : null}
    </EditorDialog>
  );
}
