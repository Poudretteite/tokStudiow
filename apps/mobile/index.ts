import { registerRootComponent } from 'expo';

import App from './src/App';

// rejestruje komponent główny tak samo w Expo Go i w natywnym buildzie
registerRootComponent(App);
