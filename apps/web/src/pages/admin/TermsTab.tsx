import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { AcademicTerm } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/Select';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { formatDate } from '@tokstudiow/shared/i18n/format';
import { suggestNextTerm, TERM_TYPE_LABELS, type TermType } from '@tokstudiow/shared/lib/terms';
import { useAcademicTerms } from '../dean/catalog';

const TERMS_KEY = ['academic-terms'];

/** Semestry: daty zajęć i sesji, który jest bieżący. Od bieżącego zależy, co domyślnie widzą wszyscy. */
export function TermsTab() {
    const terms = useAcademicTerms();
    const [editing, setEditing] = useState<AcademicTerm | 'new' | null>(null);
    const [makingCurrent, setMakingCurrent] = useState<AcademicTerm | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    return (
        <QueryState query={terms}>
            {(list) => (
                <div className="flex flex-col gap-4">
                    {notice && <Alert variant="success">{notice}</Alert>}
                    {!list.some((t) => t.current) && list.length > 0 && (
                        <Alert>
                            Żaden semestr nie jest bieżący – plan zajęć i listy grup nie wiedzą, co pokazać. Ustaw bieżący semestr.
                        </Alert>
                    )}
                    <Panel
                        title="Semestry"
                        flush
                        aside={
                            <Button
                                type="button"
                                className="px-3 py-1 text-sm"
                                onClick={() => {
                                    setNotice(null);
                                    setEditing('new');
                                }}
                            >
                                Dodaj semestr
                            </Button>
                        }
                    >
                        {list.length === 0 ? (
                            <p className="px-4 py-6 text-muted">
                                Nie ma jeszcze semestrów. Dodaj pierwszy – grupy, plan zajęć i oceny zawsze należą do semestru.
                            </p>
                        ) : (
                            <Table minWidth={820}>
                                <thead>
                                <tr>
                                    <Th>Semestr</Th>
                                    <Th>Zajęcia</Th>
                                    <Th>Sesja</Th>
                                    <Th>Sesja poprawkowa</Th>
                                    <Th />
                                </tr>
                                </thead>
                                <tbody>
                                {list.map((t) => (
                                    <Tr key={t.id}>
                                        <Td>
                                            <span className="font-semibold">{t.name}</span>
                                            {t.current && (
                                                <span className="ml-2 rounded-sm bg-navy px-1.5 py-0.5 text-xs font-semibold text-white">
                                                    bieżący
                                                </span>
                                            )}
                                        </Td>
                                        <Td>
                                            {formatDate(t.startDate)} – {formatDate(t.endDate)}
                                        </Td>
                                        <Td>
                                            do {formatDate(t.examSessionEnd)}
                                            <div className="text-xs text-muted">korekty do {formatDate(t.correctionDeadline)}</div>
                                        </Td>
                                        <Td>
                                            {t.retakeSessionEnd === t.examSessionEnd ? (
                                                <span className="text-muted">razem z sesją</span>
                                            ) : (
                                                <>
                                                    do {formatDate(t.retakeSessionEnd)}
                                                    <div className="text-xs text-muted">
                                                        korekty do {formatDate(t.retakeCorrectionDeadline)}
                                                    </div>
                                                </>
                                            )}
                                        </Td>
                                        <Td className="text-right whitespace-nowrap">
                                            <Link
                                                to={`/admin/audit?entityType=academic_term&entityId=${t.id}`}
                                                className="mr-3 text-sm font-semibold text-navy underline-offset-2 hover:underline"
                                            >
                                                Historia
                                            </Link>
                                            {!t.current && (
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    className="mr-2 px-3 py-1 text-sm"
                                                    onClick={() => {
                                                        setNotice(null);
                                                        setMakingCurrent(t);
                                                    }}
                                                >
                                                    Ustaw jako bieżący
                                                </Button>
                                            )}
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                className="px-3 py-1 text-sm"
                                                onClick={() => {
                                                    setNotice(null);
                                                    setEditing(t);
                                                }}
                                            >
                                                Zmień
                                            </Button>
                                        </Td>
                                    </Tr>
                                ))}
                                </tbody>
                            </Table>
                        )}
                    </Panel>

                    {editing && (
                        <TermDialog
                            term={editing === 'new' ? null : editing}
                            suggestion={suggestNextTerm(list)}
                            onClose={() => setEditing(null)}
                            onDone={(message) => {
                                setEditing(null);
                                setNotice(message);
                            }}
                        />
                    )}
                    {makingCurrent && (
                        <MakeCurrentDialog
                            term={makingCurrent}
                            onClose={() => setMakingCurrent(null)}
                            onDone={(message) => {
                                setMakingCurrent(null);
                                setNotice(message);
                            }}
                        />
                    )}
                </div>
            )}
        </QueryState>
    );
}

interface TermDialogProps {
    /** null – nowy semestr */
    term: AcademicTerm | null;
    suggestion: ReturnType<typeof suggestNextTerm>;
    onClose: () => void;
    onDone: (message: string) => void;
}

/**
 * Nowy semestr startuje od propozycji kolejnego po ostatnim – zwykle wystarczy zatwierdzić.
 * Puste końce sesji: sesja kończy się z semestrem, poprawkowa razem z sesją.
 */
function TermDialog({ term, suggestion, onClose, onDone }: TermDialogProps) {
    const queryClient = useQueryClient();
    const start = term ?? suggestion;
    const [name, setName] = useState(start.name);
    const [type, setType] = useState<TermType>(start.type);
    const [startDate, setStartDate] = useState(start.startDate);
    const [endDate, setEndDate] = useState(start.endDate);
    const [examSessionEnd, setExamSessionEnd] = useState(term?.examSessionEnd ?? '');
    const [retakeSessionEnd, setRetakeSessionEnd] = useState(
        term && term.retakeSessionEnd !== term.examSessionEnd ? term.retakeSessionEnd : '',
    );
    const [confirmDelete, setConfirmDelete] = useState(false);

    const save = useMutation({
        mutationFn: () =>
            api<AcademicTerm>(term ? `/api/admin/academic-terms/${encodeURIComponent(term.id)}` : '/api/admin/academic-terms', {
                method: term ? 'PUT' : 'POST',
                body: JSON.stringify({
                    name,
                    type,
                    startDate,
                    endDate,
                    examSessionEnd: examSessionEnd || null,
                    retakeSessionEnd: retakeSessionEnd || null,
                }),
            }),
        onSuccess: async (saved) => {
            await queryClient.invalidateQueries({ queryKey: TERMS_KEY });
            onDone(term ? `Zapisano zmiany w semestrze ${saved.name}.` : `Dodano semestr ${saved.name}.`);
        },
    });
    const remove = useMutation({
        mutationFn: () => api(`/api/admin/academic-terms/${encodeURIComponent(term!.id)}`, { method: 'DELETE' }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: TERMS_KEY });
            onDone(`Usunięto semestr ${term!.name}.`);
        },
    });
    const error = save.error ?? remove.error;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        remove.reset();
        save.mutate();
    }

    return (
        <Dialog open wide onClose={onClose} title={term ? `Semestr ${term.name}` : 'Nowy semestr'}>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                    <TextField label="Nazwa" required maxLength={50} value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    <Select label="Rodzaj" required value={type} onChange={(e) => setType(e.currentTarget.value as TermType)}>
                        {(Object.keys(TERM_TYPE_LABELS) as TermType[]).map((t) => (
                            <option key={t} value={t}>
                                {TERM_TYPE_LABELS[t]}
                            </option>
                        ))}
                    </Select>
                    <TextField label="Początek zajęć" type="date" required value={startDate} onChange={(e) => setStartDate(e.currentTarget.value)} />
                    <TextField
                        label="Koniec semestru"
                        type="date"
                        required
                        min={startDate}
                        value={endDate}
                        onChange={(e) => setEndDate(e.currentTarget.value)}
                    />
                    <TextField
                        label="Koniec sesji"
                        type="date"
                        min={startDate}
                        max={endDate}
                        value={examSessionEnd}
                        onChange={(e) => setExamSessionEnd(e.currentTarget.value)}
                    />
                    <TextField
                        label="Koniec sesji poprawkowej"
                        type="date"
                        min={examSessionEnd || endDate}
                        value={retakeSessionEnd}
                        onChange={(e) => setRetakeSessionEnd(e.currentTarget.value)}
                    />
                </div>
                <p className="text-sm text-muted">
                    Puste pola sesji: sesja kończy się z semestrem, a poprawkowa razem z sesją. Prowadzący poprawiają
                    pomyłki w ocenach jeszcze 2 dni po końcu każdej z nich. Od początku zajęć liczą się tygodnie A i B
                    planu, dlatego gdy w semestrze są już grupy, jego daty są zablokowane.
                </p>
                {error && <Alert>{errorMessage(error)}</Alert>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {term && !term.current && !confirmDelete && (
                        <Button type="button" variant="secondary" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                            Usuń semestr
                        </Button>
                    )}
                    {confirmDelete && (
                        <span className="mr-auto flex flex-wrap items-center gap-2">
                            <span className="text-sm">Usunąć semestr bez grup?</span>
                            <Button type="button" variant="secondary" loading={remove.isPending} onClick={() => remove.mutate()}>
                                Tak, usuń
                            </Button>
                            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>
                                Nie
                            </Button>
                        </span>
                    )}
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="submit" loading={save.isPending} disabled={remove.isPending}>
                        {term ? 'Zapisz zmiany' : 'Dodaj semestr'}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}

function MakeCurrentDialog({ term, onClose, onDone }: { term: AcademicTerm; onClose: () => void; onDone: (message: string) => void }) {
    const queryClient = useQueryClient();
    const makeCurrent = useMutation({
        mutationFn: () => api(`/api/admin/academic-terms/${encodeURIComponent(term.id)}/make-current`, { method: 'POST' }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: TERMS_KEY });
            onDone(`Bieżący semestr: ${term.name}.`);
        },
    });

    return (
        <Dialog open onClose={onClose} title="Bieżący semestr">
            <div className="flex flex-col gap-4">
                <p>
                    Ustawić <strong>{term.name}</strong> jako bieżący semestr?
                </p>
                <p className="text-sm text-muted">
                    Plan zajęć, listy grup i dziekanat domyślnie pokażą ten semestr. Poprzedni bieżący przestanie nim być,
                    a jego dane zostaną bez zmian.
                </p>
                {makeCurrent.isError && <Alert>{errorMessage(makeCurrent.error)}</Alert>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="button" autoFocus loading={makeCurrent.isPending} onClick={() => makeCurrent.mutate()}>
                        Ustaw jako bieżący
                    </Button>
                </div>
            </div>
        </Dialog>
    );
}
