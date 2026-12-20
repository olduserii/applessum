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
    title: 'Полный инспектор и перепаковка applekit/ipa',
    description:
      'Кнопка «Детали» открывает полный разбор: статус подписи, целостность, Team ID, сертификат, профиль, CryptID, SINF, AccountHint, SHA-256 и действия RepackIpa (очистка метаданных, нормализация ZIP, удаление SINF и Portable Manifest).',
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
    swiftNative: 'StartDownloadIPA + GetTransfer + CancelTransfer',
    statusLabel: 'МБ/с · ETA · Отмена',
    targetFile: 'Appleseum/Core/AppController.swift',
  },
  {
    component: 'Загрузка из Appleseum Store',
    originalLogic: 'index.v2.zip + icons.zip + SHA-256 check',
    swiftNative: 'StoreDownloadManager (URLSessionDownloadDelegate)',
    statusLabel: 'МБ/с · ETA · SHA-256',
    targetFile: 'Appleseum/Core/StoreDownloadManager.swift',
  },
  {
    component: 'История покупок и удалённые',
    originalLogic: 'ph2.itunes.apple.com (client.Catalog progress)',
    swiftNative: 'PurchasesView (Все / Удалённые / Активные) + иконки',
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
    component: 'Инспектор и перепаковка .ipa',
    originalLogic: 'applekit/ipa.InspectDetails + RepackIpa',
    swiftNative: 'DownloadsView + лист «Инспектор IPA»',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Почему на скриншоте «МТС Банк» крутился бесконечный спиннер',
    summary: 'Старая версия использовала URLSession.shared.download(from:) без делегата прогресса.',
    detail:
      'Сама ссылка в index.v2.yaml (ru.mtsbank.mobbank.beta v1.3, 62 319 672 байт) отвечает HTTP 200. Но URLSession.shared.download(from:) не отдаёт промежуточные байты, скорость, ETA или статус ожидания — поэтому во время загрузки отображался только спиннер «Загрузка…». В новой сборке (2704) подключён StoreDownloadManager с реальной скоростью, процентами, таймером ожидания, таймаутами и отменой.',
  },
  {
    title: 'Потоковый прогресс для Apple Account (StartDownloadIPA)',
    summary: 'Раньше в client.Download передавался nil вместо callback.',
    detail:
      'В ios-engine/main.go добавлен реестр активных задач с context.WithCancel и EWMA-расчётом скорости. Swift опрашивает Appleseum_GetTransfer каждые 250 мс и показывает этап (Подготовка лицензии / Загрузка с CDN Apple / Сборка IPA), скачанные мегабайты, скорость и оставшееся время.',
  },
  {
    title: 'Какие функции из appleseum v1.2.1 добавлены в эту сборку',
    summary: 'Иконки icons.zip, все версии Store, прогресс покупок и полный инспектор IPA.',
    detail:
      'Добавлены загрузка архива icons.zip для StoreView, отображение всех версий каждого приложения в index.v2.yaml, обложки покупок через artworkUrl, полоса прогресса синхронизации ph2.itunes.apple.com, полный лист «Инспектор IPA» (подпись, Team ID, профиль, сертификат, CryptID, SINF, AccountHint) и все флаги RepackIpa.',
  },
  {
    title: 'Что намеренно НЕ переносилось по вашему запросу',
    summary: 'Локальный HTTP/OTA-сервер и itms-services://.',
    detail:
      'В предыдущем запросе вы попросили убрать локальный сервер и установку по itms-services:// — эти модули (и зависимый от них QR-код/mDNS/iSH-режим) остаются полностью выключенными. Для экспорта используется нативный ShareLink.',
  },
];
