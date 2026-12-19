export type Role = 'STUDENT' | 'LECTURER' | 'DEAN_OFFICE' | 'ADMIN';
export type ComponentType = 'LECTURE' | 'EXERCISES' | 'LAB' | 'SEMINAR' | 'PROJECT';
export type FinalAttempt = 'FIRST' | 'SECOND' | 'COMMISSION';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
export type StudyStatus = 'ACTIVE' | 'DEAN_LEAVE' | 'GRADUATED' | 'REMOVED';

export interface Me {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
    albumNumber: string | null;
    facultyId: string | null;
    academicTitle: string | null;
    /** hasło startowe – do czasu zmiany dostępny jest tylko formularz zmiany hasła */
    mustChangePassword: boolean;
}

/** Nowe hasło startowe po resecie – pokazywane jeden raz. */
export interface PasswordReset {
    email: string;
    initialPassword: string;
}

export interface Study {
    id: string;
    fieldOfStudyName: string;
    startYear: number;
    currentSemester: number;
    status: StudyStatus;
}

export interface ClassGroup {
    id: string;
    courseId: string;
    courseCode: string;
    courseName: string;
    componentType: ComponentType;
    gradingScaleId: string;
    academicTermId: string;
    academicTermName: string;
    /** daty semestru – od nich liczą się tygodnie planu (tydzień 1 = A) */
    termStartDate: string;
    termEndDate: string;
    lecturerId: string;
    lecturerFirstName: string;
    lecturerLastName: string;
    groupNumber: number;
    capacity: number | null;
    /** koniec sesji, wspólny dla wszystkich */
    examSessionEnd: string;
    /** ostatni dzień, w którym prowadzący sam poprawia oceny z I terminu (sesja + 2 dni) */
    correctionDeadline: string;
    /** koniec sesji poprawkowej (równy końcowi sesji, gdy nie ma osobnej) */
    retakeSessionEnd: string;
    /** ostatni dzień korekt ocen z sesji poprawkowej (jej koniec + 2 dni) */
    retakeCorrectionDeadline: string;
}

export interface AssessmentItem {
    id: string;
    name: string;
    gradingType: 'NUMERIC' | 'PASS_FAIL';
    gradingScaleId: string;
    weightPercent: number;
    orderIndex: number;
    plannedDate: string | null;
}

export interface PartialGrade {
    id: string;
    enrollmentId: string;
    studentId: string;
    studentFirstName: string;
    studentLastName: string;
    albumNumber: string;
    assessmentItemId: string;
    assessmentItemName: string;
    gradeLabel: string;
    numericValue: number | null;
    passing: boolean;
    attempt: number;
    issuedAt: string;
}

export interface MyAttendance {
    sessionId: string;
    date: string;
    startTime: string;
    endTime: string;
    status: AttendanceStatus;
}

export interface TranscriptEntry {
    courseCode: string;
    courseName: string;
    componentType: ComponentType;
    ects: number;
    academicTermName: string;
    attempt: FinalAttempt;
    gradeLabel: string;
    numericValue: number | null;
    passing: boolean;
    approvedAt: string | null;
}

export interface StudyTranscript {
    studyId: string;
    fieldOfStudyName: string;
    average: number | null;
    entries: TranscriptEntry[];
}

export interface RosterEntry {
    enrollmentId: string;
    studyId: string;
    studentId: string;
    firstName: string;
    lastName: string;
    albumNumber: string;
    enrolledAt: string;
}

export interface GradeValue {
    id: string;
    label: string;
    numericValue: number | null;
    passing: boolean;
}

export interface GradingScale {
    id: string;
    name: string;
    type: 'NUMERIC' | 'PASS_FAIL';
    values: GradeValue[];
}

export type FinalGradeStatus = 'DRAFT' | 'APPROVED';

export interface FinalGrade {
    id: string;
    enrollmentId: string;
    studentId: string;
    studentFirstName: string;
    studentLastName: string;
    albumNumber: string;
    attempt: FinalAttempt;
    status: FinalGradeStatus;
    gradeLabel: string;
    numericValue: number | null;
    passing: boolean;
    approvedBy: string | null;
    approvedAt: string | null;
}

/** Wiersz arkusza ocen końcowych; openAttempt = null oznacza rozliczony przedmiot. */
export interface FinalGradeSheetRow {
    enrollmentId: string;
    studentId: string;
    studentFirstName: string;
    studentLastName: string;
    albumNumber: string;
    weightedAverage: number | null;
    proposedGradeValueId: string | null;
    proposedGradeLabel: string | null;
    grades: FinalGrade[];
    openAttempt: FinalAttempt | null;
    draftGradeValueId: string | null;
}

export interface ClassSession {
    id: string;
    classGroupId: string;
    date: string;
    startTime: string;
    endTime: string;
    roomId: string | null;
    cancelled: boolean;
}

/** Jedna komórka tabeli obecności: student × zajęcia. */
export interface GroupAttendance {
    sessionId: string;
    enrollmentId: string;
    status: AttendanceStatus;
}

export interface AcademicTerm {
    id: string;
    name: string;
    type: 'WINTER' | 'SUMMER';
    startDate: string;
    endDate: string;
    examSessionEnd: string;
    correctionDeadline: string;
    retakeSessionEnd: string;
    retakeCorrectionDeadline: string;
    current: boolean;
}

export type StudyLevel = 'FIRST_CYCLE' | 'SECOND_CYCLE';
export type StudyMode = 'FULL_TIME' | 'PART_TIME';

export interface FieldOfStudy {
    id: string;
    facultyId: string;
    name: string;
    level: StudyLevel;
    mode: StudyMode;
    semestersCount: number;
}

export interface CourseComponent {
    id: string;
    type: ComponentType;
    hours: number;
    gradingScaleId: string;
}

export interface Course {
    id: string;
    fieldOfStudyId: string;
    code: string;
    name: string;
    ects: number;
    semesterNumber: number;
    components: CourseComponent[];
}

export interface Lecturer {
    id: string;
    firstName: string;
    lastName: string;
    academicTitle: string | null;
}

/** Grupa na liście dziekanatu z liczbą zapisanych. */
export interface FacultyGroup {
    group: ClassGroup;
    enrolledCount: number;
}

/** Przebieg studiów widziany przez dziekanat. */
export interface StudyRecord {
    id: string;
    studentId: string;
    studentFirstName: string;
    studentLastName: string;
    albumNumber: string;
    fieldOfStudyId: string;
    fieldOfStudyName: string;
    facultyId: string;
    startYear: number;
    currentSemester: number;
    status: StudyStatus;
}

export interface Faculty {
    id: string;
    name: string;
    shortName: string;
}

/** Konto widziane przez administratora. */
export interface AdminUser {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
    active: boolean;
    mustChangePassword: boolean;
    createdAt: string;
    albumNumber: string | null;
    facultyId: string | null;
}

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE';

export interface AuditEntry {
    id: string;
    actorId: string | null;
    entityType: string;
    entityId: string;
    action: AuditAction;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    createdAt: string;
}

/** Konto studenta czekające na przypisanie kierunku przez dziekanat. */
export interface UnassignedStudent {
    id: string;
    firstName: string;
    lastName: string;
    albumNumber: string;
}

/** Błąd jednego wiersza operacji na wielu rekordach (numer wiersza od 1). */
export interface RowError {
    row: number;
    field: string;
    /** stały kod błędu – tłumaczenie w i18n/errors.ts */
    code: string;
    /** angielski opis dla programisty */
    message: string;
}

/** Zaimportowany student z hasłem startowym, widocznym tylko w odpowiedzi na import. */
export interface ImportedStudent {
    studyId: string;
    studentId: string;
    firstName: string;
    lastName: string;
    email: string;
    albumNumber: string;
    initialPassword: string;
}

// ---------- plan zajęć ----------

export interface Room {
    id: string;
    building: string;
    number: string;
    capacity: number | null;
}

export type WeekFrequency = 'WEEKLY' | 'ODD_WEEKS' | 'EVEN_WEEKS' | 'SELECTED_WEEKS';

export interface ScheduleEntry {
    id: string;
    groupId: string;
    courseCode: string;
    courseName: string;
    componentType: ComponentType;
    groupNumber: number;
    lecturerName: string;
    /** 1 = poniedziałek … 7 = niedziela */
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    frequency: WeekFrequency;
    /** numery tygodni semestru dla SELECTED_WEEKS, w pozostałych przypadkach pusta lista */
    weeks: number[];
    roomId: string;
    roomLabel: string;
}

export interface Schedule {
    term: { id: string; name: string; startDate: string; endDate: string } | null;
    /** stały plan tygodnia */
    entries: ScheduleEntry[];
    /** konkretne zajęcia semestru, także odwołane i dodatkowe */
    sessions: ScheduleSession[];
}

export interface ScheduleSession {
    id: string;
    groupId: string;
    courseCode: string;
    courseName: string;
    componentType: ComponentType;
    groupNumber: number;
    lecturerName: string;
    date: string;
    startTime: string;
    endTime: string;
    /** null – prowadzący nie podał sali */
    roomId: string | null;
    roomLabel: string | null;
    cancelled: boolean;
}

export interface ScheduleConflict {
    type: 'GROUP' | 'ROOM' | 'LECTURER' | 'STUDENTS';
    entry: ScheduleEntry;
    studentCount: number | null;
}

// ---------- ogłoszenia ----------

export type AnnouncementTargetType = 'GROUP' | 'FIELD_OF_STUDY' | 'FACULTY' | 'ALL';

export interface AnnouncementTarget {
    type: AnnouncementTargetType;
    id: string | null;
    name: string;
    componentType: ComponentType | null;
    groupNumber: number | null;
}

export interface Announcement {
    id: string;
    title: string;
    /** zwykły tekst – wyświetlany zawsze jako tekst, nigdy jako HTML */
    content: string;
    authorName: string;
    target: AnnouncementTarget;
    createdAt: string;
    updatedAt: string;
    canEdit: boolean;
    canDelete: boolean;
}
