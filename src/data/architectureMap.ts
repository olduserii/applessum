export interface PortMappingRow {
  component: string;
  originalLogic: string;
  swiftNative: string;
  statusLabel: string;
  targetFile: string;
}

export interface EngineeringNote {
  title: string;
  summary: string;
  detail: string;
}

export interface CorePrinciple {
  index: string;
  title: string;
  description: string;
}

export const CORE_PRINCIPLES: CorePrinciple[] = [
  {
    index: '01',
    title: 'Настоящий вход applekit (GrandSlam SRP-6a + IDMS/ADI + uTLS)',
    description:
      'Вместо самописного URLSession-клиента приложение встраивает неизменённый Go-движок hyperion-cs/appleseum v1.2.1 через c-archive (libappleseum.a) с полной поддержкой SRP-6a 2048-bit, ADI provisioning, uTLS и 2FA.',
  },
  {
    index: '02',
    title: 'Вся история покупок, включая удалённые приложения',
    description:
      'Вызов client.Catalog обращается к ph2.itunes.apple.com/settings и ph2.itunes.apple.com/purchaseHistory, проверяет платформу, помечает удалённые из App Store приложения (delisted: true) и загружает список прошлых версий.',
  },
  {
    index: '03',
    title: 'Реальный индекс hyperion-cs/appleseum-store (index.v2.zip)',
    description:
      'Вместо выдуманного catalog.json движок загружает актуальный index.v2.zip из GitHub Releases, распаковывает index.v2.yaml, разбирает категории, продукты, версии и прямые ссылки на релизные .ipa.',
  },
  {
    index: '04',
    title: 'Нативный разбор и очистка .ipa через applekit/ipa',
    description:
      'Импорт и скачивание используют оригинальные InspectDetails и RepackIpa (чтение MetadataPrivacy, PortableManifest, SINF, CryptId, SHA-256 и удаление iTunesMetadata.plist). Локальный сервер и itms-services:// полностью удалены.',
  },
];

export const PORT_MAPPING: PortMappingRow[] = [
  {
    component: 'Авторизация Apple Account',
    originalLogic: 'applekit.Authenticator.SignIn (SRP-6a, ADI, uTLS, 2FA)',
    swiftNative: 'libappleseum.a → Appleseum_SignIn + KeychainVault',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'ios-engine/main.go',
  },
  {
    component: 'История покупок и удалённые',
    originalLogic: 'ph2.itunes.apple.com (client.Catalog + Delisted)',
    swiftNative: 'PurchasesView (Все / Удалённые) + выбор версий',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/PurchasesView.swift',
  },
  {
    component: 'Каталог Appleseum Store',
    originalLogic: 'appleseum-store releases/latest/download/index.v2.zip',
    swiftNative: 'Appleseum_FetchStoreIndex → StoreView',
    statusLabel: 'index.v2.yaml',
    targetFile: 'Appleseum/Views/StoreView.swift',
  },
  {
    component: 'Импорт, инспекция и очистка .ipa',
    originalLogic: 'applekit/ipa.InspectDetails + RepackIpa',
    swiftNative: 'Appleseum_InspectIPA / UnbindIPA + DownloadsView',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
  {
    component: 'C ↔ Swift 6 мост',
    originalLogic: 'C-archive экспорт libappleseum.a / libappleseum.h',
    swiftNative: 'AppleseumCoreBridge + withMutableCString (strdup/free)',
    statusLabel: 'Swift 6',
    targetFile: 'Appleseum/Bridge/AppleseumCoreBridge.swift',
  },
  {
    component: 'Автосборка .ipa в CI',
    originalLogic: 'go build -buildmode=c-archive (GOOS=ios GOARCH=arm64)',
    swiftNative: 'GitHub Actions (Go 1.27 + XcodeGen + xcodebuild)',
    statusLabel: 'macos-latest',
    targetFile: '.github/workflows/build-ipa.yml',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Почему раньше не было удалённых приложений и не работал вход',
    summary: 'Прошлый вариант использовал упрощённый Swift-клиент и itunes.apple.com/search.',
    detail:
      'Публичный iTunes Search никогда не возвращает удалённые из App Store приложения, а упрощённый POST-запрос без GrandSlam SRP-6a, ADI provisioning и uTLS отклонялся серверами Apple (ошибка Cocoa о неверном формате). Сейчас оба репозитория прочитаны напрямую с GitHub, и в приложение встраивается оригинальный Go-движок appleseum-v1.2.1.',
  },
  {
    title: 'Как устроена история покупок (включая delisted)',
    summary: 'ph2.itunes.apple.com/settings + /purchaseHistory.',
    detail:
      'Оригинальный applekit запрашивает список лет владения, постранично скачивает историю покупок типа APP, определяет доступность в текущей витрине App Store и помечает удалённые приложения флагом delisted. Для любого такого приложения можно открыть лист «Версии» и скачать нужную сборку.',
  },
  {
    title: 'Настоящий формат appleseum-store (v2)',
    summary: 'index.v2.zip → index.v2.yaml.',
    detail:
      'Прежняя попытка читать catalog.json не соответствовала реальному репозиторию. Функция Appleseum_FetchStoreIndex скачивает официальный архив index.v2.zip, извлекает index.v2.yaml и собирает список приложений с категориями, минимальной версией iOS, SHA-256 и прямыми URL на GitHub Releases.',
  },
  {
    title: 'Сборка CGo для iOS (char* и mutability)',
    summary: 'Автоматический учёт сигнатур CGo в Swift.',
    detail:
      'При компиляции go build -buildmode=c-archive CGo генерирует параметры char* (без const). В AppleseumCoreBridge.swift строки передаются через withMutableCString (strdup + defer free), что устраняет конфликт типов UnsafePointer/UnsafeMutablePointer при сборке на macos-latest.',
  },
];
