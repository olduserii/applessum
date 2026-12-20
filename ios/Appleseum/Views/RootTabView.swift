import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        TabView {
            Tab("Покупки", systemImage: "bag") {
                PurchasesView(controller: controller)
            }

            Tab("Магазин", systemImage: "square.grid.2x2") {
                StoreView(controller: controller)
            }

            Tab("Аккаунт", systemImage: "person.crop.circle") {
                AccountView(controller: controller)
            }

            Tab("Файлы IPA", systemImage: "archivebox") {
                DownloadsView(controller: controller)
            }
            .badge(controller.archives.filter { $0.state == .downloading || $0.state == .processing }.count)
        }
    }
}
