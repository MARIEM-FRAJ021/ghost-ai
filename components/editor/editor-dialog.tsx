"use client";

import type { ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface EditorDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description: string;
  footerActions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function EditorDialog({
  open,
  onOpenChange,
  title,
  description,
  footerActions,
  children,
  className,
}: EditorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-base/70 backdrop-blur-sm" />
        <DialogPrimitive.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-3xl border border-surface-border bg-elevated p-6 text-copy-primary outline-none sm:max-w-md",
            className,
          )}
        >
          <div className="flex flex-col gap-2 pr-8">
            <DialogTitle className="text-copy-primary">{title}</DialogTitle>
            <DialogDescription className="text-copy-muted">
              {description}
            </DialogDescription>
          </div>
          {children}
          {footerActions ? (
            <div className="flex flex-col-reverse gap-2 border-t border-surface-border pt-4 sm:flex-row sm:justify-end">
              {footerActions}
            </div>
          ) : null}
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-4 right-4"
              aria-label="Close"
            >
              <XIcon className="h-4 w-4" />
            </Button>
          </DialogClose>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
