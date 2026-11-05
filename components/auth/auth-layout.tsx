import type { ReactNode } from "react";
import { Ghost } from "lucide-react";

interface AuthLayoutProps {
  children: ReactNode;
}

const FEATURES = [
  "Real-time collaborative canvas with Liveblocks",
  "AI architecture generation from natural language",
  "Prebuilt starter system design templates",
  "Export to structured Markdown specifications",
];

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen bg-base">
      {/* Left panel: visible only on large screens */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between border-r border-surface-border bg-surface p-12">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-dim text-brand">
            <Ghost className="h-5 w-5" />
          </div>
          <span className="font-sans text-lg font-semibold tracking-tight text-copy-primary">
            Ghost AI
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <div className="space-y-2">
            <h1 className="font-sans text-2xl font-semibold tracking-tight text-copy-primary">
              Real-time collaborative system design
            </h1>
            <p className="text-sm text-copy-muted">
              Map architectures from plain English, refine diagrams together in real time, and generate technical specifications.
            </p>
          </div>

          <ul className="space-y-2.5 pt-2 text-sm text-copy-secondary">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-copy-faint">
          Ghost AI System Design Workspace
        </p>
      </div>

      {/* Right panel: centered Clerk form (form only on small screens) */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-6 lg:p-12">
        {children}
      </div>
    </div>
  );
}
