import type { ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ApiError } from '@tokstudiow/shared/api/apiError';
import { ERROR_MESSAGES } from '@tokstudiow/shared/i18n/errors';
import { OfflineError } from '../api/session';
import { colors, common } from '../theme';
import { Button } from './Button';

/** Komunikat błędu: brak sieci, znany kod z API albo ogólny opis (domyślnie – dla odczytu danych). */
export function loadErrorMessage(error: unknown, fallback = 'Nie udało się wczytać danych. Spróbuj ponownie.'): string {
    if (error instanceof OfflineError) {
        return error.message;
    }
    if (error instanceof ApiError && error.code !== null && Object.hasOwn(ERROR_MESSAGES, error.code)) {
        return ERROR_MESSAGES[error.code as keyof typeof ERROR_MESSAGES];
    }
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        return ERROR_MESSAGES.ACCESS_DENIED;
    }
    return fallback;
}

interface Props<T> {
    query: { isPending: boolean; error: Error | null; data: T | undefined; refetch: () => unknown };
    children: (data: T) => ReactNode;
}

/** Ładowanie i błąd zapytania w jednym miejscu; treść dostaje gotowe dane. */
export function QueryState<T>({ query, children }: Props<T>) {
    if (query.isPending) {
        return (
            <View style={{ padding: 24, alignItems: 'center' }}>
                <ActivityIndicator color={colors.navy} />
            </View>
        );
    }
    if (query.error || query.data === undefined) {
        return (
            <View style={{ padding: 16, gap: 12 }}>
                <Text style={common.error} accessibilityRole="alert">
                    {loadErrorMessage(query.error)}
                </Text>
                <Button label="Spróbuj ponownie" variant="secondary" onPress={() => void query.refetch()} />
            </View>
        );
    }
    return <>{children(query.data)}</>;
}
