import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

interface Tab {
    id: string;
    label: string;
    content: ReactNode;
}

/**
 * Dostępne zakładki: obsługa strzałkami i role ARIA zgodne z wzorcem WAI-ARIA Tabs.
 *
 * Wybrana zakładka jest w adresie (?tab=…): odświeżenie, „Wstecz” i link prowadzą do niej od razu.
 * Odwiedzone zakładki zostają zamontowane (tylko ukryte), więc przejście na inną zakładkę
 * nie kasuje wpisanych, jeszcze niezapisanych ocen czy obecności.
 */
export function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
    const [params, setParams] = useSearchParams();
    const requested = params.get('tab');
    const active = tabs.some((t) => t.id === requested) ? requested! : tabs[0].id;
    const [visited, setVisited] = useState<string[]>([active]);
    if (!visited.includes(active)) {
        // wejście na zakładkę z adresu albo przez „Wstecz” – też ją montujemy
        setVisited([...visited, active]);
    }
    const baseId = useId();
    const tabId = (id: string) => `${baseId}-tab-${id}`;
    const panelId = (id: string) => `${baseId}-panel-${id}`;

    function select(id: string) {
        setParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (id === tabs[0].id) {
                    next.delete('tab');
                } else {
                    next.set('tab', id);
                }
                return next;
            },
            { replace: true },
        );
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
            return;
        }
        const index = tabs.findIndex((t) => t.id === active);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const next = tabs[(index + step + tabs.length) % tabs.length];
        select(next.id);
        document.getElementById(tabId(next.id))?.focus();
    }

    return (
        <div>
            <div role="tablist" aria-label={label} className="flex gap-1 border-b border-line" onKeyDown={handleKeyDown}>
                {tabs.map((tab) => {
                    const selected = tab.id === active;
                    return (
                        <button
                            key={tab.id}
                            id={tabId(tab.id)}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls={panelId(tab.id)}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => select(tab.id)}
                            className={`-mb-px border-b-[3px] px-4 pt-2.5 pb-2 text-[15px] font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy ${
                                selected ? 'border-navy text-navy' : 'border-transparent text-muted hover:text-ink'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>
            {tabs
                .filter((tab) => visited.includes(tab.id))
                .map((tab) => (
                    <div
                        key={tab.id}
                        role="tabpanel"
                        id={panelId(tab.id)}
                        aria-labelledby={tabId(tab.id)}
                        hidden={tab.id !== active}
                        className="pt-4"
                    >
                        {tab.content}
                    </div>
                ))}
        </div>
    );
}
