import { Navigate, Route, Routes } from 'react-router';
import { RequireAuth } from './auth/RequireAuth';
import { RequireRole } from './auth/RequireRole';
import { AppLayout } from './layout/AppLayout';
import { HomePage } from './pages/HomePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { LoginPage } from './pages/LoginPage';
import { MySchedulePage } from './pages/SchedulePage';
import { GroupDetailsPage } from './pages/student/GroupDetailsPage';
import { MyGroupsPage } from './pages/student/MyGroupsPage';
import { TranscriptPage } from './pages/student/TranscriptPage';
import { LecturerGroupPage } from './pages/lecturer/LecturerGroupPage';
import { LecturerGroupsPage } from './pages/lecturer/LecturerGroupsPage';
import { DeanGroupPage } from './pages/dean/DeanGroupPage';
import { DeanGroupsPage } from './pages/dean/DeanGroupsPage';
import { StudentsPage } from './pages/dean/StudentsPage';
import { StructurePage } from './pages/dean/StructurePage';
import { AuditPage } from './pages/admin/AuditPage';
import { UniversityPage } from './pages/admin/UniversityPage';
import { UsersPage } from './pages/admin/UsersPage';

export default function App() {
    return (
        <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth />}>
                <Route path="/" element={<AppLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="password" element={<ChangePasswordPage />} />
                    <Route path="announcements" element={<AnnouncementsPage />} />
                    <Route element={<RequireRole roles={['STUDENT', 'LECTURER']} />}>
                        <Route path="schedule" element={<MySchedulePage />} />
                    </Route>
                    <Route element={<RequireRole roles={['STUDENT']} />}>
                        <Route path="groups" element={<MyGroupsPage />} />
                        <Route path="groups/:groupId" element={<GroupDetailsPage />} />
                        <Route path="transcript" element={<TranscriptPage />} />
                    </Route>
                    <Route element={<RequireRole roles={['LECTURER']} />}>
                        <Route path="teaching" element={<LecturerGroupsPage />} />
                        <Route path="teaching/:groupId" element={<LecturerGroupPage />} />
                    </Route>
                    <Route element={<RequireRole roles={['DEAN_OFFICE']} />}>
                        <Route path="dean/groups" element={<DeanGroupsPage />} />
                        <Route path="dean/groups/:groupId" element={<DeanGroupPage />} />
                        <Route path="dean/students" element={<StudentsPage />} />
                        <Route path="dean/structure" element={<StructurePage />} />
                    </Route>
                    <Route element={<RequireRole roles={['ADMIN']} />}>
                        <Route path="admin/users" element={<UsersPage />} />
                        <Route path="admin/university" element={<UniversityPage />} />
                        <Route path="admin/audit" element={<AuditPage />} />
                    </Route>
                </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
