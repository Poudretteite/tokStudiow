import { PageHeader } from '../../components/PageHeader';
import { Tabs } from '../../components/ui/Tabs';
import { FacultiesTab } from './FacultiesTab';
import { RoomsTab } from './RoomsTab';
import { TermsTab } from './TermsTab';

/** Struktura wspólna dla całej uczelni: semestry, sale i wydziały. */
export function UniversityPage() {
    return (
        <>
            <PageHeader title="Uczelnia" crumbs={[{ label: 'Uczelnia' }]} />
            <Tabs
                label="Struktura uczelni"
                tabs={[
                    { id: 'terms', label: 'Semestry', content: <TermsTab /> },
                    { id: 'rooms', label: 'Sale', content: <RoomsTab /> },
                    { id: 'faculties', label: 'Wydziały', content: <FacultiesTab /> },
                ]}
            />
        </>
    );
}
