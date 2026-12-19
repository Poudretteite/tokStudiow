import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import type { ComponentType, Course, FieldOfStudy, GradingScale } from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/Select';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { fieldLabel, useCourses, useFields, useGradingScales, useRefreshStructure } from './structure';

const TYPES = Object.keys(COMPONENT_LABELS) as ComponentType[];

/** Przedmioty jednego kierunku – kierunek wybiera się nad tabelą. */
export function CoursesTab({ facultyId }: { facultyId: string }) {
    const fields = useFields(facultyId);
    const scales = useGradingScales();
    const [chosen, setChosen] = useState<string | null>(null);

    return (
        <QueryState query={fields}>
            {(list) =>
                list.length === 0 ? (
                    <Alert>Najpierw dodaj kierunek w zakładce „Kierunki” – każdy przedmiot należy do kierunku.</Alert>
                ) : (
                    <QueryState query={scales}>
                        {(scaleList) => {
                            const field = list.find((f) => f.id === chosen) ?? list[0];
                            return (
                                <div className="flex flex-col gap-4">
                                    <div className="max-w-md">
                                        <Select label="Kierunek" value={field.id} onChange={(e) => setChosen(e.currentTarget.value)}>
                                            {list.map((f) => (
                                                <option key={f.id} value={f.id}>
                                                    {fieldLabel(f)}
                                                </option>
                                            ))}
                                        </Select>
                                    </div>
                                    <CourseList key={field.id} field={field} scales={scaleList} />
                                </div>
                            );
                        }}
                    </QueryState>
                )
            }
        </QueryState>
    );
}

function CourseList({ field, scales }: { field: FieldOfStudy; scales: GradingScale[] }) {
    const courses = useCourses(field.id);
    const [editing, setEditing] = useState<Course | 'new' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const passFail = new Set(scales.filter((s) => s.type === 'PASS_FAIL').map((s) => s.id));

    return (
        <QueryState query={courses}>
            {(list) => (
                <>
                    {notice && <Alert variant="success">{notice}</Alert>}
                    <Panel
                        title="Przedmioty"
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
                                Dodaj przedmiot
                            </Button>
                        }
                    >
                        {list.length === 0 ? (
                            <p className="px-4 py-6 text-muted">Kierunek nie ma jeszcze przedmiotów.</p>
                        ) : (
                            <Table minWidth={720}>
                                <thead>
                                <tr>
                                    <Th>Kod</Th>
                                    <Th>Przedmiot</Th>
                                    <Th className="text-right">Semestr</Th>
                                    <Th className="text-right">ECTS</Th>
                                    <Th>Formy zajęć</Th>
                                    <Th />
                                </tr>
                                </thead>
                                <tbody>
                                {list.map((c) => (
                                    <Tr key={c.id}>
                                        <Td className="whitespace-nowrap">{c.code}</Td>
                                        <Td className="font-semibold">{c.name}</Td>
                                        <Td className="text-right">{c.semesterNumber}</Td>
                                        <Td className="text-right">{c.ects}</Td>
                                        <Td>
                                            {c.components
                                                .map((k) => `${COMPONENT_LABELS[k.type]} ${k.hours} h${passFail.has(k.gradingScaleId) ? ' (zal.)' : ''}`)
                                                .join(', ')}
                                        </Td>
                                        <Td className="text-right">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                className="px-3 py-1 text-sm"
                                                onClick={() => {
                                                    setNotice(null);
                                                    setEditing(c);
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
                        <CourseDialog
                            field={field}
                            course={editing === 'new' ? null : editing}
                            scales={scales}
                            onClose={() => setEditing(null)}
                            onDone={(message) => {
                                setEditing(null);
                                setNotice(message);
                            }}
                        />
                    )}
                </>
            )}
        </QueryState>
    );
}

interface ComponentDraft {
    on: boolean;
    hours: string;
    scaleId: string;
}

function initialComponents(course: Course | null, scales: GradingScale[]): Record<ComponentType, ComponentDraft> {
    const numeric = scales.find((s) => s.type === 'NUMERIC')?.id ?? scales[0]?.id ?? '';
    const drafts = {} as Record<ComponentType, ComponentDraft>;
    for (const type of TYPES) {
        const existing = course?.components.find((c) => c.type === type);
        drafts[type] = existing
            ? { on: true, hours: String(existing.hours), scaleId: existing.gradingScaleId }
            : { on: course === null && type === 'LECTURE', hours: '30', scaleId: numeric };
    }
    return drafts;
}

interface CourseDialogProps {
    field: FieldOfStudy;
    course: Course | null;
    scales: GradingScale[];
    onClose: () => void;
    onDone: (message: string) => void;
}

/**
 * Przedmiot z formami zajęć. Każda forma to wiersz: zaznaczenie, liczba godzin i skala ocen.
 * Formy, do których są już grupy, serwer pozwala tylko poprawić (godziny).
 */
function CourseDialog({ field, course, scales, onClose, onDone }: CourseDialogProps) {
    const refresh = useRefreshStructure();
    const [code, setCode] = useState(course?.code ?? '');
    const [name, setName] = useState(course?.name ?? '');
    const [semester, setSemester] = useState(String(course?.semesterNumber ?? 1));
    const [ects, setEcts] = useState(String(course?.ects ?? 5));
    const [parts, setParts] = useState(() => initialComponents(course, scales));
    const [confirmDelete, setConfirmDelete] = useState(false);
    const setPart = (type: ComponentType, change: Partial<ComponentDraft>) =>
        setParts((p) => ({ ...p, [type]: { ...p[type], ...change } }));
    const chosen = TYPES.filter((t) => parts[t].on);

    const save = useMutation({
        mutationFn: () =>
            api<Course>(course ? `/api/dean-office/courses/${encodeURIComponent(course.id)}` : '/api/dean-office/courses', {
                method: course ? 'PUT' : 'POST',
                body: JSON.stringify({
                    fieldOfStudyId: field.id,
                    code,
                    name,
                    ects: Number(ects),
                    semesterNumber: Number(semester),
                    components: chosen.map((t) => ({ type: t, hours: Number(parts[t].hours), gradingScaleId: parts[t].scaleId })),
                }),
            }),
        onSuccess: async (saved) => {
            await refresh();
            onDone(course ? `Zapisano przedmiot ${saved.code} ${saved.name}.` : `Dodano przedmiot ${saved.code} ${saved.name}.`);
        },
    });
    const remove = useMutation({
        mutationFn: () => api(`/api/dean-office/courses/${encodeURIComponent(course!.id)}`, { method: 'DELETE' }),
        onSuccess: async () => {
            await refresh();
            onDone(`Usunięto przedmiot ${course!.code} ${course!.name}.`);
        },
    });
    const error = save.error ?? remove.error;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        remove.reset();
        save.mutate();
    }

    return (
        <Dialog open wide onClose={onClose} title={course ? `Przedmiot ${course.code}` : `Nowy przedmiot – ${field.name}`}>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
                    <TextField label="Kod" required maxLength={30} autoFocus autoComplete="off" value={code} onChange={(e) => setCode(e.currentTarget.value)} />
                    <TextField label="Nazwa" required maxLength={200} value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    <Select label="Semestr" required value={semester} onChange={(e) => setSemester(e.currentTarget.value)}>
                        {Array.from({ length: field.semestersCount }, (_, i) => String(i + 1)).map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </Select>
                    <TextField label="Punkty ECTS" type="number" required min={0} max={60} value={ects} onChange={(e) => setEcts(e.currentTarget.value)} />
                </div>

                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1 text-sm font-semibold">Formy zajęć</legend>
                    <div aria-hidden="true" className="hidden gap-2 text-xs font-semibold text-muted sm:grid sm:grid-cols-[10rem_7rem_1fr]">
                        <span>Forma</span>
                        <span>Godziny</span>
                        <span>Skala ocen</span>
                    </div>
                    {TYPES.map((type) => {
                        const part = parts[type];
                        const inputId = `component-${type}`;
                        return (
                            <div key={type} className="grid items-center gap-2 sm:grid-cols-[10rem_7rem_1fr]">
                                <label htmlFor={inputId} className="flex items-center gap-2">
                                    <input
                                        id={inputId}
                                        type="checkbox"
                                        className="size-4 accent-navy"
                                        checked={part.on}
                                        onChange={(e) => setPart(type, { on: e.currentTarget.checked })}
                                    />
                                    {COMPONENT_LABELS[type]}
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    max={500}
                                    required={part.on}
                                    disabled={!part.on}
                                    aria-label={`${COMPONENT_LABELS[type]} – liczba godzin`}
                                    className="w-full border border-line px-2 py-1 disabled:bg-page disabled:text-muted"
                                    value={part.hours}
                                    onChange={(e) => setPart(type, { hours: e.currentTarget.value })}
                                />
                                <select
                                    disabled={!part.on}
                                    aria-label={`${COMPONENT_LABELS[type]} – skala ocen`}
                                    className="w-full border border-line bg-white px-2 py-1 disabled:bg-page disabled:text-muted"
                                    value={part.scaleId}
                                    onChange={(e) => setPart(type, { scaleId: e.currentTarget.value })}
                                >
                                    {scales.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        );
                    })}
                </fieldset>
                <p className="text-sm text-muted">
                    Gdy do formy zajęć są już grupy, można zmienić tylko liczbę godzin – skala ocen zostaje, a samej formy nie da się
                    usunąć.
                </p>

                {chosen.length === 0 && <Alert>Zaznacz co najmniej jedną formę zajęć.</Alert>}
                {error && <Alert>{errorMessage(error)}</Alert>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {course && !confirmDelete && (
                        <Button type="button" variant="secondary" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                            Usuń przedmiot
                        </Button>
                    )}
                    {confirmDelete && (
                        <span className="mr-auto flex flex-wrap items-center gap-2">
                            <span className="text-sm">Usunąć przedmiot?</span>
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
                    <Button type="submit" loading={save.isPending} disabled={remove.isPending || chosen.length === 0}>
                        {course ? 'Zapisz zmiany' : 'Dodaj przedmiot'}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
