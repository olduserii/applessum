import Foundation

actor StoreCatalogService {
    private let catalogURL = URL(string: "https://raw.githubusercontent.com/hyperion-cs/appleseum-store/main/catalog.json")!
    private var lastETag: String?
    private var cachedItems: [CatalogAppItem] = []

    func fetchCatalog(forceRefresh: Bool = false) async throws -> [CatalogAppItem] {
        var request = URLRequest(url: catalogURL)
        request.cachePolicy = forceRefresh ? .reloadIgnoringLocalCacheData : .useProtocolCachePolicy
        if let lastETag, !forceRefresh {
            request.setValue(lastETag, forHTTPHeaderField: "If-None-Match")
        }

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            return cachedItems
        }

        if http.statusCode == 304 && !cachedItems.isEmpty {
            return cachedItems
        }

        guard (200...299).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }

        lastETag = http.value(forHTTPHeaderField: "ETag")
        let items = try JSONDecoder().decode([CatalogAppItem].self, from: data)
        cachedItems = items
        return items
    }
}
