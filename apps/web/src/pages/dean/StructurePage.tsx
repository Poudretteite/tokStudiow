import { useAuth } from '../../auth/AuthContext';
import { PageHeader } from '../../components/PageHeader';
import { Alert } from '../../components/ui/Alert';
import { Tabs } from '../../components/ui/Tabs';
import { CoursesTab } from './CoursesTab';
import { FacultyTab } from './FacultyTab';
import { FieldsTab } from './FieldsTab';

/** Struktura wydziału prowadzona przez dziekanat: kierunki, przedmioty i dane wydziału. */
export function StructurePage() {
    const { user } = useAuth();
    const facultyId = user?.facultyId ?? null;

    return (
        <>
            <PageHeader title="Struktura wydziału" crumbs={[{ label: 'Struktura wydziału' }]} />
            {facultyId === null ? (
                <Alert>Konto dziekanatu nie jest przypisane do wydziału. Poproś administratora o poprawienie konta.</Alert>
            ) : (
                <Tabs
                    label="Struktura wydziału"
                    tabs={[
                        { id: 'fields', label: 'Kierunki', content: <FieldsTab facultyId={facultyId} /> },
                        { id: 'courses', label: 'Przedmioty', content: <CoursesTab facultyId={facultyId} /> },
                        { id: 'faculty', label: 'Wydział', content: <FacultyTab facultyId={facultyId} /> },
                    ]}
                />
            )}
        </>
    );
}
