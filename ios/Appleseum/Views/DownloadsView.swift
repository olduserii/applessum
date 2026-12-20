import SwiftUI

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
                                    Text("\(entry.sourceLabel) · v\(entry.version) · \(entry.formattedSize)")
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
