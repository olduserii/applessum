import SwiftUI

struct StoreView: View {
    @Bindable var controller: AppController
    @State private var query = ""
    @State private var selectedCategory = "Все"

    private var categories: [String] {
        let unique = Set(controller.storeApps.map(\.category).filter { !$0.isEmpty })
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
                            ForEach(categories, id: \.self) { cat in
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
                    Section("Appleseum Store · \(filteredApps.count)") {
                        ForEach(filteredApps) { app in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(app.name).font(.headline)
                                    Text("\(app.developerName) · v\(app.version) · iOS \(app.minOs)+ · \(app.formattedSize)")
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
