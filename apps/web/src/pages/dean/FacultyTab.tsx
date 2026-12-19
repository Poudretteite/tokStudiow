import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import type { Faculty } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { useFaculty, useRefreshStructure } from './structure';

/** Nazwa i skrót własnego wydziału. Nowe wydziały zakłada administrator. */
export function FacultyTab({ facultyId }: { facultyId: string }) {
    const faculty = useFaculty(facultyId);
    return <QueryState query={faculty}>{(f) => <FacultyForm key={f.id + f.name + f.shortName} faculty={f} />}</QueryState>;
}

function FacultyForm({ faculty }: { faculty: Faculty }) {
    const refresh = useRefreshStructure();
    const [name, setName] = useState(faculty.name);
    const [shortName, setShortName] = useState(faculty.shortName);
    const [saved, setSaved] = useState(false);

    const save = useMutation({
        mutationFn: () => api<Faculty>('/api/dean-office/faculty', { method: 'PUT', body: JSON.stringify({ name, shortName }) }),
        onSuccess: async () => {
            setSaved(true);
            await refresh();
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setSaved(false);
        save.mutate();
    }

    return (
        <Panel title="Dane wydziału">
            <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[3fr_1fr]">
                    <TextField label="Nazwa" required maxLength={200} value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    <TextField label="Skrót" required maxLength={20} value={shortName} onChange={(e) => setShortName(e.currentTarget.value)} />
                </div>
                <p className="text-sm text-muted">Nazwa i skrót pojawiają się w ogłoszeniach dla wydziału i na listach grup.</p>
                {saved && <Alert variant="success">Zapisano dane wydziału.</Alert>}
                {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
                <div>
                    <Button type="submit" loading={save.isPending}>
                        Zapisz zmiany
                    </Button>
                </div>
            </form>
        </Panel>
    );
}
