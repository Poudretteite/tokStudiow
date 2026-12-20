import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../api/client';
import type { ClassGroup, Course, FacultyGroup, FieldOfStudy, Lecturer } from '@tokstudiow/shared/api/types';
import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Select';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { matchesGroup } from '@tokstudiow/shared/lib/groupSearch';
import { defaultTermId, useAcademicTerms, useFacultyCatalog } from './catalog';

export function DeanGroupsPage() {
    const terms = useAcademicTerms();
    const [chosenTermId, setChosenTermId] = useState<string>();
    const termId = chosenTermId ?? (terms.data ? defaultTermId(terms.data) : undefined);

    return (
        <>
            <PageHeader title="Grupy zajęciowe" crumbs={[{ label: 'Grupy zajęciowe' }]} />
            <QueryState query={terms}>
                {(termList) =>
                    termList.length === 0 || !termId ? (
                        <p className="text-muted">Administrator nie dodał jeszcze semestrów.</p>
                    ) : (
                        <div className="flex flex-col gap-6">
                            <div className="max-w-xs">
                                <Select label="Semestr" value={termId} onChange={(e) => setChosenTermId(e.currentTarget.value)}>
                                    {termList.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.name}
                                            {t.current ? ' (bieżący)' : ''}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <TermGroups termId={termId} />
                        </div>
                    )
                }
            </QueryState>
        </>
    );
}

function TermGroups({ termId }: { termId: string }) {
    const navigate = useNavigate();
    const groups = useQuery({
        queryKey: ['dean', 'groups', termId],
        queryFn: () => api<FacultyGroup[]>(`/api/dean-office/groups?academicTermId=${encodeURIComponent(termId)}`),
    });
    // fraza w adresie: po powrocie z grupy („Wstecz”) lista jest dalej zawężona
    const [params, setParams] = useSearchParams();
    const query = params.get('q') ?? '';
    const setQuery = (text: string) =>
        setParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (text) {
                    next.set('q', text);
                } else {
                    next.delete('q');
                }
                return next;
            },
            { replace: true },
        );

    return (
        <QueryState query={groups}>
            {(list) => {
                const found = list.filter((g) => matchesGroup(g.group, query));
                return (
                    <>
                        <Panel
                            title="Grupy w semestrze"
                            flush
                            aside={list.length > 0 && <span className="text-sm">{query ? `${found.length} z ${list.length}` : list.length}</span>}
                        >
                            {list.length > 0 && (
                                <div className="border-b border-line p-4">
                                    <TextField
                                        label="Szukaj grupy"
                                        type="search"
                                        placeholder="np. bazy lab 2, INF-BD, nazwisko prowadzącego"
                                        autoComplete="off"
                                        value={query}
                                        onChange={(e) => setQuery(e.currentTarget.value)}
                                        onKeyDown={(e) => {
                                            // jedna pasująca grupa – Enter od razu ją otwiera
                                            if (e.key === 'Enter' && found.length === 1) {
                                                navigate(`/dean/groups/${found[0].group.id}`);
                                            }
                                        }}
                                    />
                                    {query && found.length === 1 && (
                                        <p className="mt-1 text-sm text-muted">Enter – otwórz tę grupę.</p>
                                    )}
                                </div>
                            )}
                            {list.length === 0 ? (
                                <p className="p-4 text-muted">W tym semestrze nie ma jeszcze grup. Utwórz pierwszą poniżej.</p>
                            ) : found.length === 0 ? (
                                <p className="p-4 text-muted">Żadna grupa nie pasuje do „{query}”.</p>
                            ) : (
                                <Table minWidth={720}>
                                    <thead>
                                    <tr>
                                        <Th>Przedmiot</Th>
                                        <Th>Forma zajęć</Th>
                                        <Th>Grupa</Th>
                                        <Th>Prowadzący</Th>
                                        <Th className="text-right">Zapisani</Th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {found.map(({ group, enrolledCount }) => (
                                        <Tr key={group.id}>
                                            <Td>
                                                <Link
                                                    to={`/dean/groups/${group.id}`}
                                                    className="font-semibold text-navy underline-offset-2 hover:underline"
                                                >
                                                    {group.courseName}
                                                </Link>
                                                <div className="text-xs text-muted">{group.courseCode}</div>
                                            </Td>
                                            <Td>{COMPONENT_LABELS[group.componentType]}</Td>
                                            <Td>{group.groupNumber}</Td>
                                            <Td>
                                                {group.lecturerFirstName} {group.lecturerLastName}
                                            </Td>
                                            <Td className="text-right">
                                                {enrolledCount}
                                                {group.capacity !== null && <span className="text-muted"> / {group.capacity}</span>}
                                            </Td>
                                        </Tr>
                                    ))}
                                    </tbody>
                                </Table>
                            )}
                        </Panel>
                        <NewGroupForm termId={termId} groups={list.map((g) => g.group)} />
                    </>
                );
            }}
        </QueryState>
    );
}

interface ComponentOption {
    id: string;
    course: Course;
    label: string;
}

/**
 * Nowa grupa lub kilka naraz: numery podpowiadają się same (kolejne wolne), po utworzeniu od razu
 * przechodzimy do zapisów (przy kilku grupach – do pierwszej, skąd można rozdzielić studentów po równo).
 */
function NewGroupForm({ termId, groups }: { termId: string; groups: ClassGroup[] }) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const catalog = useFacultyCatalog(user?.facultyId ?? null);
    const lecturers = useQuery({
        queryKey: ['dean', 'lecturers'],
        queryFn: () => api<Lecturer[]>('/api/dean-office/lecturers'),
    });

    const [componentId, setComponentId] = useState('');
    const [lecturerId, setLecturerId] = useState('');
    const [groupNumber, setGroupNumber] = useState('');
    const [capacity, setCapacity] = useState('');
    const [count, setCount] = useState('1');
    const many = Number(count) > 1;

    const options = byField(catalog.data?.fields ?? [], catalog.data?.courses ?? []);
    const chosen = options.flatMap((o) => o.options).find((o) => o.id === componentId);
    const usedNumbers = chosen
        ? groups
              .filter((g) => g.courseId === chosen.course.id && g.componentType === componentTypeOf(chosen))
              .map((g) => g.groupNumber)
        : [];
    const nextNumber = String(firstFree(usedNumbers));

    const create = useMutation({
        mutationFn: async () => {
            const common = {
                courseComponentId: componentId,
                academicTermId: termId,
                lecturerId,
                capacity: capacity ? Number(capacity) : null,
            };
            if (many) {
                const created = await api<ClassGroup[]>('/api/dean-office/groups/batch', {
                    method: 'POST',
                    body: JSON.stringify({ ...common, count: Number(count) }),
                });
                return created[0];
            }
            return api<ClassGroup>('/api/dean-office/groups', {
                method: 'POST',
                body: JSON.stringify({ ...common, groupNumber: Number(groupNumber || nextNumber) }),
            });
        },
        onSuccess: async (group) => {
            await queryClient.invalidateQueries({ queryKey: ['dean', 'groups'] });
            navigate(`/dean/groups/${group.id}`);
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        create.mutate();
    }

    return (
        <Panel title="Nowa grupa">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-4 md:grid-cols-[2fr_1.5fr_0.7fr_0.7fr_0.7fr]">
                    <Select label="Zajęcia" required value={componentId} onChange={(e) => setComponentId(e.currentTarget.value)}>
                        <option value="">wybierz</option>
                        {options.map((field) => (
                            <optgroup key={field.name} label={field.name}>
                                {field.options.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                    </Select>
                    <Select label="Prowadzący" required value={lecturerId} onChange={(e) => setLecturerId(e.currentTarget.value)}>
                        <option value="">wybierz</option>
                        {lecturers.data?.map((l) => (
                            <option key={l.id} value={l.id}>
                                {l.lastName} {l.firstName}
                                {l.academicTitle ? `, ${l.academicTitle}` : ''}
                            </option>
                        ))}
                    </Select>
                    <TextField
                        label="Liczba grup"
                        type="number"
                        min={1}
                        max={20}
                        required
                        value={count}
                        onChange={(e) => setCount(e.currentTarget.value)}
                    />
                    <TextField
                        label="Numer grupy"
                        type="number"
                        min={1}
                        max={99}
                        placeholder={many ? 'auto' : nextNumber}
                        disabled={many}
                        value={many ? '' : groupNumber}
                        onChange={(e) => setGroupNumber(e.currentTarget.value)}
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
                {chosen && (
                    <p className="text-sm text-muted">
                        {many
                            ? `Powstanie ${count} ${groupsWord(Number(count))} z kolejnymi wolnymi numerami, z tym samym prowadzącym i limitem. Po utworzeniu przejdziesz do pierwszej z nich – tam możesz od razu rozdzielić studentów po równo między wszystkie grupy.`
                            : `Numer grupy pozostaw pusty, aby nadać kolejny wolny (${nextNumber}). Po utworzeniu przejdziesz do zapisów studentów.`}
                    </p>
                )}
                {create.isError && <Alert>{errorMessage(create.error)}</Alert>}
                <div>
                    <Button type="submit" loading={create.isPending}>
                        {many ? `Utwórz ${count} ${groupsWord(Number(count))}` : 'Utwórz grupę'}
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

function byField(fields: FieldOfStudy[], courses: Course[]) {
    return fields.map((field) => ({
        name: field.name,
        options: courses
            .filter((c) => c.fieldOfStudyId === field.id)
            .sort((a, b) => a.semesterNumber - b.semesterNumber || a.name.localeCompare(b.name, 'pl'))
            .flatMap((course) =>
                course.components.map(
                    (component): ComponentOption => ({
                        id: component.id,
                        course,
                        label: `${course.name}, ${COMPONENT_LABELS[component.type].toLowerCase()} (${course.code}, sem. ${course.semesterNumber})`,
                    }),
                ),
            ),
    }));
}

function componentTypeOf(option: ComponentOption) {
    return option.course.components.find((c) => c.id === option.id)!.type;
}

/** 2 grupy, 5 grup, 12 grup, 22 grupy */
function groupsWord(n: number): string {
    const lastTwo = n % 100;
    const last = n % 10;
    return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'grupy' : 'grup';
}

function firstFree(used: number[]): number {
    let n = 1;
    while (used.includes(n)) {
        n++;
    }
    return n;
}
