/**
 * Konfiguracja budowy na podstawie app.json. Adres API (EXPO_PUBLIC_API_URL z .env.local) trafia do
 * aplikacji przy budowie. Android w wersji wydaniowej domyślnie blokuje zwykłe HTTP – zgoda na nie jest
 * włączana tylko wtedy, gdy adres API zaczyna się od http:// (pokaz w sieci lokalnej, bez certyfikatu).
 * Z adresem https:// aplikacja nie wyśle niczego bez szyfrowania.
 */
module.exports = ({ config }) => {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
    const cleartext = apiUrl.startsWith('http://');
    return {
        ...config,
        plugins: config.plugins.map((plugin) =>
            plugin === 'expo-build-properties'
                ? [
                      'expo-build-properties',
                      {
                          android: {
                              usesCleartextTraffic: cleartext,
                              // telefony z ostatnich lat (64-bitowy ARM) – mniejszy plik i szybsza budowa
                              buildArchs: ['arm64-v8a'],
                          },
                      },
                  ]
                : plugin,
        ),
    };
};
