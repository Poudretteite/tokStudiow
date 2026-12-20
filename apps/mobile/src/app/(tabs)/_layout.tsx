import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { colors } from '../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** Ikona zakładki w kolorach aplikacji (te same co tabBarActiveTintColor / tabBarInactiveTintColor). */
function icon(name: IconName) {
    return ({ focused, size }: { focused: boolean; size: number }) => (
        <Ionicons name={name} color={focused ? colors.navy : colors.muted} size={size} />
    );
}

/** Dolne zakładki studenta: plan, zajęcia (oceny i obecności), ogłoszenia, indeks i konto. */
export default function TabsLayout() {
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
                options={{ title: 'Moje zajęcia', tabBarLabel: 'Zajęcia', tabBarIcon: icon('school-outline') }}
            />
            <Tabs.Screen
                name="announcements"
                options={{ title: 'Ogłoszenia', tabBarIcon: icon('megaphone-outline') }}
            />
            <Tabs.Screen
                name="transcript"
                options={{ title: 'Indeks', tabBarIcon: icon('ribbon-outline') }}
            />
            <Tabs.Screen name="account" options={{ title: 'Konto', tabBarIcon: icon('person-circle-outline') }} />
        </Tabs>
    );
}
