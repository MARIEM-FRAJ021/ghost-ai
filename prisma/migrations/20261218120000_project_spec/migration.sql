-- Rename the spec metadata table to ProjectSpec; Markdown content stays in Vercel Blob.
ALTER TABLE "Spec" RENAME TO "ProjectSpec";
ALTER TABLE "ProjectSpec" RENAME CONSTRAINT "Spec_pkey" TO "ProjectSpec_pkey";
ALTER TABLE "ProjectSpec" RENAME CONSTRAINT "Spec_projectId_fkey" TO "ProjectSpec_projectId_fkey";
ALTER INDEX "Spec_projectId_createdAt_idx" RENAME TO "ProjectSpec_projectId_createdAt_idx";

-- ProjectSpec stores metadata only (id, projectId, filePath, createdAt).
ALTER TABLE "ProjectSpec" DROP COLUMN "title";
