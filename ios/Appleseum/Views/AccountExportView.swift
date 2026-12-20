import SwiftUI

struct AccountExportView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var twoFactorCode = ""
    @State private var selectedPolicy: IPAExportPolicy = .portableClean

    var body: some View {
        NavigationStack {
            Form {
                if let session = controller.accountSession {
                    Section("Активный аккаунт") {
                        LabeledContent("Apple ID", value: session.appleIDEmail)
                        LabeledContent("DSID", value: session.dsid)
                        Button("Выйти из аккаунта", role: .destructive) {
                            Task { await controller.signOut() }
                        }
                    }

                    Section("Формат экспорта .ipa") {
                        Picker("Политика", selection: $selectedPolicy) {
                            ForEach(IPAExportPolicy.allCases) { policy in
                                Text(policy.title).tag(policy)
                            }
                        }
                        .pickerStyle(.segmented)
                        Text(selectedPolicy.detail)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Section("Покупки на аккаунте") {
                        if controller.purchasedApps.isEmpty {
                            Text("Список покупок пуст. Проверьте доступ к MZFinance или настройки Anisette.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(controller.purchasedApps) { app in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(app.title).font(.headline)
                                        Text("\(app.bundleIdentifier) · v\(app.version)")
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Button("Экспорт") {
                                        Task {
                                            await controller.exportAccountPurchase(
                                                app,
                                                versionId: app.externalVersionIds.first,
                                                policy: selectedPolicy
                                            )
                                        }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                            }
                        }
                    }
                } else {
                    Section {
                        TextField("Apple ID (email)", text: $email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Пароль", text: $password)
                        if controller.requiresTwoFactor {
                            TextField("Код 2FA (6 цифр)", text: $twoFactorCode)
                                .keyboardType(.numberPad)
                        }
                    } header: {
                        Text("Вход в Apple Account")
                    } footer: {
                        Text("Сессионный токен хранится исключительно в Keychain этого устройства. Используйте только проверенную сборку из официального репозитория.")
                    }

                    if let error = controller.authError {
                        Section {
                            Text(error)
                                .font(.footnote)
                                .foregroundStyle(.red)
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
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        .disabled(email.isEmpty || password.isEmpty || controller.isAuthenticating)
                    }
                }
            }
            .navigationTitle("Экспорт IPA")
        }
    }
}
