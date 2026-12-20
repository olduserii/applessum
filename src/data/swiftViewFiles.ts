import type { SwiftProjectFile } from './swiftCoreFiles';

export const SWIFT_VIEW_FILES: SwiftProjectFile[] = [
  {
    path: 'Appleseum/Views/RootTabView.swift',
    folder: 'Appleseum/Views',
    name: 'RootTabView.swift',
    language: 'swift',
    summary: 'Корневой SwiftUI TabView для iOS 27 с 5 разделами: Установщик, Каталог, Экспорт IPA, Загрузки, Сервер.',
    content: `import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController
    @Environment(\\.openURL) private var openURL

    var body: some View {
        TabView {
            Tab("Каталог", systemImage: "square.grid.2x2") {
                CatalogView(controller: controller)
            }

            Tab("Экспорт IPA", systemImage: "arrow.down.doc") {
                AccountExportView(controller: controller)
            }

            Tab("Загрузки", systemImage: "tray.and.arrow.down") {
                DownloadsView(controller: controller)
            }
            .badge(controller.downloads.filter { $0.state == .downloading }.count)

            Tab("Сервер", systemImage: "network") {
                ServerControlView(controller: controller)
            }
        }
        .onChange(of: controller.activeInstallURL) { _, newURL in
            guard let url = newURL else { return }
            openURL(url)
            controller.activeInstallURL = nil
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/CatalogView.swift',
    folder: 'Appleseum/Views',
    name: 'CatalogView.swift',
    language: 'swift',
    summary: 'Каталог портативных приложений appleseum-store + импорт локального .ipa из приложения «Файлы».',
    content: `import SwiftUI
import UniformTypeIdentifiers

struct CatalogView: View {
    @Bindable var controller: AppController
    @State private var searchText = ""
    @State private var showFileImporter = false

    private var filteredItems: [CatalogAppItem] {
        guard !searchText.isEmpty else { return controller.catalog }
        return controller.catalog.filter {
            $0.title.localizedCaseInsensitiveContains(searchText) ||
            $0.bundleIdentifier.localizedCaseInsensitiveContains(searchText)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if controller.isCatalogLoading && controller.catalog.isEmpty {
                    ProgressView("Загрузка каталога…")
                } else if filteredItems.isEmpty {
                    ContentUnavailableView(
                        "Каталог пуст",
                        systemImage: "archivebox",
                        description: Text("Подключите интернет для загрузки appleseum-store или импортируйте локальный .ipa.")
                    )
                } else {
                    ForEach(filteredItems) { item in
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.title)
                                    .font(.headline)
                                Text("\\(item.developer) · v\\(item.version) · iOS \\(item.minIOSVersion)+")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button("Загрузить") {
                                Task { await controller.enqueueFromCatalog(item) }
                            }
                            .buttonStyle(.borderedProminent)
                            .controlSize(.small)
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            .navigationTitle("Appleseum")
            .searchable(text: $searchText, prompt: "Поиск по названию или Bundle ID")
            .refreshable {
                await controller.refreshCatalog()
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showFileImporter = true
                    } label: {
                        Label("Импорт IPA", systemImage: "folder.badge.plus")
                    }
                }
            }
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [UTType(filenameExtension: "ipa") ?? .archive],
                allowsMultipleSelection: false
            ) { result in
                if case .success(let urls) = result, let first = urls.first {
                    Task { await controller.importLocalIPA(from: first, policy: .portableClean) }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/AccountExportView.swift',
    folder: 'Appleseum/Views',
    name: 'AccountExportView.swift',
    language: 'swift',
    summary: 'Вход в Apple Account (с 2FA) и экспорт нужных .ipa из истории покупок в «Файлы» или очередь OTA.',
    content: `import SwiftUI

struct AccountExportView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var twoFactorCode = ""
    @State private var selectedPolicy: IPAExportPolicy = .portableClean

    var body: some View {
        NavigationStack {
            Form {
                if let session = controller.accountSession {
                    Section("Активный аккаунт") {
                        LabeledContent("Apple ID", value: session.appleIDEmail)
                        LabeledContent("DSID", value: session.dsid)
                        Button("Выйти из аккаунта", role: .destructive) {
                            Task { await controller.signOut() }
                        }
                    }

                    Section("Формат экспорта .ipa") {
                        Picker("Политика", selection: $selectedPolicy) {
                            ForEach(IPAExportPolicy.allCases) { policy in
                                Text(policy.title).tag(policy)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(selectedPolicy.detail)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Section("Покупки на аккаунте") {
                        if controller.purchasedApps.isEmpty {
                            Text("Список покупок пуст. Проверьте доступ к MZFinance или настройки Anisette.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(controller.purchasedApps) { app in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(app.title).font(.headline)
                                        Text("\\(app.bundleIdentifier) · v\\(app.version)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button("Экспорт") {
                                        Task {
                                            await controller.exportAccountPurchase(
                                                app,
                                                versionId: app.externalVersionIds.first,
                                                policy: selectedPolicy
                                            )
                                        }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                            }
                        }
                    }
                } else {
                    Section {
                        TextField("Apple ID (email)", text: $email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Пароль", text: $password)
                        if controller.requiresTwoFactor {
                            TextField("Код 2FA (6 цифр)", text: $twoFactorCode)
                                .keyboardType(.numberPad)
                        }
                    } header: {
                        Text("Вход в Apple Account")
                    } footer: {
                        Text("Сессионный токен хранится исключительно в Keychain этого устройства. Используйте только проверенную сборку из официального репозитория.")
                    }

                    if let error = controller.authError {
                        Section {
                            Text(error)
                                .font(.footnote)
                                .foregroundStyle(.red)
                        }
                    }

                    Section {
                        Button {
                            Task {
                                await controller.signIn(
                                    email: email,
                                    password: password,
                                    code: controller.requiresTwoFactor ? twoFactorCode : nil
                                )
                            }
                        } label: {
                            if controller.isAuthenticating {
                                ProgressView().frame(maxWidth: .infinity)
                            } else {
                                Text(controller.requiresTwoFactor ? "Подтвердить 2FA" : "Войти")
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        .disabled(email.isEmpty || password.isEmpty || controller.isAuthenticating)
                    }
                }
            }
            .navigationTitle("Экспорт IPA")
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/DownloadsView.swift',
    folder: 'Appleseum/Views',
    name: 'DownloadsView.swift',
    language: 'swift',
    summary: 'Список загрузок с переименованием (v1.2.1), установкой через itms-services:// и экспортом ShareLink.',
    content: `import SwiftUI

struct DownloadsView: View {
    @Bindable var controller: AppController
    @State private var renamingEntry: DownloadEntry?
    @State private var renameDraft = ""

    var body: some View {
        NavigationStack {
            List {
                if controller.downloads.isEmpty {
                    ContentUnavailableView(
                        "Загрузок пока нет",
                        systemImage: "tray",
                        description: Text("Добавьте приложение из каталога или экспортируйте .ipa из вашего Apple Account.")
                    )
                } else {
                    ForEach(controller.downloads) { entry in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(entry.displayName)
                                        .font(.headline)
                                    Text("\\(entry.sourceLabel) · v\\(entry.version) · \\(entry.formattedSize)")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                // Переименование записи (функция appleseum v1.2.1)
                                Button {
                                    renameDraft = entry.displayName
                                    renamingEntry = entry
                                } label: {
                                    Image(systemName: "pencil")
                                }
                                .buttonStyle(.borderless)
                                .accessibilityLabel("Переименовать запись")
                            }

                            if entry.state == .downloading || entry.state == .cleaning {
                                ProgressView(value: entry.progress)
                            } else if entry.state == .ready {
                                HStack(spacing: 10) {
                                    Button("Установить OTA") {
                                        controller.installOverOTA(entry: entry)
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)

                                    if let fileURL = entry.localIPAURL {
                                        ShareLink(item: fileURL) {
                                            Label("Экспорт .ipa", systemImage: "square.and.arrow.up")
                                        }
                                        .buttonStyle(.bordered)
                                        .controlSize(.small)
                                    }
                                }
                            } else if entry.state == .failed, let err = entry.errorMessage {
                                Text(err)
                                    .font(.caption)
                                    .foregroundStyle(.red)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    .onDelete { offsets in
                        for idx in offsets {
                            controller.deleteDownload(id: controller.downloads[idx].id)
                        }
                    }
                }
            }
            .navigationTitle("Загрузки")
            .alert("Переименовать пакет", isPresented: Binding(
                get: { renamingEntry != nil },
                set: { if !$0 { renamingEntry = nil } }
            )) {
                TextField("Новое название", text: $renameDraft)
                Button("Отмена", role: .cancel) { renamingEntry = nil }
                Button("Сохранить") {
                    if let target = renamingEntry {
                        controller.renameDownload(id: target.id, newName: renameDraft)
                    }
                    renamingEntry = nil
                }
            }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/ServerControlView.swift',
    folder: 'Appleseum/Views',
    name: 'ServerControlView.swift',
    language: 'swift',
    summary: 'Управление режимами Local / LAN / Public (--url-prefix) и журнал запросов встроенного NWListener.',
    content: `import SwiftUI

struct ServerControlView: View {
    @Bindable var controller: AppController

    var body: some View {
        NavigationStack {
            Form {
                Section("Режим работы") {
                    Picker("Режим", selection: $controller.serverConfig.mode) {
                        ForEach(ServerMode.allCases) { mode in
                            Text(mode.title).tag(mode)
                        }
                    }
                    Text(controller.serverConfig.mode.subtitle)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("Параметры сервера") {
                    TextField("Порт", value: $controller.serverConfig.port, format: .number)
                        .keyboardType(.numberPad)
                    Toggle("Использовать TLS (HTTPS)", isOn: $controller.serverConfig.useTLS)
                    if controller.serverConfig.mode == .publicReverseProxy {
                        TextField("Публичный URL (https://...)", text: $controller.serverConfig.publicBaseURL)
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                    }
                    TextField("URL Prefix (например, /appleseum)", text: $controller.serverConfig.urlPrefix)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }

                Section("Состояние") {
                    LabeledContent("Статус", value: controller.isServerRunning ? "Активен" : "Остановлен")
                    if let address = controller.serverConfig.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress()) {
                        LabeledContent("Адрес", value: address.absoluteString)
                            .font(.caption.monospaced())
                    }
                    if let err = controller.serverError {
                        Text(err).font(.caption).foregroundStyle(.red)
                    }
                    Button(controller.isServerRunning ? "Перезапустить сервер" : "Запустить сервер") {
                        Task { await controller.startOrRestartServer() }
                    }
                }

                Section("Журнал запросов OTA") {
                    if controller.accessLogs.isEmpty {
                        Text("Запросов от Safari / itunesstored пока не поступало.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(controller.accessLogs.prefix(20)) { log in
                            HStack {
                                Text("\\(log.method) \\(log.path)")
                                    .font(.caption.monospaced())
                                    .lineLimit(1)
                                Spacer()
                                Text("\\(log.statusCode)")
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(log.statusCode < 400 ? .green : .red)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Сервер")
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Resources/Info.plist',
    folder: 'Appleseum/Resources',
    name: 'Info.plist',
    language: 'xml',
    summary: 'Разрешения локальной сети, схема itms-services:// и поддержка открытия файлов .ipa.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>ru</string>
  <key>CFBundleDisplayName</key>
  <string>Appleseum</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.2.1</string>
  <key>CFBundleVersion</key>
  <string>2701</string>
  <key>LSApplicationQueriesSchemes</key>
  <array>
    <string>itms-services</string>
  </array>
  <key>NSLocalNetworkUsageDescription</key>
  <string>Appleseum запускает локальный OTA-сервер для установки приложений без кабеля на этом или соседнем iPhone/iPad.</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
  <key>LSSupportsOpeningDocumentsInPlace</key>
  <true/>
  <key>UIFileSharingEnabled</key>
  <true/>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>iOS App Archive</string>
      <key>LSHandlerRank</key>
      <string>Alternate</string>
      <key>LSItemContentTypes</key>
      <array>
        <string>com.apple.itunes.ipa</string>
      </array>
    </dict>
  </array>
  <key>UILaunchScreen</key>
  <dict/>
</dict>
</plist>
`,
  },
  {
    path: 'Appleseum/Resources/Appleseum.entitlements',
    folder: 'Appleseum/Resources',
    name: 'Appleseum.entitlements',
    language: 'xml',
    summary: 'Минимальный набор прав (Keychain sharing внутри контейнера приложения).',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>keychain-access-groups</key>
  <array>
    <string>$(AppIdentifierPrefix)io.github.hyperioncs.appleseum</string>
  </array>
</dict>
</plist>
`,
  },
];
