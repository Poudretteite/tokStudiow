package pl.tokstudiow.api.dev;

import jakarta.persistence.EntityManager;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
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
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

/**
 * Dane do pokazu (tylko profil „dev”, tylko do pustej bazy). Uczelnia „w trakcie semestru”, na której
 * da się pokazać każdą funkcję na realnej ilości danych:
 * <ul>
 *   <li>dwa wydziały, pięć kierunków (w tym studia niestacjonarne ze zjazdami w weekendy), ~90 studentów,
 *       10 prowadzących, sale wykładowe i laboratoria;</li>
 *   <li>trzy semestry: dwa zakończone (oceny końcowe z poprawkami i komisją – indeks ze średnią)
 *       i bieżący – dziś jest jego 9. tydzień;</li>
 *   <li>pełny tygodniowy plan bez kolizji: co tydzień, tygodnie A/B, wybrane tygodnie (zjazdy, kierunek
 *       medyczny), zajęcia odwołane i dodatkowe;</li>
 *   <li>obecności ze wszystkich minionych zajęć, oceny cząstkowe z poprawkami, gotowe propozycje ocen
 *       końcowych, zatwierdzone szkolenie BHP, ogłoszenia na każdym poziomie i wpisy w dzienniku zdarzeń;</li>
 *   <li>student na dwóch kierunkach, student na urlopie dziekańskim i konto z hasłem startowym.</li>
 * </ul>
 * Dane są losowane, ale z ustalonym ziarnem – każde uruchomienie daje te same oceny i obecności.
 * Wszystkie konta mają hasło z .env (DEV_ADMIN_PASSWORD).
 */
@Component
@Profile("dev")
@Order(1)
public class DevDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevDataInitializer.class);
    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    private static final LocalTime T8 = LocalTime.of(8, 0);
    private static final LocalTime T930 = LocalTime.of(9, 30);
    private static final LocalTime T945 = LocalTime.of(9, 45);
    private static final LocalTime T1115 = LocalTime.of(11, 15);
    private static final LocalTime T1130 = LocalTime.of(11, 30);
    private static final LocalTime T13 = LocalTime.of(13, 0);
    private static final LocalTime T1315 = LocalTime.of(13, 15);
    private static final LocalTime T1445 = LocalTime.of(14, 45);
    private static final LocalTime T15 = LocalTime.of(15, 0);
    private static final LocalTime T1630 = LocalTime.of(16, 30);

    /** Zjazdy studiów niestacjonarnych (tygodnie semestru) – 9. to bieżący tydzień. */
    private static final List<Integer> WEEKENDS = List.of(1, 3, 5, 7, 9, 11, 14, 16);
    /** Zajęcia w pracowni anatomii – plan zmienia się co tydzień. */
    private static final List<Integer> ANATOMY_WEEKS = List.of(1, 2, 3, 5, 6, 9, 10, 13);
    /** Ostatni tydzień zajęć; potem sesja. */
    private static final int LAST_CLASS_WEEK = 15;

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
    private final EntityManager entityManager;
    private final JdbcClient jdbc;
    private final String adminEmail;
    private final String password;

    // stan jednego przebiegu
    private final Random random = new Random(20_261);
    private final Map<ClassGroup, List<GroupEnrollment>> members = new HashMap<>();
    private final Map<ClassGroup, List<ScheduleEntry>> entriesOf = new HashMap<>();
    private final Map<Study, Double> ability = new HashMap<>();
    private final Map<Study, Double> absenceRate = new HashMap<>();
    /** Para (grupa, student), w której pierwszy termin ma wyjść niezaliczony – historia z poprawką. */
    private final Set<GroupEnrollment> forcedFail = new HashSet<>();
    /** Egzamin niezdany w I i II terminie – ocena dopiero z komisji. */
    private final Set<GroupEnrollment> forcedCommission = new HashSet<>();
    private final List<AuditRow> audit = new ArrayList<>();
    private final Map<Announcement, Integer> announcementAge = new LinkedHashMap<>();
    /** Ocena z pierwszego sprawdzianu ustawiona z góry: 2,0 i poprawa na 4,0 (historia prób u Anny). */
    private @Nullable GroupEnrollment scriptedRetake;
    private @Nullable Faculty rectorDayFaculty;
    private @Nullable LocalDate rectorDay;
    private int nameCounter;
    private String hash = "";
    private GradingScale numeric;
    private GradingScale passFail;
    private LocalDate today;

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
                              PasswordEncoder passwordEncoder, EntityManager entityManager, JdbcClient jdbc,
                              @Value("${DEV_ADMIN_EMAIL}") String adminEmail,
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
        this.entityManager = entityManager;
        this.jdbc = jdbc;
        this.adminEmail = adminEmail;
        this.password = password;
        this.today = LocalDate.now(ZONE);
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (faculties.count() > 0) {
            return;
        }
        long started = System.currentTimeMillis();
        today = LocalDate.now(ZONE);
        hash = passwordEncoder.encode(password);   // jedno haszowanie dla wszystkich kont
        numeric = scale(GradingScaleType.NUMERIC);
        passFail = scale(GradingScaleType.PASS_FAIL);

        // ---------- semestry: bieżący trwa od 8 tygodni (dziś jest 9. tydzień) ----------
        LocalDate currentStart = today.minusWeeks(8).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate winterStart = currentStart.minusWeeks(52);
        LocalDate summerStart = currentStart.minusWeeks(30);
        AcademicTerm pastWinter = terms.save(new AcademicTerm(termName(TermType.WINTER, winterStart), TermType.WINTER,
                winterStart, winterStart.plusWeeks(20).minusDays(1),
                winterStart.plusWeeks(17), winterStart.plusWeeks(19)));
        AcademicTerm pastSummer = terms.save(new AcademicTerm(termName(TermType.SUMMER, summerStart), TermType.SUMMER,
                summerStart, summerStart.plusWeeks(20).minusDays(1),
                summerStart.plusWeeks(17), summerStart.plusWeeks(19)));
        AcademicTerm current = terms.save(new AcademicTerm(termName(TermType.WINTER, currentStart), TermType.WINTER,
                currentStart, currentStart.plusWeeks(22).minusDays(1),
                currentStart.plusWeeks(18), currentStart.plusWeeks(21)));
        short cohortYear = (short) academicYear(winterStart);
        short freshmanYear = (short) academicYear(currentStart);

        // ---------- struktura uczelni ----------
        Faculty science = faculties.save(new Faculty("Wydział Nauk Ścisłych i Technicznych", "WNŚiT"));
        Faculty medical = faculties.save(new Faculty("Wydział Medyczny", "WM"));
        FieldOfStudy cs = fields.save(new FieldOfStudy(science, "Informatyka", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 7));
        FieldOfStudy csPartTime = fields.save(new FieldOfStudy(science, "Informatyka", StudyLevel.FIRST_CYCLE,
                StudyMode.PART_TIME, (short) 8));
        FieldOfStudy math = fields.save(new FieldOfStudy(science, "Matematyka", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 6));
        FieldOfStudy nursing = fields.save(new FieldOfStudy(medical, "Pielęgniarstwo", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 6));
        fields.save(new FieldOfStudy(medical, "Ratownictwo medyczne", StudyLevel.FIRST_CYCLE,
                StudyMode.FULL_TIME, (short) 6));   // kierunek bez naboru – pusta lista w dziekanacie

        // Informatyka: semestry 1–3 (rocznik 2. roku przeszedł już 1. i 2.)
        Course programming = course(cs, "INF-PP", "Podstawy programowania", 6, 1,
                ComponentType.LECTURE, 30, passFail, ComponentType.LAB, 30, numeric);
        Course calculus = course(cs, "INF-AM", "Analiza matematyczna", 6, 1,
                ComponentType.LECTURE, 30, numeric, ComponentType.EXERCISES, 30, numeric);
        Course it = course(cs, "INF-TI", "Technologia informacyjna", 3, 1, ComponentType.LAB, 30, numeric);
        Course safety = course(cs, "INF-BHP", "Szkolenie BHP", 0, 1, ComponentType.LECTURE, 4, passFail);
        Course oop = course(cs, "INF-PO", "Programowanie obiektowe", 6, 2,
                ComponentType.LECTURE, 30, passFail, ComponentType.LAB, 30, numeric);
        Course discrete = course(cs, "INF-MD", "Matematyka dyskretna", 5, 2,
                ComponentType.LECTURE, 30, numeric, ComponentType.EXERCISES, 30, numeric);
        Course physics = course(cs, "INF-FIZ", "Fizyka", 4, 2,
                ComponentType.LECTURE, 30, passFail, ComponentType.EXERCISES, 15, numeric);
        Course databases = course(cs, "INF-BD", "Bazy danych", 5, 3,
                ComponentType.LECTURE, 30, passFail, ComponentType.LAB, 30, numeric);
        Course systems = course(cs, "INF-SO", "Systemy operacyjne", 4, 3,
                ComponentType.LECTURE, 15, passFail, ComponentType.LAB, 30, numeric);
        Course networks = course(cs, "INF-SK", "Sieci komputerowe", 4, 3,
                ComponentType.LECTURE, 15, passFail, ComponentType.LAB, 30, numeric);
        Course algorithms = course(cs, "INF-ASD", "Algorytmy i struktury danych", 6, 3,
                ComponentType.LECTURE, 30, numeric, ComponentType.EXERCISES, 30, numeric);
        Course english = course(cs, "INF-JA", "Język angielski", 2, 3, ComponentType.EXERCISES, 30, numeric);
        course(cs, "INF-IO", "Inżynieria oprogramowania", 5, 4,
                ComponentType.LECTURE, 30, passFail, ComponentType.PROJECT, 30, numeric);   // przyszły semestr
        // niestacjonarne: zjazdy w soboty i niedziele
        Course ptProgramming = course(csPartTime, "INFN-WP", "Wstęp do programowania", 6, 1,
                ComponentType.LAB, 24, numeric);
        Course ptDiscrete = course(csPartTime, "INFN-MD", "Matematyka dyskretna", 5, 1,
                ComponentType.LECTURE, 18, numeric, ComponentType.EXERCISES, 18, numeric);
        Course algebra = course(math, "MAT-AL", "Algebra liniowa", 6, 1,
                ComponentType.LECTURE, 30, numeric, ComponentType.EXERCISES, 30, numeric);
        Course logic = course(math, "MAT-WL", "Wstęp do logiki i teorii mnogości", 5, 1,
                ComponentType.LECTURE, 30, passFail, ComponentType.EXERCISES, 30, numeric);
        Course anatomy = course(nursing, "PIE-AN", "Anatomia", 5, 1,
                ComponentType.LECTURE, 30, numeric, ComponentType.EXERCISES, 45, numeric);
        Course nursingBasics = course(nursing, "PIE-PP", "Podstawy pielęgniarstwa", 6, 1,
                ComponentType.LECTURE, 30, passFail, ComponentType.EXERCISES, 45, numeric);
        Course physiology = course(nursing, "PIE-FZ", "Fizjologia", 4, 1, ComponentType.LECTURE, 30, numeric);

        // numer sali ma najwyżej 20 znaków (kolumna rooms.number)
        Room aula = rooms.save(new Room("A", "0.1", (short) 150));
        Room a101 = rooms.save(new Room("A", "101", (short) 35));
        Room a102 = rooms.save(new Room("A", "102", (short) 35));
        Room lab12 = rooms.save(new Room("B", "12", (short) 16));
        Room lab14 = rooms.save(new Room("B", "14", (short) 16));
        Room lab16 = rooms.save(new Room("B", "16", (short) 16));
        rooms.save(new Room("C", "201", (short) 24));   // wolna sala – podpowiedź w planie
        Room medAula = rooms.save(new Room("CM", "1.10", (short) 80));
        Room medLab = rooms.save(new Room("CM", "2.05", (short) 20));

        // ---------- ludzie ----------
        User admin = users.findByEmailIgnoreCase(adminEmail)
                .orElseGet(() -> users.save(new User("Admin", "Dev", adminEmail, hash, Role.ADMIN)));
        LecturerProfile kowalski = lecturer("Jan", "Kowalski", "jan.kowalski", science, "dr inż.");
        LecturerProfile zielinska = lecturer("Marta", "Zielińska", "marta.zielinska", science, "mgr inż.");
        LecturerProfile malinowski = lecturer("Andrzej", "Malinowski", "andrzej.malinowski", science, "prof. dr hab.");
        LecturerProfile krawczyk = lecturer("Barbara", "Krawczyk", "barbara.krawczyk", science, "dr");
        LecturerProfile gorski = lecturer("Tomasz", "Górski", "tomasz.gorski", science, "dr inż.");
        LecturerProfile duda = lecturer("Joanna", "Duda", "joanna.duda", science, "mgr");
        LecturerProfile wilk = lecturer("Krzysztof", "Wilk", "krzysztof.wilk", science, "dr hab. inż.");
        LecturerProfile lis = lecturer("Adam", "Lis", "adam.lis", medical, "dr n. med.");
        LecturerProfile baran = lecturer("Agnieszka", "Baran", "agnieszka.baran", medical, "dr n. o zdr.");
        LecturerProfile sikora = lecturer("Paweł", "Sikora", "pawel.sikora", medical, "lek.");
        User deanScience = user("Ewa", "Wiśniewska", "dziekanat.wnsit@tokstudiow.pl", Role.DEAN_OFFICE);
        deanOfficeProfiles.save(new DeanOfficeProfile(deanScience, science));
        User deanMedical = user("Halina", "Mazur", "dziekanat.wm@tokstudiow.pl", Role.DEAN_OFFICE);
        deanOfficeProfiles.save(new DeanOfficeProfile(deanMedical, medical));

        // Informatyka, 3. semestr – pierwsze 9 osób jak dotąd (konta używane w testach end-to-end)
        String[][] known = {
                {"Anna", "Nowak", "123456"}, {"Piotr", "Zając", "123457"}, {"Katarzyna", "Lewandowska", "123458"},
                {"Tomasz", "Wójcik", "123459"}, {"Magdalena", "Kamińska", "123460"}, {"Michał", "Zieliński", "123461"},
                {"Aleksandra", "Szymańska", "123462"}, {"Jakub", "Dąbrowski", "123463"},
                {"Natalia", "Kozłowska", "123464"}};
        List<Study> secondYear = new ArrayList<>();
        for (String[] s : known) {
            secondYear.add(student(s[0], s[1], s[2], cs, cohortYear, 3));
        }
        secondYear.addAll(cohort(cs, 123465, 15, cohortYear, 3));
        Study anna = secondYear.get(0);
        Study piotr = secondYear.get(1);
        Study natalia = secondYear.get(8);
        Study onLeave = secondYear.get(secondYear.size() - 1);
        // Natalia ma hasło startowe (po resecie) – po zalogowaniu zobaczy tylko formularz zmiany hasła;
        // nie jest jeszcze zapisana do grup bieżącego semestru (lista „bez grup” w dziekanacie)
        User nataliaUser = natalia.getStudent().getUser();
        nataliaUser.requirePasswordChange();
        users.save(nataliaUser);
        List<Study> secondYearActive = secondYear.stream().filter(s -> s != natalia && s != onLeave).toList();

        List<Study> firstYear = cohort(cs, 130101, 20, freshmanYear, 1);
        List<Study> partTime = cohort(csPartTime, 150101, 15, freshmanYear, 1);
        List<Study> mathStudents = new ArrayList<>(cohort(math, 140101, 12, freshmanYear, 1));
        // Piotr studiuje też matematykę – jego zajęcia na dwóch kierunkach mogą się nakładać
        Study piotrMath = studies.save(new Study(piotr.getStudent(), math, freshmanYear, (short) 1));
        ability.put(piotrMath, ability.get(piotr));
        absenceRate.put(piotrMath, absenceRate.get(piotr));
        mathStudents.add(piotrMath);
        List<Study> nursingStudents = new ArrayList<>(List.of(
                student("Karol", "Wrona", "200101", nursing, freshmanYear, 1),
                student("Oliwia", "Pawlak", "200102", nursing, freshmanYear, 1),
                student("Iga", "Sowa", "200103", nursing, freshmanYear, 1)));
        nursingStudents.addAll(cohort(nursing, 200104, 13, freshmanYear, 1));
        // konta założone przez administratora, które czekają, aż dziekanat przypisze im kierunek
        List<StudentProfile> withoutStudies = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            String[] name = nextName();
            String album = String.valueOf(160001 + i);
            User user = users.save(new User(name[0], name[1], emails.generate(name[0], name[1], album), hash,
                    Role.STUDENT));
            withoutStudies.add(studentProfiles.save(new StudentProfile(user, album, null)));
        }

        // ===================== semestr zimowy rok temu: 1. semestr rocznika =====================
        List<Study> h1 = half(secondYear, 0);
        List<Study> h2 = half(secondYear, 1);
        ClassGroup w1 = planned(programming, ComponentType.LECTURE, pastWinter, zielinska, 1, null, secondYear,
                aula, 1, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup w2 = planned(programming, ComponentType.LAB, pastWinter, zielinska, 1, 14, h1,
                lab12, 1, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup w3 = planned(programming, ComponentType.LAB, pastWinter, kowalski, 2, 14, h2,
                lab14, 1, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup w4 = planned(calculus, ComponentType.LECTURE, pastWinter, malinowski, 1, null, secondYear,
                aula, 2, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup w5 = planned(calculus, ComponentType.EXERCISES, pastWinter, krawczyk, 1, 30, secondYear,
                a101, 2, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup w6 = planned(it, ComponentType.LAB, pastWinter, duda, 1, 14, h1,
                lab12, 3, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup w7 = planned(it, ComponentType.LAB, pastWinter, gorski, 2, 14, h2,
                lab14, 3, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup w8 = planned(safety, ComponentType.LECTURE, pastWinter, gorski, 1, null, secondYear,
                aula, 5, T8, LocalTime.of(10, 15), WeekFrequency.SELECTED_WEEKS, List.of(1, 2));

        // ===================== semestr letni: 2. semestr rocznika =====================
        ClassGroup s1 = planned(oop, ComponentType.LECTURE, pastSummer, kowalski, 1, null, secondYear,
                aula, 1, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup s2 = planned(oop, ComponentType.LAB, pastSummer, kowalski, 1, 14, h1,
                lab12, 1, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup s3 = planned(oop, ComponentType.LAB, pastSummer, zielinska, 2, 14, h2,
                lab14, 1, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup s4 = planned(discrete, ComponentType.LECTURE, pastSummer, wilk, 1, null, secondYear,
                aula, 2, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup s5 = planned(discrete, ComponentType.EXERCISES, pastSummer, wilk, 1, 30, secondYear,
                a101, 2, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup s6 = planned(physics, ComponentType.LECTURE, pastSummer, malinowski, 1, null, secondYear,
                aula, 3, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup s7 = planned(physics, ComponentType.EXERCISES, pastSummer, krawczyk, 1, 30, secondYear,
                a101, 3, T945, T1115, WeekFrequency.WEEKLY, null);
        // Anna: matematyka dyskretna zaliczona dopiero w II terminie
        forcedFail.add(enrollmentOf(s5, anna));
        // najsłabsza osoba rocznika: analiza matematyczna dopiero na egzaminie komisyjnym
        Study weakest = secondYear.stream().filter(s -> s != anna)
                .min(Comparator.comparing(ability::get)).orElseThrow();
        forcedCommission.add(enrollmentOf(w4, weakest));

        // ===================== bieżący semestr =====================
        // Informatyka, 3. semestr (22 osoby: dwie grupy laboratoryjne po 11)
        List<Study> a1 = half(secondYearActive, 0);
        List<Study> a2 = half(secondYearActive, 1);
        ClassGroup dbLecture = planned(databases, ComponentType.LECTURE, current, kowalski, 1, null, secondYearActive,
                aula, 1, T8, T930, WeekFrequency.WEEKLY, null);
        // dwie grupy laboratoryjne na zmianę w tej samej sali: tydzień A i tydzień B
        ClassGroup dbLab1 = planned(databases, ComponentType.LAB, current, kowalski, 1, 14, a1,
                lab12, 1, T945, T1115, WeekFrequency.ODD_WEEKS, null);
        ClassGroup dbLab2 = planned(databases, ComponentType.LAB, current, zielinska, 2, 14, a2,
                lab12, 1, T945, T1115, WeekFrequency.EVEN_WEEKS, null);
        ClassGroup osLecture = planned(systems, ComponentType.LECTURE, current, gorski, 1, null, secondYearActive,
                aula, 1, T1130, T13, WeekFrequency.WEEKLY, null);
        ClassGroup osLab1 = planned(systems, ComponentType.LAB, current, kowalski, 1, 14, a1,
                lab14, 3, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup osLab2 = planned(systems, ComponentType.LAB, current, gorski, 2, 14, a2,
                lab14, 3, T1130, T13, WeekFrequency.WEEKLY, null);
        ClassGroup netLecture = planned(networks, ComponentType.LECTURE, current, wilk, 1, null, secondYearActive,
                aula, 2, T1130, T13, WeekFrequency.WEEKLY, null);
        ClassGroup netLab1 = planned(networks, ComponentType.LAB, current, wilk, 1, 14, a1,
                lab12, 3, T1130, T13, WeekFrequency.WEEKLY, null);
        ClassGroup netLab2 = planned(networks, ComponentType.LAB, current, duda, 2, 14, a2,
                lab12, 3, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup asdLecture = planned(algorithms, ComponentType.LECTURE, current, malinowski, 1, null,
                secondYearActive, aula, 2, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup asdExercises = planned(algorithms, ComponentType.EXERCISES, current, krawczyk, 1, 30,
                secondYearActive, a101, 2, T945, T1115, WeekFrequency.WEEKLY, null);
        ClassGroup englishGroup = planned(english, ComponentType.EXERCISES, current, duda, 1, 30, secondYearActive,
                a102, 4, T1315, T1445, WeekFrequency.WEEKLY, null);

        // Informatyka, 1. semestr (20 osób)
        List<Study> b1 = half(firstYear, 0);
        List<Study> b2 = half(firstYear, 1);
        planned(programming, ComponentType.LECTURE, current, zielinska, 1, null, firstYear,
                aula, 1, T1315, T1445, WeekFrequency.WEEKLY, null);
        planned(programming, ComponentType.LAB, current, zielinska, 1, 12, b1,
                lab14, 1, T15, T1630, WeekFrequency.WEEKLY, null);
        ClassGroup ppLab2 = planned(programming, ComponentType.LAB, current, kowalski, 2, 12, b2,
                lab16, 1, T15, T1630, WeekFrequency.WEEKLY, null);
        planned(calculus, ComponentType.LECTURE, current, malinowski, 1, null, firstYear,
                aula, 2, T1315, T1445, WeekFrequency.WEEKLY, null);
        planned(calculus, ComponentType.EXERCISES, current, krawczyk, 1, 30, firstYear,
                a101, 2, T15, T1630, WeekFrequency.WEEKLY, null);
        planned(it, ComponentType.LAB, current, duda, 1, 12, b1,
                lab12, 4, T8, T930, WeekFrequency.WEEKLY, null);
        planned(it, ComponentType.LAB, current, gorski, 2, 12, b2,
                lab14, 4, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup safetyNow = planned(safety, ComponentType.LECTURE, current, gorski, 1, null, firstYear,
                aula, 5, T8, LocalTime.of(10, 15), WeekFrequency.SELECTED_WEEKS, List.of(1, 2));

        // Informatyka niestacjonarna: zjazdy co dwa tygodnie; w niedzielę 9. tygodnia (dziś) zajęcia Jana Kowalskiego
        planned(ptDiscrete, ComponentType.LECTURE, current, wilk, 1, null, partTime,
                aula, 6, T8, LocalTime.of(10, 15), WeekFrequency.SELECTED_WEEKS, WEEKENDS);
        planned(ptDiscrete, ComponentType.EXERCISES, current, wilk, 1, 20, partTime,
                a101, 6, LocalTime.of(10, 30), LocalTime.of(12, 0), WeekFrequency.SELECTED_WEEKS, WEEKENDS);
        planned(ptProgramming, ComponentType.LAB, current, kowalski, 1, 16, partTime,
                lab12, 7, LocalTime.of(9, 0), LocalTime.of(12, 0), WeekFrequency.SELECTED_WEEKS, WEEKENDS);

        // Matematyka (algebra w poniedziałek o 8:00 – równo z wykładem z baz danych Piotra na informatyce)
        planned(algebra, ComponentType.LECTURE, current, malinowski, 1, null, mathStudents,
                a101, 1, T8, T930, WeekFrequency.WEEKLY, null);
        planned(algebra, ComponentType.EXERCISES, current, zielinska, 1, 20, mathStudents,
                a102, 3, T8, T930, WeekFrequency.WEEKLY, null);
        planned(logic, ComponentType.LECTURE, current, krawczyk, 1, null, mathStudents,
                a101, 4, T945, T1115, WeekFrequency.WEEKLY, null);
        planned(logic, ComponentType.EXERCISES, current, krawczyk, 1, 20, mathStudents,
                a101, 4, T1130, T13, WeekFrequency.WEEKLY, null);

        // Pielęgniarstwo
        planned(anatomy, ComponentType.LECTURE, current, baran, 1, null, nursingStudents,
                medAula, 1, T8, T930, WeekFrequency.WEEKLY, null);
        ClassGroup anatomyGroup = planned(anatomy, ComponentType.EXERCISES, current, lis, 1, 16, nursingStudents,
                medLab, 2, T8, LocalTime.of(11, 0), WeekFrequency.SELECTED_WEEKS, ANATOMY_WEEKS);
        planned(nursingBasics, ComponentType.LECTURE, current, baran, 1, null, nursingStudents,
                medAula, 3, T8, T930, WeekFrequency.WEEKLY, null);
        planned(nursingBasics, ComponentType.EXERCISES, current, sikora, 1, 16, nursingStudents,
                medLab, 3, T945, T1115, WeekFrequency.WEEKLY, null);
        planned(physiology, ComponentType.LECTURE, current, sikora, 1, null, nursingStudents,
                medAula, 4, T8, T930, WeekFrequency.WEEKLY, null);

        // ---------- zajęcia i obecności ----------
        // dzień rektorski na WNŚiT we wtorek 6. tygodnia – zajęcia z tego dnia są odwołane
        rectorDayFaculty = science;
        rectorDay = currentStart.plusWeeks(5).plusDays(1);
        for (ClassGroup group : entriesOf.keySet()) {
            sessionsWithAttendance(group);
        }
        // odwołane laboratorium w 11. tygodniu (student widzi je w planie)
        ClassSession cancelled = new ClassSession(dbLab1, lab12, currentStart.plusWeeks(10), T945, T1115);
        cancelled.cancel();
        sessions.save(cancelled);
        // zajęcia dodatkowe – odrabianie w piątek 10. tygodnia
        sessions.save(new ClassSession(osLab1, lab14, currentStart.plusWeeks(9).plusDays(4), T1315, T1445));

        // ---------- oceny ----------
        scriptedRetake = enrollmentOf(dbLab1, anna);
        List<ClassGroup> pastGroups = List.of(w1, w2, w3, w4, w5, w6, w7, w8, s1, s2, s3, s4, s5, s6, s7);
        for (ClassGroup group : pastGroups) {
            pastGrades(group);
        }
        for (ClassGroup group : entriesOf.keySet()) {
            if (group.getAcademicTerm() == current) {
                currentGrades(group);
            }
        }

        // ---------- ogłoszenia ----------
        announce(Announcement.forEveryone(admin, "Przerwa świąteczna",
                "W czasie przerwy świątecznej zajęcia dydaktyczne się nie odbywają, a dziekanaty są nieczynne. "
                        + "Pierwsze zajęcia po przerwie zgodnie z planem.\nWesołych Świąt!"), 1);
        announce(Announcement.forEveryone(admin, "Prace serwisowe systemu",
                "W najbliższą sobotę w godzinach 22–24 system może być chwilowo niedostępny."), 9);
        announce(Announcement.forFaculty(deanScience, "Dzień rektorski",
                "We wtorek 6. tygodnia zajęcia się nie odbywają. Dziekanat będzie czynny w godzinach 10–13.", science), 30);
        announce(Announcement.forFaculty(deanMedical, "Praktyki wakacyjne – zapisy",
                "Zapisy na praktyki wakacyjne prowadzi dziekanat do końca semestru. Lista placówek na tablicy.",
                medical), 11);
        announce(Announcement.forFieldOfStudy(deanScience, "Wybór promotorów",
                "Deklaracje wyboru promotora składamy w dziekanacie do końca bieżącego miesiąca.", cs), 13);
        announce(Announcement.forFieldOfStudy(deanScience, "Harmonogram zjazdów",
                "Zjazdy w tym semestrze: tygodnie 1, 3, 5, 7, 9, 11, 14 i 16. Plan na każdy zjazd jest w zakładce Plan.",
                csPartTime), 55);
        announce(Announcement.forFieldOfStudy(deanScience, "Konsultacje z algebry",
                "Dodatkowe konsultacje przed kolokwium: środa 15:00, sala A 102.", math), 6);
        announce(Announcement.forFieldOfStudy(deanMedical, "Szczepienia",
                "Przed rozpoczęciem zajęć praktycznych należy dostarczyć zaświadczenie o szczepieniu.", nursing), 58);
        announce(Announcement.forGroup(kowalski.getUser(), "Zmiana sali",
                "Najbliższe laboratorium wyjątkowo w sali A 101.\nProszę zabrać własne laptopy.", dbLab1), 2);
        announce(Announcement.forGroup(kowalski.getUser(), "Materiały do wykładu",
                "Slajdy z wykładów 1–7 są dostępne w repozytorium przedmiotu.", dbLecture), 20);
        announce(Announcement.forGroup(kowalski.getUser(), "Zajęcia odrabiane",
                "Laboratorium odrabiamy w piątek 10. tygodnia o 13:15 w sali B 14.", osLab1), 4);
        announce(Announcement.forGroup(kowalski.getUser(), "Wyniki kolokwium",
                "Oceny z kolokwium 1 są już w systemie. Poprawa za dwa tygodnie na zajęciach.", ppLab2), 25);
        announce(Announcement.forGroup(krawczyk.getUser(), "Lista zadań nr 5",
                "Na najbliższe ćwiczenia proszę przygotować zadania 1–8 z listy 5.", asdExercises), 7);
        announce(Announcement.forGroup(duda.getUser(), "Prezentacje – zapisy",
                "Tematy prezentacji proszę zgłaszać mailowo do końca tygodnia.", englishGroup), 14);
        announce(Announcement.forGroup(lis.getUser(), "Fartuchy",
                "Na zajęcia w pracowni anatomii obowiązuje fartuch i obuwie na zmianę.", anatomyGroup), 40);
        announce(Announcement.forGroup(gorski.getUser(), "Test BHP",
                "Wszyscy zaliczyli test BHP – oceny są w indeksie.", safetyNow), 47);

        // ---------- daty historyczne, statusy i dziennik zdarzeń (po zapisaniu encji) ----------
        entityManager.flush();
        backdate(current);
        jdbc.sql("UPDATE studies SET status = 'DEAN_LEAVE' WHERE id = :id").param("id", onLeave.getId()).update();
        recordHistory(current, Map.of(science, deanScience, medical, deanMedical), admin, firstYear, nataliaUser,
                anna, dbLab1);
        for (StudentProfile profile : withoutStudies) {
            audit.add(new AuditRow(admin.getId(), "user", profile.getUserId(), "CREATE", null,
                    json("email", profile.getUser().getEmail(), "role", "STUDENT", "albumNumber",
                            profile.getAlbumNumber()), daysAgo(1, 10)));
        }
        writeAudit();

        // na końcu: oznaczenie bieżącego semestru robi zapytanie aktualizujące, które może wyczyścić kontekst JPA
        termService.makeCurrent(current.getId());

        log.info("Dev data created in {} ms. Password for all accounts: DEV_ADMIN_PASSWORD from .env. Accounts:",
                System.currentTimeMillis() - started);
        log.info("  students:     {} (Informatyka, 3. sem.), {} (dwa kierunki), {} (hasło startowe), "
                        + "{} (Informatyka, 1. sem.), {} (niestacjonarne), {} (Pielęgniarstwo)",
                email(anna), email(piotr), nataliaUser.getEmail(), email(firstYear.get(0)), email(partTime.get(0)),
                email(nursingStudents.get(0)));
        log.info("  lecturers:    {} (dziś zjazd), {}, {}, {} … (hasło jak wyżej)",
                kowalski.getUser().getEmail(), zielinska.getUser().getEmail(), krawczyk.getUser().getEmail(),
                lis.getUser().getEmail());
        log.info("  dean offices: {}, {}", deanScience.getEmail(), deanMedical.getEmail());
    }

    // ===================================================================================
    // zajęcia i obecności
    // ===================================================================================

    /** Zajęcia z planu grupy od początku semestru do wczoraj, każde z pełną listą obecności. */
    private void sessionsWithAttendance(ClassGroup group) {
        LocalDate start = group.getAcademicTerm().getStartDate();
        User lecturer = group.getLecturer().getUser();
        for (ScheduleEntry entry : entriesOf.get(group)) {
            for (int week = 1; week <= LAST_CLASS_WEEK; week++) {
                if (!runs(entry, week)) {
                    continue;
                }
                LocalDate date = start.plusWeeks(week - 1).plusDays(entry.getDayOfWeek() - 1L);
                if (!date.isBefore(today)) {
                    continue;
                }
                ClassSession session = new ClassSession(group, entry.getRoom(), date,
                        entry.getStartTime(), entry.getEndTime());
                if (date.equals(rectorDay)
                        && group.getCourseComponent().getCourse().getFieldOfStudy().getFaculty() == rectorDayFaculty) {
                    session.cancel();
                    sessions.save(session);
                    continue;
                }
                sessions.save(session);
                for (GroupEnrollment enrollment : members.get(group)) {
                    attendance.save(new Attendance(session, enrollment, attendanceStatus(enrollment.getStudy()),
                            lecturer));
                }
            }
        }
    }

    private AttendanceStatus attendanceStatus(Study study) {
        double roll = random.nextDouble();
        double absent = absenceRate.get(study);
        if (roll < absent) {
            return AttendanceStatus.ABSENT;
        }
        if (roll < absent + 0.03) {
            return AttendanceStatus.EXCUSED;
        }
        if (roll < absent + 0.08) {
            return AttendanceStatus.LATE;
        }
        return AttendanceStatus.PRESENT;
    }

    private static boolean runs(ScheduleEntry entry, int week) {
        return switch (entry.getFrequency()) {
            case WEEKLY -> true;
            case ODD_WEEKS -> week % 2 == 1;
            case EVEN_WEEKS -> week % 2 == 0;
            case SELECTED_WEEKS -> entry.getWeeks().contains(week);
        };
    }

    // ===================================================================================
    // oceny
    // ===================================================================================

    private record ItemSpec(String name, int weight, int week, boolean passFail) {
        static ItemSpec graded(String name, int weight, int week) {
            return new ItemSpec(name, weight, week, false);
        }
    }

    /** Bieżący semestr: elementy z ocenami za to, co już było; reszta czeka na wpis. */
    private void currentGrades(ClassGroup group) {
        CourseComponent component = group.getCourseComponent();
        String code = component.getCourse().getCode();
        boolean partTime = code.startsWith("INFN");
        List<ItemSpec> specs = switch (component.getType()) {
            case LAB -> code.equals("INF-SO")
                    ? List.of(ItemSpec.graded("Sprawozdania", 50, 3), ItemSpec.graded("Kolokwium", 50, 7))
                    : partTime
                    ? List.of(ItemSpec.graded("Kolokwium 1", 30, 5), ItemSpec.graded("Kolokwium 2", 30, 11),
                            ItemSpec.graded("Projekt", 40, 16))
                    : List.of(ItemSpec.graded("Kolokwium 1", 30, 5), ItemSpec.graded("Kolokwium 2", 30, 12),
                            ItemSpec.graded("Projekt", 40, 14));
            case EXERCISES -> code.equals("INF-JA")
                    ? List.of(ItemSpec.graded("Test kompetencyjny", 50, 3), ItemSpec.graded("Prezentacja", 50, 11))
                    : List.of(ItemSpec.graded("Kartkówki", 20, 4), ItemSpec.graded("Kolokwium", 80, 8));
            case LECTURE -> code.equals("INF-BHP")
                    ? List.of(new ItemSpec("Test BHP", 0, 2, true))
                    : component.getGradingScale().getType() == GradingScaleType.NUMERIC
                    ? List.of(ItemSpec.graded("Egzamin", 100, 17))
                    : List.of();
            default -> List.of();
        };
        List<GroupEnrollment> students = members.get(group);
        for (int i = 0; i < specs.size(); i++) {
            AssessmentItem item = item(group, specs.get(i), i + 1);
            if (item.getPlannedDate() == null || !item.getPlannedDate().isBefore(today)) {
                continue;
            }
            for (int s = 0; s < students.size(); s++) {
                GroupEnrollment enrollment = students.get(s);
                if (i == 0 && enrollment == scriptedRetake) {
                    partial(enrollment, item, label(numeric, "2,0"), 1);
                    partial(enrollment, item, label(numeric, "4,0"), 2);
                    continue;
                }
                // ostatnia osoba nie pisała pierwszego sprawdzianu – pusta komórka i brak propozycji
                if ((i == 0 && s == students.size() - 1) || random.nextDouble() < 0.03) {
                    continue;
                }
                gradeWithRetake(enrollment, item, specs.get(i), true);
            }
        }
        if (code.equals("INF-BHP")) {
            // szkolenie BHP już się skończyło – oceny końcowe zatwierdzone (jedna osoba w II terminie)
            for (int s = 0; s < students.size(); s++) {
                GroupEnrollment enrollment = students.get(s);
                if (s == 3) {
                    approved(enrollment, FinalAttempt.FIRST, label(passFail, "nzal"), group);
                }
                approved(enrollment, s == 3 ? FinalAttempt.SECOND : FinalAttempt.FIRST, label(passFail, "zal"), group);
            }
        }
    }

    /** Zakończony semestr: wszystkie elementy ocenione, oceny końcowe zatwierdzone (z poprawkami). */
    private void pastGrades(ClassGroup group) {
        CourseComponent component = group.getCourseComponent();
        boolean numericComponent = component.getGradingScale().getType() == GradingScaleType.NUMERIC;
        List<ItemSpec> specs = switch (component.getType()) {
            case LAB -> List.of(ItemSpec.graded("Kolokwium", 50, 7), ItemSpec.graded("Projekt", 50, 13));
            case EXERCISES -> List.of(ItemSpec.graded("Kolokwium 1", 50, 7), ItemSpec.graded("Kolokwium 2", 50, 13));
            case LECTURE -> component.getCourse().getCode().equals("INF-BHP")
                    ? List.of(new ItemSpec("Test BHP", 0, 2, true))
                    : numericComponent ? List.of(ItemSpec.graded("Egzamin", 100, 17)) : List.of();
            default -> List.of();
        };
        List<AssessmentItem> created = new ArrayList<>();
        for (int i = 0; i < specs.size(); i++) {
            created.add(item(group, specs.get(i), i + 1));
        }
        boolean exam = component.getType() == ComponentType.LECTURE && numericComponent;
        for (GroupEnrollment enrollment : members.get(group)) {
            boolean fail = forcedFail.contains(enrollment);
            double sum = 0;
            int weights = 0;
            GradeValue firstExam = null;
            for (int i = 0; i < specs.size(); i++) {
                ItemSpec spec = specs.get(i);
                GradeValue last;
                if (fail) {
                    last = partial(enrollment, created.get(i), label(numeric, "2,0"), 1);
                } else if (exam) {
                    // egzamin: I termin, a przy 2,0 – egzamin poprawkowy (druga próba) i ocena w II terminie
                    boolean commission = forcedCommission.contains(enrollment);
                    firstExam = partial(enrollment, created.get(i), commission ? label(numeric, "2,0")
                            : grade(ability.get(enrollment.getStudy()) + random.nextGaussian() * 0.45), 1);
                    last = commission ? partial(enrollment, created.get(i), label(numeric, "2,0"), 2)
                            : firstExam.isPassing() ? firstExam
                            : partial(enrollment, created.get(i), random.nextDouble() < 0.8
                                    ? passingGrade(enrollment.getStudy()) : label(numeric, "2,0"), 2);
                } else {
                    last = gradeWithRetake(enrollment, created.get(i), spec, false);
                }
                if (!spec.passFail() && last.getNumericValue() != null) {
                    sum += last.getNumericValue().doubleValue() * spec.weight();
                    weights += spec.weight();
                }
            }
            if (!numericComponent) {
                boolean retake = random.nextDouble() < 0.05;
                if (retake) {
                    approved(enrollment, FinalAttempt.FIRST, label(passFail, "nzal"), group);
                }
                approved(enrollment, retake ? FinalAttempt.SECOND : FinalAttempt.FIRST, label(passFail, "zal"), group);
                continue;
            }
            GradeValue proposal = weights == 0 ? grade(ability.get(enrollment.getStudy())) : nearest(sum / weights);
            if (fail) {
                approved(enrollment, FinalAttempt.FIRST, label(numeric, "2,0"), group);
                approved(enrollment, FinalAttempt.SECOND, label(numeric, "3,5"), group);
            } else if (firstExam != null && !firstExam.isPassing()) {
                approved(enrollment, FinalAttempt.FIRST, firstExam, group);
                approved(enrollment, FinalAttempt.SECOND, proposal, group);
                if (!proposal.isPassing()) {
                    approved(enrollment, FinalAttempt.COMMISSION, label(numeric, "3,0"), group);
                }
            } else if (proposal.isPassing()) {
                approved(enrollment, FinalAttempt.FIRST, proposal, group);
            } else {
                approved(enrollment, FinalAttempt.FIRST, proposal, group);
                if (random.nextDouble() < 0.8) {
                    approved(enrollment, FinalAttempt.SECOND, passingGrade(enrollment.getStudy()), group);
                } else {
                    approved(enrollment, FinalAttempt.SECOND, label(numeric, "2,0"), group);
                    approved(enrollment, FinalAttempt.COMMISSION, label(numeric, "3,0"), group);
                }
            }
        }
    }

    /** Ocena z elementu i – gdy niezaliczona, a termin poprawy już minął – poprawa. Zwraca ostatnią próbę. */
    private GradeValue gradeWithRetake(GroupEnrollment enrollment, AssessmentItem item, ItemSpec spec,
                                       boolean onlyBeforeToday) {
        Study study = enrollment.getStudy();
        if (spec.passFail()) {
            return partial(enrollment, item, label(passFail, "zal"), 1);
        }
        GradeValue first = partial(enrollment, item, grade(ability.get(study) + random.nextGaussian() * 0.45), 1);
        LocalDate retakeDate = item.getPlannedDate() == null ? today : item.getPlannedDate().plusWeeks(2);
        if (first.isPassing() || (onlyBeforeToday && !retakeDate.isBefore(today)) || random.nextDouble() < 0.15) {
            return first;
        }
        return partial(enrollment, item, passingGrade(study), 2);
    }

    private AssessmentItem item(ClassGroup group, ItemSpec spec, int order) {
        ScheduleEntry entry = entriesOf.get(group).getFirst();
        LocalDate date = group.getAcademicTerm().getStartDate().plusWeeks(spec.week() - 1L)
                .plusDays(entry.getDayOfWeek() - 1L);
        return items.save(new AssessmentItem(group, spec.passFail() ? passFail : numeric, spec.name(),
                new BigDecimal(spec.weight()), (short) order, date));
    }

    private GradeValue partial(GroupEnrollment enrollment, AssessmentItem item, GradeValue value, int attempt) {
        partialGrades.save(new PartialGrade(enrollment, item, value, (short) attempt,
                enrollment.getClassGroup().getLecturer().getUser()));
        return value;
    }

    private void approved(GroupEnrollment enrollment, FinalAttempt attempt, GradeValue value, ClassGroup group) {
        FinalGrade grade = new FinalGrade(enrollment, attempt, value);
        grade.approve(group.getLecturer().getUser());
        finalGrades.save(grade);
    }

    private GradeValue grade(double x) {
        return x < 2.75 ? label(numeric, "2,0") : nearest(x);
    }

    private GradeValue passingGrade(Study study) {
        GradeValue value = grade(ability.get(study) - 0.3 + random.nextGaussian() * 0.3);
        return value.isPassing() ? value : label(numeric, "3,0");
    }

    /** Najbliższa ocena ze skali, przy remisie w górę – tak jak propozycja oceny końcowej. */
    private GradeValue nearest(double x) {
        GradeValue best = null;
        double bestDistance = Double.MAX_VALUE;
        for (GradeValue v : numeric.getValues()) {
            BigDecimal number = v.getNumericValue();
            if (number == null) {
                continue;
            }
            double distance = Math.abs(number.doubleValue() - x);
            if (distance < bestDistance - 1e-9 || (Math.abs(distance - bestDistance) < 1e-9 && best != null
                    && number.compareTo(Objects.requireNonNull(best.getNumericValue())) > 0)) {
                best = v;
                bestDistance = distance;
            }
        }
        return Objects.requireNonNull(best);
    }

    // ===================================================================================
    // historia: daty, dziennik zdarzeń
    // ===================================================================================

    /** Daty, które encje ustawiają na „teraz” – przesunięte tak, jak było naprawdę. */
    private void backdate(AcademicTerm current) {
        jdbc.sql("""
                UPDATE group_enrollments ge SET enrolled_at = (t.start_date - 7 + time '10:00') AT TIME ZONE 'Europe/Warsaw'
                FROM class_groups g JOIN academic_terms t ON t.id = g.academic_term_id
                WHERE g.id = ge.class_group_id
                """).update();
        jdbc.sql("""
                UPDATE class_sessions SET created_at = (date + start_time) AT TIME ZONE 'Europe/Warsaw',
                                          updated_at = (date + start_time) AT TIME ZONE 'Europe/Warsaw'
                WHERE date < current_date
                """).update();
        jdbc.sql("""
                UPDATE attendance a SET recorded_at = (s.date + s.end_time - interval '5 minutes') AT TIME ZONE 'Europe/Warsaw'
                FROM class_sessions s WHERE s.id = a.class_session_id
                """).update();
        jdbc.sql("""
                UPDATE assessment_items i SET created_at = (t.start_date + 3 + time '12:00') AT TIME ZONE 'Europe/Warsaw'
                FROM class_groups g JOIN academic_terms t ON t.id = g.academic_term_id
                WHERE g.id = i.class_group_id
                """).update();
        // ocena wpisana dzień po sprawdzianie, poprawa dwa tygodnie później
        jdbc.sql("""
                UPDATE partial_grades p
                SET issued_at = (i.planned_date + 1 + (p.attempt - 1) * 14 + time '18:30') AT TIME ZONE 'Europe/Warsaw',
                    created_at = (i.planned_date + 1 + (p.attempt - 1) * 14 + time '18:30') AT TIME ZONE 'Europe/Warsaw',
                    updated_at = (i.planned_date + 1 + (p.attempt - 1) * 14 + time '18:30') AT TIME ZONE 'Europe/Warsaw'
                FROM assessment_items i WHERE i.id = p.assessment_item_id
                """).update();
        // oceny końcowe: I termin pod koniec sesji, poprawka i komisja w sesji poprawkowej;
        // w bieżącym semestrze tylko szkolenie BHP – zaraz po teście
        jdbc.sql("""
                UPDATE final_grades f
                SET approved_at = d.at, created_at = d.at, updated_at = d.at
                FROM (
                    SELECT f2.id,
                           (CASE WHEN t.id = :current THEN t.start_date + 9 + CASE f2.attempt WHEN 'FIRST' THEN 0 ELSE 7 END
                                 ELSE CASE f2.attempt WHEN 'FIRST' THEN t.exam_session_end - 4
                                                      WHEN 'SECOND' THEN t.retake_session_end - 4
                                                      ELSE t.retake_session_end - 1 END
                            END + time '14:00') AT TIME ZONE 'Europe/Warsaw' AS at
                    FROM final_grades f2
                    JOIN group_enrollments ge ON ge.id = f2.group_enrollment_id
                    JOIN class_groups g ON g.id = ge.class_group_id
                    JOIN academic_terms t ON t.id = g.academic_term_id
                ) d
                WHERE d.id = f.id
                """).param("current", current.getId()).update();
        for (Map.Entry<Announcement, Integer> a : announcementAge.entrySet()) {
            jdbc.sql("UPDATE announcements SET created_at = :at, updated_at = :at WHERE id = :id")
                    .param("at", java.sql.Timestamp.from(daysAgo(a.getValue(), 9 + a.getValue() % 8)))
                    .param("id", a.getKey().getId())
                    .update();
        }
    }

    private record AuditRow(@Nullable UUID actorId, String entityType, UUID entityId, String action,
                            @Nullable String oldValue, @Nullable String newValue, Instant at) {
    }

    /** Wpisy dziennika: wszystko, co w tym semestrze zrobiono przez system, z datą, kiedy to się stało. */
    private void recordHistory(AcademicTerm current, Map<Faculty, User> deans, User admin, List<Study> imported,
                               User natalia, Study anna, ClassGroup annaLab) {
        User deanScience = deans.get(imported.getFirst().getFieldOfStudy().getFaculty());
        Instant termStart = current.getStartDate().atTime(9, 0).atZone(ZONE).toInstant();
        // import studentów 1. roku przez dziekanat
        Instant importAt = termStart.minusSeconds(14 * 86_400L);
        for (Study study : imported) {
            audit.add(new AuditRow(deanScience.getId(), "study", study.getId(), "CREATE", null,
                    json("studentId", study.getStudent().getUserId(), "albumNumber",
                            study.getStudent().getAlbumNumber(), "fieldOfStudyId", study.getFieldOfStudy().getId(),
                            "currentSemester", 1, "status", "ACTIVE"), importAt));
        }
        // plan zajęć ułożony przez dziekanaty tydzień przed semestrem
        for (Map.Entry<ClassGroup, List<ScheduleEntry>> e : entriesOf.entrySet()) {
            if (e.getKey().getAcademicTerm() != current) {
                continue;
            }
            for (ScheduleEntry entry : e.getValue()) {
                User dean = deans.get(e.getKey().getCourseComponent().getCourse().getFieldOfStudy().getFaculty());
                audit.add(new AuditRow(dean.getId(), "schedule_entry", entry.getId(), "CREATE", null,
                        json("groupId", e.getKey().getId(), "roomId", entry.getRoom().getId(),
                                "dayOfWeek", entry.getDayOfWeek(), "startTime", entry.getStartTime(),
                                "endTime", entry.getEndTime(), "frequency", entry.getFrequency()),
                        termStart.minusSeconds(7 * 86_400L)));
            }
        }
        // reset hasła Natalii przez administratora
        audit.add(new AuditRow(admin.getId(), "user", natalia.getId(), "UPDATE",
                json("mustChangePassword", false), json("mustChangePassword", true), daysAgo(2, 11)));
        // korekta oceny przez prowadzącego (poprawa Anny: 3,5 → 4,0)
        jdbc.sql("""
                SELECT p.id FROM partial_grades p JOIN group_enrollments ge ON ge.id = p.group_enrollment_id
                WHERE ge.study_id = :study AND ge.class_group_id = :group AND p.attempt = 2
                """).param("study", anna.getId()).param("group", annaLab.getId())
                .query(UUID.class).optional()
                .ifPresent(id -> audit.add(new AuditRow(annaLab.getLecturer().getUserId(), "partial_grade", id,
                        "UPDATE", json("grade", "3,5", "attempt", 2), json("grade", "4,0", "attempt", 2),
                        daysAgo(3, 8))));
    }

    private void writeAudit() {
        // każda ocena cząstkowa bieżącego semestru – tak jak zapisuje ją GradeService
        jdbc.sql("""
                INSERT INTO audit_log (actor_id, entity_type, entity_id, action, new_value, created_at)
                SELECT p.issued_by, 'partial_grade', p.id, 'CREATE',
                       jsonb_build_object('enrollmentId', p.group_enrollment_id, 'studentId', s.student_id,
                                          'assessmentItemId', p.assessment_item_id, 'grade', v.label,
                                          'attempt', p.attempt, 'issuedBy', p.issued_by),
                       p.issued_at
                FROM partial_grades p
                JOIN grade_values v ON v.id = p.grade_value_id
                JOIN group_enrollments ge ON ge.id = p.group_enrollment_id
                JOIN studies s ON s.id = ge.study_id
                JOIN class_groups g ON g.id = ge.class_group_id
                JOIN academic_terms t ON t.id = g.academic_term_id
                WHERE t.start_date = (SELECT max(start_date) FROM academic_terms)
                """).update();
        for (AuditRow row : audit) {
            jdbc.sql("""
                    INSERT INTO audit_log (actor_id, entity_type, entity_id, action, old_value, new_value, created_at)
                    VALUES (:actor, :type, :entity, :action, CAST(:old AS jsonb), CAST(:new AS jsonb), :at)
                    """)
                    .param("actor", row.actorId())
                    .param("type", row.entityType())
                    .param("entity", row.entityId())
                    .param("action", row.action())
                    .param("old", row.oldValue())
                    .param("new", row.newValue())
                    .param("at", java.sql.Timestamp.from(row.at()))
                    .update();
        }
    }

    /** Prosty JSON z par klucz–wartość (wartości to liczby albo teksty bez znaków specjalnych). */
    private static String json(Object... pairs) {
        StringJoiner out = new StringJoiner(", ", "{", "}");
        for (int i = 0; i < pairs.length; i += 2) {
            Object v = pairs[i + 1];
            String value = v instanceof Number || v instanceof Boolean ? v.toString() : "\"" + v + "\"";
            out.add("\"" + pairs[i] + "\": " + value);
        }
        return out.toString();
    }

    private Instant daysAgo(int days, int hour) {
        return today.minusDays(days).atTime(hour, 15).atZone(ZONE).toInstant();
    }

    // ===================================================================================
    // budowanie struktury
    // ===================================================================================

    private Course course(FieldOfStudy field, String code, String name, int ects, int semester, Object... components) {
        Course course = new Course(field, code, name, (short) ects, (short) semester);
        for (int i = 0; i < components.length; i += 3) {
            course.addComponent((ComponentType) components[i], ((Integer) components[i + 1]).shortValue(),
                    (GradingScale) components[i + 2]);
        }
        return courses.save(course);
    }

    /** Grupa z zapisanymi studentami i terminem w planie. */
    private ClassGroup planned(Course course, ComponentType type, AcademicTerm term, LecturerProfile lecturer,
                               int number, @Nullable Integer capacity, List<Study> students,
                               Room room, int day, LocalTime start, LocalTime end,
                               WeekFrequency frequency, @Nullable List<Integer> weeks) {
        CourseComponent component = course.getComponents().stream()
                .filter(c -> c.getType() == type).findFirst().orElseThrow();
        ClassGroup group = groups.save(new ClassGroup(component, term, lecturer, (short) number,
                capacity == null ? null : capacity.shortValue()));
        List<GroupEnrollment> list = new ArrayList<>();
        for (Study study : students) {
            list.add(enrollments.save(new GroupEnrollment(group, study)));
        }
        members.put(group, list);
        TimeSlot slot = weeks == null
                ? new TimeSlot(day, start, end, frequency)
                : new TimeSlot(day, start, end, frequency, weeks);
        entriesOf.put(group, new ArrayList<>(List.of(schedule.save(new ScheduleEntry(group, room, slot)))));
        return group;
    }

    private GroupEnrollment enrollmentOf(ClassGroup group, Study study) {
        return members.get(group).stream().filter(e -> e.getStudy() == study).findFirst().orElseThrow();
    }

    private static List<Study> half(List<Study> all, int which) {
        int middle = (all.size() + 1) / 2;
        return which == 0 ? all.subList(0, middle) : all.subList(middle, all.size());
    }

    private LecturerProfile lecturer(String first, String last, String login, Faculty faculty, String title) {
        User user = user(first, last, login + "@tokstudiow.pl", Role.LECTURER);
        return lecturerProfiles.save(new LecturerProfile(user, faculty, title));
    }

    private User user(String firstName, String lastName, String email, Role role) {
        return users.save(new User(firstName, lastName, email, hash, role));
    }

    private Study student(String firstName, String lastName, String album, FieldOfStudy field,
                          short startYear, int semester) {
        User user = users.save(new User(firstName, lastName, emails.generate(firstName, lastName, album), hash,
                Role.STUDENT));
        StudentProfile profile = studentProfiles.save(new StudentProfile(user, album, null));
        Study study = studies.save(new Study(profile, field, startYear, (short) semester));
        // „zdolność” studenta: średnio ok. 3,9; część osób słabsza, część bardzo dobra
        ability.put(study, Math.clamp(3.9 + random.nextGaussian() * 0.6, 2.4, 5.3));
        absenceRate.put(study, random.nextDouble() < 0.15 ? 0.18 : 0.04);
        return study;
    }

    private List<Study> cohort(FieldOfStudy field, int firstAlbum, int count, short startYear, int semester) {
        List<Study> list = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            String[] name = nextName();
            list.add(student(name[0], name[1], String.valueOf(firstAlbum + i), field, startYear, semester));
        }
        return list;
    }

    private static final String[] WOMEN = {"Zuzanna", "Julia", "Maja", "Zofia", "Hanna", "Wiktoria", "Alicja",
            "Emilia", "Lena", "Weronika", "Martyna", "Paulina", "Karolina", "Dominika", "Joanna", "Agata",
            "Patrycja", "Gabriela", "Kinga", "Monika", "Oliwia", "Amelia", "Nikola", "Laura"};
    private static final String[] MEN = {"Kacper", "Szymon", "Filip", "Mateusz", "Bartosz", "Wojciech", "Dawid",
            "Igor", "Oskar", "Adrian", "Kamil", "Łukasz", "Marcin", "Hubert", "Mikołaj", "Patryk", "Sebastian",
            "Damian", "Antoni", "Franciszek", "Jan", "Stanisław", "Aleksander", "Maksymilian"};
    /** Nazwisko w formie męskiej i żeńskiej („Nowak” – takie samo). */
    private static final String[] SURNAMES = {"Wiśniewski/Wiśniewska", "Kowalczyk", "Kamiński/Kamińska",
            "Woźniak", "Kozłowski/Kozłowska", "Jankowski/Jankowska", "Mazur", "Kwiatkowski/Kwiatkowska",
            "Kaczmarek", "Piotrowski/Piotrowska", "Grabowski/Grabowska", "Pawłowski/Pawłowska", "Michalski/Michalska",
            "Król", "Wieczorek", "Jabłoński/Jabłońska", "Wróbel", "Nowakowski/Nowakowska", "Majewski/Majewska",
            "Olszewski/Olszewska", "Stępień", "Jaworski/Jaworska", "Adamczyk", "Dudek", "Nowicki/Nowicka",
            "Górecki/Górecka", "Witkowski/Witkowska", "Walczak", "Rutkowski/Rutkowska", "Michalak", "Szewczyk",
            "Ostrowski/Ostrowska", "Tomaszewski/Tomaszewska", "Pietrzak", "Marciniak", "Wróblewski/Wróblewska",
            "Zalewski/Zalewska", "Jakubowski/Jakubowska", "Jasiński/Jasińska", "Zawadzki/Zawadzka",
            "Sadowski/Sadowska", "Bąk", "Chmielewski/Chmielewska", "Włodarczyk", "Borkowski/Borkowska",
            "Czarnecki/Czarnecka", "Sawicki/Sawicka", "Sokołowski/Sokołowska", "Urbański/Urbańska", "Kubiak",
            "Maciejewski/Maciejewska", "Szczepański/Szczepańska", "Kucharski/Kucharska", "Kalinowski/Kalinowska",
            "Mazurek", "Wysocki/Wysocka", "Adamski/Adamska", "Kaźmierczak", "Wasilewski/Wasilewska", "Sobczak",
            "Czerwiński/Czerwińska", "Andrzejewski/Andrzejewska", "Cieślak", "Głowacki/Głowacka",
            "Zakrzewski/Zakrzewska", "Kołodziej", "Sikorski/Sikorska", "Krajewski/Krajewska", "Gajewski/Gajewska",
            "Szymczak", "Szulc", "Baranowski/Baranowska", "Laskowski/Laskowska", "Brzeziński/Brzezińska",
            "Makowski/Makowska", "Ziółkowski/Ziółkowska", "Przybylski/Przybylska"};

    /** Kolejne imię i nazwisko – bez powtórzeń nazwisk, płeć na zmianę z odrobiną losowości. */
    private String[] nextName() {
        int i = nameCounter++;
        boolean woman = random.nextBoolean();
        String[] forms = SURNAMES[(i * 7) % SURNAMES.length].split("/");
        String surname = woman && forms.length > 1 ? forms[1] : forms[0];
        String first = woman ? WOMEN[random.nextInt(WOMEN.length)] : MEN[random.nextInt(MEN.length)];
        return new String[]{first, surname};
    }

    private void announce(Announcement announcement, int daysAgo) {
        announcementAge.put(announcements.save(announcement), daysAgo);
    }

    private GradingScale scale(GradingScaleType type) {
        return scales.findAllWithValues().stream().filter(s -> s.getType() == type).findFirst().orElseThrow();
    }

    private static GradeValue label(GradingScale scale, String label) {
        return scale.getValues().stream().filter(v -> v.getLabel().equals(label)).findFirst().orElseThrow();
    }

    private static int academicYear(LocalDate date) {
        return date.getMonthValue() >= 8 ? date.getYear() : date.getYear() - 1;
    }

    private static String termName(TermType type, LocalDate start) {
        int year = academicYear(start);
        return (type == TermType.WINTER ? "Semestr zimowy " : "Semestr letni ") + year + "/" + (year + 1) % 100;
    }

    private static String email(Study study) {
        return study.getStudent().getUser().getEmail();
    }
}
