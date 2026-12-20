import SwiftUI
import UIKit

@main
struct AppleseumApp: App {
    @State private var controller = AppController()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootTabView(controller: controller)
                .task {
                    await controller.bootstrap()
                }
                .onOpenURL { url in
                    controller.handleIncomingURL(url)
                }
                .onChange(of: scenePhase) { _, newPhase in
                    controller.handleScenePhase(newPhase)
                }
        }
    }
}

/// Удерживает локальный HTTP/TLS-сервер активным, пока системный itunesstored
/// забирает manifest.plist и .ipa после переключения из приложения в Safari/SpringBoard.
@MainActor
final class BackgroundTransferGuard {
    private var taskID: UIBackgroundTaskIdentifier = .invalid

    func begin(reason: String = "Appleseum Local OTA Transfer") {
        guard taskID == .invalid else { return }
        taskID = UIApplication.shared.beginBackgroundTask(withName: reason) { [weak self] in
            self?.end()
        }
    }

    func end() {
        guard taskID != .invalid else { return }
        UIApplication.shared.endBackgroundTask(taskID)
        taskID = .invalid
    }
}
