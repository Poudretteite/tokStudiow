import type { AttendanceStatus } from '@tokstudiow/shared/api/types';

/** Kolory statusów obecności (klasy Tailwinda) – tylko web; nazwy statusów są we wspólnym pakiecie. */
export const ATTENDANCE_CLASSES: Record<AttendanceStatus, string> = {
    PRESENT: 'text-green-700',
    ABSENT: 'text-red-700',
    LATE: 'text-amber-700',
    EXCUSED: 'text-blue-700',
};
