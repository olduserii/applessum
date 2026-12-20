import type { SwiftProjectFile } from './swiftCoreFiles';

export const SWIFT_VIEW_FILES: SwiftProjectFile[] = [
  {
    path: 'Appleseum/Views/RootTabView.swift',
    folder: 'Appleseum/Views',
    name: 'RootTabView.swift',
    language: 'swift',
    summary: '3 чистые вкладки SwiftUI: Поиск / Каталог, Аккаунт, Файлы IPA (без сервера и локальной установки).',
    content: `import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        TabView {
            Tab("Поиск", systemImage: "magnifyingglass") {
                CatalogView(controller: controller)
            }

            Tab("Аккаунт", systemImage: "person.crop.circle") {
                AccountExportView(controller: controller)
            }

            Tab("Файлы IPA", systemImage: "archivebox") {
                DownloadsView(controller: controller)
            }
            .badge(controller.archives.filter { $0.state == .downloading || $0.state == .processing }.count)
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
    summary: 'Поиск в App Store (itunes.apple.com) + каталог appleseum-store + выбор политики экспорта .ipa.',
    content: `import SwiftUI

struct CatalogView: View {
    enum SourceMode: String, CaseIterable, Identifiable {
        case appStore = "App Store"
        case appleseumStore = "Каталог"
        var id: String { rawValue }
    }

    @Bindable var controller: AppController
    @State private var sourceMode: SourceMode = .appStore
    @State private var query = ""

    private var filteredCatalog: [CatalogAppItem] {
        guard !query.isEmpty else { return controller.catalog }
        return controller.catalog.filter {
            $0.title.localizedCaseInsensitiveContains(query) ||
            $0.bundleIdentifier.localizedCaseInsensitiveContains(query)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("Источник", selection: $sourceMode) {
                        ForEach(SourceMode.allCases) { mode in
                            Text(mode.rawValue).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)

                    if sourceMode == .appStore {
                        Picker("Регион Store", selection: $controller.selectedStorefront) {
                            ForEach(StorefrontOption.presets) { option in
                                Text(option.name).tag(option)
                            }
                        }

                        Picker("Формат .ipa", selection: $controller.defaultExportPolicy) {
                            ForEach(IPAExportPolicy.allCases) { policy in
                                Text(policy.title).tag(policy)
                            }
                        }
                    }
                }

                if sourceMode == .appStore {
                    Section("Результаты App Store") {
                        if controller.isSearching {
                            ProgressView("Поиск в App Store…")
                        } else if let err = controller.searchError {
                            Text(err).font(.footnote).foregroundStyle(.red)
                        } else if controller.searchResults.isEmpty {
                            ContentUnavailableView(
                                "Найдите приложение",
                                systemImage: "magnifyingglass",
                                description: Text("Введите название в строке поиска и нажмите «Найти», чтобы скачать .ipa через ваш Apple Account.")
                            )
                        } else {
                            ForEach(controller.searchResults) { item in
                                HStack(spacing: 12) {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(item.trackName).font(.headline)
                                        Text("\\(item.sellerName) · v\\(item.version) · \\(item.sizeDisplay)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                        Text(item.bundleId)
                                            .font(.caption2.monospaced())
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button("Скачать") {
                                        Task {
                                            await controller.downloadFromAppStore(item, policy: controller.defaultExportPolicy)
                                        }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                                .padding(.vertical, 4)
                            }
                        }
                    }
                } else {
                    Section("Appleseum Store") {
                        if controller.isCatalogLoading && controller.catalog.isEmpty {
                            ProgressView("Загрузка каталога…")
                        } else if filteredCatalog.isEmpty {
                            ContentUnavailableView(
                                "Каталог пуст",
                                systemImage: "archivebox",
                                description: Text("Потяните вниз для обновления или импортируйте свой .ipa во вкладке «Файлы IPA».")
                            )
                        } else {
                            ForEach(filteredCatalog) { item in
                                HStack(spacing: 12) {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(item.title).font(.headline)
                                        Text("\\(item.developer) · v\\(item.version) · iOS \\(item.minIOSVersion)+")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button("Скачать") {
                                        Task { await controller.enqueueFromCatalog(item) }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                                .padding(.vertical, 4)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Appleseum")
            .searchable(text: $query, prompt: sourceMode == .appStore ? "Название приложения в App Store" : "Поиск в каталоге")
            .onSubmit(of: .search) {
                if sourceMode == .appStore {
                    Task { await controller.searchAppStore(query: query) }
                }
            }
            .refreshable {
                if sourceMode == .appStore && !query.isEmpty {
                    await controller.searchAppStore(query: query)
                } else {
                    await controller.refreshCatalog()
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
    summary: 'Контрастный экран входа в Apple Account (с видимыми подписями в Dark Mode), 2FA, настройкой Anisette v3 и логом ответов Apple.',
    content: `import SwiftUI

struct AccountExportView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var twoFactorCode = ""
    @State private var anisetteDraft = ""
    @State private var showAdvanced = false

    var body: some View {
        NavigationStack {
            Form {
                if let session = controller.accountSession {
                    Section("Активная сессия") {
                        LabeledContent("Имя", value: session.accountName)
                        LabeledContent("Apple ID", value: session.appleIDEmail)
                        LabeledContent("DSID", value: session.dsid)
                        LabeledContent("Storefront", value: session.storefront)
                        LabeledContent("Pod", value: session.podHost)
                        LabeledContent("GUID", value: session.guid)
                            .font(.caption.monospaced())
                    }

                    Section {
                        Button("Выйти из аккаунта", role: .destructive) {
                            Task { await controller.signOut() }
                        }
                    }
                } else {
                    Section {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Apple ID (email)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            TextField("name@icloud.com", text: $email)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                        }
                        .padding(.vertical, 2)

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Пароль")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            HStack {
                                if showPassword {
                                    TextField("Введите пароль Apple ID", text: $password)
                                        .textInputAutocapitalization(.never)
                                        .autocorrectionDisabled()
                                } else {
                                    SecureField("Введите пароль Apple ID", text: $password)
                                }
                                Button {
                                    showPassword.toggle()
                                } label: {
                                    Image(systemName: showPassword ? "eye.slash" : "eye")
                                        .foregroundStyle(.secondary)
                                }
                                .buttonStyle(.borderless)
                            }
                        }
                        .padding(.vertical, 2)

                        if controller.requiresTwoFactor {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("Код подтверждения 2FA")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("123456", text: $twoFactorCode)
                                    .keyboardType(.numberPad)
                                    .font(.title3.monospacedDigit())
                            }
                            .padding(.vertical, 2)
                        }
                    } header: {
                        Text("Вход в Apple Account")
                    } footer: {
                        Text("Используется постоянный macOS GUID (\\(controller.emulatedGUID.isEmpty ? "…" : controller.emulatedGUID)). Токен и cookies хранятся только в Keychain устройства.")
                    }

                    if let hint = controller.twoFactorHint {
                        Section {
                            Label(hint, systemImage: "lock.shield")
                                .font(.footnote)
                                .foregroundStyle(.blue)
                        }
                    }

                    if let error = controller.authError {
                        Section("Ошибка авторизации") {
                            Text(error)
                                .font(.footnote.monospaced())
                                .foregroundStyle(.red)
                                .textSelection(.enabled)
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
                                    .fontWeight(.semibold)
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        .disabled(email.isEmpty || password.isEmpty || controller.isAuthenticating || (controller.requiresTwoFactor && twoFactorCode.count < 6))
                    }

                    Section {
                        DisclosureGroup("Anisette и диагностика", isExpanded: $showAdvanced) {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("URL Anisette v3 (необязательно)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("https://your-anisette.example.com", text: $anisetteDraft)
                                    .keyboardType(.URL)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .font(.caption.monospaced())
                                Button("Сохранить URL Anisette") {
                                    controller.updateAnisetteURL(anisetteDraft)
                                }
                                .font(.caption)
                            }
                            .padding(.vertical, 4)

                            if !controller.authLogs.isEmpty {
                                ForEach(controller.authLogs.prefix(10)) { log in
                                    Text(log.message)
                                        .font(.caption2.monospaced())
                                        .foregroundStyle(.secondary)
                                        .textSelection(.enabled)
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Аккаунт")
            .onAppear {
                anisetteDraft = controller.anisetteURL
            }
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
    summary: 'Библиотека .ipa: реальный импорт из «Файлов», очистка iTunesMetadata.plist, переименование (v1.2.1), SHA-256 и экспорт через ShareLink.',
    content: `import SwiftUI
import UniformTypeIdentifiers

struct DownloadsView: View {
    @Bindable var controller: AppController
    @State private var showFileImporter = false
    @State private var importPolicy: IPAExportPolicy = .portableClean
    @State private var renamingRecord: IPAArchiveRecord?
    @State private var renameDraft = ""

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("При импорте", selection: $importPolicy) {
                        ForEach(IPAExportPolicy.allCases) { policy in
                            Text(policy.title).tag(policy)
                        }
                    }
                    .pickerStyle(.segmented)

                    Button {
                        showFileImporter = true
                    } label: {
                        Label("Импортировать .ipa из «Файлов»", systemImage: "folder.badge.plus")
                            .fontWeight(.medium)
                    }
                } footer: {
                    Text(importPolicy.detail)
                }

                if controller.archives.isEmpty {
                    ContentUnavailableView(
                        "Файлов IPA пока нет",
                        systemImage: "archivebox",
                        description: Text("Импортируйте локальный .ipa или скачайте приложение во вкладке «Поиск».")
                    )
                } else {
                    Section("Библиотека IPA") {
                        ForEach(controller.archives) { record in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack(alignment: .top) {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(record.displayName)
                                            .font(.headline)
                                        Text("\\(record.bundleIdentifier) · v\\(record.version)")
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                        Text("\\(record.sourceLabel) · iOS \\(record.minimumOSVersion)+ · \\(record.formattedSize)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    // Переименование записи (функция appleseum v1.2.1)
                                    Button {
                                        renameDraft = record.displayName
                                        renamingRecord = record
                                    } label: {
                                        Image(systemName: "pencil")
                                    }
                                    .buttonStyle(.borderless)
                                    .accessibilityLabel("Переименовать запись")
                                }

                                if record.state == .downloading || record.state == .processing {
                                    ProgressView(value: record.progress) {
                                        Text(record.state == .downloading ? "Загрузка…" : "Обработка архива ZIP…")
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                    }
                                } else if record.state == .ready {
                                    Text(
                                        "iTunesMetadata: \\(record.containsPersonalMetadata ? "есть" : "очищено") · SC_Info/sinf: \\(record.containsSinf ? "есть" : "нет")"
                                    )
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)

                                    if let sha = record.sha256Hex {
                                        Text("SHA-256: \\(sha.prefix(16))…")
                                            .font(.caption2.monospaced())
                                            .foregroundStyle(.secondary)
                                    }

                                    HStack(spacing: 8) {
                                        if let fileURL = record.localIPAURL {
                                            ShareLink(item: fileURL) {
                                                Label("Экспорт .ipa", systemImage: "square.and.arrow.up")
                                            }
                                            .buttonStyle(.borderedProminent)
                                            .controlSize(.small)
                                        }

                                        if record.containsPersonalMetadata {
                                            Button("Очистить метаданные") {
                                                Task { await controller.stripMetadata(for: record.id) }
                                            }
                                            .buttonStyle(.bordered)
                                            .controlSize(.small)
                                        }
                                    }
                                } else if record.state == .failed, let err = record.errorMessage {
                                    Text(err)
                                        .font(.caption)
                                        .foregroundStyle(.red)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                        .onDelete { offsets in
                            for idx in offsets {
                                controller.deleteArchive(id: controller.archives[idx].id)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Файлы IPA")
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [UTType(filenameExtension: "ipa") ?? .archive, .zip],
                allowsMultipleSelection: false
            ) { result in
                if case .success(let urls) = result, let first = urls.first {
                    Task { await controller.importLocalIPA(from: first, policy: importPolicy) }
                }
            }
            .alert("Переименовать пакет", isPresented: Binding(
                get: { renamingRecord != nil },
                set: { if !$0 { renamingRecord = nil } }
            )) {
                TextField("Новое название", text: $renameDraft)
                Button("Отмена", role: .cancel) { renamingRecord = nil }
                Button("Сохранить") {
                    if let target = renamingRecord {
                        controller.renameArchive(id: target.id, newName: renameDraft)
                    }
                    renamingRecord = nil
                }
            }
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
    summary: 'Поддержка открытия и сохранения файлов .ipa через приложение «Файлы» и AirDrop (без лишних сетевых разрешений).',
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
  <string>2702</string>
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
    summary: 'Минимальные права приложения (Keychain access group).',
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
