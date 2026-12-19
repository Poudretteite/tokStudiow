import { Pressable, Text } from 'react-native';
import { common } from '../theme';

interface Props {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    variant?: 'primary' | 'secondary';
    accessibilityLabel?: string;
}

export function Button({ label, onPress, disabled = false, variant = 'primary', accessibilityLabel }: Props) {
    const primary = variant === 'primary';
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                primary ? common.button : common.secondaryButton,
                primary && pressed && common.buttonPressed,
                disabled && common.buttonDisabled,
            ]}
        >
            <Text style={primary ? common.buttonText : common.secondaryText}>{label}</Text>
        </Pressable>
    );
}
