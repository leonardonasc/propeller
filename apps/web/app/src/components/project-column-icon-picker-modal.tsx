"use client";

import { useMemo, useState, type KeyboardEvent } from 'react';
import { Check, Search, X } from 'lucide-react';
import { PROJECT_COLUMN_ICON_CATALOG } from '../utils/project-column-icon-catalog';
import { getProjectColumnIconById } from '../utils/project-column-icon-registry';

export interface ProjectColumnIconPickerModalProps {
  selectedIconId: string | null;
  onApply: (iconId: string | null) => void;
  onClose: () => void;
}

const categories = ['Todas', ...new Set(
  PROJECT_COLUMN_ICON_CATALOG.map((icon) => icon.category),
)];

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

export function ProjectColumnIconPickerModal({
  selectedIconId,
  onApply,
  onClose,
}: ProjectColumnIconPickerModalProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');
  const [draftIconId, setDraftIconId] = useState(selectedIconId);
  const normalizedSearch = normalizeSearchText(search.trim());
  const filteredIcons = useMemo(
    () => PROJECT_COLUMN_ICON_CATALOG.filter((icon) => {
      if (category !== 'Todas' && icon.category !== category) return false;
      if (!normalizedSearch) return true;
      return normalizeSearchText(
        `${icon.name} ${icon.id} ${icon.category} ${icon.keywords}`,
      ).includes(normalizedSearch);
    }),
    [category, normalizedSearch],
  );
  const SelectedIcon = draftIconId
    ? getProjectColumnIconById(draftIconId)
    : undefined;
  const selectedIcon = draftIconId
    ? PROJECT_COLUMN_ICON_CATALOG.find((icon) => icon.id === draftIconId)
    : undefined;

  function handleIconKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const grid = event.currentTarget.closest('[data-icon-grid]');
    if (!grid) return;
    const tiles = Array.from(
      grid.querySelectorAll<HTMLButtonElement>('[data-icon-option]'),
    );
    const currentIndex = tiles.indexOf(event.currentTarget);
    if (currentIndex < 0) return;
    const columnCount = getComputedStyle(grid).gridTemplateColumns
      .split(' ')
      .length;
    const keyMoves: Record<string, number> = {
      ArrowRight: currentIndex + 1,
      ArrowLeft: currentIndex - 1,
      ArrowDown: currentIndex + columnCount,
      ArrowUp: currentIndex - columnCount,
    };
    const nextIndex = keyMoves[event.key];
    if (nextIndex === undefined || nextIndex < 0 || nextIndex >= tiles.length) return;
    event.preventDefault();
    tiles[nextIndex]?.focus();
  }

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-black/65 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key === 'Tab') {
          const focusable = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'input:not(:disabled), button:not(:disabled)',
            ),
          ).filter((element) => element.tabIndex >= 0);
          const first = focusable[0];
          const last = focusable.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-column-icon-picker-title"
        className="flex max-h-[min(82dvh,42rem)] w-full max-w-[470px] flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="project-column-icon-picker-title" className="text-base font-semibold">
            Escolher ícone
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de ícones"
            className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>

        <div className="shrink-0 space-y-3 border-b border-border px-5 py-4">
          <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-background px-3 text-muted-foreground focus-within:border-primary">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar ícones em português ou inglês</span>
            <input
              autoFocus
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar ícone..."
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
          <div aria-label="Categorias de ícones" className="flex gap-1.5 overflow-x-auto pb-1">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${category === item ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {filteredIcons.length > 0 ? (
            <>
              {category === 'Todas' && !normalizedSearch ? (
                categories.slice(1).map((item) => {
                  const categoryIcons = filteredIcons.filter((icon) => icon.category === item);
                  return (
                    <section key={item} aria-labelledby={`icon-category-${item}`} className="mb-5 last:mb-0">
                      <h3 id={`icon-category-${item}`} className="mb-2 text-xs font-semibold text-muted-foreground">{item}</h3>
                      <div data-icon-grid className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                        {categoryIcons.map((icon) => {
                          const Icon = getProjectColumnIconById(icon.id);
                          if (!Icon) return null;
                          const selected = draftIconId === icon.id;
                          return (
                            <button
                              key={icon.id}
                              type="button"
                              data-icon-option
                              tabIndex={selected || (!filteredIcons.some((item) => item.id === draftIconId) && icon === filteredIcons[0]) ? 0 : -1}
                              aria-label={`Selecionar ícone ${icon.name}`}
                              aria-pressed={selected}
                              title={icon.name}
                              onClick={() => setDraftIconId(icon.id)}
                              onKeyDown={handleIconKeyDown}
                              className={`relative grid aspect-square min-w-0 place-items-center rounded-md border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:bg-secondary hover:text-foreground'}`}
                            >
                              <Icon size={19} aria-hidden="true" />
                              {selected && <Check className="absolute right-0.5 top-0.5" size={11} aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              ) : (
                <div data-icon-grid className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                  {filteredIcons.map((icon) => {
                    const Icon = getProjectColumnIconById(icon.id);
                    if (!Icon) return null;
                    const selected = draftIconId === icon.id;
                    return (
                      <button
                        key={icon.id}
                        type="button"
                        data-icon-option
                        tabIndex={selected || (!filteredIcons.some((item) => item.id === draftIconId) && icon === filteredIcons[0]) ? 0 : -1}
                        aria-label={`Selecionar ícone ${icon.name}`}
                        aria-pressed={selected}
                        title={icon.name}
                        onClick={() => setDraftIconId(icon.id)}
                        onKeyDown={handleIconKeyDown}
                        className={`relative grid aspect-square min-w-0 place-items-center rounded-md border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary' : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:bg-secondary hover:text-foreground'}`}
                      >
                        <Icon size={19} aria-hidden="true" />
                        {selected && <Check className="absolute right-0.5 top-0.5" size={11} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <p role="status" className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
              Nenhum ícone encontrado. Tente outra palavra.
            </p>
          )}
        </div>

        <footer className="flex shrink-0 items-center gap-3 border-t border-border bg-card px-5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            {SelectedIcon ? <SelectedIcon size={19} className="shrink-0 text-primary" aria-hidden="true" /> : null}
            <span className="truncate text-muted-foreground">
              {selectedIcon?.name ?? 'Sem ícone'}
            </span>
          </div>
          {selectedIconId && (
            <button
              type="button"
              onClick={() => onApply(null)}
              className="shrink-0 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Remover ícone
            </button>
          )}
          <button
            type="button"
            disabled={!draftIconId}
            onClick={() => onApply(draftIconId)}
            className="shrink-0 rounded-md bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Aplicar ícone
          </button>
        </footer>
      </section>
    </div>
  );
}
