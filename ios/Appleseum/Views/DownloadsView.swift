import SwiftUI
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
                                        Text("\(record.bundleId) · v\(record.version)")
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                        Text("\(record.sourceLabel) · iOS \(record.minimumOs)+ · \(record.formattedSize)")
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
                                        "Metadata: \(record.metadataPrivacy) · Portable: \(record.portableManifest) · SINF: \(record.sinfCount) · cryptId: \(record.cryptId)"
                                    )
                                    .font(.caption2.monospaced())
                                    .foregroundStyle(.secondary)

                                    if let sha = record.sha256 {
                                        Text("SHA-256: \(sha.prefix(16))…")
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
