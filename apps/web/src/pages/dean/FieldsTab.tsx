import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import type { FieldOfStudy, StudyLevel, StudyMode } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/Select';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { LEVEL_LABELS, MODE_LABELS } from '@tokstudiow/shared/i18n/labels';
import { fieldLabel, useFields, useRefreshStructure } from './structure';

/** Kierunki wydziału. Nowy kierunek dostaje typową liczbę semestrów dla swojego stopnia. */
export function FieldsTab({ facultyId }: { facultyId: string }) {
    const fields = useFields(facultyId);
    const [editing, setEditing] = useState<FieldOfStudy | 'new' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    return (
        <QueryState query={fields}>
            {(list) => (
                <div className="flex flex-col gap-4">
                    {notice && <Alert variant="success">{notice}</Alert>}
                    <Panel
                        title="Kierunki studiów"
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
                                Dodaj kierunek
                            </Button>
                        }
                    >
                        {list.length === 0 ? (
                            <p className="px-4 py-6 text-muted">
                                Wydział nie ma jeszcze kierunków. Dodaj pierwszy – przedmioty i studenci zawsze należą do kierunku.
                            </p>
                        ) : (
                            <Table minWidth={600}>
                                <thead>
                                <tr>
                                    <Th>Kierunek</Th>
                                    <Th>Stopień</Th>
                                    <Th>Forma</Th>
                                    <Th className="text-right">Semestry</Th>
                                    <Th />
                                </tr>
                                </thead>
                                <tbody>
                                {list.map((f) => (
                                    <Tr key={f.id}>
                                        <Td className="font-semibold">{f.name}</Td>
                                        <Td>{LEVEL_LABELS[f.level]}</Td>
                                        <Td>{MODE_LABELS[f.mode]}</Td>
                                        <Td className="text-right">{f.semestersCount}</Td>
                                        <Td className="text-right">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                className="px-3 py-1 text-sm"
                                                onClick={() => {
                                                    setNotice(null);
                                                    setEditing(f);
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
                        <FieldDialog
                            field={editing === 'new' ? null : editing}
                            onClose={() => setEditing(null)}
                            onDone={(message) => {
                                setEditing(null);
                                setNotice(message);
                            }}
                        />
                    )}
                </div>
            )}
        </QueryState>
    );
}

const TYPICAL_SEMESTERS: Record<StudyLevel, number> = { FIRST_CYCLE: 7, SECOND_CYCLE: 3 };

function FieldDialog({ field, onClose, onDone }: { field: FieldOfStudy | null; onClose: () => void; onDone: (m: string) => void }) {
    const refresh = useRefreshStructure();
    const [name, setName] = useState(field?.name ?? '');
    const [level, setLevel] = useState<StudyLevel>(field?.level ?? 'FIRST_CYCLE');
    const [mode, setMode] = useState<StudyMode>(field?.mode ?? 'FULL_TIME');
    const [semesters, setSemesters] = useState(String(field?.semestersCount ?? TYPICAL_SEMESTERS.FIRST_CYCLE));
    const [confirmDelete, setConfirmDelete] = useState(false);

    const save = useMutation({
        mutationFn: () =>
            api<FieldOfStudy>(field ? `/api/dean-office/fields-of-study/${encodeURIComponent(field.id)}` : '/api/dean-office/fields-of-study', {
                method: field ? 'PUT' : 'POST',
                body: JSON.stringify({ name, level, mode, semestersCount: Number(semesters) }),
            }),
        onSuccess: async (saved) => {
            await refresh();
            onDone(field ? `Zapisano kierunek ${fieldLabel(saved)}.` : `Dodano kierunek ${fieldLabel(saved)}.`);
        },
    });
    const remove = useMutation({
        mutationFn: () => api(`/api/dean-office/fields-of-study/${encodeURIComponent(field!.id)}`, { method: 'DELETE' }),
        onSuccess: async () => {
            await refresh();
            onDone(`Usunięto kierunek ${fieldLabel(field!)}.`);
        },
    });
    const error = save.error ?? remove.error;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        remove.reset();
        save.mutate();
    }

    return (
        <Dialog open wide onClose={onClose} title={field ? `Kierunek ${field.name}` : 'Nowy kierunek'}>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_1fr]">
                    <TextField label="Nazwa" required maxLength={200} autoFocus value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    <Select
                        label="Stopień"
                        required
                        value={level}
                        onChange={(e) => {
                            const next = e.currentTarget.value as StudyLevel;
                            setLevel(next);
                            if (!field) setSemesters(String(TYPICAL_SEMESTERS[next]));
                        }}
                    >
                        {(Object.keys(LEVEL_LABELS) as StudyLevel[]).map((l) => (
                            <option key={l} value={l}>
                                {LEVEL_LABELS[l]}
                            </option>
                        ))}
                    </Select>
                    <Select label="Forma" required value={mode} onChange={(e) => setMode(e.currentTarget.value as StudyMode)}>
                        {(Object.keys(MODE_LABELS) as StudyMode[]).map((m) => (
                            <option key={m} value={m}>
                                {MODE_LABELS[m]}
                            </option>
                        ))}
                    </Select>
                    <TextField
                        label="Semestry"
                        type="number"
                        required
                        min={1}
                        max={12}
                        value={semesters}
                        onChange={(e) => setSemesters(e.currentTarget.value)}
                    />
                </div>
                <p className="text-sm text-muted">
                    Kierunku nie da się skrócić poniżej semestru, na którym ma przedmioty lub studentów. Usunąć można tylko
                    kierunek bez przedmiotów, studentów i ogłoszeń.
                </p>
                {error && <Alert>{errorMessage(error)}</Alert>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {field && !confirmDelete && (
                        <Button type="button" variant="secondary" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                            Usuń kierunek
                        </Button>
                    )}
                    {confirmDelete && (
                        <span className="mr-auto flex flex-wrap items-center gap-2">
                            <span className="text-sm">Usunąć kierunek?</span>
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
                        {field ? 'Zapisz zmiany' : 'Dodaj kierunek'}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
