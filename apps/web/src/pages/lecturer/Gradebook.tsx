import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '../../api/client';
import type {
    AssessmentItem,
    ClassGroup,
    FinalGradeSheetRow,
    GradingScale,
    PartialGrade,
    RosterEntry,
} from '@tokstudiow/shared/api/types';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { gradeHint, parseGrade } from '@tokstudiow/shared/i18n/grades';
import { splitAttempts } from '@tokstudiow/shared/lib/attempts';
import { GradeImportDialog } from './GradeImportDialog';
import { useUnsavedChanges } from '../../lib/useUnsavedChanges';
import { pasteColumn } from '../../lib/gradeImport';
import { lecturerMayCorrect, partialGradeDeadline, sessionSummary } from '@tokstudiow/shared/lib/corrections';

export function Gradebook({ group }: { group: ClassGroup }) {
    const groupId = encodeURIComponent(group.id);
    const itemsKey = ['groups', groupId, 'items'];
    const gradesKey = ['lecturer', 'groups', groupId, 'grades'];

    const roster = useQuery({
        queryKey: ['groups', groupId, 'students'],
        queryFn: () => api<RosterEntry[]>(`/api/groups/${groupId}/students`),
    });
    const items = useQuery({
        queryKey: itemsKey,
        queryFn: () => api<AssessmentItem[]>(`/api/groups/${groupId}/assessment-items`),
    });
    const grades = useQuery({
        queryKey: gradesKey,
        queryFn: () => api<PartialGrade[]>(`/api/lecturer/groups/${groupId}/partial-grades`),
    });
    const scales = useQuery({ queryKey: ['grading-scales'], queryFn: () => api<GradingScale[]>('/api/grading-scales') });
    // ten sam klucz co w zakładce ocen końcowych: zatwierdzenie tam od razu blokuje wiersz tutaj
    const finalSheet = useQuery({
        queryKey: ['lecturer', 'groups', groupId, 'final-grade-sheet'],
        queryFn: () => api<FinalGradeSheetRow[]>(`/api/lecturer/groups/${groupId}/final-grade-sheet`),
    });
    const componentScale = scales.data?.find((s) => s.id === group.gradingScaleId);

    return (
        <div className="flex flex-col gap-6">
            <QueryState query={roster}>
                {(students) => (
                    <QueryState query={items}>
                        {(itemList) => (
                            <QueryState query={grades}>
                                {(gradeList) =>
                                    scales.data && finalSheet.data ? (
                                        <GradeTable
                                            group={group}
                                            groupId={groupId}
                                            students={students}
                                            items={itemList}
                                            grades={gradeList}
                                            scales={scales.data}
                                            gradesKey={gradesKey}
                                            locked={lockedEnrollments(finalSheet.data)}
                                        />
                                    ) : null
                                }
                            </QueryState>
                        )}
                    </QueryState>
                )}
            </QueryState>

            <QueryState query={items}>
                {(itemList) =>
                    componentScale ? (
                        <AddItemForm
                            groupId={groupId}
                            items={itemList}
                            queryKey={itemsKey}
                            defaultType={componentScale.type}
                        />
                    ) : null
                }
            </QueryState>
        </div>
    );
}

// tabela: wpisywanie całej kolumny i korekta pojedynczej oceny

/**
 * Osoby z zatwierdzoną oceną końcową: ich oceny cząstkowe są zamknięte (serwer odrzuci i poprawkę,
 * i nową próbę), więc nie podkreślamy ich ocen ani nie dajemy pola do wpisania.
 */
function lockedEnrollments(sheet: FinalGradeSheetRow[]): Set<string> {
    return new Set(sheet.filter((row) => row.grades.some((g) => g.status === 'APPROVED')).map((row) => row.enrollmentId));
}

interface GradeTableProps {
    group: ClassGroup;
    groupId: string;
    students: RosterEntry[];
    items: AssessmentItem[];
    grades: PartialGrade[];
    scales: GradingScale[];
    gradesKey: string[];
    locked: Set<string>;
}

interface CorrectionTarget {
    student: RosterEntry;
    item: AssessmentItem;
    grade: PartialGrade;
}

function GradeTable({ group, groupId, students, items, grades, scales, gradesKey, locked }: GradeTableProps) {
    const queryClient = useQueryClient();
    const [activeItemId, setActiveItemId] = useState<string | null>(null);
    const [editingItem, setEditingItem] = useState<AssessmentItem | null>(null);
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [notice, setNotice] = useState<string | null>(null);
    const [correction, setCorrection] = useState<CorrectionTarget | null>(null);
    const [importing, setImporting] = useState(false);
    const [pasted, setPasted] = useState<string | null>(null);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);
    const saveButton = useRef<HTMLButtonElement>(null);
    // termin korekty zależy od tego, czy ocenę wpisano w sesji, czy w sesji poprawkowej
    const canCorrect = (grade: PartialGrade) =>
        !locked.has(grade.enrollmentId) && lecturerMayCorrect(partialGradeDeadline(group, grade.issuedAt));
    const someLate = grades.some((g) => !locked.has(g.enrollmentId) && !canCorrect(g));
    const someApproved = students.some((s) => locked.has(s.enrollmentId));

    // Każdy element ma własną skalę: ocena 2,0–5,0 albo zal/nzal
    const scaleOf = (item: AssessmentItem) => scales.find((s) => s.id === item.gradingScaleId)!;
    const activeItem = items.find((i) => i.id === activeItemId);
    const activeScale = activeItem ? scaleOf(activeItem) : undefined;

    const parsed = useMemo(
        () =>
            students.map((s) => ({
                student: s,
                value: activeScale ? parseGrade(drafts[s.enrollmentId] ?? '', activeScale) : undefined,
            })),
        [students, drafts, activeScale],
    );
    const toSave = parsed.filter((p) => p.value);
    const hasInvalid = parsed.some((p) => p.value === null);

    const save = useMutation({
        mutationFn: () =>
            api(`/api/lecturer/groups/${groupId}/partial-grades/batch`, {
                method: 'POST',
                body: JSON.stringify({
                    assessmentItemId: activeItemId,
                    entries: toSave.map((p) => ({ enrollmentId: p.student.enrollmentId, gradeValueId: p.value!.id })),
                }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: gradesKey });
            setNotice(`Zapisano oceny: ${toSave.length}.`);
            setActiveItemId(null);
            setDrafts({});
            setPasted(null);
        },
    });
    useUnsavedChanges(activeItemId !== null && Object.values(drafts).some((text) => text.trim() !== ''));

    if (students.length === 0) {
        return <p className="text-muted">Do grupy nie zapisano jeszcze studentów.</p>;
    }
    if (items.length === 0) {
        return <p className="text-muted">Dodaj element zaliczenia, aby wystawiać oceny.</p>;
    }

    function start(itemId: string) {
        setActiveItemId(itemId);
        setDrafts({});
        setPasted(null);
        setNotice(null);
        save.reset();
        requestAnimationFrame(() => inputs.current.find((el) => el && !el.disabled)?.focus());
    }

    function cancel() {
        setActiveItemId(null);
        setDrafts({});
        setPasted(null);
        save.reset();
    }

    function fillEmpty(label: string) {
        setDrafts((current) => {
            const next = { ...current };
            for (const s of students) {
                if (!locked.has(s.enrollmentId) && !next[s.enrollmentId]?.trim()) {
                    next[s.enrollmentId] = label;
                }
            }
            return next;
        });
    }

    // Enter / ↓ – następna osoba, ↑ – poprzednia; Enter w ostatnim wierszu przechodzi do przycisku zapisu
    // zablokowane pola (zatwierdzona ocena końcowa) są pomijane
    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
        const usable = (el: HTMLInputElement | null) => el !== null && !el.disabled;
        if (event.key === 'Enter' || event.key === 'ArrowDown') {
            event.preventDefault();
            const next = inputs.current.slice(index + 1).find(usable);
            if (next) {
                next.focus();
            } else if (event.key === 'Enter') {
                saveButton.current?.focus();
            }
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            inputs.current.slice(0, index).reverse().find(usable)?.focus();
        }
    }

    // kolumna z Excela wklejona w pole: wypełnia kolejne osoby albo – z numerami albumów – właściwe osoby
    function handlePaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
        const result = pasteColumn(event.clipboardData.getData('text'), students, index);
        if (!result) {
            return;
        }
        event.preventDefault();
        const accepted = Object.fromEntries(Object.entries(result.drafts).filter(([id]) => !locked.has(id)));
        const lockedSkipped = Object.keys(result.drafts).length - Object.keys(accepted).length;
        setDrafts((current) => ({ ...current, ...accepted }));
        const count = Object.keys(accepted).length;
        const first = students[index];
        setPasted(
            `Wklejono oceny: ${count}` +
                (result.byAlbum
                    ? ' (dopasowane po numerze albumu)'
                    : `, od osoby: ${first.lastName} ${first.firstName}`) +
                (result.skipped > 0 ? `; pominięte wiersze: ${result.skipped}` : '') +
                (lockedSkipped > 0 ? `; pominięte osoby z zatwierdzoną oceną końcową: ${lockedSkipped}` : '') +
                '. Sprawdź i zapisz.',
        );
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        save.mutate();
    }

    const attemptsFor = (enrollmentId: string, itemId: string) =>
        grades
            .filter((g) => g.enrollmentId === enrollmentId && g.assessmentItemId === itemId)
            .sort((a, b) => a.attempt - b.attempt);

    return (
        <>
            <form onSubmit={handleSubmit}>
                {notice && (
                    <div className="mb-4">
                        <Alert variant="success">{notice}</Alert>
                    </div>
                )}

                <Panel
                    title="Oceny cząstkowe"
                    flush
                    aside={
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={activeItemId !== null}
                            onClick={() => {
                                setNotice(null);
                                setImporting(true);
                            }}
                        >
                            Import z arkusza
                        </Button>
                    }
                >
                    <Table minWidth={240 + items.length * 150}>
                        <thead>
                        <tr>
                            <Th>Student</Th>
                            {items.map((item) => (
                                <Th key={item.id}>
                                    <div>{item.name}</div>
                                    <div className="text-xs font-normal text-muted">
                                        {item.gradingType === 'PASS_FAIL' ? 'zal/nzal' : `ocena, waga ${item.weightPercent}%`}
                                    </div>
                                    {item.id === activeItemId ? (
                                        <div className="mt-1 text-xs font-normal text-navy">{gradeHint(scaleOf(item))}</div>
                                    ) : (
                                        <div className="mt-1 flex gap-3">
                                            <button
                                                type="button"
                                                onClick={() => start(item.id)}
                                                disabled={activeItemId !== null}
                                                className="text-xs font-semibold text-navy underline underline-offset-2 disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
                                            >
                                                Wpisz oceny
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingItem(item)}
                                                disabled={activeItemId !== null}
                                                aria-label={`Zmień element ${item.name}`}
                                                className="text-xs font-normal text-muted underline underline-offset-2 hover:text-navy disabled:cursor-not-allowed disabled:no-underline"
                                            >
                                                Zmień
                                            </button>
                                        </div>
                                    )}
                                </Th>
                            ))}
                        </tr>
                        </thead>
                        <tbody>
                        {students.map((student, index) => (
                            <Tr key={student.enrollmentId}>
                                <Td>
                                    {student.lastName} {student.firstName}
                                    <div className="text-xs text-muted">{student.albumNumber}</div>
                                </Td>
                                {items.map((item) => {
                                    const { current, earlier } = splitAttempts(attemptsFor(student.enrollmentId, item.id));

                                    // Tryb przeglądania: wcześniejsze próby (poprawy) jako oceny, ostatnia się liczy.
                                    // W terminie korekt ostatnią ocenę można kliknąć, żeby poprawić pomyłkę.
                                    if (item.id !== activeItemId) {
                                        const label = current && (
                                            <span className={`font-semibold ${current.passing ? '' : 'text-red-700'}`}>
                                                {current.gradeLabel}
                                            </span>
                                        );
                                        return (
                                            <Td key={item.id}>
                                                {current ? (
                                                    <span className="inline-flex flex-wrap items-baseline gap-x-1">
                                                        {earlier.map((g) => (
                                                            <span
                                                                key={g.id}
                                                                title={`Próba ${g.attempt}`}
                                                                className={`text-sm ${g.passing ? 'text-muted' : 'text-red-700/70'}`}
                                                            >
                                                                {g.gradeLabel} →
                                                            </span>
                                                        ))}
                                                        {correction?.grade.id === current.id ? (
                                                            <InlineCorrection
                                                                groupId={groupId}
                                                                target={correction}
                                                                scale={scaleOf(item)}
                                                                gradesKey={gradesKey}
                                                                onClose={() => setCorrection(null)}
                                                                onCorrected={(label) =>
                                                                    setNotice(
                                                                        `Poprawiono ocenę: ${student.firstName} ${student.lastName}, ${item.name} – ${label}.`,
                                                                    )
                                                                }
                                                            />
                                                        ) : canCorrect(current) ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setNotice(null);
                                                                    setCorrection({ student, item, grade: current });
                                                                }}
                                                                disabled={activeItemId !== null}
                                                                aria-label={`Popraw pomyłkę w ocenie ${current.gradeLabel}: ${student.firstName} ${student.lastName}, ${item.name}`}
                                                                title="Kliknij, aby poprawić błędnie wpisaną ocenę"
                                                                className="cursor-pointer rounded-sm px-1 underline decoration-line decoration-dotted underline-offset-4 hover:bg-page hover:decoration-navy focus-visible:outline-2 focus-visible:outline-navy disabled:cursor-default disabled:no-underline disabled:hover:bg-transparent"
                                                            >
                                                                {label}
                                                            </button>
                                                        ) : (
                                                            <span className="px-1">{label}</span>
                                                        )}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted">–</span>
                                                )}
                                            </Td>
                                        );
                                    }

                                    // Kolumna w trybie wpisywania
                                    const value = parsed[index].value;
                                    return (
                                        <Td key={item.id}>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    ref={(el) => {
                                                        inputs.current[index] = el;
                                                    }}
                                                    value={drafts[student.enrollmentId] ?? ''}
                                                    onChange={(e) => {
                                                        const text = e.currentTarget.value;
                                                        setDrafts((d) => ({ ...d, [student.enrollmentId]: text }));
                                                    }}
                                                    onKeyDown={(e) => handleKeyDown(e, index)}
                                                    onPaste={(e) => handlePaste(e, index)}
                                                    disabled={locked.has(student.enrollmentId)}
                                                    title={
                                                        locked.has(student.enrollmentId)
                                                            ? 'Ocena końcowa zatwierdzona – oceny cząstkowe są zamknięte'
                                                            : undefined
                                                    }
                                                    aria-label={`Ocena: ${student.firstName} ${student.lastName}`}
                                                    aria-invalid={value === null}
                                                    autoComplete="off"
                                                    inputMode={activeScale?.type === 'NUMERIC' ? 'decimal' : 'text'}
                                                    className={`w-16 rounded-sm border px-2 py-1 text-[15px] outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-page ${
                                                        value === null
                                                            ? 'border-red-700 focus:ring-red-700/20'
                                                            : 'border-line focus:border-navy focus:ring-navy/20'
                                                    }`}
                                                />
                                                {value && <span className="text-sm font-semibold">{value.label}</span>}
                                                {locked.has(student.enrollmentId) ? (
                                                    <span className="text-xs text-muted">
                                                        {current ? `${current.gradeLabel}, ` : ''}ocena końcowa zatwierdzona
                                                    </span>
                                                ) : (
                                                    current && <span className="text-xs text-muted">było {current.gradeLabel}</span>
                                                )}
                                            </div>
                                        </Td>
                                    );
                                })}
                            </Tr>
                        ))}
                        </tbody>
                    </Table>

                    {!activeItem && (
                        <p className="border-t border-line px-4 py-2 text-sm text-muted">
                            Pomyłka przy wpisywaniu? Kliknij podkreśloną ocenę, wpisz prawidłową i naciśnij Enter (Esc – anuluj).
                            {someLate && ' Ocen bez podkreślenia nie poprawisz już sam – termin minął, zmiany wprowadza dziekanat.'}
                            {someApproved &&
                                ' Osoby z zatwierdzoną oceną końcową mają zamknięte oceny cząstkowe – zmienia się wtedy ocenę końcową (korekta w zakładce ocen końcowych lub przez dziekanat).'}{' '}
                            {sessionSummary(group, true)} Ocenę z poprawy zaliczenia wpisz przez „Wpisz oceny”, a pojawi się obok
                            poprzedniej.
                        </p>
                    )}

                    {activeItem && activeScale && (
                        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-white px-4 py-3">
                            <Button
                                ref={saveButton}
                                type="submit"
                                loading={save.isPending}
                                disabled={toSave.length === 0 || hasInvalid}
                            >
                                Zapisz oceny ({toSave.length})
                            </Button>
                            <Button type="button" variant="secondary" onClick={cancel}>
                                Anuluj
                            </Button>
                            <label className="flex items-center gap-2 text-sm">
                                Uzupełnij puste:
                                <select
                                    value=""
                                    onChange={(e) => e.currentTarget.value && fillEmpty(e.currentTarget.value)}
                                    className="rounded-sm border border-line bg-white px-2 py-1"
                                >
                                    <option value="">wybierz</option>
                                    {activeScale.values.map((v) => (
                                        <option key={v.id} value={v.label}>
                                            {v.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <p className="w-full text-sm text-muted">
                                {activeItem.name}: wpisz ocenę i naciśnij Enter, aby przejść do następnej osoby, albo wklej kolumnę
                                ocen z Excela (z numerami albumów trafią do właściwych osób). Puste pola zostaną pominięte. Jeśli osoba ma już ocenę, nowa zostanie zapisana jako kolejna próba (poprawa).
                            </p>
                            {pasted && <p className="w-full text-sm font-semibold text-navy">{pasted}</p>}
                            {hasInvalid && <Alert>Popraw oceny zaznaczone na czerwono.</Alert>}
                            {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
                        </div>
                    )}
                </Panel>
            </form>

            {importing && (
                <GradeImportDialog
                    groupId={groupId}
                    students={students}
                    items={items}
                    grades={grades}
                    scales={scales}
                    gradesKey={gradesKey}
                    onClose={() => setImporting(false)}
                    onDone={(text) => setNotice(text)}
                />
            )}
            {editingItem && (
                <ItemDialog
                    groupId={groupId}
                    item={editingItem}
                    items={items}
                    onClose={() => setEditingItem(null)}
                    onDone={(text) => setNotice(text)}
                />
            )}
        </>
    );
}

// korekta błędnie wpisanej oceny – w samej komórce

/**
 * Pole w miejscu oceny: od razu zaznaczona dotychczasowa wartość, Enter zapisuje, Esc anuluje,
 * wyjście z pola bez zmiany też anuluje. Poprawka zastępuje błędną ocenę (dziennik audytu zapisze,
 * kto i kiedy ją zmienił); ocenę z poprawy zaliczenia wpisuje się jako kolejną próbę.
 */
function InlineCorrection({
    groupId,
    target,
    scale,
    gradesKey,
    onClose,
    onCorrected,
}: {
    groupId: string;
    target: CorrectionTarget;
    scale: GradingScale;
    gradesKey: string[];
    onClose: () => void;
    onCorrected: (label: string) => void;
}) {
    const queryClient = useQueryClient();
    const [text, setText] = useState(target.grade.gradeLabel);
    const value = parseGrade(text, scale);
    const unchanged = value?.label === target.grade.gradeLabel;

    const correct = useMutation({
        mutationFn: () =>
            api(`/api/lecturer/groups/${groupId}/partial-grades/${encodeURIComponent(target.grade.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({ gradeValueId: value!.id }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: gradesKey });
            onCorrected(value!.label);
            onClose();
        },
    });

    function commit() {
        if (unchanged || text.trim() === '') {
            onClose();
        } else if (value && !correct.isPending) {
            correct.mutate();
        }
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter') {
            event.preventDefault();
            commit();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
        }
    }

    const invalid = value === null;
    return (
        <span className="inline-flex flex-col gap-1">
            <input
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                value={text}
                onChange={(e) => setText(e.currentTarget.value)}
                onKeyDown={handleKeyDown}
                onBlur={() => (unchanged || text.trim() === '' ? onClose() : undefined)}
                disabled={correct.isPending}
                aria-label={`Prawidłowa ocena: ${target.student.firstName} ${target.student.lastName}, ${target.item.name}`}
                aria-invalid={invalid}
                autoComplete="off"
                inputMode={scale.type === 'NUMERIC' ? 'decimal' : 'text'}
                className={`w-16 rounded-sm border px-2 py-1 text-[15px] outline-none focus:ring-2 ${
                    invalid ? 'border-red-700 focus:ring-red-700/20' : 'border-navy focus:ring-navy/20'
                }`}
            />
            {invalid && <span className="text-xs text-red-700">Dozwolone: {gradeHint(scale)}</span>}
            {!invalid && !unchanged && <span className="text-xs text-muted">Enter – zapisz, Esc – anuluj</span>}
            {correct.isError && <span className="text-xs text-red-700">{errorMessage(correct.error)}</span>}
        </span>
    );
}

// dodawanie elementu zaliczenia

type GradingType = GradingScale['type'];

function AddItemForm({
                         groupId,
                         items,
                         queryKey,
                         defaultType,
                     }: {
    groupId: string;
    items: AssessmentItem[];
    queryKey: string[];
    defaultType: GradingType;
}) {
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [gradingType, setGradingType] = useState<GradingType>(defaultType);
    const [weight, setWeight] = useState('');
    const [plannedDate, setPlannedDate] = useState('');
    const usedWeight = items
        .filter((item) => item.gradingType === 'NUMERIC')
        .reduce((sum, item) => sum + Number(item.weightPercent), 0);
    const graded = gradingType === 'NUMERIC';

    const add = useMutation({
        mutationFn: () =>
            api(`/api/lecturer/groups/${groupId}/assessment-items`, {
                method: 'POST',
                body: JSON.stringify({
                    name,
                    gradingType,
                    weightPercent: graded ? Number(weight) : null,
                    plannedDate: plannedDate || null,
                }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey });
            setName('');
            setWeight('');
            setPlannedDate('');
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        add.mutate();
    }

    return (
        <Panel
            title="Dodaj element zaliczenia"
            aside={<span className="text-sm">Suma wag ocen: {usedWeight}% ze 100%</span>}
        >
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <fieldset>
                    <legend className="mb-1 text-sm font-semibold">Sposób oceniania</legend>
                    <div className="flex flex-wrap gap-x-6 gap-y-1">
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="gradingType"
                                checked={graded}
                                onChange={() => setGradingType('NUMERIC')}
                                className="accent-navy"
                            />
                            Ocena (2,0–5,0), wlicza się do średniej
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="gradingType"
                                checked={!graded}
                                onChange={() => setGradingType('PASS_FAIL')}
                                className="accent-navy"
                            />
                            Zaliczenie (zal/nzal), warunek zaliczenia
                        </label>
                    </div>
                </fieldset>

                <div className={`grid gap-4 ${graded ? 'sm:grid-cols-[2fr_1fr_1fr]' : 'sm:grid-cols-[2fr_1fr]'}`}>
                    <TextField label="Nazwa" required maxLength={100} value={name} onChange={(e) => setName(e.currentTarget.value)} />
                    {graded && (
                        <TextField
                            label="Waga (%)"
                            type="number"
                            required
                            min={0.01}
                            max={100 - usedWeight}
                            step={0.01}
                            value={weight}
                            onChange={(e) => setWeight(e.currentTarget.value)}
                        />
                    )}
                    <TextField
                        label="Planowany termin"
                        type="date"
                        value={plannedDate}
                        onChange={(e) => setPlannedDate(e.currentTarget.value)}
                    />
                </div>
                {add.isError && <Alert>{errorMessage(add.error)}</Alert>}
                <div>
                    <Button type="submit" loading={add.isPending} disabled={graded && usedWeight >= 100}>
                        Dodaj element
                    </Button>
                </div>
            </form>
        </Panel>
    );
}

// poprawka i usunięcie elementu zaliczenia

/**
 * Literówka w nazwie, zła waga albo data: poprawka na miejscu. Usunąć można element bez ocen;
 * po zatwierdzeniu ocen końcowych serwer blokuje oba.
 */
function ItemDialog({
    groupId,
    item,
    items,
    onClose,
    onDone,
}: {
    groupId: string;
    item: AssessmentItem;
    items: AssessmentItem[];
    onClose: () => void;
    onDone: (text: string) => void;
}) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(item.name);
    const [weight, setWeight] = useState(String(Number(item.weightPercent)));
    const [plannedDate, setPlannedDate] = useState(item.plannedDate ?? '');
    const graded = item.gradingType === 'NUMERIC';
    const otherWeights = items
        .filter((i) => i.id !== item.id && i.gradingType === 'NUMERIC')
        .reduce((sum, i) => sum + Number(i.weightPercent), 0);
    const itemsKey = ['groups', groupId, 'items'];
    const url = `/api/lecturer/groups/${groupId}/assessment-items/${encodeURIComponent(item.id)}`;

    const save = useMutation({
        mutationFn: () =>
            api(url, {
                method: 'PUT',
                body: JSON.stringify({
                    name,
                    weightPercent: graded ? Number(weight) : null,
                    plannedDate: plannedDate || null,
                }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: itemsKey });
            onDone(`Zapisano zmiany elementu: ${name.trim()}.`);
            onClose();
        },
    });
    const remove = useMutation({
        mutationFn: () => api(url, { method: 'DELETE' }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: itemsKey });
            onDone(`Usunięto element: ${item.name}.`);
            onClose();
        },
    });
    const error = save.error ?? remove.error;

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        remove.reset();
        save.mutate();
    }

    return (
        <Dialog open onClose={onClose} title="Element zaliczenia">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <TextField label="Nazwa" required maxLength={100} value={name} onChange={(e) => setName(e.currentTarget.value)} />
                <div className="grid grid-cols-2 gap-4">
                    {graded ? (
                        <TextField
                            label="Waga (%)"
                            type="number"
                            required
                            min={0.01}
                            max={100}
                            step={0.01}
                            value={weight}
                            onChange={(e) => setWeight(e.currentTarget.value)}
                        />
                    ) : (
                        <p className="self-end pb-2 text-sm text-muted">zal/nzal – bez wagi</p>
                    )}
                    <TextField
                        label="Planowana data"
                        type="date"
                        value={plannedDate}
                        onChange={(e) => setPlannedDate(e.currentTarget.value)}
                    />
                </div>
                {graded && (
                    <p className="text-sm text-muted">
                        Pozostałe elementy na ocenę: {otherWeights}%, więc ten może mieć najwyżej {100 - otherWeights}%.
                    </p>
                )}
                <p className="text-sm text-muted">
                    Rodzaju oceniania nie da się zmienić. Element bez ocen możesz usunąć i dodać na nowo.
                </p>
                {error && <Alert>{errorMessage(error)}</Alert>}
                <div className="flex flex-wrap justify-between gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        loading={remove.isPending}
                        onClick={() => {
                            save.reset();
                            remove.mutate();
                        }}
                    >
                        Usuń element
                    </Button>
                    <div className="flex gap-2">
                        <Button type="button" variant="secondary" onClick={onClose}>
                            Anuluj
                        </Button>
                        <Button type="submit" loading={save.isPending} disabled={!name.trim()}>
                            Zapisz
                        </Button>
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
