import { useAuth } from '../../auth/AuthContext';
import { ScheduleScreen } from '../../screens/ScheduleScreen';

/** Zakładka „Plan”: student widzi też prowadzących, prowadzący – tylko swoje grupy. */
export default function PlanTab() {
    const { user } = useAuth();
    return user?.role === 'LECTURER' ? (
        <ScheduleScreen endpoint="/api/lecturer/schedule" showLecturer={false} />
    ) : (
        <ScheduleScreen endpoint="/api/me/schedule" showLecturer />
    );
}
