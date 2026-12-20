import SwiftUI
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
                                Text("\(item.developer) · v\(item.version) · iOS \(item.minIOSVersion)+")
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
