import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { colors, common } from '../theme';

interface Action {
    label: string;
    onPress: () => void;
}

/** Ekran z jednym komunikatem: ładowanie, brak połączenia, rola bez wersji mobilnej. */
export function MessageScreen({ title, text, loading = false, actions = [] }: {
    title?: string;
    text?: string;
    loading?: boolean;
    actions?: Action[];
}) {
    return (
        <View style={[common.screen, common.centered]}>
            {loading && <ActivityIndicator size="large" color={colors.navy} />}
            {title && <Text style={[common.title, { textAlign: 'center' }]}>{title}</Text>}
            {text && <Text style={[common.text, { textAlign: 'center' }]}>{text}</Text>}
            {actions.map((a, i) => (
                <Button key={a.label} label={a.label} onPress={a.onPress} variant={i === 0 ? 'primary' : 'secondary'} />
            ))}
        </View>
    );
}
