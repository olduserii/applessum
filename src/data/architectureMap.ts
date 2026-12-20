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
    title: 'Исправлен вход в Apple Account (bag.xml + POST-редиректы)',
    description:
      'Вместо прямого запроса без завершающего / и без обработки редиректов клиент резолвит authenticateAccount из init.itunes.apple.com/bag.xml, сам переотправляет POST при 301/302/307/308, хранит macOS GUID, cookies и pod-хост в Keychain.',
  },
  {
    index: '02',
    title: 'Реальная 2FA и прозрачная диагностика вместо Cocoa-ошибки',
    description:
      'Перед вызовом PropertyListSerialization проверяется HTTP-статус, пустое тело (204) и тип ответа. Коды 5002 / 2042 и MZFinance.BadLogin.Configurator_message корректно включают поле 6-значного кода 2FA.',
  },
  {
    index: '03',
    title: 'Настоящий импорт и очистка .ipa через ZIPFoundation',
    description:
      'Импорт открывает настоящий ZIP-архив, читает Payload/*.app/Info.plist (название, Bundle ID, версию, MinimumOSVersion), проверяет SC_Info/*.sinf и по-настоящему удаляет iTunesMetadata.plist и ZipMetadata.plist.',
  },
  {
    index: '04',
    title: 'Без локального сервера и itms-services://',
    description:
      'Локальный HTTP/OTA сервер, вкладка «Сервер» и itms-services:// полностью удалены. Оставлены только 3 сфокусированные вкладки: Поиск (App Store + каталог), Аккаунт и Файлы IPA с экспортом через ShareLink.',
  },
];

export const PORT_MAPPING: PortMappingRow[] = [
  {
    component: 'Авторизация Apple Account',
    originalLogic: 'bag.xml + auth/v1/native/fast/ + MZFinance + 2FA',
    swiftNative: 'AppleStoreClient + NoRedirectDelegate + KeychainVault',
    statusLabel: 'Исправлено',
    targetFile: 'Appleseum/Core/AppleStoreClient.swift',
  },
  {
    component: 'Сессия, cookies и macOS GUID',
    originalLogic: 'Локальный cookie jar + постоянный device GUID',
    swiftNative: 'HTTPCookieStorage + SerializedCookie в Keychain',
    statusLabel: 'Портировано',
    targetFile: 'Appleseum/Core/KeychainVault.swift',
  },
  {
    component: 'Поиск, лицензия и загрузка',
    originalLogic: 'iTunes Search + buyProduct + volumeStoreDownloadProduct',
    swiftNative: 'Поиск по регионам, бесплатная покупка и CDN + sinfs',
    statusLabel: 'Портировано',
    targetFile: 'Appleseum/Views/CatalogView.swift',
  },
  {
    component: 'Импорт и очистка .ipa',
    originalLogic: 'ZIP чтение Info.plist + удаление iTunesMetadata + replicateSinf',
    swiftNative: 'IPAPackageManager + ZIPFoundation (SPM 0.9.19)',
    statusLabel: 'Реальный ZIP',
    targetFile: 'Appleseum/Core/IPAPackageManager.swift',
  },
  {
    component: 'Каталог Appleseum Store',
    originalLogic: 'Загрузка catalog.json с кэшированием',
    swiftNative: 'StoreCatalogService + ETag кэш',
    statusLabel: 'Портировано',
    targetFile: 'Appleseum/Core/StoreCatalogService.swift',
  },
  {
    component: 'Библиотека IPA и v1.2.1',
    originalLogic: 'Импорт, SHA-256, переименование, экспорт файла',
    swiftNative: 'DownloadsView + fileImporter + ShareLink + карандаш',
    statusLabel: 'Без OTA-сервера',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Почему на скриншоте была ошибка «isn’t in the correct format»',
    summary: 'Старый клиент отправлял POST на /auth/v1/native/fast без завершающего «/» и без обработки HTTP 302.',
    detail:
      'URLSession при 302 сбрасывает POST в GET и теряет XML-тело. Apple возвращает HTML, JSON или пустой 204-ответ, который PropertyListSerialization не может прочитать. Теперь перед парсингом проверяется HTTP-код и тело ответа, а редиректы обрабатываются вручную с сохранением POST-запроса.',
  },
  {
    title: 'Опциональный Anisette v3 в настройках входа',
    summary: 'Если Apple отвечает пустым HTTP 204 или требует X-Apple-I-MD заголовки.',
    detail:
      'В разделе «Anisette и диагностика» на экране входа можно указать адрес собственного Anisette v3 сервера — клиент сам загрузит заголовки X-Apple-I-MD* и приложит их к запросам входа, покупки и загрузки. Лог ответов отображается прямо там же.',
  },
  {
    title: 'Настоящая работа с ZIP/IPA (replicateSinf и очистка)',
    summary: 'Подключён пакет ZIPFoundation 0.9.19 через Swift Package Manager в ios/project.yml.',
    detail:
      'При скачивании с аккаунта в режиме «Личная копия» клиент записывает sinfs в Payload/*.app/SC_Info/ по Manifest.plist (как replicateSinf). В режиме «Портативный IPA» (и по кнопке «Очистить метаданные») реально удаляются iTunesMetadata.plist и META-INF/com.apple.ZipMetadata.plist.',
  },
  {
    title: 'Контраст полей ввода в тёмной теме iOS',
    summary: 'На скриншоте плейсхолдер «Пароль» был почти не виден в Dark Mode.',
    detail:
      'В новом AccountExportView над каждым полем добавлены явные подписи, контрастный плейсхолдер, кнопка показа пароля (иконка глаза) и отдельная карточка ошибки с моноширинным текстом и выделением.',
  },
];
