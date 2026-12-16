"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  "aria-label": string;
  id?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md";
  leadingIcon?: ReactNode;
}

export function Select({
  value,
  options,
  onValueChange,
  "aria-label": ariaLabel,
  id,
  disabled = false,
  className = "",
  size = "md",
  leadingIcon,
}: SelectProps) {
  const generatedId = useId();
  const listboxId = `${generatedId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const selected = options.find((option) => option.value === value);

  function openMenu(index = options.findIndex((option) => option.value === value)) {
    if (disabled || options.length === 0) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxHeight = Math.min(288, window.innerHeight - 24);
    const openAbove = window.innerHeight - rect.bottom < Math.min(maxHeight, options.length * 40 + 12) && rect.top > rect.bottom;
    setPosition({
      top: openAbove ? Math.max(12, rect.top - Math.min(maxHeight, options.length * 40 + 12) - 4) : Math.min(rect.bottom + 4, window.innerHeight - maxHeight - 12),
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8)),
      width: Math.min(Math.max(rect.width, 160), window.innerWidth - 16),
      maxHeight,
    });
    const nextIndex = index >= 0 ? index : 0;
    setActiveIndex(nextIndex);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !triggerRef.current?.contains(event.target) && !(event.target instanceof Element && event.target.closest(`[data-select-listbox="${listboxId}"]`))) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [listboxId, open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, open]);

  function moveActive(direction: 1 | -1) {
    let index = activeIndex;
    for (let count = 0; count < options.length; count += 1) {
      index = (index + direction + options.length) % options.length;
      if (!options[index]?.disabled) {
        setActiveIndex(index);
        return;
      }
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => open ? setOpen(false) : openMenu()}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            if (!open) openMenu(event.key === "ArrowUp" ? options.length - 1 : undefined);
            else if (event.key === "ArrowDown") moveActive(1);
            else if (event.key === "ArrowUp") moveActive(-1);
            else if (event.key === "Enter" || event.key === " ") {
              const option = options[activeIndex];
              if (option && !option.disabled) {
                onValueChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }
            }
          } else if (event.key === "Home" && open) {
            event.preventDefault();
            setActiveIndex(0);
          } else if (event.key === "End" && open) {
            event.preventDefault();
            setActiveIndex(options.length - 1);
          } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
            const index = options.findIndex((option) => option.label.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));
            if (index >= 0) {
              if (!open) openMenu(index);
              else setActiveIndex(index);
            }
          }
        }}
        className={`select-control inline-flex min-w-0 items-center justify-between gap-2 border border-input bg-background text-left text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${size === "sm" ? "h-8 rounded-md px-2.5 text-xs" : "h-10 rounded-md px-3 text-sm"} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {leadingIcon}
          <span className="min-w-0 truncate">{selected?.label ?? "Selecione"}</span>
        </span>
        <ChevronDown aria-hidden="true" size={14} className="shrink-0 text-muted-foreground" />
      </button>
      {open && position && typeof document !== "undefined" && createPortal(
        <div
          id={listboxId}
          data-select-listbox={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          style={{ position: "fixed", top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight }}
          className="z-[120] overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); moveActive(1); }
            if (event.key === "ArrowUp") { event.preventDefault(); moveActive(-1); }
            if (event.key === "Home") { event.preventDefault(); setActiveIndex(0); }
            if (event.key === "End") { event.preventDefault(); setActiveIndex(options.length - 1); }
          }}
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              role="option"
              aria-selected={option.value === value}
              disabled={option.disabled}
              tabIndex={index === activeIndex ? 0 : -1}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                onValueChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className="flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition hover:bg-secondary focus:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.value === value && <Check size={14} aria-hidden="true" className="shrink-0 text-primary" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
