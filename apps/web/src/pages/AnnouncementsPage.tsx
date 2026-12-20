import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Announcement, AnnouncementTarget } from '@tokstudiow/shared/api/types';
import { useAuth } from '../auth/AuthContext';
import { AnnouncementList, ContentField } from '../components/AnnouncementList';
import { PageHeader } from '../components/PageHeader';
import { Panel } from '../components/Panel';
import { QueryState } from '../components/QueryState';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { ANNOUNCEMENTS_KEY, sortTargets, targetLabel } from '@tokstudiow/shared/lib/announcements';

/** Ogłoszenia: tablica dla każdego, a dla prowadzących, dziekanatu i administratora – także pisanie. */
export function AnnouncementsPage() {
    const { user } = useAuth();
    const feed = useQuery({ queryKey: ANNOUNCEMENTS_KEY, queryFn: () => api<Announcement[]>('/api/announcements') });
    const canWrite = user !== null && user.role !== 'STUDENT';

    return (
        <>
            <PageHeader title="Ogłoszenia" crumbs={[{ label: 'Ogłoszenia' }]} />
            <div className="flex flex-col gap-6">
                {canWrite && <NewAnnouncement />}
                <Panel title="Tablica">
                    <QueryState query={feed}>{(items) => <AnnouncementList items={items} />}</QueryState>
                </Panel>
            </div>
        </>
    );
}

function NewAnnouncement() {
    const queryClient = useQueryClient();
    const targets = useQuery({
        queryKey: ['announcements', 'targets'],
        queryFn: () => api<AnnouncementTarget[]>('/api/announcements/targets'),
    });
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [notice, setNotice] = useState<string | null>(null);

    const options = sortTargets(targets.data ?? []);
    const keyOf = (t: AnnouncementTarget) => `${t.type}:${t.id ?? ''}`;
    // jedyny możliwy odbiorca jest wybrany od razu
    const chosen = options.length === 1 ? options : options.filter((t) => picked.has(keyOf(t)));
    const allPicked = options.length > 0 && chosen.length === options.length;

    function toggle(key: string) {
        setPicked((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    }

    const publish = useMutation({
        mutationFn: () =>
            api<Announcement[]>('/api/announcements/batch', {
                method: 'POST',
                body: JSON.stringify({
                    title,
                    content,
                    targets: chosen.map((t) => ({ targetType: t.type, targetId: t.id })),
                }),
            }),
        onSuccess: async (created) => {
            await queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY });
            setNotice(
                created.length === 1
                    ? `Opublikowano ogłoszenie dla: ${targetLabel(created[0].target)}.`
                    : `Opublikowano ogłoszenie dla ${created.length} odbiorców.`,
            );
            setTitle('');
            setContent('');
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setNotice(null);
        publish.mutate();
    }

    return (
        <Panel title="Nowe ogłoszenie">
            <QueryState query={targets}>
                {() =>
                    options.length === 0 ? (
                        <p className="text-muted">Nie masz w tym semestrze grup, do których możesz pisać.</p>
                    ) : (
                        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                            {options.length === 1 ? (
                                <p className="text-sm">
                                    <span className="font-semibold">Do kogo:</span> {targetLabel(options[0])}
                                </p>
                            ) : (
                                <fieldset className="flex flex-col gap-2">
                                    <legend className="mb-1 text-sm font-semibold">
                                        Do kogo <span aria-hidden="true" className="text-red-700">*</span>
                                        <span className="ml-2 font-normal text-muted">
                                            możesz zaznaczyć kilku odbiorców – każdy dostanie to samo ogłoszenie
                                        </span>
                                    </legend>
                                    <label className="flex items-center gap-2 text-sm">
                                        <input
                                            type="checkbox"
                                            checked={allPicked}
                                            onChange={() =>
                                                setPicked(allPicked ? new Set() : new Set(options.map(keyOf)))
                                            }
                                            className="accent-navy"
                                        />
                                        <span className="font-semibold">Zaznacz wszystkie</span>
                                    </label>
                                    <div className="grid max-h-60 gap-1 overflow-y-auto rounded-sm border border-line p-2 sm:grid-cols-2">
                                        {options.map((t) => (
                                            <label key={keyOf(t)} className="flex items-center gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    checked={picked.has(keyOf(t))}
                                                    onChange={() => toggle(keyOf(t))}
                                                    className="accent-navy"
                                                />
                                                {targetLabel(t)}
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                            )}
                            <TextField
                                label="Tytuł"
                                required
                                maxLength={200}
                                value={title}
                                onChange={(e) => setTitle(e.currentTarget.value)}
                            />
                            <ContentField value={content} onChange={setContent} />
                            {notice && <Alert variant="success">{notice}</Alert>}
                            {publish.isError && <Alert>{errorMessage(publish.error)}</Alert>}
                            <div>
                                <Button
                                    type="submit"
                                    loading={publish.isPending}
                                    disabled={chosen.length === 0 || !title.trim() || !content.trim()}
                                >
                                    {chosen.length > 1 ? `Opublikuj (${chosen.length} odbiorców)` : 'Opublikuj'}
                                </Button>
                            </div>
                        </form>
                    )
                }
            </QueryState>
        </Panel>
    );
}
