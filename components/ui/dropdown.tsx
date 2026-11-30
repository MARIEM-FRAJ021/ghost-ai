"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface DropdownItemProps {
  icon?: React.ReactNode;
  textPrimary?: string;
  textSecondary?: string;
  className?: string;
}

export function DropdownItem({ icon, textPrimary, textSecondary, className }: DropdownItemProps) {
  return (
    <div className={cn("flex w-full items-center gap-2 px-3 py-2 text-left", className)}>
      {icon && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle text-copy-muted">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {textPrimary && (
          <p className="truncate text-sm text-copy-primary">{textPrimary}</p>
        )}
        {textSecondary && (
          <p className="truncate text-xs text-copy-muted">{textSecondary}</p>
        )}
      </div>
    </div>
  );
}

interface DropdownProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  onSelect?: (item: T) => void;
  emptyContent?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  maxHeight?: string | number;
  children?: React.ReactNode;
}

export function Dropdown<T>(props: DropdownProps<T>) {
  const {
    items,
    renderItem,
    onSelect,
    emptyContent = <div className="px-3 py-2 text-sm text-copy-muted">No items available</div>,
    disabled,
    className,
    maxHeight = "max-h-40",
  } = props;

  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const open = () => {
    setIsOpen(true);
    setHighlightedIndex(-1);
  };

  const close = () => {
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const toggle = () => {
    if (isOpen) {
      close();
    } else {
      open();
    }
  };

  const selectItem = (item: T, index: number) => {
    onSelect?.(item);
    close();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        open();
        setHighlightedIndex(0);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (highlightedIndex !== -1) {
          const item = items[highlightedIndex];
          selectItem(item, highlightedIndex);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    } else {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) => Math.min(prev + 1, items.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (highlightedIndex !== -1) {
          const item = items[highlightedIndex];
          selectItem(item, highlightedIndex);
        }
      } else if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        close();
      }
    }
  };

  const handleClickOutside = (e: MouseEvent) => {
    if (
      dropdownRef.current &&
      !dropdownRef.current.contains(e.target as Node) &&
      !triggerRef.current?.contains(e.target as Node)
    ) {
      close();
    }
  };

  useEffect(() => {
    if (isOpen) {
      document.addEventListener("click", handleClickOutside);
      return () => {
        document.removeEventListener("click", handleClickOutside);
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (highlightedIndex !== -1 && isOpen) {
      itemsRef.current[highlightedIndex]?.focus();
    }
  }, [highlightedIndex, isOpen]);

  const renderContent = () => {
    if (items.length === 0) {
      return emptyContent;
    }
    return (
      <div className="w-full" role="listbox" aria-label="Search results">
        {items.map((item, index) => (
          <button
            key={index}
            ref={(el) => {
              itemsRef.current[index] = el;
            }}
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-subtle focus:bg-subtle focus:outline-none"
            onClick={() => selectItem(item, index)}
            onMouseEnter={() => {
              setHighlightedIndex(index);
            }}
            onKeyDown={handleKeyDown}
            aria-selected={index === highlightedIndex}
          >
            {renderItem(item, index)}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div ref={dropdownRef} className={cn("relative", className)}>
      {props.children}
    </div>
  );
}

// Convenience wrapper for dropdown with trigger
export function DropdownWrapper<T>(props: {
  trigger: React.ReactNode;
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  onSelect?: (item: T) => void;
  emptyContent?: React.ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
}) {
  const { trigger, items, renderItem, onSelect, emptyContent, isOpen, onOpenChange, className } = props;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [resultsMaxHeight, setResultsMaxHeight] = useState(160);

  useEffect(() => {
    if (!isOpen) return;

    const updateResultsMaxHeight = () => {
      const triggerTop = triggerRef.current?.getBoundingClientRect().top ?? 0;
      setResultsMaxHeight(Math.max(0, Math.min(160, triggerTop - 8)));
    };

    updateResultsMaxHeight();
    window.addEventListener("resize", updateResultsMaxHeight);
    window.addEventListener("scroll", updateResultsMaxHeight, true);

    return () => {
      window.removeEventListener("resize", updateResultsMaxHeight);
      window.removeEventListener("scroll", updateResultsMaxHeight, true);
    };
  }, [isOpen]);

  const handleTriggerClick = () => {
    onOpenChange?.(!isOpen);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === "Space") {
      e.preventDefault();
      onOpenChange?.(!isOpen);
    }
    if (e.key === "ArrowDown" && !isOpen) {
      e.preventDefault();
      onOpenChange?.(true);
    }
  };

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <div
        ref={triggerRef}
        onClick={handleTriggerClick}
        onKeyDown={handleKeyDown}
        className="cursor-pointer"
      >
        {trigger}
      </div>
      {isOpen && (
        <div
          className="absolute left-0 right-0 bottom-full z-10 mb-1 overflow-y-auto"
          style={{ maxHeight: resultsMaxHeight }}
        >
          <Dropdown
            items={items}
            renderItem={renderItem}
            onSelect={onSelect}
            emptyContent={emptyContent}
            className="w-full"
          />
        </div>
      )}
      {isOpen && (
        <div className="fixed inset-0 z-[5]" onClick={() => onOpenChange?.(false)} />
      )}
    </div>
  );
}

export default { Dropdown, DropdownItem, DropdownWrapper };