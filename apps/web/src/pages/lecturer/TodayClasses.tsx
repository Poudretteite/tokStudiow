import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api } from '../../api/client';
import type { ClassSession, Schedule } from '@tokstudiow/shared/api/types';
import { errorMessage } from '@tokstudiow/shared/i18n/errors';
import { COMPONENT_LABELS } from '@tokstudiow/shared/i18n/labels';
import { dayPlan, timeRange, todayIso, type PlanItem } from '@tokstudiow/shared/lib/schedule';
import { Panel } from '../../components/Panel';
import { QueryState } from '../../components/QueryState';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { attendanceHref, LECTURER_SCHEDULE_KEY } from '../../lib/teaching';

/**
 * Dzisiejsze zajęcia prowadzącego z planu. „Sprawdź obecność” to jedno kliknięcie: zajęcia
 * (z godzinami i salą z planu) tworzą się same, a lista obecności otwiera się od razu.
 */
export function TodayClasses() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const schedule = useQuery({
        queryKey: LECTURER_SCHEDULE_KEY,
        queryFn: () => api<Schedule>('/api/lecturer/schedule'),
    });
    const today = todayIso();

    const open = useMutation({
        mutationFn: async (item: PlanItem) => {
            if (item.sessionId) {
                return item.sessionId;
            }
            const session = await api<ClassSession>(`/api/lecturer/groups/${encodeURIComponent(item.groupId)}/sessions`, {
                method: 'POST',
                body: JSON.stringify({
                    date: today,
                    startTime: item.startTime,
                    endTime: item.endTime,
                    roomId: item.roomId || null,
                }),
            });
            return session.id;
        },
        onSuccess: async (sessionId, item) => {
            // utworzone zajęcia są już w planie – kolejne kliknięcie nie doda ich drugi raz
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: LECTURER_SCHEDULE_KEY }),
                queryClient.invalidateQueries({
                    queryKey: ['lecturer', 'groups', encodeURIComponent(item.groupId), 'sessions'],
                }),
            ]);
            await navigate(attendanceHref(item.groupId, sessionId));
        },
    });

    return (
        <Panel title="Dzisiejsze zajęcia" flush>
            <QueryState query={schedule}>
                {(data) => {
                    const items = dayPlan(data, today);
                    if (items.length === 0) {
                        return <p className="p-4 text-muted">Dziś nie masz zajęć według planu.</p>;
                    }
                    return (
                        <>
                            <ul className="divide-y divide-line">
                                {items.map((item) => (
                                    <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                                        <div className="min-w-48 flex-1">
                                            <Link
                                                to={`/teaching/${item.groupId}`}
                                                className={`font-semibold text-navy underline-offset-2 hover:underline ${
                                                    item.cancelled ? 'line-through' : ''
                                                }`}
                                            >
                                                {item.courseName}
                                            </Link>
                                            <div className="text-sm text-muted">
                                                {timeRange(item)}, {COMPONENT_LABELS[item.componentType].toLowerCase()}, gr.{' '}
                                                {item.groupNumber}, {item.roomLabel}
                                            </div>
                                        </div>
                                        {item.cancelled ? (
                                            <span className="text-sm text-muted">odwołane</span>
                                        ) : (
                                            <Button
                                                type="button"
                                                className="px-3 py-1 text-sm"
                                                loading={open.isPending && open.variables?.id === item.id}
                                                disabled={open.isPending}
                                                onClick={() => open.mutate(item)}
                                            >
                                                {item.sessionId ? 'Lista obecności' : 'Sprawdź obecność'}
                                            </Button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {open.isError && (
                                <div className="p-4">
                                    <Alert>{errorMessage(open.error)}</Alert>
                                </div>
                            )}
                        </>
                    );
                }}
            </QueryState>
        </Panel>
    );
}
