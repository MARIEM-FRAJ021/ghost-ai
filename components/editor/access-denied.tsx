import Link from "next/link";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";

export function AccessDenied() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-3xl border border-surface-border bg-surface text-copy-muted shadow-sm">
        <Lock className="h-7 w-7 text-copy-muted" />
      </div>
      <h1 className="text-base font-semibold text-copy-primary">
        Access Denied
      </h1>
      <p className="mt-1.5 max-w-sm text-sm text-copy-muted">
        You do not have access to this project, or it does not exist.
      </p>
      <div className="mt-6">
        <Button asChild variant="outline" size="sm">
          <Link href="/editor">Back to Projects</Link>
        </Button>
      </div>
    </div>
  );
}
