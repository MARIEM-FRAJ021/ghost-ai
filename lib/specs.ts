/** Download file name for a project spec, e.g. `my-app-spec-2026-12-19.md`. */
export function specFileName(projectName: string, createdAt: Date) {
  const slug =
    projectName
      .trim()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "project";
  return `${slug}-spec-${createdAt.toISOString().slice(0, 10)}.md`;
}

/** Spec metadata returned by `GET /api/projects/[projectId]/specs`. */
export interface ProjectSpecSummary {
  id: string;
  filename: string;
  createdAt: string;
}
