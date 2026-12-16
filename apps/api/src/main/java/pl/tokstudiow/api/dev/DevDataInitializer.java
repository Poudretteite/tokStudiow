package pl.tokstudiow.api.dev;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pl.tokstudiow.api.announcements.Announcement;
import pl.tokstudiow.api.announcements.AnnouncementRepository;
import pl.tokstudiow.api.attendance.*;
import pl.tokstudiow.api.grades.*;
import pl.tokstudiow.api.groups.*;
import pl.tokstudiow.api.people.*;
import pl.tokstudiow.api.schedule.ScheduleEntry;
import pl.tokstudiow.api.schedule.ScheduleEntryRepository;
import pl.tokstudiow.api.schedule.TimeSlot;
import pl.tokstudiow.api.schedule.WeekFrequency;
import pl.tokstudiow.api.studies.Study;
import pl.tokstudiow.api.studies.StudyRepository;
import pl.tokstudiow.api.university.*;
import pl.tokstudiow.api.user.Role;
import pl.tokstudiow.api.user.StudentEmailGenerator;
import pl.tokstudiow.api.user.User;
import pl.tokstudiow.api.user.UserRepository;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;

/**
 * Dane do pokazu (tylko profil „dev”, tylko do pustej bazy). Jeden spójny scenariusz, w którym
 * da się przejść każdą funkcję: dwa wydziały, bieżący semestr z sesją, sale, plan zajęć
 * (co tydzień, tygodnie A/B, wybrane tygodnie), oceny z poprawką, obecności, ogłoszenia,
 * student na dwóch kierunkach i konto z hasłem startowym. Wszystkie konta mają hasło z .env.
 */
@Component
@Profile("dev")
public class DevDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataInitializer.class);

    private final FacultyRepository faculties;
    private final FieldOfStudyRepository fields;
    private final CourseRepository courses;
    private final GradingScaleRepository scales;
    private final AcademicTermRepository terms;
    private final AcademicTermService termService;
    private final RoomRepository rooms;
    private final UserRepository users;
    private final StudentProfileRepository studentProfiles;
    private final LecturerProfileRepository lecturerProfiles;
    private final DeanOfficeProfileRepository deanOfficeProfiles;
    private final StudyRepository studies;
    private final ClassGroupRepository groups;
    private final GroupEnrollmentRepository enrollments;
    private final ScheduleEntryRepository schedule;
    private final AssessmentItemRepository items;
    private final PartialGradeRepository partialGrades;
    private final FinalGradeRepository finalGrades;
    private final ClassSessionRepository sessions;
    private final AttendanceRepository attendance;
    private final AnnouncementRepository announcements;
    private final StudentEmailGenerator emails;
    private final PasswordEncoder passwordEncoder;
    private final String password;

    public DevDataInitializer(FacultyRepository faculties, FieldOfStudyRepository fields,
                              CourseRepository courses, GradingScaleRepository scales,
                              AcademicTermRepository terms, AcademicTermService termService,
                              RoomRepository rooms, UserRepository users,
                              StudentProfileRepository studentProfiles,
                              LecturerProfileRepository lecturerProfiles,
                              DeanOfficeProfileRepository deanOfficeProfiles,
                              StudyRepository studies, ClassGroupRepository groups,
                              GroupEnrollmentRepository enrollments, ScheduleEntryRepository schedule,
                              AssessmentItemRepository items,
                              PartialGradeRepository partialGrades, FinalGradeRepository finalGrades,
                              ClassSessionRepository sessions, AttendanceRepository attendance,
                              AnnouncementRepository announcements, StudentEmailGenerator emails,
                              PasswordEncoder passwordEncoder,
                              @Value("${DEV_ADMIN_PASSWORD}") String password) {
        this.faculties = faculties;
        this.fields = fields;
        this.courses = courses;
        this.scales = scales;
        this.terms = terms;
        this.termService = termService;
        this.rooms = rooms;
        this.users = users;
        this.studentProfiles = studentProfiles;
        this.lecturerProfiles = lecturerProfiles;
        this.deanOfficeProfiles = deanOfficeProfiles;
        this.studies = studies;
        this.groups = groups;
        this.enrollments = enrollments;
        this.schedule = schedule;
        this.items = items;
        this.partialGrades = partialGrades;
        this.finalGrades = finalGrades;
        this.sessions = sessions;
        this.attendance = attendance;
        this.announcements = announcements;
        this.emails = emails;
        this.passwordEncoder = passwordEncoder;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (faculties.count() > 0) {
            return;
        }
        LocalDate today = LocalDate.now();
        // semestr trwa od 8 tygodni (dziś jest tydzień 9), sesja po 18 tygodniach, poprawkowa po 21
        LocalDate termStart = today.minusWeeks(8).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String hash = passwordEncoder.encode(password);   // jedno haszowanie dla wszystkich kont

        // ---------- struktura uczelni ----------
        Faculty science = faculties.save(new Faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT"));
        Faculty medical = faculties.save(new Faculty("Wydział Medyczny", "WM"));
        FieldOfStudy cs = fields.save(new FieldOfStudy(science, "Informatyka", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 7));
        FieldOfStudy math = fields.save(new FieldOfStudy(science, "Matematyka", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 6));
        FieldOfStudy nursing = fields.save(new FieldOfStudy(medical, "Pielęgniarstwo", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 6));
        GradingScale numeric = scale(GradingScaleType.NUMERIC);
        GradingScale passFail = scale(GradingScaleType.PASS_FAIL);

        Course databases = new Course(cs, "INF-BD", "Bazy danych", (short) 5, (short) 3);
        databases.addComponent(ComponentType.LECTURE, (short) 30, passFail);
        databases.addComponent(ComponentType.LAB, (short) 30, numeric);
        courses.save(databases);
        Course systems = new Course(cs, "INF-SO", "Systemy operacyjne", (short) 4, (short) 3);
        systems.addComponent(ComponentType.LAB, (short) 30, numeric);
        courses.save(systems);
        Course algebra = new Course(math, "MAT-AL", "Algebra liniowa", (short) 6, (short) 1);
        algebra.addComponent(ComponentType.EXERCISES, (short) 30, numeric);
        courses.save(algebra);
        Course anatomy = new Course(nursing, "PIE-AN", "Anatomia", (short) 5, (short) 1);
        anatomy.addComponent(ComponentType.EXERCISES, (short) 45, numeric);
        courses.save(anatomy);

        AcademicTerm term = terms.save(new AcademicTerm("Semestr zimowy (pokaz)", TermType.WINTER,
                termStart, termStart.plusWeeks(22).minusDays(1),
                termStart.plusWeeks(18), termStart.plusWeeks(21)));

        // numer sali ma najwyżej 20 znaków (kolumna rooms.number)
        Room aula = rooms.save(new Room("A", "0.1", (short) 150));
        Room lab12 = rooms.save(new Room("B", "12", (short) 16));
        Room lab14 = rooms.save(new Room("B", "14", (short) 16));
        Room a101 = rooms.save(new Room("A", "101", (short) 35));
        Room cm205 = rooms.save(new Room("CM", "2.05", (short) 20));

        // ---------- ludzie ----------
        User jan = user("Jan", "Kowalski", "jan.kowalski@tokstudiow.pl", Role.LECTURER, hash);
        LecturerProfile kowalski = lecturerProfiles.save(new LecturerProfile(jan, science, "dr inż."));
        User marta = user("Marta", "Zielińska", "marta.zielinska@tokstudiow.pl", Role.LECTURER, hash);
        LecturerProfile zielinska = lecturerProfiles.save(new LecturerProfile(marta, science, "mgr inż."));
        User adam = user("Adam", "Lis", "adam.lis@tokstudiow.pl", Role.LECTURER, hash);
        LecturerProfile lis = lecturerProfiles.save(new LecturerProfile(adam, medical, "dr n. med."));
        User deanScience = user("Ewa", "Wiśniewska", "dziekanat.wnsit@tokstudiow.pl", Role.DEAN_OFFICE, hash);
        deanOfficeProfiles.save(new DeanOfficeProfile(deanScience, science));
        User deanMedical = user("Halina", "Mazur", "dziekanat.wm@tokstudiow.pl", Role.DEAN_OFFICE, hash);
        deanOfficeProfiles.save(new DeanOfficeProfile(deanMedical, medical));

        // Informatyka, 3. semestr; adresy jak przy imporcie: inicjały + numer albumu
        String[][] csStudents = {
                {"Anna", "Nowak", "123456"}, {"Piotr", "Zając", "123457"}, {"Katarzyna", "Lewandowska", "123458"},
                {"Tomasz", "Wójcik", "123459"}, {"Magdalena", "Kamińska", "123460"}, {"Michał", "Zieliński", "123461"},
                {"Aleksandra", "Szymańska", "123462"}, {"Jakub", "Dąbrowski", "123463"},
                {"Natalia", "Kozłowska", "123464"}};
        List<Study> csStudies = new ArrayList<>();
        for (String[] s : csStudents) {
            csStudies.add(student(s[0], s[1], s[2], cs, (short) (today.getYear() - 1), (short) 3, hash));
        }
        Study anna = csStudies.get(0);
        // Piotr studiuje też matematykę – zajęcia na dwóch kierunkach mogą się nakładać
        Study piotrMath = studies.save(new Study(csStudies.get(1).getStudent(), math,
                (short) today.getYear(), (short) 1));
        // Natalia ma hasło startowe – po zalogowaniu zobaczy tylko formularz zmiany hasła
        User natalia = csStudies.get(8).getStudent().getUser();
        natalia.requirePasswordChange();
        users.save(natalia);

        List<Study> nursingStudies = List.of(
                student("Karol", "Wrona", "200101", nursing, (short) today.getYear(), (short) 1, hash),
                student("Oliwia", "Pawlak", "200102", nursing, (short) today.getYear(), (short) 1, hash),
                student("Iga", "Sowa", "200103", nursing, (short) today.getYear(), (short) 1, hash));

        // ---------- grupy, zapisy, plan ----------
        ClassGroup dbLecture = group(databases, ComponentType.LECTURE, term, kowalski, 1, null);
        ClassGroup dbLab1 = group(databases, ComponentType.LAB, term, kowalski, 1, 15);
        ClassGroup dbLab2 = group(databases, ComponentType.LAB, term, zielinska, 2, 15);
        ClassGroup osLab = group(systems, ComponentType.LAB, term, kowalski, 1, 15);
        ClassGroup algebraGroup = group(algebra, ComponentType.EXERCISES, term, zielinska, 1, 30);
        ClassGroup anatomyGroup = group(anatomy, ComponentType.EXERCISES, term, lis, 1, 12);

        // 8 osób na wykładzie, po 4 w każdej grupie laboratoryjnej; Natalia czeka na zapis w dziekanacie
        List<GroupEnrollment> lecture = new ArrayList<>();
        List<GroupEnrollment> labs = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            lecture.add(enrollments.save(new GroupEnrollment(dbLecture, csStudies.get(i))));
            labs.add(enrollments.save(new GroupEnrollment(i < 4 ? dbLab1 : dbLab2, csStudies.get(i))));
        }
        GroupEnrollment annaLecture = lecture.get(0);
        GroupEnrollment annaLab = labs.get(0);
        GroupEnrollment annaOs = enrollments.save(new GroupEnrollment(osLab, anna));
        enrollments.save(new GroupEnrollment(algebraGroup, piotrMath));
        nursingStudies.forEach(s -> enrollments.save(new GroupEnrollment(anatomyGroup, s)));

        LocalTime eight = LocalTime.of(8, 0);
        LocalTime nineThirty = LocalTime.of(9, 30);
        LocalTime labStart = LocalTime.of(9, 45);
        LocalTime labEnd = LocalTime.of(11, 15);
        schedule.save(new ScheduleEntry(dbLecture, aula, new TimeSlot(1, eight, nineThirty, WeekFrequency.WEEKLY)));
        // dwie grupy laboratoryjne na zmianę w tej samej sali: A i B
        schedule.save(new ScheduleEntry(dbLab1, lab12, new TimeSlot(1, labStart, labEnd, WeekFrequency.ODD_WEEKS)));
        schedule.save(new ScheduleEntry(dbLab2, lab12, new TimeSlot(1, labStart, labEnd, WeekFrequency.EVEN_WEEKS)));
        schedule.save(new ScheduleEntry(osLab, lab14,
                new TimeSlot(3, LocalTime.of(12, 0), LocalTime.of(13, 30), WeekFrequency.WEEKLY)));
        // Piotr: algebra w poniedziałek o 8:00, równo z wykładem z baz danych na informatyce
        schedule.save(new ScheduleEntry(algebraGroup, a101, new TimeSlot(1, eight, nineThirty, WeekFrequency.WEEKLY)));
        // pielęgniarstwo: inny plan co tydzień – wybrane tygodnie
        schedule.save(new ScheduleEntry(anatomyGroup, cm205, new TimeSlot(2, eight, LocalTime.of(11, 0),
                WeekFrequency.SELECTED_WEEKS, List.of(1, 2, 3, 5, 6, 9, 10, 13))));

        // ---------- oceny i obecności (Anna) ----------
        AssessmentItem quiz = items.save(new AssessmentItem(
                dbLab1, numeric, "Kolokwium", new BigDecimal("40"), (short) 1, today.minusWeeks(2)));
        AssessmentItem project = items.save(new AssessmentItem(
                dbLab1, numeric, "Projekt", new BigDecimal("60"), (short) 2, null));
        partialGrades.save(new PartialGrade(annaLab, quiz, value(numeric, "4,0"), (short) 1, jan));
        partialGrades.save(new PartialGrade(annaLab, project, value(numeric, "4,5"), (short) 1, jan));

        approved(annaLecture, FinalAttempt.FIRST, value(passFail, "zal"), jan);
        approved(annaLab, FinalAttempt.FIRST, value(numeric, "4,5"), jan);
        approved(annaOs, FinalAttempt.FIRST, value(numeric, "2,0"), jan);
        approved(annaOs, FinalAttempt.SECOND, value(numeric, "3,5"), jan);

        // laboratorium gr. 1 jest w tygodnie A: 3., 5. i 7. tydzień semestru
        for (int week : new int[]{3, 5, 7}) {
            LocalDate monday = termStart.plusWeeks(week - 1);
            ClassSession session = sessions.save(new ClassSession(dbLab1, lab12, monday, labStart, labEnd));
            attendance.save(new Attendance(session, annaLab,
                    week == 5 ? AttendanceStatus.ABSENT : AttendanceStatus.PRESENT, jan));
        }

        // odwołane zajęcia – student widzi je w planie 9. tygodnia
        ClassSession cancelled = new ClassSession(dbLab1, lab12, termStart.plusWeeks(8), labStart, labEnd);
        cancelled.cancel();
        sessions.save(cancelled);

        // ---------- ogłoszenia ----------
        announcements.save(Announcement.forFaculty(deanScience, "Dzień rektorski",
                "W najbliższy piątek zajęcia się nie odbywają. Dziekanat będzie czynny w godzinach 10–13.", science));
        announcements.save(Announcement.forFieldOfStudy(deanScience, "Wybór promotorów",
                "Deklaracje wyboru promotora składamy w dziekanacie do 15 grudnia.", cs));
        announcements.save(Announcement.forGroup(jan, "Zmiana sali",
                "Najbliższe laboratorium wyjątkowo w sali A 101.\nProszę zabrać własne laptopy.", dbLab1));
        announcements.save(Announcement.forGroup(adam, "Fartuchy",
                "Na zajęcia w pracowni anatomii obowiązuje fartuch i obuwie na zmianę.", anatomyGroup));

        // na końcu: oznaczenie bieżącego semestru robi zapytanie aktualizujące, które może wyczyścić kontekst JPA
        termService.makeCurrent(term.getId());

        log.info("Dev data created. Password for all accounts: DEV_ADMIN_PASSWORD from .env. Accounts:");
        log.info("  students:     {} (Informatyka), {} (dwa kierunki), {} (hasło startowe), {} (Pielęgniarstwo)",
                anna.getStudent().getUser().getEmail(), csStudies.get(1).getStudent().getUser().getEmail(),
                natalia.getEmail(), nursingStudies.get(0).getStudent().getUser().getEmail());
        log.info("  lecturers:    {}, {}, {}", jan.getEmail(), marta.getEmail(), adam.getEmail());
        log.info("  dean offices: {}, {}", deanScience.getEmail(), deanMedical.getEmail());
    }

    // pomocnicze

    private User user(String firstName, String lastName, String email, Role role, String hash) {
        return users.save(new User(firstName, lastName, email, hash, role));
    }

    private Study student(String firstName, String lastName, String album, FieldOfStudy field,
                          short startYear, short semester, String hash) {
        User user = users.save(new User(firstName, lastName, emails.generate(firstName, lastName, album), hash,
                Role.STUDENT));
        StudentProfile profile = studentProfiles.save(new StudentProfile(user, album, null));
        return studies.save(new Study(profile, field, startYear, semester));
    }

    private ClassGroup group(Course course, ComponentType type, AcademicTerm term, LecturerProfile lecturer,
                             int number, Integer capacity) {
        CourseComponent component = course.getComponents().stream()
                .filter(c -> c.getType() == type).findFirst().orElseThrow();
        return groups.save(new ClassGroup(component, term, lecturer, (short) number,
                capacity == null ? null : capacity.shortValue()));
    }

    private GradingScale scale(GradingScaleType type) {
        return scales.findAllWithValues().stream().filter(s -> s.getType() == type).findFirst().orElseThrow();
    }

    private static GradeValue value(GradingScale scale, String label) {
        return scale.getValues().stream().filter(v -> v.getLabel().equals(label)).findFirst().orElseThrow();
    }

    private void approved(GroupEnrollment enrollment, FinalAttempt attempt, GradeValue value, User approver) {
        FinalGrade grade = new FinalGrade(enrollment, attempt, value);
        grade.approve(approver);
        finalGrades.save(grade);
    }
}
