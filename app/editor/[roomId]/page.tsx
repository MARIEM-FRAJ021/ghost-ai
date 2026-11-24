import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/editor/access-denied";
import { WorkspaceCanvas } from "@/components/editor/workspace-canvas";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { decodeRoomId } from "@/lib/room-id";

import RoomLoading from "./loading";

export default function RoomPage({ params }: PageProps<"/editor/[roomId]">) {
  return (
    <Suspense fallback={<RoomLoading />}>
      <RoomAccess params={params} />
    </Suspense>
  );
}

async function RoomAccess({
  params,
}: {
  params: PageProps<"/editor/[roomId]">["params"];
}) {
  const { roomId } = await params;

  const identity = await getCurrentIdentity();
  if (!identity) {
    redirect("/sign-in");
  }

  const access = await getProjectAccess(decodeRoomId(roomId), identity);
  if (!access) {
    return <AccessDenied />;
  }

  return <WorkspaceCanvas projectName={access.name} />;
}
