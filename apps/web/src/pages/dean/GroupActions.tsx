import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, api } from '../../api/client';
import type { ClassGroup, Lecturer, RosterEntry } from '@tokstudiow/shared/api/types';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/Select';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { conflictText } from '@tokstudiow/shared/lib/schedule';

/** Przyciski „Zmień grupę” i „Usuń grupę” pod nagłówkiem grupy w dziekanacie. */
export function GroupActions({ group, enrolled }: { group: ClassGroup; enrolled: number | null }) {
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    return (
        <div className="mb-6 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" className="px-3 py-1 text-sm" onClick={() => setEditing(true)}>
                Zmień grupę
            </Button>
            {enrolled === 0 && (
                <Button type="button" variant="secondary" className="px-3 py-1 text-sm" onClick={() => setDeleting(true)}>
                    Usuń grupę
                </Button>
            )}
            {editing && <EditGroupDialog group={group} onClose={() => setEditing(false)} />}
            {deleting && <DeleteGroupDialog group={group} onClose={() => setDeleting(false)} />}
        </div>
    );
}

function EditGroupDialog({ group, onClose }: { group: ClassGroup; onClose: () => void }) {
    const queryClient = useQueryClient();
    const lecturers = useQuery({
        queryKey: ['dean', 'lecturers'],
        queryFn: () => api<Lecturer[]>('/api/dean-office/lecturers'),
    });
    const [lecturerId, setLecturerId] = useState(group.lecturerId);
    const [number, setNumber] = useState(String(group.groupNumber));
    const [capacity, setCapacity] = useState(group.capacity === null ? '' : String(group.capacity));

    const save = useMutation({
        mutationFn: () =>
            api<ClassGroup>(`/api/dean-office/groups/${encodeURIComponent(group.id)}`, {
                method: 'PUT',
                body: JSON.stringify({
                    lecturerId,
                    groupNumber: Number(number),
                    capacity: capacity.trim() === '' ? null : Number(capacity),
                }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['dean'] });
            onClose();
        },
    });
    const conflicts = save.error instanceof ApiError ? save.error.conflicts : [];

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        save.mutate();
    }

    return (
        <Dialog open onClose={onClose} title="Zmiana grupy">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <Select label="Prowadzący" required value={lecturerId} onChange={(e) => setLecturerId(e.currentTarget.value)}>
                    {(lecturers.data ?? []).map((l) => (
                        <option key={l.id} value={l.id}>
                            {l.academicTitle ? `${l.academicTitle} ` : ''}
                            {l.firstName} {l.lastName}
                        </option>
                    ))}
                    {!lecturers.data?.some((l) => l.id === group.lecturerId) && (
                        <option value={group.lecturerId}>
                            {group.lecturerFirstName} {group.lecturerLastName}
                        </option>
                    )}
                </Select>
                <div className="grid grid-cols-2 gap-4">
                    <TextField
                        label="Numer grupy"
                        type="number"
                        required
                        min={1}
                        max={99}
                        value={number}
                        onChange={(e) => setNumber(e.currentTarget.value)}
                    />
                    <TextField
                        label="Limit miejsc"
                        type="number"
                        min={1}
                        max={500}
                        placeholder="bez limitu"
                        value={capacity}
                        onChange={(e) => setCapacity(e.currentTarget.value)}
                    />
                </div>
                <p className="text-sm text-muted">
                    Przedmiot i semestr się nie zmieniają. Nowy prowadzący nie może mieć innych zajęć w terminach tej
                    grupy, a limit miejsc nie może być mniejszy niż liczba zapisanych ani większy niż sale z planu.
                </p>
                {save.isError && (
                    <Alert>
                        {errorMessage(save.error)}
                        {conflicts.length > 0 && (
                            <ul className="mt-1 list-disc pl-5">
                                {conflicts.map((c, i) => (
                                    <li key={i}>{conflictText(c)}</li>
                                ))}
                            </ul>
                        )}
                    </Alert>
                )}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="submit" loading={save.isPending}>
                        Zapisz zmiany
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}

function DeleteGroupDialog({ group, onClose }: { group: ClassGroup; onClose: () => void }) {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const remove = useMutation({
        mutationFn: () => api(`/api/dean-office/groups/${encodeURIComponent(group.id)}`, { method: 'DELETE' }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['dean'] });
            navigate('/dean/groups', { replace: true });
        },
    });

    return (
        <Dialog open onClose={onClose} title="Usunięcie grupy">
            <div className="flex flex-col gap-4">
                <p>
                    Usunąć grupę <strong>{group.groupNumber}</strong> ({group.courseName})? W grupie nie ma studentów.
                </p>
                <p className="text-sm text-muted">
                    Razem z grupą znikną jej terminy w planie, elementy zaliczenia, zajęcia i ogłoszenia. Usunięcie trafi do
                    dziennika zdarzeń.
                </p>
                {remove.isError && <Alert>{errorMessage(remove.error)}</Alert>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="button" autoFocus loading={remove.isPending} onClick={() => remove.mutate()}>
                        Usuń grupę
                    </Button>
                </div>
            </div>
        </Dialog>
    );
}

/** Potwierdzenie wypisania studenta z grupy. */
export function UnenrollDialog({
    group,
    student,
    onClose,
    onDone,
}: {
    group: ClassGroup;
    student: RosterEntry;
    onClose: () => void;
    onDone: (text: string) => void;
}) {
    const queryClient = useQueryClient();
    const remove = useMutation({
        mutationFn: () =>
            api(
                `/api/dean-office/groups/${encodeURIComponent(group.id)}/enrollments/${encodeURIComponent(student.enrollmentId)}`,
                { method: 'DELETE' },
            ),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['groups', encodeURIComponent(group.id), 'students'] });
            await queryClient.invalidateQueries({ queryKey: ['dean'] });
            onDone(`Wypisano z grupy: ${student.firstName} ${student.lastName}.`);
            onClose();
        },
    });

    return (
        <Dialog open onClose={onClose} title="Wypisanie z grupy">
            <div className="flex flex-col gap-4">
                <p>
                    Wypisać <strong>
                        {student.firstName} {student.lastName}
                    </strong>{' '}
                    ({student.albumNumber}) z tej grupy?
                </p>
                <p className="text-sm text-muted">
                    Studenta z ocenami w tej grupie nie da się wypisać. Jego obecności zostaną usunięte razem z zapisem, a
                    wypisanie trafi do dziennika zdarzeń.
                </p>
                {remove.isError && <Alert>{errorMessage(remove.error)}</Alert>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    <Button type="button" autoFocus loading={remove.isPending} onClick={() => remove.mutate()}>
                        Wypisz
                    </Button>
                </div>
            </div>
        </Dialog>
    );
}
