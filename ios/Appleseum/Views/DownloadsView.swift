import SwiftUI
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
                                        Text("\(record.bundleIdentifier) · v\(record.version)")
                                            .font(.caption.monospaced())
                                            .foregroundStyle(.secondary)
                                        Text("\(record.sourceLabel) · iOS \(record.minimumOSVersion)+ · \(record.formattedSize)")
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
                                        "iTunesMetadata: \(record.containsPersonalMetadata ? "есть" : "очищено") · SC_Info/sinf: \(record.containsSinf ? "есть" : "нет")"
                                    )
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)

                                    if let sha = record.sha256Hex {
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
