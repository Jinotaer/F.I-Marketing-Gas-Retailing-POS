import * as React from 'react';
import { ArrowLeft, Check, ListFilter, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterOption {
  value: string;
  label: string;
  dotColor?: string;
}

export interface FilterAttributeDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  options: FilterOption[];
}

export interface TableFilterPopoverProps {
  attributes: FilterAttributeDef[];
  values: Record<string, string>; // attributeId -> selected option value ('' or 'all' means unset)
  onChange: (attributeId: string, value: string) => void;
  onClearAll?: () => void;
  className?: string;
}

export function TableFilterPopover({
  attributes,
  values,
  onChange,
  onClearAll,
  className,
}: TableFilterPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [activeAttrId, setActiveAttrId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) {
      setActiveAttrId(null);
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeAttrId) {
          setActiveAttrId(null);
          setQuery('');
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, activeAttrId]);

  const activeAttr = activeAttrId
    ? attributes.find((a) => a.id === activeAttrId) ?? null
    : null;

  const activeEntries = attributes
    .map((attr) => {
      const val = values[attr.id];
      if (!val || val === 'all') return null;
      const opt = attr.options.find((o) => o.value === val);
      return opt ? { attr, opt } : null;
    })
    .filter((x): x is { attr: FilterAttributeDef; opt: FilterOption } => x !== null);

  const q = query.trim().toLowerCase();
  const visibleAttributes = attributes.filter((a) => a.label.toLowerCase().includes(q));
  const visibleOptions = activeAttr
    ? activeAttr.options.filter((o) => o.label.toLowerCase().includes(q))
    : [];

  return (
    <div ref={containerRef} className={cn('relative flex flex-wrap items-center gap-2', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
          open
            ? 'border-border bg-muted/70 text-foreground'
            : 'border-border bg-background text-foreground hover:bg-muted/50'
        )}
      >
        <ListFilter className="h-3.5 w-3.5" />
        Filters
        {activeEntries.length > 0 && (
          <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
            {activeEntries.length}
          </span>
        )}
      </button>

      {/* Active Filter Chips */}
      {activeEntries.map(({ attr, opt }) => {
        const Icon = attr.icon;
        return (
          <span
            key={attr.id}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
          >
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">{attr.label}</span>
            <span className="font-medium">{opt.label}</span>
            <button
              type="button"
              onClick={() => onChange(attr.id, 'all')}
              aria-label={`Remove ${attr.label} filter`}
              className="ml-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}

      {activeEntries.length > 0 && onClearAll && (
        <button
          type="button"
          onClick={onClearAll}
          className="text-xs font-medium text-muted-foreground hover:text-foreground px-1.5 py-1"
        >
          Clear
        </button>
      )}

      {/* Command-style Attribute Popover */}
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-[calc(100%+6px)] z-40 w-60 rounded-xl border border-border bg-card shadow-lg overflow-hidden"
        >
          <div className="flex items-center gap-1.5 border-b border-border px-3 py-2">
            {activeAttr && (
              <button
                type="button"
                onClick={() => {
                  setActiveAttrId(null);
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Back to attributes"
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeAttr ? `Search ${activeAttr.label.toLowerCase()}...` : 'Search attributes...'
              }
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none py-0.5"
            />
          </div>

          <div className="p-1.5 max-h-60 overflow-y-auto">
            {!activeAttr ? (
              visibleAttributes.length === 0 ? (
                <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                  No matching attributes
                </div>
              ) : (
                visibleAttributes.map((attr) => {
                  const Icon = attr.icon;
                  const currentVal = values[attr.id];
                  const isSet = Boolean(currentVal && currentVal !== 'all');
                  return (
                    <button
                      key={attr.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveAttrId(attr.id);
                        setQuery('');
                        window.setTimeout(() => inputRef.current?.focus(), 10);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted/70"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-normal">{attr.label}</span>
                      </span>
                      {isSet && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                    </button>
                  );
                })
              )
            ) : visibleOptions.length === 0 ? (
              <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                No matching options
              </div>
            ) : (
              visibleOptions.map((opt) => {
                const selected = values[activeAttr.id] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onChange(activeAttr.id, selected ? 'all' : opt.value);
                      setOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-2">
                      {opt.dotColor && (
                        <span className={cn('h-1.5 w-1.5 rounded-full', opt.dotColor)} />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
