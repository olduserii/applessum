# Appleseum iOS — настоящий движок hyperion-cs/appleseum v1.2.1

Это нативное SwiftUI-приложение **линкует настоящий, неизменённый Go-движок `applekit` и `applekit/ipa`** из `hyperion-cs/appleseum` (тег `appleseum-v1.2.1`) через `go build -buildmode=c-archive` (`libappleseum.a`) прямо внутри GitHub Actions на `macos-latest`.

## Что именно работает 1-в-1

- **Вход Apple Account**: настоящий GrandSlam SRP-6a 2048-bit + IDMS/ADI provisioning + uTLS Configurator + 2FA (`applekit.Authenticator.SignIn`), сохранение устройства в `apple-device.json` и сессии в Keychain.
- **Список всех покупок и удалённых приложений**: настоящий `client.Catalog` (`ph2.itunes.apple.com/settings` + `ph2.itunes.apple.com/purchaseHistory` + проверка платформы + отметка `delisted: true`), плюс выбор прошлых версий (`client.Versions`).
- **Настоящий каталог Appleseum Store**: загрузка `https://github.com/hyperion-cs/appleseum-store/releases/latest/download/index.v2.zip`, разбор `index.v2.yaml`, все категории, версии и прямые ссылки на релизные `.ipa`.
- **Настоящий импорт и очистка .ipa**: `applekit/ipa.InspectDetails` (чтение `Info.plist`, `MetadataPrivacy`, `PortableManifest`, `Sinfs`, `CryptId`, SHA-256) и `applekit/ipa.RepackIpa` (`CleanMetadata: true, NormalizeZip: true`), переименование записей (v1.2.1), экспорт через `ShareLink`.

Локальный сервер и `itms-services://` полностью убраны.
