import SwiftUI

struct ServerControlView: View {
    @Bindable var controller: AppController

    var body: some View {
        NavigationStack {
            Form {
                Section("Режим работы") {
                    Picker("Режим", selection: $controller.serverConfig.mode) {
                        ForEach(ServerMode.allCases) { mode in
                            Text(mode.title).tag(mode)
                        }
                    }
                    Text(controller.serverConfig.mode.subtitle)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("Параметры сервера") {
                    TextField("Порт", value: $controller.serverConfig.port, format: .number)
                        .keyboardType(.numberPad)
                    Toggle("Использовать TLS (HTTPS)", isOn: $controller.serverConfig.useTLS)
                    if controller.serverConfig.mode == .publicReverseProxy {
                        TextField("Публичный URL (https://...)", text: $controller.serverConfig.publicBaseURL)
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                    }
                    TextField("URL Prefix (например, /appleseum)", text: $controller.serverConfig.urlPrefix)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }

                Section("Состояние") {
                    LabeledContent("Статус", value: controller.isServerRunning ? "Активен" : "Остановлен")
                    if let address = controller.serverConfig.resolvedBaseURL(lanIP: NetworkInfo.primaryLANAddress()) {
                        LabeledContent("Адрес", value: address.absoluteString)
                            .font(.caption.monospaced())
                    }
                    if let err = controller.serverError {
                        Text(err).font(.caption).foregroundStyle(.red)
                    }
                    Button(controller.isServerRunning ? "Перезапустить сервер" : "Запустить сервер") {
                        Task { await controller.startOrRestartServer() }
                    }
                }

                Section("Журнал запросов OTA") {
                    if controller.accessLogs.isEmpty {
                        Text("Запросов от Safari / itunesstored пока не поступало.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(controller.accessLogs.prefix(20)) { log in
                            HStack {
                                Text("\(log.method) \(log.path)")
                                    .font(.caption.monospaced())
                                    .lineLimit(1)
                                Spacer()
                                Text("\(log.statusCode)")
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(log.statusCode < 400 ? .green : .red)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Сервер")
        }
    }
}
