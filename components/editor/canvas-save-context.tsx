"use client";

import {
  createContext,
  useContext,
  useCallback,
  useState,
  type ReactNode,
} from "react";

import type { CanvasSaveStatus } from "@/hooks/use-canvas-autosave";

interface CanvasSaveContextValue {
  status: CanvasSaveStatus;
  setStatus: (status: CanvasSaveStatus) => void;
  saveNow: (() => Promise<void>) | null;
  setSaveNow: (saveNow: (() => Promise<void>) | null) => void;
}

const CanvasSaveContext = createContext<CanvasSaveContextValue>({
  status: "saved",
  setStatus: () => undefined,
  saveNow: null,
  setSaveNow: () => undefined,
});

export function CanvasSaveProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [status, setStatus] = useState<CanvasSaveStatus>("saved");
  const [saveNow, setSaveNowState] = useState<(() => Promise<void>) | null>(null);
  const registerSaveNow = useCallback(
    (callback: (() => Promise<void>) | null) => setSaveNowState(() => callback),
    [],
  );

  return (
    <CanvasSaveContext.Provider
      value={{
        status,
        setStatus,
        saveNow,
        setSaveNow: registerSaveNow,
      }}
    >
      {children}
    </CanvasSaveContext.Provider>
  );
}

export function useCanvasSaveStatus() {
  return useContext(CanvasSaveContext);
}
