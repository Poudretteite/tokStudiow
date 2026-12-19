import type { AuditAction } from '@tokstudiow/shared/api/types';
import {
    ATTEMPT_LABELS,
    ATTENDANCE_LABELS,
    COMPONENT_LABELS,
    LEVEL_LABELS,
    MODE_LABELS,
    ROLE_LABELS,
    STUDY_STATUS_LABELS,
} from '@tokstudiow/shared/i18n/labels';

/** Polskie nazwy w dzienniku zdarzeń. Test audit.test.ts pilnuje, żeby znały wszystko, co zapisuje serwer. */

export const ENTITY_LABELS: Record<string, string> = {
    user: 'Konto',
    study: 'Przebieg studiów',
    faculty: 'Wydział',
    field_of_study: 'Kierunek',
    course: 'Przedmiot',
    academic_term: 'Semestr',
    room: 'Sala',
    class_group: 'Grupa zajęciowa',
    group_enrollment: 'Zapis do grupy',
    schedule_entry: 'Termin w planie',
    assessment_item: 'Element zaliczenia',
    partial_grade: 'Ocena cząstkowa',
    final_grade: 'Ocena końcowa',
    class_session: 'Zajęcia',
    attendance: 'Obecność',
    announcement: 'Ogłoszenie',
};

export const ACTION_LABELS: Record<AuditAction, string> = {
    CREATE: 'utworzenie',
    UPDATE: 'zmiana',
    DELETE: 'usunięcie',
};

export const FIELD_LABELS: Record<string, string> = {
    firstName: 'imię',
    lastName: 'nazwisko',
    email: 'e-mail',
    role: 'rola',
    active: 'aktywne',
    mustChangePassword: 'wymagana zmiana hasła',
    albumNumber: 'album',
    event: 'zdarzenie',
    failedAttempts: 'nieudane próby',
    lockMinutes: 'blokada (min)',
    grade: 'ocena',
    grades: 'oceny',
    gradeImport: 'import ocen',
    gradingType: 'sposób oceniania',
    gradingScaleId: 'skala ocen',
    attempt: 'próba',
    status: 'status',
    reason: 'powód',
    name: 'nazwa',
    shortName: 'skrót',
    code: 'kod',
    ects: 'ECTS',
    components: 'formy zajęć',
    hours: 'godziny',
    type: 'rodzaj',
    level: 'stopień',
    mode: 'forma studiów',
    semestersCount: 'liczba semestrów',
    semesterNumber: 'semestr',
    currentSemester: 'semestr',
    startYear: 'rok rozpoczęcia',
    current: 'bieżący',
    startDate: 'początek',
    endDate: 'koniec',
    examSessionEnd: 'koniec sesji',
    retakeSessionEnd: 'koniec sesji poprawkowej',
    building: 'budynek',
    number: 'numer',
    capacity: 'liczba miejsc',
    groupNumber: 'numer grupy',
    date: 'data',
    dayOfWeek: 'dzień tygodnia',
    startTime: 'od',
    endTime: 'do',
    frequency: 'częstotliwość',
    weeks: 'tygodnie',
    cancelled: 'odwołane',
    weightPercent: 'waga',
    orderIndex: 'kolejność',
    plannedDate: 'planowana data',
    title: 'tytuł',
    content: 'treść',
    target: 'odbiorcy',
    targetId: 'odbiorca',
    correctedBy: 'skorygował(a)',
    approvedBy: 'zatwierdził(a)',
    issuedBy: 'wystawił(a)',
    recordedBy: 'wpisał(a)',
    facultyId: 'wydział',
    fieldOfStudyId: 'kierunek',
    courseComponentId: 'forma zajęć',
    academicTermId: 'semestr',
    lecturerId: 'prowadzący',
    studentId: 'student',
    studyId: 'przebieg studiów',
    enrollmentId: 'zapis do grupy',
    classGroupId: 'grupa',
    groupId: 'grupa',
    roomId: 'sala',
    sessionId: 'zajęcia',
    assessmentItemId: 'element zaliczenia',
    assessmentItems: 'elementy zaliczenia',
    classSessionsRemoved: 'usunięte zajęcia',
    scheduleEntriesRemoved: 'usunięte terminy',
    assessmentItemsRemoved: 'usunięte elementy zaliczenia',
    announcementsRemoved: 'usunięte ogłoszenia',
    attendanceRemoved: 'usunięte obecności',
};

/** Wartości wyliczeniowe z serwera po polsku – reszta bez zmian. */
const VALUE_LABELS: Record<string, string> = {
    ...ROLE_LABELS,
    ...ATTEMPT_LABELS,
    ...ATTENDANCE_LABELS,
    ...STUDY_STATUS_LABELS,
    ...COMPONENT_LABELS,
    ...LEVEL_LABELS,
    ...MODE_LABELS,
    DRAFT: 'szkic',
    APPROVED: 'zatwierdzona',
    NUMERIC: 'na ocenę',
    PASS_FAIL: 'zaliczenie',
    WINTER: 'zimowy',
    SUMMER: 'letni',
    WEEKLY: 'co tydzień',
    ODD_WEEKS: 'tydzień A',
    EVEN_WEEKS: 'tydzień B',
    SELECTED_WEEKS: 'wybrane tygodnie',
    ALL: 'cała uczelnia',
    FACULTY: 'wydział',
    FIELD_OF_STUDY: 'kierunek',
    GROUP: 'grupa',
    PASSWORD_CHANGED: 'zmiana hasła',
    PASSWORD_RESET: 'nowe hasło startowe',
    LOGIN_LOCKED: 'blokada logowania',
    PASSWORD_CHANGE_LOCKED: 'blokada zmiany hasła',
};

export function fieldLabel(key: string): string {
    return Object.hasOwn(FIELD_LABELS, key) ? FIELD_LABELS[key] : key;
}

export function valueLabel(value: string): string | undefined {
    return Object.hasOwn(VALUE_LABELS, value) ? VALUE_LABELS[value] : undefined;
}

export interface NestedPart {
    label?: string;
    value: unknown;
    /** pierwsza część kolejnego obiektu na liście */
    startsGroup: boolean;
}

/** Lista lub obiekt jako płaska lista części do wyświetlenia; zwykła wartość – null. */
export function nestedParts(value: unknown): NestedPart[] | null {
    if (Array.isArray(value)) {
        return value.flatMap((item) => nestedParts(item) ?? [{ value: item, startsGroup: false }]);
    }
    if (typeof value === 'object' && value !== null) {
        return Object.entries(value).map(([key, inner], index) => ({
            label: fieldLabel(key),
            value: inner,
            startsGroup: index === 0,
        }));
    }
    return null;
}
