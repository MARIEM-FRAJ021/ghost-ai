import { prisma } from "@/lib/prisma";

export interface Project {
  id: string;
  name: string;
  ownership: "owned" | "shared";
}

export async function getOwnedProjects(userId: string): Promise<Project[]> {
  const projects = await prisma.project.findMany({
    where: { ownerId: userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true },
  });

  return projects.map((project) => ({ ...project, ownership: "owned" }));
}

export async function getSharedProjects(
  userId: string,
  emails: string[],
): Promise<Project[]> {
  if (emails.length === 0) {
    return [];
  }

  const projects = await prisma.project.findMany({
    where: {
      ownerId: { not: userId },
      collaborators: {
        some: { email: { in: emails, mode: "insensitive" } },
      },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true },
  });

  return projects.map((project) => ({ ...project, ownership: "shared" }));
}
