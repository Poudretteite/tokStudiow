import { PageHeader } from '../../components/PageHeader';
import { Tabs } from '../../components/ui/Tabs';
import { RoomsTab } from './RoomsTab';
import { TermsTab } from './TermsTab';

/** Struktura uczelni, której używają wszystkie wydziały: semestry i sale. */
export function UniversityPage() {
    return (
        <>
            <PageHeader title="Uczelnia" crumbs={[{ label: 'Uczelnia' }]} />
            <Tabs
                label="Struktura uczelni"
                tabs={[
                    { id: 'terms', label: 'Semestry', content: <TermsTab /> },
                    { id: 'rooms', label: 'Sale', content: <RoomsTab /> },
                ]}
            />
        </>
    );
}
