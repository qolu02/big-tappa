# Big Tappa

An Android app for keeping in touch with people. Give someone a loop, such as "every two weeks", and tap it when you have talked. The ring runs down until you do.

- **Loops** for each person, with an optional reminder.
- **Birthdays** and holidays on a calendar.
- **People** with photos, groups, cities and your own fields.
- **Themes** made from two colors.
- **Backups** to a file you keep.

## Offline

Big Tappa never connects to the internet. Release builds are made without Android's `INTERNET` permission, so the system itself holds the app to that. There are no accounts, analytics or ads. Everything stays on the phone unless you export a backup. See the [privacy policy](PRIVACY.md).

## Build

You need Node 20 or later, a JDK and the Android SDK.

```bash
npm install
npx expo run:android          # development build with live reload
```

A release build:

```bash
BIG_TAPPA_RELEASE=1 npx expo prebuild --platform android --clean
cd android && ./gradlew bundleRelease
```

Checks before a change goes in:

```bash
npm test
npm run typecheck
npm run lint
```

## Layout

- `src/app/` screens, one file per route (Expo Router)
- `src/domain/` plain logic with tests; no device or database access
- `src/db/` SQLite and photo files
- `src/ui/` the components every screen is built from
- `scripts/` generators for the city list, textures, icons and the licenses page

## Credits

- Built on [Expo](https://expo.dev) and React Native; the project began from Expo's default template (MIT).
- Cities from [GeoNames](https://www.geonames.org), CC BY 4.0.
- Typefaces Archivo and IBM Plex Sans, SIL Open Font License.
- Icons from [Lucide](https://lucide.dev), ISC License.

Every bundled library and its license is listed in the app under Settings, About, Licenses.

## License

[MIT](LICENSE)
