import { ApiError } from '../api/apiError';

/**
 * Polskie komunikaty dla stałych kodów błędów API (enum ErrorCode na serwerze).
 * Test errors.test.ts pilnuje, żeby każdy kod serwera miał tu tłumaczenie.
 */
export const ERROR_MESSAGES = {
    // ogólne
    VALIDATION_FAILED: 'Sprawdź poprawność wprowadzonych danych.',
    MALFORMED_REQUEST: 'Sprawdź poprawność wprowadzonych danych.',
    UNAUTHENTICATED: 'Sesja wygasła. Zaloguj się ponownie.',
    ACCESS_DENIED: 'Nie masz dostępu do tych danych.',
    RESOURCE_NOT_FOUND: 'Nie znaleziono tych danych.',
    METHOD_NOT_ALLOWED: 'Aplikacja wysłała nieprawidłowe żądanie. Odśwież stronę i spróbuj ponownie.',
    NOT_ACCEPTABLE: 'Aplikacja wysłała nieprawidłowe żądanie. Odśwież stronę i spróbuj ponownie.',
    UNSUPPORTED_MEDIA_TYPE: 'Aplikacja wysłała nieprawidłowe żądanie. Odśwież stronę i spróbuj ponownie.',
    INTERNAL_ERROR: 'Wystąpił błąd serwera. Spróbuj ponownie za chwilę.',
    DATA_CONFLICT: 'Ktoś zmienił te dane w międzyczasie. Odśwież stronę i spróbuj ponownie.',
    CONCURRENT_MODIFICATION: 'Ktoś zmienił te dane w międzyczasie. Odśwież stronę i spróbuj ponownie.',
    DUPLICATE_STUDENT_IN_REQUEST: 'Każdy student może wystąpić w zapisie tylko raz.',
    DUPLICATE_GROUP_IN_REQUEST: 'Każda grupa może wystąpić w podziale tylko raz.',

    // logowanie i hasła
    INVALID_CREDENTIALS: 'Nieprawidłowy adres e-mail lub hasło.',
    INVALID_REFRESH_TOKEN: 'Sesja wygasła. Zaloguj się ponownie.',
    TOO_MANY_ATTEMPTS: 'Zbyt wiele nieudanych prób. Ze względów bezpieczeństwa spróbuj ponownie za kilka minut.',
    PASSWORD_CHANGE_REQUIRED: 'Najpierw zmień hasło startowe.',
    CURRENT_PASSWORD_INCORRECT: 'Obecne hasło jest nieprawidłowe.',
    PASSWORD_UNCHANGED: 'Nowe hasło musi różnić się od obecnego.',
    PASSWORD_TOO_SHORT: 'Hasło musi mieć co najmniej 12 znaków.',
    PASSWORD_TOO_LONG: 'Hasło jest za długie (maks. 72 bajty, ok. 70 znaków).',
    PASSWORD_CONTAINS_PERSONAL_DATA: 'Hasło nie może zawierać imienia, nazwiska ani loginu.',
    PASSWORD_TOO_EASY: 'To hasło łatwo odgadnąć – użyj kilku niepowiązanych słów.',

    // konta
    USER_NOT_FOUND: 'Nie znaleziono użytkownika.',
    EMAIL_TAKEN: 'Ten adres e-mail (login) jest już zajęty przez inne konto.',
    EMAIL_REQUIRED: 'Podaj adres e-mail – tylko studenci dostają go automatycznie.',
    ALBUM_NUMBER_TAKEN: 'Ten numer albumu jest już zajęty.',
    ALBUM_NUMBER_REQUIRED: 'Podaj numer albumu studenta.',
    FACULTY_REQUIRED: 'Wybierz wydział dla tej roli.',
    ACCOUNT_DEACTIVATED: 'Konto jest zablokowane – nie można nadać mu hasła.',
    CANNOT_RESET_OWN_PASSWORD: 'Własne hasło zmień w „Zmień hasło”, podając obecne.',
    CANNOT_DEACTIVATE_OWN_ACCOUNT: 'Nie możesz zablokować własnego konta.',
    CANNOT_ACTIVATE_OWN_ACCOUNT: 'Nie możesz odblokować własnego konta.',

    // wydziały, kierunki i przedmioty
    FACULTY_NOT_FOUND: 'Nie znaleziono wydziału.',
    FACULTY_ALREADY_EXISTS: 'Wydział o tej nazwie lub skrócie już istnieje.',
    FIELD_OF_STUDY_NOT_FOUND: 'Nie znaleziono kierunku.',
    FIELD_OF_STUDY_ALREADY_EXISTS: 'Ten kierunek (o tym stopniu i formie) już jest na wydziale.',
    FIELD_OF_STUDY_HAS_LATER_COURSES: 'Kierunek ma przedmioty na późniejszych semestrach – najpierw je przenieś.',
    FIELD_OF_STUDY_HAS_LATER_STUDENTS: 'Na kierunku są studenci na późniejszych semestrach.',
    FIELD_OF_STUDY_HAS_COURSES: 'Kierunek ma przedmioty, więc nie można go usunąć.',
    FIELD_OF_STUDY_HAS_STUDENTS: 'Na kierunku są studenci, więc nie można go usunąć.',
    FIELD_OF_STUDY_HAS_ANNOUNCEMENTS: 'Do kierunku skierowano ogłoszenia, więc nie można go usunąć.',
    COURSE_NOT_FOUND: 'Nie znaleziono przedmiotu.',
    COURSE_CODE_TAKEN: 'Przedmiot o tym kodzie już istnieje.',
    COURSE_FIELD_OF_STUDY_FIXED: 'Przedmiotu nie można przenieść na inny kierunek.',
    COURSE_SEMESTER_TOO_HIGH: 'Kierunek nie ma tylu semestrów.',
    COURSE_HAS_GROUPS: 'Do zajęć z tego przedmiotu są już grupy, więc nie można go usunąć.',
    COURSE_COMPONENT_NOT_FOUND: 'Nie znaleziono formy zajęć.',
    COURSE_COMPONENT_DUPLICATED: 'Każda forma zajęć może wystąpić w przedmiocie tylko raz.',
    COURSE_COMPONENT_HAS_GROUPS: 'Do tej formy zajęć są już grupy, więc nie można jej usunąć.',
    GRADING_SCALE_NOT_FOUND: 'Nie znaleziono skali ocen.',
    GRADING_SCALE_LOCKED: 'Do tej formy zajęć są już grupy, więc skala ocen musi zostać bez zmian.',

    // semestry i sale
    TERM_NOT_FOUND: 'Nie znaleziono semestru.',
    NO_CURRENT_TERM: 'Nie ma bieżącego semestru.',
    TERM_NAME_TAKEN: 'Semestr o tej nazwie już istnieje.',
    TERM_OVERLAPS: 'Daty nachodzą na inny semestr.',
    TERM_DATES_LOCKED:
        'W semestrze są już grupy, więc jego początku i końca nie można zmienić – od nich liczą się tygodnie A/B planu. Nazwę i terminy sesji możesz poprawić.',
    TERM_IS_CURRENT: 'Nie można usunąć bieżącego semestru – najpierw ustaw inny jako bieżący.',
    TERM_HAS_GROUPS: 'W semestrze są grupy zajęciowe, więc nie można go usunąć.',
    TERM_END_BEFORE_START: 'Koniec semestru musi przypadać po jego początku.',
    EXAM_SESSION_OUTSIDE_TERM: 'Koniec sesji musi mieścić się w semestrze.',
    RETAKE_SESSION_BEFORE_EXAM_SESSION: 'Sesja poprawkowa nie może skończyć się przed sesją.',
    ROOM_NOT_FOUND: 'Nie znaleziono sali.',
    ROOM_ALREADY_EXISTS: 'W tym budynku jest już sala o tym numerze.',
    ROOM_IN_USE: 'Sala jest w planie zajęć lub w dzienniku obecności, więc nie można jej usunąć.',
    ROOM_TOO_SMALL: 'Sala jest za mała dla tej grupy.',
    ROOM_TOO_SMALL_FOR_SCHEDULED_GROUPS:
        'Nowa liczba miejsc jest mniejsza niż limit albo liczba zapisanych w grupie, która ma w tej sali zajęcia.',

    // studia i import studentów
    STUDENT_NOT_FOUND: 'Nie znaleziono konta studenta.',
    STUDY_NOT_FOUND: 'Nie znaleziono studenta.',
    STUDY_ALREADY_EXISTS: 'Ten student studiuje już na tym kierunku.',
    STUDY_SEMESTER_TOO_HIGH: 'Semestr przekracza liczbę semestrów kierunku.',
    STUDY_CHANGE_AMBIGUOUS: 'Wybierz jedną zmianę: przeniesienie na semestr albo status.',
    IMPORT_ROWS_INVALID: 'Nie zaimportowano nikogo – popraw wiersze zaznaczone na czerwono.',
    IMPORT_DUPLICATE_EMAIL: 'Inny wiersz w pliku daje ten sam login (e-mail).',
    IMPORT_DUPLICATE_ALBUM_NUMBER: 'Ten sam numer albumu jest w pliku więcej niż raz.',

    // grupy i zapisy
    GROUP_NOT_FOUND: 'Nie znaleziono grupy.',
    GROUP_NUMBER_TAKEN: 'Grupa o tym numerze już istnieje w tym semestrze.',
    GROUP_CAPACITY_TOO_LOW: 'Limit miejsc jest mniejszy niż liczba zapisanych studentów.',
    GROUP_HAS_STUDENTS: 'W grupie są zapisani studenci – najpierw ich wypisz.',
    GROUP_FULL: 'Brak wolnych miejsc w grupie. Nikogo nie zapisano.',
    LECTURER_NOT_FOUND: 'Nie znaleziono prowadzącego.',
    ENROLLMENT_NOT_FOUND: 'Ten student nie jest zapisany do grupy.',
    STUDENT_INACTIVE: 'Zapisać można tylko aktywnych studentów.',
    COURSE_NOT_IN_STUDENT_FIELD: 'Przedmiot nie należy do kierunku studenta.',
    STUDENT_ALREADY_IN_GROUP: 'Ten student jest już zapisany do tej grupy.',
    STUDENT_IN_PARALLEL_GROUP: 'Ktoś z wybranych jest już zapisany do innej grupy tych zajęć. Nikogo nie zapisano.',
    STUDENT_SCHEDULE_CONFLICT:
        'Ktoś z wybranych ma w terminach tej grupy inne zajęcia (sprawdź plan zajęć). Nikogo nie zapisano.',
    STUDENT_HAS_GRADES: 'Ten student ma już oceny w tej grupie, więc nie można go wypisać.',

    // plan zajęć
    SCHEDULE_ENTRY_NOT_FOUND: 'Nie znaleziono terminu – mógł zostać już usunięty.',
    SCHEDULE_CONFLICT: 'Nie dodano terminu – koliduje z innymi zajęciami.',
    SCHEDULE_DAY_INVALID: 'Wybierz dzień tygodnia.',
    SCHEDULE_END_BEFORE_START: 'Koniec zajęć musi być po ich początku.',
    SCHEDULE_OUTSIDE_OPENING_HOURS: 'Zajęcia muszą mieścić się między 7:00 a 21:00.',
    SCHEDULE_TIME_STEP_INVALID: 'Godziny podawaj co 5 minut.',
    SCHEDULE_WEEKS_REQUIRED: 'Zaznacz co najmniej jeden tydzień.',
    SCHEDULE_WEEKS_OUTSIDE_TERM: 'Wybrane tygodnie wykraczają poza semestr.',
    SCHEDULE_WEEKS_NOT_ALLOWED: 'Tygodnie wybiera się tylko przy opcji „wybrane tygodnie”.',

    // zajęcia i obecności
    SESSION_NOT_FOUND: 'Nie znaleziono zajęć.',
    SESSION_END_BEFORE_START: 'Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia.',
    SESSION_OUTSIDE_TERM: 'Data zajęć musi mieścić się w semestrze.',
    SESSION_HAS_ATTENDANCE: 'Do tych zajęć jest już lista obecności – nie można ich odwołać ani usunąć.',
    SESSION_CANCELLED: 'Nie można wpisać obecności na odwołanych zajęciach.',
    SESSION_NOT_HELD_YET: 'Obecność można wpisać dopiero po odbyciu się zajęć.',

    // oceny
    ASSESSMENT_ITEM_NOT_FOUND: 'Nie znaleziono elementu zaliczenia.',
    ASSESSMENT_ITEM_WEIGHT_REQUIRED: 'Element na ocenę musi mieć wagę większą od 0.',
    ASSESSMENT_WEIGHTS_EXCEED_100: 'Suma wag elementów zaliczenia nie może przekroczyć 100%.',
    ASSESSMENT_ITEM_HAS_GRADES: 'Ten element ma już oceny – można go tylko poprawić, nie usunąć.',
    ASSESSMENT_ITEMS_LOCKED: 'Po zatwierdzeniu ocen końcowych elementów zaliczenia nie można zmieniać.',
    GRADE_IMPORT_DUPLICATE_ITEM: 'Każdy element zaliczenia można przypisać tylko do jednej kolumny arkusza.',
    GRADE_IMPORT_TOO_LARGE: 'Import jest za duży – podziel arkusz na części.',
    GRADE_VALUE_NOT_FOUND: 'Nie znaleziono takiej oceny w skali.',
    GRADE_VALUE_NOT_IN_COMPONENT_SCALE: 'Ta ocena nie należy do skali przypisanej do tej formy zajęć.',
    GRADE_VALUE_NOT_IN_ITEM_SCALE: 'Ta ocena nie pasuje do sposobu oceniania tego elementu.',
    PARTIAL_GRADE_NOT_FOUND: 'Nie znaleziono oceny.',
    PARTIAL_GRADES_LOCKED: 'Ocen cząstkowych nie można zmieniać po zatwierdzeniu oceny końcowej.',
    FINAL_GRADE_NOT_FOUND: 'Nie znaleziono oceny końcowej.',
    FINAL_GRADE_APPROVED: 'Zatwierdzonej oceny końcowej nie można zmienić.',
    FINAL_GRADE_NOT_APPROVED: 'Korygować można tylko zatwierdzone oceny końcowe.',
    FINAL_GRADE_ALREADY_SETTLED: 'Ten student ma już rozliczoną ocenę końcową.',
    FINAL_GRADE_NOT_LATEST_ATTEMPT: 'Korygować można tylko ostatni termin studenta.',
    PREVIOUS_ATTEMPT_NOT_FAILED: 'Poprawkę można wpisać dopiero po zatwierdzonym i niezaliczonym poprzednim terminie.',
    CORRECTION_PERIOD_ENDED:
        'Termin poprawiania ocen minął (koniec sesji + 2 dni). Ocenę może teraz poprawić tylko dziekanat.',

    // ogłoszenia
    ANNOUNCEMENT_NOT_FOUND: 'Nie znaleziono ogłoszenia – mogło zostać usunięte.',
    ANNOUNCEMENT_TARGET_REQUIRED: 'Wybierz, do kogo jest ogłoszenie.',
    ANNOUNCEMENT_TARGET_NOT_ALLOWED: 'Ogłoszenie dla całej uczelni nie ma wybranej grupy ani kierunku.',
} satisfies Record<string, string>;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

function isKnown(code: string | null): code is ErrorCode {
    return code !== null && Object.hasOwn(ERROR_MESSAGES, code);
}

/** Komunikat dla kodu z serwera (np. błąd jednego wiersza importu); nieznany kod – opis ogólny. */
export function codeMessage(code: string): string {
    return isKnown(code) ? ERROR_MESSAGES[code] : ERROR_MESSAGES.VALIDATION_FAILED;
}

/**
 * Komunikat dla użytkownika: znany kod po polsku, a bez kodu (np. błąd nginx) albo z kodem nowszym
 * niż ta wersja aplikacji – ogólny opis na podstawie statusu.
 */
export function errorMessage(error: unknown): string {
    if (error instanceof ApiError) {
        if (isKnown(error.code)) {
            return ERROR_MESSAGES[error.code];
        }
        if (error.status === 403 || error.status === 404) {
            return ERROR_MESSAGES.ACCESS_DENIED;
        }
        if (error.status === 400) {
            return ERROR_MESSAGES.VALIDATION_FAILED;
        }
    }
    return 'Nie udało się zapisać zmian. Spróbuj ponownie.';
}
