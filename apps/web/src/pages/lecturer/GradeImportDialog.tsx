import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../../api/client';
import type { AssessmentItem, FinalGradeSheetRow, GradingScale, PartialGrade, RosterEntry } from '@tokstudiow/shared/api/types';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Table, Td, Th, Tr } from '../../components/ui/Table';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { decodeCsv } from '../../lib/csv';
import { checkImport, readSheet, type CheckedCell } from '../../lib/gradeImport';

const MAX_FILE_BYTES = 1024 * 1024;
const SKIP = '';

interface Props {
    groupId: string;
    students: RosterEntry[];
    items: AssessmentItem[];
    grades: PartialGrade[];
    scales: GradingScale[];
    gradesKey: string[];
    onClose: () => void;
    onDone: (text: string) => void;
}

/** Litera kolumny jak w Excelu: 0 → A, 26 → AA. */
function columnLetter(index: number): string {
    let n = index + 1;
    let letter = '';
    while (n > 0) {
        letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter;
        n = Math.floor((n - 1) / 26);
    }
    return letter;
}

/**
 * Import ocen z arkusza: wklejenie z Excela albo plik CSV, przypisanie kolumn do elementów
 * zaliczenia (zwykle rozpoznane po nagłówku), podgląd z błędami i jeden zapis wszystkich kolumn.
 */
export function GradeImportDialog({ groupId, students, items, grades, scales, gradesKey, onClose, onDone }: Props) {
    const queryClient = useQueryClient();
    const fileInput = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [fileName, setFileName] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    // ręczne zmiany przypisania; bez nich obowiązuje to, co rozpoznano z arkusza
    const [albumOverride, setAlbumOverride] = useState<number | null | undefined>(undefined);
    const [columnOverrides, setColumnOverrides] = useState<Record<number, string | null>>({});
    const [skipSame, setSkipSame] = useState(true);

    // ta sama lista co w zakładce ocen końcowych – z niej wiemy, kto ma już zatwierdzoną ocenę
    const sheetKey = ['lecturer', 'groups', groupId, 'final-grade-sheet'];
    const finalSheet = useQuery({
        queryKey: sheetKey,
        queryFn: () => api<FinalGradeSheetRow[]>(`/api/lecturer/groups/${groupId}/final-grade-sheet`),
    });
    const lockedEnrollments = useMemo(
        () =>
            new Set(
                (finalSheet.data ?? [])
                    .filter((row) => row.grades.some((g) => g.status === 'APPROVED'))
                    .map((row) => row.enrollmentId),
            ),
        [finalSheet.data],
    );

    const sheet = useMemo(() => readSheet(text, students, items), [text, students, items]);
    const albumColumn = albumOverride === undefined ? sheet.albumColumn : albumOverride;
    const mapping = useMemo(
        () => sheet.suggested.map((suggested, c) => (c in columnOverrides ? columnOverrides[c] : suggested)),
        [sheet, columnOverrides],
    );
    const plan = useMemo(
        () =>
            checkImport(sheet, albumColumn, mapping, { roster: students, items, scales, grades, lockedEnrollments }, { skipSame }),
        [sheet, albumColumn, mapping, students, items, scales, grades, lockedEnrollments, skipSame],
    );
    const itemName = new Map(items.map((i) => [i.id, i.name]));
    const mappedItems = plan.rows[0]?.cells.map((c) => c.itemId) ?? [];

    const save = useMutation({
        mutationFn: () =>
            api(`/api/lecturer/groups/${groupId}/partial-grades/import`, {
                method: 'POST',
                body: JSON.stringify({ columns: plan.columns }),
            }),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: gradesKey }),
                queryClient.invalidateQueries({ queryKey: sheetKey }),
            ]);
            onDone(`Zaimportowano oceny: ${plan.gradeCount}.`);
            onClose();
        },
    });

    function changeText(next: string, file: string | null) {
        setText(next);
        setFileName(file);
        setAlbumOverride(undefined);
        setColumnOverrides({});
        save.reset();
    }

    async function handleFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        setFileError(null);
        if (!file) {
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            setFileError('Plik jest za duży (maks. 1 MB).');
            return;
        }
        changeText(decodeCsv(await file.arrayBuffer()), file.name);
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        save.mutate();
    }

    const columnLabel = (c: number) => {
        const head = sheet.header?.[c]?.trim();
        const sample = sheet.body.find((row) => row[c]?.trim())?.[c]?.trim();
        return `${columnLetter(c)}: ${head || (sample ? `np. „${sample.slice(0, 20)}”` : 'pusta')}`;
    };
    const columns = Array.from({ length: sheet.columnCount }, (_, c) => c);
    const hasText = text.trim() !== '';

    return (
        <Dialog open onClose={onClose} title="Import ocen z arkusza" wide="xl">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div>
                    <label htmlFor="grade-sheet" className="mb-1 block text-sm font-semibold">
                        Arkusz z ocenami
                    </label>
                    <textarea
                        id="grade-sheet"
                        rows={5}
                        spellCheck={false}
                        value={text}
                        onChange={(e) => changeText(e.currentTarget.value, null)}
                        placeholder={'Zaznacz w Excelu kolumny z numerem albumu i ocenami (razem z nagłówkiem) i wklej tutaj\nAlbum\tKolokwium 1\tSprawozdania\n123470\t4,5\tzal'}
                        className="w-full rounded-sm border border-line bg-white px-3 py-2 font-mono text-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                        <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()}>
                            Wybierz plik CSV
                        </Button>
                        <input
                            ref={fileInput}
                            type="file"
                            accept=".csv,.txt,text/csv,text/plain"
                            className="hidden"
                            onChange={handleFile}
                        />
                        {fileName && <span>Wczytano: {fileName}</span>}
                        <span className="text-muted">
                            Studenta rozpoznaję po numerze albumu, kolumny ocen – po nazwie elementu w nagłówku. Oceny: 2–5, 3,5,
                            4+, dst, db+, bdb, zal, nzal. Puste komórki są pomijane.
                        </span>
                    </div>
                    {fileError && <p className="mt-1 text-sm text-red-700">{fileError}</p>}
                </div>

                {hasText && sheet.columnCount > 0 && (
                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1 text-sm font-semibold">Kolumny arkusza</legend>
                        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                            <label className="flex items-center gap-2 text-sm">
                                <span className="w-40 shrink-0">Numer albumu</span>
                                <select
                                    value={albumColumn ?? ''}
                                    onChange={(e) => setAlbumOverride(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
                                    className="min-w-0 flex-1 rounded-sm border border-line bg-white px-2 py-1"
                                >
                                    <option value="">wybierz kolumnę</option>
                                    {columns.map((c) => (
                                        <option key={c} value={c}>
                                            {columnLabel(c)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            {columns
                                .filter((c) => c !== albumColumn)
                                .map((c) => (
                                    <label key={c} className="flex items-center gap-2 text-sm">
                                        <span className="w-40 shrink-0 truncate" title={columnLabel(c)}>
                                            {columnLabel(c)}
                                        </span>
                                        <select
                                            value={mapping[c] ?? SKIP}
                                            onChange={(e) => {
                                                const value = e.currentTarget.value;
                                                setColumnOverrides((o) => ({ ...o, [c]: value === SKIP ? null : value }));
                                            }}
                                            className="min-w-0 flex-1 rounded-sm border border-line bg-white px-2 py-1"
                                        >
                                            <option value={SKIP}>pomiń kolumnę</option>
                                            {items.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                ))}
                        </div>
                        <label className="mt-1 flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={skipSame} onChange={(e) => setSkipSame(e.currentTarget.checked)} />
                            Pomiń oceny identyczne z już wpisanymi (np. przy ponownym imporcie tego samego arkusza)
                        </label>
                    </fieldset>
                )}

                {hasText && plan.mappingError && <Alert>{plan.mappingError}</Alert>}

                {!plan.mappingError && plan.rows.length > 0 && (
                    <div className="max-h-80 overflow-y-auto border border-line">
                        <Table minWidth={360 + mappedItems.length * 120}>
                            <thead>
                            <tr>
                                <Th className="w-14">Wiersz</Th>
                                <Th>Student</Th>
                                {mappedItems.map((id) => (
                                    <Th key={id}>{itemName.get(id)}</Th>
                                ))}
                                <Th>Uwagi</Th>
                            </tr>
                            </thead>
                            <tbody>
                            {plan.rows.map((row) => (
                                <Tr key={row.line}>
                                    <Td className="text-muted">{row.line}</Td>
                                    <Td>
                                        {row.student ? `${row.student.lastName} ${row.student.firstName}` : '–'}
                                        <div className="text-xs text-muted">{row.album || 'brak albumu'}</div>
                                    </Td>
                                    {row.cells.map((cell) => (
                                        <Td key={cell.itemId}>
                                            <CellPreview cell={cell} skipSame={skipSame} />
                                        </Td>
                                    ))}
                                    <Td className={row.error ? 'text-sm text-red-700' : 'text-sm text-muted'}>
                                        {row.error ?? (row.cells.some((c) => c.state === 'retake') ? 'poprawa – kolejna próba' : '')}
                                    </Td>
                                </Tr>
                            ))}
                            </tbody>
                        </Table>
                    </div>
                )}

                {save.isError && <Alert>{errorMessage(save.error)}</Alert>}

                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        type="submit"
                        loading={save.isPending}
                        disabled={!!plan.mappingError || plan.gradeCount === 0 || finalSheet.isPending}
                    >
                        Zapisz oceny ({plan.gradeCount})
                    </Button>
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Anuluj
                    </Button>
                    {!plan.mappingError && (plan.errorRows > 0 || plan.sameSkipped > 0) && (
                        <span className="text-sm text-muted">
                            {plan.errorRows > 0 && `Wiersze z błędami (${plan.errorRows}) zostaną pominięte w całości. `}
                            {plan.sameSkipped > 0 && `Pominięte oceny identyczne z wpisanymi: ${plan.sameSkipped}.`}
                        </span>
                    )}
                </div>
            </form>
        </Dialog>
    );
}

function CellPreview({ cell, skipSame }: { cell: CheckedCell; skipSame: boolean }) {
    if (cell.state === 'empty') {
        return <span className="text-muted">{cell.previous ?? '–'}</span>;
    }
    if (cell.state === 'invalid') {
        return (
            <span className="font-semibold text-red-700" title="Tej wartości nie ma w skali ocen">
                „{cell.raw}”
            </span>
        );
    }
    if (cell.state === 'same') {
        return (
            <span className={skipSame ? 'text-muted' : 'font-semibold'} title={skipSame ? 'Taka ocena jest już wpisana' : undefined}>
                {cell.value!.label}
                {skipSame && ' (bez zmian)'}
            </span>
        );
    }
    return (
        <span>
            {cell.previous && <span className="text-sm text-muted">{cell.previous} → </span>}
            <span className={`font-semibold ${cell.value!.passing ? '' : 'text-red-700'}`}>{cell.value!.label}</span>
        </span>
    );
}
