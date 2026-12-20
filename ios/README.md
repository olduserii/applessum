# Appleseum iOS — настоящий движок hyperion-cs/appleseum v1.2.1

Это нативное SwiftUI-приложение **линкует настоящий, неизменённый Go-движок `applekit` и `applekit/ipa`** из `hyperion-cs/appleseum` (тег `appleseum-v1.2.1`) через `go build -buildmode=c-archive` (`libappleseum.a`) прямо внутри GitHub Actions на `macos-latest`.

## Что именно работает 1-в-1

- **Вход Apple Account**: настоящий GrandSlam SRP-6a 2048-bit + IDMS/ADI provisioning + uTLS Configurator + 2FA (`applekit.Authenticator.SignIn`), сохранение устройства в `apple-device.json` и сессии в Keychain.
- **История покупок и удалённых приложений**: `client.Catalog` (`ph2.itunes.apple.com/settings` + `/purchaseHistory`) с живым прогрессом синхронизации, обложками, фильтрами **Все / Удалённые / Активные** и выбором прошлых версий.
- **Каталог Appleseum Store**: загрузка `index.v2.zip` (`index.v2.yaml`) и иконок `icons.zip`, все версии каждого приложения, поиск, категории и проверка SHA-256 после скачивания.
- **Живой загрузчик с прогрессом**: полоса прогресса, скачано/всего МБ, реальная скорость (`МБ/с`), оценка оставшегося времени (ETA), таймер подключения, кнопки **Отменить** и **Повторить** как для Apple Account, так и для Appleseum Store.
- **Выбор режима SINF и метаданных (до скачивания и до экспорта)**: для «Покупок», импорта и листа «Экспорт .ipa» можно выбрать: сохранить личную копию (SINF + метаданные аккаунта), очистить `iTunesMetadata.plist` (сохранив SINF) или удалить `SC_Info/*.sinf` и метаданные (`applekit/ipa.RepackIpa`). Экспорт создаёт временную копию и не затирает оригинал в библиотеке.
- **Полный инспектор и перепаковка IPA**: `applekit/ipa.InspectDetails` (подпись, Team ID, сертификат, профиль, CryptID, SINF, `AccountHint`, `MetadataPrivacy`, `PortableManifest`, SHA-256) и `applekit/ipa.RepackIpa` (очистка метаданных, нормализация ZIP, удаление SINF), переименование записей (v1.2.1), экспорт через `ShareLink`.

Локальный сервер и `itms-services://` полностью убраны.
