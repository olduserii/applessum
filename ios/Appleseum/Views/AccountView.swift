import SwiftUI

struct AccountView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var twoFactorCode = ""

    var body: some View {
        NavigationStack {
            Form {
                if let account = controller.account {
                    Section("Активный Apple Account") {
                        LabeledContent("Имя", value: account.Name)
                        LabeledContent("Apple ID", value: account.Email)
                        LabeledContent("Страна", value: account.Country)
                        LabeledContent("Storefront", value: account.StoreFront)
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
                                Text("Код подтверждения 2FA (6 цифр)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("123456", text: $twoFactorCode)
                                    .keyboardType(.numberPad)
                                    .font(.title3.monospacedDigit())
                            }
                            .padding(.vertical, 2)
                        }
                    } header: {
                        Text("Вход через движок applekit")
                    } footer: {
                        Text("Используется официальный GrandSlam SRP-6a + IDMS/ADI + uTLS из hyperion-cs/appleseum v1.2.1. Пароль не сохраняется; сессия хранится только в Keychain.")
                    }

                    if let error = controller.authError {
                        Section("Ответ Apple") {
                            Text(error)
                                .font(.footnote.monospaced())
                                .foregroundStyle(controller.requiresTwoFactor ? .blue : .red)
                                .textSelection(.enabled)
                        }
                    }

                    Section {
                        Button {
                            Task {
                                await controller.signIn(
                                    email: email,
                                    password: password,
                                    code: controller.requiresTwoFactor ? twoFactorCode : ""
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
                }
            }
            .navigationTitle("Аккаунт")
        }
    }
}
