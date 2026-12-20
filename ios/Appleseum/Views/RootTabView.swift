import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController
    @Environment(\.openURL) private var openURL

    var body: some View {
        TabView {
            Tab("Каталог", systemImage: "square.grid.2x2") {
                CatalogView(controller: controller)
            }

            Tab("Экспорт IPA", systemImage: "arrow.down.doc") {
                AccountExportView(controller: controller)
            }

            Tab("Загрузки", systemImage: "tray.and.arrow.down") {
                DownloadsView(controller: controller)
            }
            .badge(controller.downloads.filter { $0.state == .downloading }.count)

            Tab("Сервер", systemImage: "network") {
                ServerControlView(controller: controller)
            }
        }
        .onChange(of: controller.activeInstallURL) { _, newURL in
            guard let url = newURL else { return }
            openURL(url)
            controller.activeInstallURL = nil
        }
    }
}
