import SwiftUI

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
                        Section("Найдено: \(visibleApps.count)") {
                            ForEach(visibleApps) { app in
                                VStack(alignment: .leading, spacing: 6) {
                                    HStack(alignment: .top) {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(app.name)
                                                .font(.headline)
                                            Text(
                                                "ID \(app.id) · \(app.formattedSize)\(app.delisted ? " · удалено из App Store" : "")"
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
                            ForEach(loadedVersions, id: \.self) { vid in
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
