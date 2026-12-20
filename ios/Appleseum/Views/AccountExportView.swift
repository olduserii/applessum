import SwiftUI

struct AccountExportView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var twoFactorCode = ""
    @State private var anisetteDraft = ""
    @State private var showAdvanced = false

    var body: some View {
        NavigationStack {
            Form {
                if let session = controller.accountSession {
                    Section("Активная сессия") {
                        LabeledContent("Имя", value: session.accountName)
                        LabeledContent("Apple ID", value: session.appleIDEmail)
                        LabeledContent("DSID", value: session.dsid)
                        LabeledContent("Storefront", value: session.storefront)
                        LabeledContent("Pod", value: session.podHost)
                        LabeledContent("GUID", value: session.guid)
                            .font(.caption.monospaced())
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
                                Text("Код подтверждения 2FA")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("123456", text: $twoFactorCode)
                                    .keyboardType(.numberPad)
                                    .font(.title3.monospacedDigit())
                            }
                            .padding(.vertical, 2)
                        }
                    } header: {
                        Text("Вход в Apple Account")
                    } footer: {
                        Text("Используется постоянный macOS GUID (\(controller.emulatedGUID.isEmpty ? "…" : controller.emulatedGUID)). Токен и cookies хранятся только в Keychain устройства.")
                    }

                    if let hint = controller.twoFactorHint {
                        Section {
                            Label(hint, systemImage: "lock.shield")
                                .font(.footnote)
                                .foregroundStyle(.blue)
                        }
                    }

                    if let error = controller.authError {
                        Section("Ошибка авторизации") {
                            Text(error)
                                .font(.footnote.monospaced())
                                .foregroundStyle(.red)
                                .textSelection(.enabled)
                        }
                    }

                    Section {
                        Button {
                            Task {
                                await controller.signIn(
                                    email: email,
                                    password: password,
                                    code: controller.requiresTwoFactor ? twoFactorCode : nil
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

                    Section {
                        DisclosureGroup("Anisette и диагностика", isExpanded: $showAdvanced) {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("URL Anisette v3 (необязательно)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("https://your-anisette.example.com", text: $anisetteDraft)
                                    .keyboardType(.URL)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .font(.caption.monospaced())
                                Button("Сохранить URL Anisette") {
                                    controller.updateAnisetteURL(anisetteDraft)
                                }
                                .font(.caption)
                            }
                            .padding(.vertical, 4)

                            if !controller.authLogs.isEmpty {
                                ForEach(controller.authLogs.prefix(10)) { log in
                                    Text(log.message)
                                        .font(.caption2.monospaced())
                                        .foregroundStyle(.secondary)
                                        .textSelection(.enabled)
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Аккаунт")
            .onAppear {
                anisetteDraft = controller.anisetteURL
            }
        }
    }
}
