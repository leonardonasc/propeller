"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

export interface UnderlineTabItem {
  id: string;
  label: string;
  count?: number;
  selected: boolean;
  href?: string;
  onSelect?: () => void;
  panelId?: string;
}

const tabClass = (selected: boolean) =>
  `relative z-0 shrink-0 border-b-2 border-transparent px-1 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`;

export function UnderlineTabs({
  label,
  items,
}: {
  label: string;
  items: UnderlineTabItem[];
}) {
  const router = useRouter();
  const listRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const navigationMode = items.every((item) => Boolean(item.href));
  const selectedId = items.find((item) => item.selected)?.id;

  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator || !selectedId) return;

    const updateIndicator = () => {
      const selected = list.querySelector<HTMLElement>(
        `#tab-${CSS.escape(selectedId)}`,
      );
      if (!selected) return;
      indicator.style.width = `${selected.offsetWidth}px`;
      indicator.style.transform = `translateX(${selected.offsetLeft}px)`;
      indicator.dataset.ready = "true";
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(list);
    const selected = list.querySelector<HTMLElement>(`#tab-${CSS.escape(selectedId)}`);
    if (selected) observer.observe(selected);
    return () => observer.disconnect();
  }, [selectedId, items.length]);

  function activate(item: UnderlineTabItem) {
    item.onSelect?.();
    if (item.href) router.push(item.href);
  }

  function moveFocus(
    event: KeyboardEvent<HTMLElement>,
    direction: "next" | "previous" | "first" | "last",
  ) {
    const tabs = Array.from(
      event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
        navigationMode ? "a[href]" : '[role="tab"]',
      ) ?? [],
    );
    if (!tabs.length) return;
    event.preventDefault();
    const current = tabs.indexOf(event.currentTarget);
    const index =
      direction === "first"
        ? 0
        : direction === "last"
          ? tabs.length - 1
          : (current + (direction === "next" ? 1 : -1) + tabs.length) %
            tabs.length;
    const target = tabs[index];
    target?.focus();
    target?.click();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowRight") moveFocus(event, "next");
    else if (event.key === "ArrowLeft") moveFocus(event, "previous");
    else if (event.key === "Home") moveFocus(event, "first");
    else if (event.key === "End") moveFocus(event, "last");
  }

  function content(item: UnderlineTabItem) {
    return (
      <>
        {item.label}
        {item.count !== undefined && (
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {item.count}
          </span>
        )}
      </>
    );
  }

  const indicator = (
    <span
      ref={indicatorRef}
      aria-hidden="true"
      className="pointer-events-none absolute bottom-[-1px] left-0 z-10 h-0.5 w-0 bg-primary motion-safe:transition-[width,transform] motion-safe:duration-200"
    />
  );

  return navigationMode ? (
    <nav
      ref={(node) => {
        listRef.current = node;
      }}
      aria-label={label}
      className="relative flex w-full min-w-0 items-center gap-5 border-b border-border"
    >
      {items.map((item) => (
        <Link
          key={item.id}
          id={`tab-${item.id}`}
          href={item.href!}
          aria-current={item.selected ? "page" : undefined}
          onKeyDown={handleKeyDown}
          className={tabClass(item.selected)}
        >
          {content(item)}
        </Link>
      ))}
      {indicator}
    </nav>
  ) : (
    <div
      ref={(node) => {
        listRef.current = node;
      }}
      role="tablist"
      aria-label={label}
      className="relative flex w-full min-w-0 items-center gap-5 border-b border-border"
    >
      {items.map((item) => (
        <button
          key={item.id}
          id={`tab-${item.id}`}
          type="button"
          role="tab"
          aria-selected={item.selected}
          aria-controls={item.panelId}
          tabIndex={item.selected ? 0 : -1}
          onClick={() => activate(item)}
          onKeyDown={handleKeyDown}
          className={tabClass(item.selected)}
        >
          {content(item)}
        </button>
      ))}
      {indicator}
    </div>
  );
}
