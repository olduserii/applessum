import SwiftUI
import UniformTypeIdentifiers

struct DownloadsView: View {
    @Bindable var controller: AppController
    @State private var showFileImporter = false
    @State private var cleanOnImport = true
    @State private var renamingRecord: IPAArchiveRecord?
    @State private var renameDraft = ""
    @State private var inspectingRecord: IPAArchiveRecord?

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
                    Section("Библиотека IPA · \(controller.archives.count)") {
                        ForEach(controller.archives) { record in
                            archiveRow(record)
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
            .sheet(item: $inspectingRecord) { rec in
                inspectorSheet(rec)
            }
        }
    }

    @ViewBuilder
    private func archiveRow(_ record: IPAArchiveRecord) -> some View {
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

            if record.state == .downloading {
                VStack(alignment: .leading, spacing: 6) {
                    if let frac = record.progressFraction {
                        ProgressView(value: frac)
                    } else {
                        ProgressView()
                    }

                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(record.stageLabel)
                                .font(.caption.weight(.medium))
                            if record.receivedBytes > 0 {
                                let pct = record.progressFraction.map { "\(Int(($0 * 100).rounded()))% · " } ?? ""
                                let eta = record.formattedETA.map { " · \($0)" } ?? ""
                                Text("\(pct)\(record.formattedReceived) / \(record.formattedTotal) · \(record.formattedSpeed)\(eta)")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            } else {
                                Text("Прошло \(max(1, Int(record.elapsedSec))) с…")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Button("Отменить", role: .destructive) {
                            controller.cancelDownload(id: record.id)
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            } else if record.state == .processing {
                HStack(spacing: 8) {
                    ProgressView()
                    Text(record.stageLabel)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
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

                    Button("Детали") {
                        inspectingRecord = record
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)

                    if record.metadataPrivacy == "account" {
                        Button("Очистить") {
                            Task { await controller.cleanMetadata(for: record.id) }
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            } else if record.state == .failed || record.state == .cancelled {
                VStack(alignment: .leading, spacing: 6) {
                    Text(record.errorMessage ?? (record.state == .cancelled ? "Загрузка отменена." : "Ошибка загрузки."))
                        .font(.caption)
                        .foregroundStyle(record.state == .cancelled ? .secondary : .red)
                    if record.sourceAppId != nil || record.sourceDownloadUrl != nil {
                        Button {
                            controller.retryDownload(id: record.id)
                        } label: {
                            Label("Повторить загрузку", systemImage: "arrow.clockwise")
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }

    @ViewBuilder
    private func inspectorSheet(_ rec: IPAArchiveRecord) -> some View {
        NavigationStack {
            List {
                Section("Приложение") {
                    LabeledContent("Название", value: rec.displayName)
                    LabeledContent("Bundle ID", value: rec.bundleId)
                    LabeledContent("Версия", value: rec.build.isEmpty ? rec.version : "\(rec.version) (\(rec.build))")
                    LabeledContent("Мин. iOS", value: rec.minimumOs)
                    if !rec.artistName.isEmpty { LabeledContent("Разработчик", value: rec.artistName) }
                    if !rec.versionId.isEmpty { LabeledContent("Version ID", value: rec.versionId) }
                    if !rec.releasedAt.isEmpty { LabeledContent("Дата релиза", value: String(rec.releasedAt.prefix(10))) }
                    LabeledContent("Размер", value: rec.formattedSize)
                }

                Section("Подпись и FairPlay (applekit/ipa)") {
                    LabeledContent("Статус подписи", value: rec.codeSignStatus.isEmpty ? "—" : rec.codeSignStatus)
                    LabeledContent("Целостность", value: rec.codeSignIntegrity.isEmpty ? "—" : rec.codeSignIntegrity)
                    if !rec.codeSignSigner.isEmpty { LabeledContent("Подписант", value: rec.codeSignSigner) }
                    if !rec.codeSignTeamId.isEmpty { LabeledContent("Team ID", value: rec.codeSignTeamId) }
                    if !rec.profileType.isEmpty {
                        LabeledContent("Профиль", value: rec.profileExpired ? "\(rec.profileType) (истёк)" : rec.profileType)
                    }
                    if !rec.certExpiresAt.isEmpty {
                        LabeledContent("Сертификат до", value: rec.certExpired ? "\(String(rec.certExpiresAt.prefix(10))) (истёк)" : String(rec.certExpiresAt.prefix(10)))
                    }
                    LabeledContent("CryptID", value: "\(rec.cryptId)")
                    LabeledContent("SINF записей", value: "\(rec.sinfCount)")
                    LabeledContent("Метаданные", value: rec.metadataPrivacy)
                    if !rec.accountHint.isEmpty { LabeledContent("Account Hint", value: rec.accountHint) }
                    LabeledContent("Portable Manifest", value: rec.portableManifest)
                    LabeledContent("Нужна норм. ZIP", value: rec.needsZipNormalization ? "Да" : "Нет")
                    if let sha = rec.sha256 {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("SHA-256").font(.caption).foregroundStyle(.secondary)
                            Text(sha).font(.caption2.monospaced()).textSelection(.enabled)
                        }
                    }
                }

                Section("Действия RepackIpa") {
                    if rec.metadataPrivacy == "account" {
                        Button("Очистить iTunesMetadata.plist") {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, cleanMetadata: true, normalizeZip: true) }
                        }
                    }
                    if rec.needsZipNormalization {
                        Button("Нормализовать ZIP") {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, normalizeZip: true) }
                        }
                    }
                    if rec.sinfCount > 0 {
                        Button("Удалить SINF", role: .destructive) {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, removeSinfs: true, normalizeZip: true) }
                        }
                    }
                    if rec.portableManifest != "absent" {
                        Button("Удалить Portable Manifest", role: .destructive) {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, removePortable: true, normalizeZip: true) }
                        }
                    }
                }
            }
            .navigationTitle("Инспектор IPA")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Закрыть") { inspectingRecord = nil }
                }
            }
        }
    }
}
