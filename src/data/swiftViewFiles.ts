import type { SwiftProjectFile } from './swiftCoreFiles';

export const SWIFT_VIEW_FILES: SwiftProjectFile[] = [
  {
    path: 'Appleseum/Views/RootTabView.swift',
    folder: 'Appleseum/Views',
    name: 'RootTabView.swift',
    language: 'swift',
    summary: '4 чистые вкладки SwiftUI: Покупки (включая удалённые), Магазин (appleseum-store), Аккаунт и Файлы IPA.',
    content: `import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        TabView {
            Tab("Покупки", systemImage: "bag") {
                PurchasesView(controller: controller)
            }

            Tab("Магазин", systemImage: "square.grid.2x2") {
                StoreView(controller: controller)
            }

            Tab("Аккаунт", systemImage: "person.crop.circle") {
                AccountView(controller: controller)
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
    path: 'Appleseum/Views/PurchasesView.swift',
    folder: 'Appleseum/Views',
    name: 'PurchasesView.swift',
    language: 'swift',
    summary: 'Настоящая история покупок аккаунта (ph2.itunes.apple.com) с фильтром «Удалённые» и выбором старых версий.',
    content: `import SwiftUI

struct PurchasesView: View {
    enum Filter: String, CaseIterable, Identifiable {
        case all = "Все"
        case delisted = "Удалённые"
        var id: String { rawValue }
    }

    @Bindable var controller: AppController
    @State private var filter: Filter = .all
    @State private var query = ""
    @State private var versionPickerApp: AccountPurchase?
    @State private var loadedVersions: [String] = []
    @State private var isLoadingVersions = false
    @State private var versionError: String?

    private var visibleApps: [AccountPurchase] {
        controller.purchases.filter { app in
            if filter == .delisted && !app.delisted { return false }
            if !query.isEmpty && !app.name.localizedCaseInsensitiveContains(query) && !String(app.id).contains(query) {
                return false
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if controller.account == nil {
                    ContentUnavailableView(
                        "Войдите в Apple Account",
                        systemImage: "person.crop.circle.badge.questionmark",
                        description: Text("После входа во вкладке «Аккаунт» здесь появится вся история покупок, включая удалённые из App Store приложения.")
                    )
                } else {
                    Section {
                        Picker("Фильтр", selection: $filter) {
                            ForEach(Filter.allCases) { item in
                                Text(item.rawValue).tag(item)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    if controller.isPurchasesLoading && controller.purchases.isEmpty {
                        ProgressView("Загрузка истории покупок с ph2.itunes.apple.com…")
                    } else if let err = controller.purchasesError {
                        Text(err)
                            .font(.footnote)
                            .foregroundStyle(.red)
                    } else if visibleApps.isEmpty {
                        ContentUnavailableView(
                            filter == .delisted ? "Удалённых приложений нет" : "Список пуст",
                            systemImage: "bag",
                            description: Text("Потяните вниз, чтобы обновить историю покупок.")
                        )
                    } else {
                        Section("Найдено: \\(visibleApps.count)") {
                            ForEach(visibleApps) { app in
                                VStack(alignment: .leading, spacing: 6) {
                                    HStack(alignment: .top) {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(app.name)
                                                .font(.headline)
                                            Text(
                                                "ID \\(app.id) · \\(app.formattedSize)\\(app.delisted ? " · удалено из App Store" : "")"
                                            )
                                            .font(.caption)
                                            .foregroundStyle(app.delisted ? .orange : .secondary)
                                        }
                                        Spacer()
                                    }

                                    HStack(spacing: 8) {
                                        Button("Скачать IPA") {
                                            Task { await controller.downloadPurchase(app) }
                                        }
                                        .buttonStyle(.borderedProminent)
                                        .controlSize(.small)

                                        Button("Версии") {
                                            versionPickerApp = app
                                            loadedVersions = []
                                            versionError = nil
                                            isLoadingVersions = true
                                            Task {
                                                do {
                                                    let res = try await controller.listVersions(appId: app.id)
                                                    loadedVersions = res.ids.reversed()
                                                } catch {
                                                    versionError = error.localizedDescription
                                                }
                                                isLoadingVersions = false
                                            }
                                        }
                                        .buttonStyle(.bordered)
                                        .controlSize(.small)
                                    }
                                }
                                .padding(.vertical, 4)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Покупки")
            .searchable(text: $query, prompt: "Поиск по названию или ID")
            .refreshable {
                await controller.refreshPurchases()
            }
            .sheet(item: $versionPickerApp) { app in
                NavigationStack {
                    List {
                        if isLoadingVersions {
                            ProgressView("Загрузка версий…")
                        } else if let err = versionError {
                            Text(err).font(.footnote).foregroundStyle(.red)
                        } else {
                            ForEach(loadedVersions, id: \\.self) { vid in
                                HStack {
                                    Text(vid).font(.body.monospaced())
                                    Spacer()
                                    Button("Скачать") {
                                        versionPickerApp = nil
                                        Task { await controller.downloadPurchase(app, versionId: vid) }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                            }
                        }
                    }
                    .navigationTitle(app.name)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Закрыть") { versionPickerApp = nil }
                        }
                    }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/StoreView.swift',
    folder: 'Appleseum/Views',
    name: 'StoreView.swift',
    language: 'swift',
    summary: 'Настоящий каталог hyperion-cs/appleseum-store (index.v2.zip -> index.v2.yaml) с фильтром категорий и прямым скачиванием .ipa.',
    content: `import SwiftUI

struct StoreView: View {
    @Bindable var controller: AppController
    @State private var query = ""
    @State private var selectedCategory = "Все"

    private var categories: [String] {
        let unique = Set(controller.storeApps.map(\\.category).filter { !$0.isEmpty })
        return ["Все"] + unique.sorted()
    }

    private var filteredApps: [StoreCatalogApp] {
        controller.storeApps.filter { app in
            if selectedCategory != "Все" && app.category != selectedCategory { return false }
            if !query.isEmpty {
                let q = query.lowercased()
                return app.name.lowercased().contains(q)
                    || app.productName.lowercased().contains(q)
                    || app.bundleId.lowercased().contains(q)
                    || app.developerName.lowercased().contains(q)
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if !categories.isEmpty && categories.count > 1 {
                    Section {
                        Picker("Категория", selection: $selectedCategory) {
                            ForEach(categories, id: \\.self) { cat in
                                Text(cat).tag(cat)
                            }
                        }
                    }
                }

                if controller.isStoreLoading && controller.storeApps.isEmpty {
                    ProgressView("Загрузка каталога appleseum-store (index.v2.zip)…")
                } else if let err = controller.storeError {
                    Text(err)
                        .font(.footnote)
                        .foregroundStyle(.red)
                } else if filteredApps.isEmpty {
                    ContentUnavailableView(
                        "Ничего не найдено",
                        systemImage: "square.grid.2x2",
                        description: Text("Потяните вниз, чтобы обновить index.v2.zip из appleseum-store.")
                    )
                } else {
                    Section("Appleseum Store · \\(filteredApps.count)") {
                        ForEach(filteredApps) { app in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(app.name).font(.headline)
                                    Text("\\(app.developerName) · v\\(app.version) · iOS \\(app.minOs)+ · \\(app.formattedSize)")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Text(app.bundleId)
                                        .font(.caption2.monospaced())
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Button("Скачать") {
                                    Task { await controller.downloadFromStore(app) }
                                }
                                .buttonStyle(.borderedProminent)
                                .controlSize(.small)
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }
            }
            .navigationTitle("Магазин")
            .searchable(text: $query, prompt: "Поиск в appleseum-store")
            .refreshable {
                await controller.refreshStoreIndex()
            }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/AccountView.swift',
    folder: 'Appleseum/Views',
    name: 'AccountView.swift',
    language: 'swift',
    summary: 'Вход через реальный applekit (GrandSlam SRP-6a + IDMS/ADI + uTLS + 2FA) с контрастными подписями в Dark Mode.',
    content: `import SwiftUI

struct AccountView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var twoFactorCode = ""

    var body: some View {
        NavigationStack {
            Form {
                if let account = controller.account {
                    Section("Активный Apple Account") {
                        LabeledContent("Имя", value: account.Name)
                        LabeledContent("Apple ID", value: account.Email)
                        LabeledContent("Страна", value: account.Country)
                        LabeledContent("Storefront", value: account.StoreFront)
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
                                Text("Код подтверждения 2FA (6 цифр)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("123456", text: $twoFactorCode)
                                    .keyboardType(.numberPad)
                                    .font(.title3.monospacedDigit())
                            }
                            .padding(.vertical, 2)
                        }
                    } header: {
                        Text("Вход через движок applekit")
                    } footer: {
                        Text("Используется официальный GrandSlam SRP-6a + IDMS/ADI + uTLS из hyperion-cs/appleseum v1.2.1. Пароль не сохраняется; сессия хранится только в Keychain.")
                    }

                    if let error = controller.authError {
                        Section("Ответ Apple") {
                            Text(error)
                                .font(.footnote.monospaced())
                                .foregroundStyle(controller.requiresTwoFactor ? .blue : .red)
                                .textSelection(.enabled)
                        }
                    }

                    Section {
                        Button {
                            Task {
                                await controller.signIn(
                                    email: email,
                                    password: password,
                                    code: controller.requiresTwoFactor ? twoFactorCode : ""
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
                }
            }
            .navigationTitle("Аккаунт")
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
    summary: 'Библиотека IPA: настоящий импорт через applekit/ipa.InspectDetails, очистка RepackIpa, переименование (v1.2.1) и экспорт ShareLink.',
    content: `import SwiftUI
import UniformTypeIdentifiers

struct DownloadsView: View {
    @Bindable var controller: AppController
    @State private var showFileImporter = false
    @State private var cleanOnImport = true
    @State private var renamingRecord: IPAArchiveRecord?
    @State private var renameDraft = ""

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Toggle("Очищать iTunesMetadata.plist при импорте", isOn: $cleanOnImport)
                    Button {
                        showFileImporter = true
                    } label: {
                        Label("Импортировать .ipa из «Файлов»", systemImage: "folder.badge.plus")
                            .fontWeight(.medium)
                    }
                } footer: {
                    Text("Инспекция и перепаковка выполняются через оригинальный applekit/ipa (v1.2.1).")
                }

                if controller.archives.isEmpty {
                    ContentUnavailableView(
                        "Файлов IPA пока нет",
                        systemImage: "archivebox",
                        description: Text("Скачайте приложение из «Покупок» или «Магазина», либо импортируйте свой .ipa.")
                    )
                } else {
                    Section("Библиотека IPA") {
                        ForEach(controller.archives) { record in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack(alignment: .top) {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(record.displayName).font(.headline)
                                        Text("\\(record.bundleId) · v\\(record.version)")
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                        Text("\\(record.sourceLabel) · iOS \\(record.minimumOs)+ · \\(record.formattedSize)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button {
                                        renameDraft = record.displayName
                                        renamingRecord = record
                                    } label: {
                                        Image(systemName: "pencil")
                                    }
                                    .buttonStyle(.borderless)
                                    .accessibilityLabel("Переименовать")
                                }

                                if record.state == .downloading || record.state == .processing {
                                    ProgressView(record.state == .downloading ? "Загрузка…" : "Анализ applekit/ipa…")
                                        .font(.caption)
                                } else if record.state == .ready {
                                    Text(
                                        "Metadata: \\(record.metadataPrivacy) · Portable: \\(record.portableManifest) · SINF: \\(record.sinfCount) · cryptId: \\(record.cryptId)"
                                    )
                                    .font(.caption2.monospaced())
                                    .foregroundStyle(.secondary)

                                    if let sha = record.sha256 {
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

                                        if record.metadataPrivacy == "account" {
                                            Button("Очистить метаданные") {
                                                Task { await controller.cleanMetadata(for: record.id) }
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
                    Task { await controller.importLocalIPA(from: first, cleanMetadata: cleanOnImport) }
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
    summary: 'Поддержка открытия и сохранения файлов .ipa через приложение «Файлы» и AirDrop.',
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
  <string>2703</string>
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
