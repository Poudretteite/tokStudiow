/** Klucz planu prowadzącego – ten sam w „Planie zajęć” i w „Dzisiejszych zajęciach”. */
export const LECTURER_SCHEDULE_KEY = ['schedule', '/api/lecturer/schedule'];

/** Adres listy obecności zajęć: zakładka „Obecności” grupy z od razu otwartą edycją. */
export function attendanceHref(groupId: string, sessionId: string): string {
    return `/teaching/${groupId}?tab=attendance&session=${encodeURIComponent(sessionId)}`;
}
