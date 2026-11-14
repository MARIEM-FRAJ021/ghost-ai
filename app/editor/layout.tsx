import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import { EditorShell } from "@/components/editor/editor-shell";
import { getOwnedProjects, getSharedProjects } from "@/lib/projects";

export default async function EditorLayout({
  children,
}: LayoutProps<"/editor">) {
  const user = await currentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const emails = user.emailAddresses
    .filter((email) => email.verification?.status === "verified")
    .map((email) => email.emailAddress);

  const [ownedProjects, sharedProjects] = await Promise.all([
    getOwnedProjects(user.id),
    getSharedProjects(user.id, emails),
  ]);

  return (
    <EditorShell
      ownedProjects={ownedProjects}
      sharedProjects={sharedProjects}
    >
      {children}
    </EditorShell>
  );
}
