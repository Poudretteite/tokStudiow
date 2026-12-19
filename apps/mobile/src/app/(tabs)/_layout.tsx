import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { useAuth } from '../../auth/AuthContext';
import { colors } from '../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** Ikona zakładki w kolorach aplikacji (te same co tabBarActiveTintColor / tabBarInactiveTintColor). */
function icon(name: IconName) {
    return ({ focused, size }: { focused: boolean; size: number }) => (
        <Ionicons name={name} color={focused ? colors.navy : colors.muted} size={size} />
    );
}

/** Dolne zakładki. „Moje zajęcia” są tylko dla studenta – prowadzący widzi plan i konto. */
export default function TabsLayout() {
    const { user } = useAuth();
    const student = user?.role === 'STUDENT';

    return (
        <Tabs
            screenOptions={{
                tabBarActiveTintColor: colors.navy,
                tabBarInactiveTintColor: colors.muted,
                headerTitleStyle: { color: colors.ink },
                sceneStyle: { backgroundColor: colors.page },
            }}
        >
            <Tabs.Screen
                name="index"
                options={{ title: 'Plan zajęć', tabBarLabel: 'Plan', tabBarIcon: icon('calendar-outline') }}
            />
            <Tabs.Screen
                name="groups"
                options={{
                    title: 'Moje zajęcia',
                    tabBarLabel: 'Zajęcia',
                    tabBarIcon: icon('school-outline'),
                    // null ukrywa zakładkę (i trasę) dla prowadzącego
                    href: student ? undefined : null,
                }}
            />
            <Tabs.Screen name="account" options={{ title: 'Konto', tabBarIcon: icon('person-circle-outline') }} />
        </Tabs>
    );
}
