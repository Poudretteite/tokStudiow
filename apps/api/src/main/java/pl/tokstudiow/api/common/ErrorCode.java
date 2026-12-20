package pl.tokstudiow.api.common;

import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;

/**
 * Stałe kody błędów API (pole {@code code} w odpowiedzi). Po nich klienty – web i aplikacja mobilna –
 * wybierają komunikat i reakcję, więc istniejącego kodu nie wolno zmienić ani użyć do czegoś innego.
 * Angielski opis trafia do pola {@code detail}: jest dla programisty i może się zmieniać.
 */
public enum ErrorCode {

    // Ogólne
    VALIDATION_FAILED("Request validation failed"),
    MALFORMED_REQUEST("Malformed request"),
    UNAUTHENTICATED("Authentication required"),
    ACCESS_DENIED("Access denied"),
    RESOURCE_NOT_FOUND("Resource not found"),
    METHOD_NOT_ALLOWED("Method not allowed"),
    NOT_ACCEPTABLE("Not acceptable"),
    UNSUPPORTED_MEDIA_TYPE("Unsupported media type"),
    INTERNAL_ERROR("Internal server error"),
    DATA_CONFLICT("Data conflict"),
    CONCURRENT_MODIFICATION("Data was changed in the meantime"),
    DUPLICATE_STUDENT_IN_REQUEST("Each student may appear only once in the request"),
    DUPLICATE_GROUP_IN_REQUEST("Each group may appear only once in the request"),

    // Logowanie i hasła
    INVALID_CREDENTIALS("Invalid email or password"),
    INVALID_REFRESH_TOKEN("Invalid refresh token"),
    TOO_MANY_ATTEMPTS("Too many attempts"),
    PASSWORD_CHANGE_REQUIRED("Password must be changed first"),
    CURRENT_PASSWORD_INCORRECT("Current password is incorrect"),
    PASSWORD_UNCHANGED("New password must differ from the current one"),
    PASSWORD_TOO_SHORT("Password must have at least 12 characters"),
    PASSWORD_TOO_LONG("Password is too long"),
    PASSWORD_CONTAINS_PERSONAL_DATA("Password must not contain your name or login"),
    PASSWORD_TOO_EASY("Password is too easy to guess"),

    // Konta
    USER_NOT_FOUND("User not found"),
    EMAIL_TAKEN("Email already in use"),
    EMAIL_REQUIRED("Email is required for this role"),
    ALBUM_NUMBER_TAKEN("Album number already in use"),
    ALBUM_NUMBER_REQUIRED("Album number is required for students"),
    FACULTY_REQUIRED("Faculty is required for this role"),
    ACCOUNT_DEACTIVATED("Account is deactivated"),
    CANNOT_RESET_OWN_PASSWORD("You cannot reset your own password"),
    CANNOT_DEACTIVATE_OWN_ACCOUNT("You cannot deactivate your own account"),
    CANNOT_ACTIVATE_OWN_ACCOUNT("You cannot activate your own account"),

    // Wydziały, kierunki i przedmioty
    FACULTY_NOT_FOUND("Faculty not found"),
    FACULTY_ALREADY_EXISTS("Faculty with this name or short name already exists"),
    FIELD_OF_STUDY_NOT_FOUND("Field of study not found"),
    FIELD_OF_STUDY_ALREADY_EXISTS("This field of study already exists in the faculty"),
    FIELD_OF_STUDY_HAS_LATER_COURSES("Field of study has courses in later semesters"),
    FIELD_OF_STUDY_HAS_LATER_STUDENTS("Field of study has students in later semesters"),
    FIELD_OF_STUDY_HAS_COURSES("Field of study has courses"),
    FIELD_OF_STUDY_HAS_STUDENTS("Field of study has students"),
    FIELD_OF_STUDY_HAS_ANNOUNCEMENTS("Field of study has announcements"),
    COURSE_NOT_FOUND("Course not found"),
    COURSE_CODE_TAKEN("Course with this code already exists"),
    COURSE_FIELD_OF_STUDY_FIXED("Course cannot move to another field of study"),
    COURSE_SEMESTER_TOO_HIGH("Semester number exceeds the length of the field of study"),
    COURSE_HAS_GROUPS("Course has groups"),
    COURSE_COMPONENT_NOT_FOUND("Course component not found"),
    COURSE_COMPONENT_DUPLICATED("Each component type may appear only once in a course"),
    COURSE_COMPONENT_HAS_GROUPS("Course component has groups"),
    GRADING_SCALE_NOT_FOUND("Grading scale not found"),
    GRADING_SCALE_LOCKED("Grading scale cannot change once the component has groups"),

    // Semestry i sale
    TERM_NOT_FOUND("Academic term not found"),
    NO_CURRENT_TERM("No current academic term"),
    TERM_NAME_TAKEN("Academic term with this name already exists"),
    TERM_OVERLAPS("Academic term overlaps an existing term"),
    TERM_DATES_LOCKED("Term dates cannot change once the term has groups"),
    TERM_IS_CURRENT("Current academic term cannot be deleted"),
    TERM_HAS_GROUPS("Academic term has groups"),
    TERM_END_BEFORE_START("End date must be after start date"),
    EXAM_SESSION_OUTSIDE_TERM("Exam session must end within the academic term"),
    RETAKE_SESSION_BEFORE_EXAM_SESSION("Retake session cannot end before the exam session"),
    ROOM_NOT_FOUND("Room not found"),
    ROOM_ALREADY_EXISTS("Room already exists in this building"),
    ROOM_IN_USE("Room is used in the schedule"),
    ROOM_TOO_SMALL("Room is too small for this group"),
    ROOM_TOO_SMALL_FOR_SCHEDULED_GROUPS("Room is too small for groups scheduled in it"),

    // Studia i import studentów
    STUDENT_NOT_FOUND("Student not found"),
    STUDY_NOT_FOUND("Study not found"),
    STUDY_ALREADY_EXISTS("Student is already enrolled in this field of study"),
    STUDY_SEMESTER_TOO_HIGH("Semester exceeds the length of the field of study"),
    STUDY_CHANGE_AMBIGUOUS("Choose exactly one change: promotion or status"),
    IMPORT_ROWS_INVALID("Some rows cannot be imported"),
    IMPORT_DUPLICATE_EMAIL("Duplicate email in import"),
    IMPORT_DUPLICATE_ALBUM_NUMBER("Duplicate album number in import"),

    // Grupy i zapisy
    GROUP_NOT_FOUND("Group not found"),
    GROUP_NUMBER_TAKEN("Group with this number already exists"),
    GROUP_CAPACITY_TOO_LOW("Capacity is lower than the number of enrolled students"),
    GROUP_HAS_STUDENTS("Group has enrolled students"),
    GROUP_FULL("Group is full"),
    LECTURER_NOT_FOUND("Lecturer not found"),
    ENROLLMENT_NOT_FOUND("Enrollment not found"),
    STUDENT_INACTIVE("Only active students can be enrolled"),
    COURSE_NOT_IN_STUDENT_FIELD("Course does not belong to the student's field of study"),
    STUDENT_ALREADY_IN_GROUP("Student is already enrolled in this group"),
    STUDENT_IN_PARALLEL_GROUP("Student is already enrolled in another group of this course component"),
    STUDENT_SCHEDULE_CONFLICT("Student has another class at this time"),
    STUDENT_HAS_GRADES("Student already has grades in this group"),

    // Plan zajęć
    SCHEDULE_ENTRY_NOT_FOUND("Schedule entry not found"),
    SCHEDULE_CONFLICT("Schedule conflict"),
    SCHEDULE_DAY_INVALID("Day of week must be between 1 and 7"),
    SCHEDULE_END_BEFORE_START("Classes must end after they start"),
    SCHEDULE_OUTSIDE_OPENING_HOURS("Classes must fit between 7:00 and 21:00"),
    SCHEDULE_TIME_STEP_INVALID("Times must be multiples of 5 minutes"),
    SCHEDULE_WEEKS_REQUIRED("Choose at least one week"),
    SCHEDULE_WEEKS_OUTSIDE_TERM("Weeks must be within the academic term"),
    SCHEDULE_WEEKS_NOT_ALLOWED("Weeks can be chosen only for selected weeks"),

    // Zajęcia i obecności
    SESSION_NOT_FOUND("Session not found"),
    SESSION_END_BEFORE_START("End time must be after start time"),
    SESSION_OUTSIDE_TERM("Session date must be within the academic term"),
    SESSION_HAS_ATTENDANCE("Session already has attendance records"),
    SESSION_CANCELLED("Cannot record attendance for a cancelled session"),
    SESSION_NOT_HELD_YET("Cannot record attendance before the session takes place"),

    // Oceny
    ASSESSMENT_ITEM_NOT_FOUND("Assessment item not found"),
    ASSESSMENT_ITEM_WEIGHT_REQUIRED("Graded assessment items need a weight greater than 0"),
    ASSESSMENT_WEIGHTS_EXCEED_100("Total weight of assessment items cannot exceed 100%"),
    ASSESSMENT_ITEM_HAS_GRADES("Assessment item already has grades"),
    ASSESSMENT_ITEMS_LOCKED("Assessment items are locked after final grade approval"),
    GRADE_IMPORT_DUPLICATE_ITEM("Each assessment item may appear only once in the import"),
    GRADE_IMPORT_TOO_LARGE("Import is too large"),
    GRADE_VALUE_NOT_FOUND("Grade value not found"),
    GRADE_VALUE_NOT_IN_COMPONENT_SCALE("Grade value does not belong to the grading scale of this course component"),
    GRADE_VALUE_NOT_IN_ITEM_SCALE("Grade value does not belong to the grading scale of this assessment item"),
    PARTIAL_GRADE_NOT_FOUND("Partial grade not found"),
    PARTIAL_GRADES_LOCKED("Partial grades are locked after final grade approval"),
    FINAL_GRADE_NOT_FOUND("Final grade not found"),
    FINAL_GRADE_APPROVED("Approved final grade cannot be changed"),
    FINAL_GRADE_NOT_APPROVED("Only approved final grades can be corrected"),
    FINAL_GRADE_ALREADY_SETTLED("Final grade is already settled"),
    FINAL_GRADE_NOT_LATEST_ATTEMPT("Only the latest attempt can be corrected"),
    PREVIOUS_ATTEMPT_NOT_FAILED("Previous attempt must be approved and failed"),
    CORRECTION_PERIOD_ENDED("Correction period has ended"),

    // Ogłoszenia
    ANNOUNCEMENT_NOT_FOUND("Announcement not found"),
    ANNOUNCEMENT_TARGET_REQUIRED("Choose who the announcement is for"),
    ANNOUNCEMENT_TARGET_NOT_ALLOWED("Announcement for everyone has no target");

    private final String detail;

    ErrorCode(String detail) {
        this.detail = detail;
    }

    public String detail() {
        return detail;
    }

    public ProblemDetail problem(HttpStatusCode status) {
        return addTo(ProblemDetail.forStatusAndDetail(status, detail));
    }

    /** Dopisuje kod do odpowiedzi przygotowanej przez Springa. */
    ProblemDetail addTo(ProblemDetail problem) {
        problem.setProperty("code", name());
        return problem;
    }
}
