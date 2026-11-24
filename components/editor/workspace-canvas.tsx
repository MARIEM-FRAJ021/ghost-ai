import { Compass } from "lucide-react";

interface WorkspaceCanvasProps {
  projectName?: string;
}

export function WorkspaceCanvas({ projectName }: WorkspaceCanvasProps) {
  return (
    <section
      aria-label={projectName ? `Canvas for ${projectName}` : "Canvas"}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-base px-6 text-center"
    >
      {/* Background grid matching visual reference */}
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(42,42,48,0.25)_1px,transparent_1px),linear-gradient(to_bottom,rgba(42,42,48,0.25)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col items-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brand/30 bg-accent-dim text-brand shadow-[0_0_24px_rgba(0,200,212,0.15)]">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-copy-faint">
          Workspace Shell
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-copy-primary">
          Canvas and collaboration tooling land here next.
        </h2>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-copy-muted">
          This room is ready for the shared architectures canvas.
        </p>
      </div>
    </section>
  );
}
