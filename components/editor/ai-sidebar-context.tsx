"use client";

import {
  createContext,
  useContext,
  type ReactNode,
} from "react";

interface AiSidebarState {
  isOpen: boolean;
  onClose: () => void;
  projectId?: string;
}

const AiSidebarStateContext = createContext<AiSidebarState | null>(null);

interface AiSidebarStateProviderProps extends AiSidebarState {
  children: ReactNode;
}

export function AiSidebarStateProvider({
  children,
  isOpen,
  onClose,
  projectId,
}: AiSidebarStateProviderProps) {
  return (
    <AiSidebarStateContext.Provider value={{ isOpen, onClose, projectId }}>
      {children}
    </AiSidebarStateContext.Provider>
  );
}

export function useAiSidebarState() {
  const state = useContext(AiSidebarStateContext);
  if (!state) {
    throw new Error("useAiSidebarState must be used within AiSidebarStateProvider");
  }
  return state;
}
