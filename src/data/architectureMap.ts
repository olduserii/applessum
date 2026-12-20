export interface PortMappingRow {
  component: string;
  goOriginal: string;
  swiftNative: string;
  principleStatus: string;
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
    title: 'Установка без кабеля, джейлбрейка и переподписания',
    description:
      'Сохраняется базовый механизм appleseum: приложение раздаёт локальный manifest.plist и .ipa, а iOS ставит пакет штатным вызовом itms-services:// через Safari или системный обработчик.',
  },
  {
    index: '02',
    title: 'Три режима работы — теперь без iSH на одном устройстве',
    description:
      'Локальный режим (1 устройство) больше не требует эмулятора iSH: встроенный сервер NWListener запускается прямо внутри приложения. Режим локальной сети (2 устройства) и публичный режим с --url-prefix полностью сохранены.',
  },
  {
    index: '03',
    title: 'Портативные пакеты и чистый экспорт из вашего аккаунта',
    description:
      'Новый модуль экспорта позволяет скачать нужное приложение из истории покупок вашего Apple Account и сохранить готовый .ipa в «Файлы» — либо с сохранением привязки, либо очищенным от iTunesMetadata.plist.',
  },
  {
    index: '04',
    title: 'Безопасность и паритет с v1.2.1',
    description:
      'Токены сессии хранятся только в аппаратном Keychain iOS и не уходят на сторонние серверы. Сохранена функция v1.2.1: прямое переименование записей в списке загрузок.',
  },
];

export const PORT_MAPPING: PortMappingRow[] = [
  {
    component: 'HTTP / OTA сервер',
    goOriginal: 'net/http (Go бинарник / iSH)',
    swiftNative: 'Network.framework (NWListener, HTTP/1.1 + TLS)',
    principleStatus: 'Без изменений + без iSH',
    targetFile: 'Appleseum/Core/LocalOTAServer.swift',
  },
  {
    component: 'Генерация OTA манифеста',
    goOriginal: 'Go XML template + itms-services://',
    swiftNative: 'PropertyListEncoder + ManifestBuilder',
    principleStatus: '100% совместим',
    targetFile: 'Appleseum/Core/ManifestBuilder.swift',
  },
  {
    component: 'Каталог Appleseum Store',
    goOriginal: 'HTTP клиент к hyperion-cs/appleseum-store',
    swiftNative: 'URLSession + ETag кэш (StoreCatalogService)',
    principleStatus: '100% совместим',
    targetFile: 'Appleseum/Core/StoreCatalogService.swift',
  },
  {
    component: 'Обработка .ipa пакетов',
    goOriginal: 'archive/zip + чистка iTunesMetadata.plist',
    swiftNative: 'IPAPackageManager + чистка/экспорт SINF',
    principleStatus: 'Расширено экспортом',
    targetFile: 'Appleseum/Core/IPAPackageManager.swift',
  },
  {
    component: 'Загрузка из Apple Account',
    goOriginal: 'Store API клиент (сессия пользователя)',
    swiftNative: 'AppleStoreClient + 2FA + KeychainVault',
    principleStatus: 'Добавлен экспорт .ipa',
    targetFile: 'Appleseum/Core/AppleStoreClient.swift',
  },
  {
    component: 'Интерфейс и загрузки v1.2.1',
    goOriginal: 'Встроенный Web UI (Safari) + переименование',
    swiftNative: 'SwiftUI (iOS 27) + ShareLink / fileExporter',
    principleStatus: 'Паритет v1.2.1',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Требование HTTPS для itms-services:// в iOS',
    summary: 'Системный демон itunesstored требует доверенный TLS-сертификат при установке по ссылке.',
    detail:
      'В локальном режиме (1 устройство) используйте локальный CA-профиль, установленный в «Настройки → Основные → VPN и управление устройством», либо публичный reverse-proxy с Let’s Encrypt и параметром URL Prefix — точно так же, как в оригинальном appleseum v1.2.1.',
  },
  {
    title: 'Фоновая работа локального сервера во время установки',
    summary: 'Когда Safari и SpringBoard забирают .ipa с localhost, приложение переходит в фон.',
    detail:
      'В AppleseumApp.swift реализован UIBackgroundTaskIdentifier и удержание локального сокета активным до полного завершения ответа GET /ipa/:id.ipa.',
  },
  {
    title: 'Аутентификация Apple Account (GSA / Anisette)',
    summary: 'Для прямой загрузки .ipa из личной истории покупок iOS не даёт приватные системные токены сторонним приложениям.',
    detail:
      'AppleStoreClient.swift реализует чистую архитектуру клиента: учётные данные хранятся только в KeychainVault, поддерживается ввод 6-значного кода 2FA, а при необходимости можно подключить собственный доверенный Anisette/SRP-провайдер без передачи пароля третьим лицам.',
  },
  {
    title: 'Сборка исходников на macOS / iOS 27',
    summary: 'В этом веб-окружении нет Xcode SDK для компиляции подписанного бинарника.',
    detail:
      'Вы можете скачать полный XcodeGen-проект (.zip) со всеми Swift 6 файлами, Info.plist, Entitlements и README, затем на Mac выполнить xcodegen generate и открыть Appleseum.xcodeproj в Xcode.',
  },
];
