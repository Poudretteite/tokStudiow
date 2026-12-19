import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import type { Course, Faculty, FieldOfStudy, GradingScale } from '@tokstudiow/shared/api/types';
import { LEVEL_LABELS, MODE_LABELS } from '@tokstudiow/shared/i18n/labels';

export function fieldLabel(field: FieldOfStudy): string {
    return `${field.name}, ${LEVEL_LABELS[field.level]}, ${MODE_LABELS[field.mode]}`;
}

export const fieldsKey = (facultyId: string) => ['faculties', facultyId, 'fields'];
export const coursesKey = (fieldId: string) => ['fields-of-study', fieldId, 'courses'];

export function useFields(facultyId: string) {
    return useQuery({
        queryKey: fieldsKey(facultyId),
        queryFn: () => api<FieldOfStudy[]>(`/api/faculties/${encodeURIComponent(facultyId)}/fields-of-study`),
    });
}

export function useCourses(fieldId: string | undefined) {
    return useQuery({
        queryKey: coursesKey(fieldId ?? ''),
        enabled: fieldId !== undefined,
        queryFn: () => api<Course[]>(`/api/fields-of-study/${encodeURIComponent(fieldId!)}/courses`),
    });
}

export function useFaculty(facultyId: string) {
    return useQuery({
        queryKey: ['faculties', facultyId],
        queryFn: () => api<Faculty>(`/api/faculties/${encodeURIComponent(facultyId)}`),
    });
}

export function useGradingScales() {
    return useQuery({
        queryKey: ['grading-scales'],
        queryFn: () => api<GradingScale[]>('/api/grading-scales'),
        staleTime: Infinity,
    });
}

/**
 * Po zmianie struktury odświeża wszystko, co z niej korzysta – także katalog
 * zajęć przy tworzeniu grup (klucz ['faculties', id, 'catalog']).
 */
export function useRefreshStructure() {
    const queryClient = useQueryClient();
    return () =>
        Promise.all([
            queryClient.invalidateQueries({ queryKey: ['faculties'] }),
            queryClient.invalidateQueries({ queryKey: ['fields-of-study'] }),
        ]);
}
