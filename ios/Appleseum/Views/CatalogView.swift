import SwiftUI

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
                                        Text("\(item.sellerName) · v\(item.version) · \(item.sizeDisplay)")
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
                                        Text("\(item.developer) · v\(item.version) · iOS \(item.minIOSVersion)+")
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
