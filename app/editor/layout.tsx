import { redirect } from "next/navigation";
import { Suspense } from "react";

import { EditorShell } from "@/components/editor/editor-shell";
import { getCurrentIdentity } from "@/lib/project-access";
import { getOwnedProjects, getSharedProjects } from "@/lib/projects";
import RoomLoading from "./[roomId]/loading";

async function EditorContent({ children }: { children: React.ReactNode }) {
  const identity = await getCurrentIdentity();
  if (!identity) {
    redirect("/sign-in");
  }

  const [ownedProjects, sharedProjects] = await Promise.all([
    getOwnedProjects(identity.userId),
    getSharedProjects(identity.userId, identity.verifiedEmails),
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

export default function EditorLayout({
  children,
}: LayoutProps<"/editor">) {
  return (
    <Suspense fallback={<RoomLoading />}>
      <EditorContent>{children}</EditorContent>
    </Suspense>
  );
}
