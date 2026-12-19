import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { Faculty } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';

/**
 * Wydziały uczelni. Administrator je zakłada (a potem konta dziekanatu), dalej strukturą
 * wydziału – kierunkami i przedmiotami – zajmuje się jego dziekanat.
 */
export function FacultiesTab() {
    const faculties = useQuery({ queryKey: ['faculties'], queryFn: () => api<Faculty[]>('/api/faculties') });
    const [editing, setEditing] = useState<Faculty | 'new' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    return (
        <QueryState query={faculties}>
            {(list) => (
                <div className="flex flex-col gap-4">
                    {notice && <Alert variant="success">{notice}</Alert>}
                    <Panel
                        title="Wydziały"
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
                                Dodaj wydział
                            </Button>
                        }
                    >
                        {list.length === 0 ? (
                            <p className="px-4 py-6 text-muted">Nie ma jeszcze wydziałów. Dodaj pierwszy, a potem konto jego dziekanatu.</p>
                        ) : (
                            <Table minWidth={560}>
                                <thead>
                                <tr>
                                    <Th>Wydział</Th>
                                    <Th>Skrót</Th>
                                    <Th />
                                </tr>
                                </thead>
                                <tbody>
                                {list.map((f) => (
                                    <Tr key={f.id}>
                                        <Td className="font-semibold">{f.name}</Td>
                                        <Td>{f.shortName}</Td>
                                        <Td className="text-right whitespace-nowrap">
                                            <Link
                                                to={`/admin/audit?entityType=faculty&entityId=${f.id}`}
                                                className="mr-3 text-sm font-semibold text-navy underline-offset-2 hover:underline"
                                            >
                                                Historia
                                            </Link>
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
                    <p className="text-sm text-muted">Kierunki i przedmioty wydziału prowadzi jego dziekanat.</p>
                    {editing && (
                        <FacultyDialog
                            faculty={editing === 'new' ? null : editing}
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

function FacultyDialog({ faculty, onClose, onDone }: { faculty: Faculty | null; onClose: () => void; onDone: (m: string) => void }) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(faculty?.name ?? '');
    const [shortName, setShortName] = useState(faculty?.shortName ?? '');
    const save = useMutation({
        mutationFn: () =>
            api<Faculty>(faculty ? `/api/admin/faculties/${encodeURIComponent(faculty.id)}` : '/api/admin/faculties', {
                method: faculty ? 'PUT' : 'POST',
                body: JSON.stringify({ name, shortName }),
            }),
        onSuccess: async (saved) => {
            await queryClient.invalidateQueries({ queryKey: ['faculties'] });
            onDone(faculty ? `Zapisano wydział ${saved.shortName}.` : `Dodano wydział ${saved.shortName}.`);
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        save.mutate();
    }

    return (
        <Dialog open wide onClose={onClose} title={faculty ? `Wydział ${faculty.shortName}` : 'Nowy wydział'}>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[3fr_1fr]">
                    <TextField label="Nazwa" required maxLength={200} autoFocus value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    <TextField label="Skrót" required maxLength={20} value={shortName} onChange={(e) => setShortName(e.currentTarget.value)} />
                </div>
                {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="submit" loading={save.isPending}>
                        {faculty ? 'Zapisz zmiany' : 'Dodaj wydział'}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
