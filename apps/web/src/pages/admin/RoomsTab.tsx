import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client';
import type { Room } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';

const ROOMS_KEY = ['rooms'];

interface RoomFields {
    building: string;
    number: string;
    capacity: string;
}

const body = ({ building, number, capacity }: RoomFields) =>
    JSON.stringify({ building, number, capacity: capacity ? Number(capacity) : null });

/** Sale wspólne dla całej uczelni – dziekanaty wybierają je w planie zajęć. */
export function RoomsTab() {
    const rooms = useQuery({ queryKey: ROOMS_KEY, queryFn: () => api<Room[]>('/api/rooms') });
    const [editing, setEditing] = useState<Room | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    return (
        <QueryState query={rooms}>
            {(list) => (
                <div className="flex flex-col gap-4">
                    <NewRoomForm buildings={[...new Set(list.map((r) => r.building))]} onAdded={setNotice} />
                    {notice && <Alert variant="success">{notice}</Alert>}
                    <Panel title="Sale" flush aside={<span className="text-sm">{list.length}</span>}>
                        {list.length === 0 ? (
                            <p className="px-4 py-6 text-muted">Nie ma jeszcze sal. Dodaj pierwszą, żeby dziekanat mógł układać plan.</p>
                        ) : (
                            <Table minWidth={560}>
                                <thead>
                                <tr>
                                    <Th>Budynek</Th>
                                    <Th>Sala</Th>
                                    <Th className="text-right">Miejsca</Th>
                                    <Th />
                                </tr>
                                </thead>
                                <tbody>
                                {list.map((room) => (
                                    <Tr key={room.id}>
                                        <Td>{room.building}</Td>
                                        <Td className="font-semibold">{room.number}</Td>
                                        <Td className="text-right">
                                            {room.capacity ?? <span className="text-muted">bez limitu</span>}
                                        </Td>
                                        <Td className="text-right whitespace-nowrap">
                                            <Link
                                                to={`/admin/audit?entityType=room&entityId=${room.id}`}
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
                                                    setEditing(room);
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
                        <RoomDialog
                            room={editing}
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

/**
 * Dodawanie seriami: po zapisie budynek i liczba miejsc zostają, czyści się tylko numer,
 * a kursor wraca do niego – kolejną salę w tym samym budynku wpisuje się od razu.
 */
function NewRoomForm({ buildings, onAdded }: { buildings: string[]; onAdded: (message: string) => void }) {
    const queryClient = useQueryClient();
    const listId = useId();
    const form = useRef<HTMLFormElement>(null);
    const [fields, setFields] = useState<RoomFields>({ building: '', number: '', capacity: '' });
    const set = (key: keyof RoomFields) => (value: string) => setFields((f) => ({ ...f, [key]: value }));

    const create = useMutation({
        mutationFn: () => api<Room>('/api/admin/rooms', { method: 'POST', body: body(fields) }),
        onSuccess: async (room) => {
            await queryClient.invalidateQueries({ queryKey: ROOMS_KEY });
            onAdded(`Dodano salę ${room.number} (${room.building}).`);
            setFields((f) => ({ ...f, number: '' }));
            form.current?.querySelector<HTMLInputElement>('input[name="number"]')?.focus();
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        create.mutate();
    }

    return (
        <Panel title="Nowa sala">
            <form ref={form} onSubmit={handleSubmit} className="flex flex-col gap-3">
                <div className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_1fr_auto]">
                    <TextField
                        label="Budynek"
                        required
                        maxLength={50}
                        list={listId}
                        autoComplete="off"
                        value={fields.building}
                        onChange={(e) => set('building')(e.currentTarget.value)}
                    />
                    <datalist id={listId}>
                        {buildings.map((b) => (
                            <option key={b} value={b} />
                        ))}
                    </datalist>
                    <TextField
                        label="Numer sali"
                        name="number"
                        required
                        maxLength={20}
                        autoComplete="off"
                        value={fields.number}
                        onChange={(e) => set('number')(e.currentTarget.value)}
                    />
                    <TextField
                        label="Miejsca"
                        type="number"
                        min={1}
                        max={1000}
                        value={fields.capacity}
                        onChange={(e) => set('capacity')(e.currentTarget.value)}
                    />
                    <Button type="submit" loading={create.isPending}>
                        Dodaj salę
                    </Button>
                </div>
                <p className="text-sm text-muted">Puste „Miejsca” – sala bez limitu, np. aula. Plan nie przydzieli grupy do mniejszej sali.</p>
                {create.isError && <Alert>{errorMessage(create.error)}</Alert>}
            </form>
        </Panel>
    );
}

function RoomDialog({ room, onClose, onDone }: { room: Room; onClose: () => void; onDone: (message: string) => void }) {
    const queryClient = useQueryClient();
    const [fields, setFields] = useState<RoomFields>({
        building: room.building,
        number: room.number,
        capacity: room.capacity === null ? '' : String(room.capacity),
    });
    const [confirmDelete, setConfirmDelete] = useState(false);
    const set = (key: keyof RoomFields) => (value: string) => setFields((f) => ({ ...f, [key]: value }));
    const id = encodeURIComponent(room.id);

    const save = useMutation({
        mutationFn: () => api<Room>(`/api/admin/rooms/${id}`, { method: 'PUT', body: body(fields) }),
        onSuccess: async (saved) => {
            await queryClient.invalidateQueries({ queryKey: ROOMS_KEY });
            onDone(`Zapisano salę ${saved.number} (${saved.building}).`);
        },
    });
    const remove = useMutation({
        mutationFn: () => api(`/api/admin/rooms/${id}`, { method: 'DELETE' }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ROOMS_KEY });
            onDone(`Usunięto salę ${room.number} (${room.building}).`);
        },
    });
    const error = save.error ?? remove.error;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        remove.reset();
        save.mutate();
    }

    return (
        <Dialog open wide onClose={onClose} title={`Sala ${room.number} (${room.building})`}>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                    <TextField label="Budynek" required maxLength={50} value={fields.building} onChange={(e) => set('building')(e.currentTarget.value)} />
                    <TextField label="Numer sali" required maxLength={20} value={fields.number} onChange={(e) => set('number')(e.currentTarget.value)} />
                    <TextField
                        label="Miejsca"
                        type="number"
                        min={1}
                        max={1000}
                        value={fields.capacity}
                        onChange={(e) => set('capacity')(e.currentTarget.value)}
                    />
                </div>
                <p className="text-sm text-muted">
                    Mniejszej liczby miejsc nie da się zapisać, jeśli w tej sali ma zajęcia większa grupa. Usunąć można
                    tylko salę, której nie ma w planie ani w dzienniku obecności.
                </p>
                {error && <Alert>{errorMessage(error)}</Alert>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {confirmDelete ? (
                        <span className="mr-auto flex flex-wrap items-center gap-2">
                            <span className="text-sm">Usunąć salę?</span>
                            <Button type="button" variant="secondary" loading={remove.isPending} onClick={() => remove.mutate()}>
                                Tak, usuń
                            </Button>
                            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(false)}>
                                Nie
                            </Button>
                        </span>
                    ) : (
                        <Button type="button" variant="secondary" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                            Usuń salę
                        </Button>
                    )}
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="submit" loading={save.isPending} disabled={remove.isPending}>
                        Zapisz zmiany
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
