import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { ServerSettingsTitle } from '../components/ServerAddressSheet';
import { colors, common } from '../theme';

interface Action {
    label: string;
    onPress: () => void;
}

/** Ekran z jednym komunikatem: ładowanie, brak połączenia, rola bez wersji mobilnej. */
export function MessageScreen({ title, text, loading = false, actions = [], onServerChanged }: {
    title?: string;
    text?: string;
    loading?: boolean;
    actions?: Action[];
    /** podane – przytrzymanie tytułu otwiera ukryte ustawienie adresu serwera */
    onServerChanged?: () => void;
}) {
    return (
        <View style={[common.screen, common.centered]}>
            {loading && <ActivityIndicator size="large" color={colors.navy} />}
            {title &&
                (onServerChanged ? (
                    <ServerSettingsTitle text={title} style={{ textAlign: 'center' }} onSaved={onServerChanged} />
                ) : (
                    <Text style={[common.title, { textAlign: 'center' }]}>{title}</Text>
                ))}
            {text && <Text style={[common.text, { textAlign: 'center' }]}>{text}</Text>}
            {actions.map((a, i) => (
                <Button key={a.label} label={a.label} onPress={a.onPress} variant={i === 0 ? 'primary' : 'secondary'} />
            ))}
        </View>
    );
}
