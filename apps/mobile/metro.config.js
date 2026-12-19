// Metro (bundler Expo) w monorepo: Expo sam widzi katalog główny i packages/shared.
// Wyjątek to React: web ma react 19.3.1 w głównym node_modules, a React Native 0.88 wymaga
// dokładnie 19.3.0 (apps/mobile/node_modules). Dwie kopie Reacta w paczce psują hooki,
// więc każdy import „react” – także z bibliotek w głównym node_modules – trafia do kopii aplikacji.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// dowolny plik aplikacji jako punkt startu – rozwiązywanie zaczyna się wtedy od apps/mobile/node_modules
const appEntry = path.join(__dirname, 'package.json');
const upstream = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (moduleName === 'react' || moduleName.startsWith('react/')) {
        return context.resolveRequest({ ...context, originModulePath: appEntry }, moduleName, platform);
    }
    return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
