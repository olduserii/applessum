import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        TabView {
            Tab("Поиск", systemImage: "magnifyingglass") {
                CatalogView(controller: controller)
            }

            Tab("Аккаунт", systemImage: "person.crop.circle") {
                AccountExportView(controller: controller)
            }

            Tab("Файлы IPA", systemImage: "archivebox") {
                DownloadsView(controller: controller)
            }
            .badge(controller.archives.filter { $0.state == .downloading || $0.state == .processing }.count)
        }
    }
}
