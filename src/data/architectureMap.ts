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
    title: 'Живой загрузчик: МБ/с, ETA, прогресс, Отмена и Повтор',
    description:
      'Для Appleseum Store подключён URLSessionDownloadDelegate с реальными событиями байтов, EWMA-скоростью, оценкой времени, проверкой SHA-256 и таймаутами. Для Apple Account добавлен потоковый реестр задач в Go (StartDownloadIPA / GetTransfer / CancelTransfer).',
  },
  {
    index: '02',
    title: 'Настоящий вход applekit и история покупок с прогрессом',
    description:
      'Неизменённый Go-движок hyperion-cs/appleseum v1.2.1 (GrandSlam SRP-6a + ADI + uTLS + 2FA) и ph2.itunes.apple.com с обложками, фильтрами «Все / Удалённые / Активные», живым прогрессом синхронизации и выбором прошлых версий.',
  },
  {
    index: '03',
    title: 'Appleseum Store v2: иконки icons.zip и все версии',
    description:
      'Загружаются index.v2.zip (index.v2.yaml) и архив иконок icons.zip (2,4 МБ). У каждого приложения доступны все опубликованные версии, категории, поиск и встроенная полоса прогресса загрузки прямо в списке.',
  },
  {
    index: '04',
    title: 'Режим сохранения SINF и метаданных (до загрузки и до экспорта)',
    description:
      'В «Покупках», при импорте и в новом листе «Экспорт .ipa» можно выбрать: сохранить личную копию (SINF + iTunesMetadata.plist), очистить метаданные (оставив SINF) или удалить SC_Info/*.sinf и метаданные. Экспорт создаёт копию и не изменяет оригинал в библиотеке.',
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
    component: 'Загрузка с Apple CDN',
    originalLogic: 'client.Download(ctx, id, ver, out, progress)',
    swiftNative: 'StartDownloadIPA + GetTransfer + CancelTransfer + RepackIpa',
    statusLabel: 'МБ/с · Режим SINF',
    targetFile: 'Appleseum/Core/AppController.swift',
  },
  {
    component: 'Загрузка из Appleseum Store',
    originalLogic: 'index.v2.zip + icons.zip + SHA-256 check',
    swiftNative: 'StoreDownloadManager (URLSessionDownloadDelegate, Swift 5)',
    statusLabel: 'МБ/с · ETA · SHA-256',
    targetFile: 'Appleseum/Core/StoreDownloadManager.swift',
  },
  {
    component: 'История покупок и удалённые',
    originalLogic: 'ph2.itunes.apple.com (client.Catalog progress)',
    swiftNative: 'PurchasesView + выбор режима IPA до загрузки',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/PurchasesView.swift',
  },
  {
    component: 'Каталог Appleseum Store',
    originalLogic: 'index.v2.yaml (все версии) + icons.zip',
    swiftNative: 'StoreView + лист выбора всех версий + прогресс',
    statusLabel: 'v2 + иконки',
    targetFile: 'Appleseum/Views/StoreView.swift',
  },
  {
    component: 'Экспорт, инспектор и перепаковка .ipa',
    originalLogic: 'applekit/ipa.InspectDetails + RepackIpa',
    swiftNative: 'DownloadsView + лист «Экспорт .ipa» + «Инспектор IPA»',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Исправление ошибки сборки GitHub Actions (Step 10, exit code 65)',
    summary: 'Сборка 2704 падала на xcodebuild при строгом режиме SWIFT_VERSION: "6.0".',
    detail:
      'Сборка libappleseum.a (Go 1.27) и XcodeGen проходили успешно. В сборке 2704 появился StoreDownloadManager, который создавался прямо в AppController.init() с [weak self], что в сочетании с SWIFT_VERSION: "6.0" вызывало ошибку изоляции/инициализации. В сборке 2705 проект переведён на SWIFT_VERSION: "5.0" + minimal, StoreDownloadManager создаётся лениво через ensureStoreDownloader() без захвата self в init(), URLSession также инициализируется лениво, а все колбэки переведены на immutable let и lock.withLock.',
  },
  {
    title: 'Выбор «сохранять DRM/SINF или нет» до загрузки и до экспорта',
    summary: 'Реальные возможности applekit/ipa v1.2.1 без ложной расшифровки FairPlay.',
    detail:
      'Оригинальный hyperion-cs/appleseum не расшифровывает FairPlay (cryptId = 1), а управляет метаданными владельца (iTunesMetadata.plist) и файлами привязки SC_Info/*.sinf (а также PortableManifest). Теперь в «Покупках», импорте и листе «Экспорт .ipa» доступны 3 режима: «Личная (с SINF)», «Без метаданных» (CleanMetadata + NormalizeZip) и «Без SINF» (CleanMetadata + RemoveSinfs + предупреждение для cryptId = 1). Экспорт создаёт отдельную временную копию, не перезаписывая файл в библиотеке.',
  },
  {
    title: 'Живой загрузчик для Apple Account и Appleseum Store',
    summary: 'Полоса прогресса, МБ/с, ETA, Отмена и Повтор.',
    detail:
      'В StoreDownloadManager используется URLSessionDownloadDelegate с EWMA-скоростью, таймаутами и проверкой SHA-256. Для Apple Account Swift опрашивает Appleseum_GetTransfer каждые 250 мс и показывает этап, скачанные мегабайты, скорость и оставшееся время.',
  },
  {
    title: 'Что намеренно НЕ переносилось по вашему запросу',
    summary: 'Локальный HTTP/OTA-сервер и itms-services://.',
    detail:
      'По вашему запросу локальный сервер, установка по itms-services://, QR/mDNS и iSH-режим остаются полностью выключенными. Для выгрузки файла используется нативный ShareLink.',
  },
];
