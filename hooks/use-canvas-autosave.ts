"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { serializeCanvasSnapshot } from "@/lib/canvas-snapshot";
import type { CanvasEdge, CanvasNode } from "@/types/canvas";

export type CanvasSaveStatus = "saving" | "saved" | "error";

interface UseCanvasAutosaveOptions {
  projectId: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  enabled: boolean;
  debounceMs?: number;
  onStatusChange?: (status: CanvasSaveStatus) => void;
}

export function useCanvasAutosave({
  projectId,
  nodes,
  edges,
  enabled,
  debounceMs = 800,
  onStatusChange,
}: UseCanvasAutosaveOptions) {
  const [status, setStatus] = useState<CanvasSaveStatus>("saved");
  const baselineRef = useRef<{ projectId: string; snapshot: string } | null>(null);
  const latestSnapshotRef = useRef("");
  const hasUnconfirmedWriteRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const saveSnapshotRef = useRef<(snapshot: string) => Promise<void>>(
    () => Promise.resolve(),
  );

  const saveLatestSnapshot = useCallback((targetProjectId: string) => {
    if (baselineRef.current?.projectId !== targetProjectId) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void saveSnapshotRef.current(latestSnapshotRef.current);
  }, []);

  const saveSnapshot = useCallback(async (snapshot: string) => {
    const sequence = ++requestSequenceRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    hasUnconfirmedWriteRef.current = true;

    setStatus("saving");
    onStatusChange?.("saving");

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/canvas`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: snapshot,
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        throw new Error(`Canvas save failed (${response.status})`);
      }
      if (
        sequence !== requestSequenceRef.current ||
        snapshot !== latestSnapshotRef.current
      ) {
        saveLatestSnapshot(projectId);
        return;
      }
      baselineRef.current = { projectId, snapshot };
      hasUnconfirmedWriteRef.current = false;
      setStatus("saved");
      onStatusChange?.("saved");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        if (
          (sequence !== requestSequenceRef.current ||
            snapshot !== latestSnapshotRef.current) &&
          timerRef.current === null
        ) {
          saveLatestSnapshot(projectId);
        }
        return;
      }
      if (
        sequence !== requestSequenceRef.current ||
        snapshot !== latestSnapshotRef.current
      ) {
        saveLatestSnapshot(projectId);
        return;
      }
      setStatus("error");
      onStatusChange?.("error");
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }, [projectId, onStatusChange, saveLatestSnapshot]);

  useEffect(() => {
    saveSnapshotRef.current = saveSnapshot;
  }, [saveSnapshot]);

  const saveNow = useCallback(() => {
    if (!enabled) return Promise.resolve();
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    return saveSnapshot(latestSnapshotRef.current);
  }, [enabled, saveSnapshot]);

  useEffect(() => {
    if (!enabled) return;

    const snapshot = serializeCanvasSnapshot(nodes, edges);
    latestSnapshotRef.current = snapshot;

    if (!baselineRef.current || baselineRef.current.projectId !== projectId) {
      baselineRef.current = { projectId, snapshot };
      hasUnconfirmedWriteRef.current = false;
      requestSequenceRef.current += 1;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      controllerRef.current?.abort();
      controllerRef.current = null;
      setStatus("saved");
      onStatusChange?.("saved");
      return;
    }

    if (
      snapshot === baselineRef.current.snapshot &&
      !hasUnconfirmedWriteRef.current
    ) {
      setStatus("saved");
      onStatusChange?.("saved");
      return;
    }

    setStatus("saving");
    onStatusChange?.("saving");

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    requestSequenceRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void saveSnapshot(snapshot);
    }, debounceMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [projectId, nodes, edges, enabled, debounceMs, onStatusChange, saveSnapshot]);

  return { status, saveNow };
}
