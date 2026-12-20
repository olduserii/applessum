# Appleseum IPA (iOS) — порт авторизации и работы с IPA

Нативное приложение на **Swift 6 / SwiftUI** без локального сервера и без `itms-services://`: только рабочий вход в Apple Account (как в `hyperion-cs/appleseum` / `ipatool`), поиск и экспорт `.ipa` из App Store, каталог `appleseum-store` и полноценный импорт/очистка `.ipa` файлов через **ZIPFoundation**.

## Что исправлено во входе в Apple Account

Ранее `auth.itunes.apple.com/auth/v1/native/fast` без завершающего `/` и без обработки HTTP 302 редиректов возвращал не-plist ответ, из-за чего `PropertyListSerialization` выдавал ошибку `The data couldn't be read because it isn't in the correct format.`.

Теперь реализован полный протокол:
- Разрешение актуального `authenticateAccount` URL из `https://init.itunes.apple.com/bag.xml?guid=<GUID>` (с каскадным fallback на `auth/v1/native/fast/` и `MZFinance.woa/wa/authenticate`).
- Ручная обработка HTTP `301 / 302 / 307 / 308` без сброса `POST` в `GET` и с отслеживанием `pod` хоста (`pXX-buy.itunes.apple.com`).
- Сохранение эмулированного macOS `guid`, `storeFront` (`x-set-apple-store-front`) и сессионных cookies в Keychain.
- Корректная обработка 2FA (`MZFinance.BadLogin.Configurator_message`, коды `5002 / 2034 / 2042`, повтор с `attempt = 2` и 6-значным кодом).
- Подробная диагностика HTTP-ответа вместо нечитаемой ошибки парсера.
- Опциональный URL собственного Anisette v3 сервера (на случай, если Apple требует заголовки `X-Apple-I-MD*`).

## Реальный импорт, очистка и экспорт .ipa (ZIPFoundation)

- Чтение настоящего `Payload/<App>.app/Info.plist` (название, `Bundle ID`, версия, минимальная iOS, `CFBundleExecutable`).
- Проверка наличия `iTunesMetadata.plist`, `META-INF/com.apple.ZipMetadata.plist` и `SC_Info/*.sinf`.
- **Портативный IPA**: реальное удаление `iTunesMetadata.plist` и `META-INF/com.apple.ZipMetadata.plist` из архива через `ZIPFoundation`.
- **Личная копия**: инъекция `sinfs` (`replicateSinf` по `SC_Info/Manifest.plist`) и сохранение метаданных без парольного токена.
- Вычисление SHA-256, переименование записей (v1.2.1), экспорт через `ShareLink` и сохранение в «Файлы».

## Сборка

```bash
brew install xcodegen
cd ios
xcodegen generate
open Appleseum.xcodeproj
```

Или просто отправьте изменения в GitHub — workflow `.github/workflows/build-ipa.yml` сам скачает `ZIPFoundation`, сгенерирует проект и соберёт `.ipa`.
