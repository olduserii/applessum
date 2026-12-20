import Foundation

struct OTAManifestPayload: Codable, Sendable {
    struct Item: Codable, Sendable {
        struct Asset: Codable, Sendable {
            let kind: String
            let url: String
        }

        struct Metadata: Codable, Sendable {
            let bundleIdentifier: String
            let bundleVersion: String
            let kind: String
            let title: String
            let subtitle: String?

            enum CodingKeys: String, CodingKey {
                case bundleIdentifier = "bundle-identifier"
                case bundleVersion = "bundle-version"
                case kind
                case title
                case subtitle
            }
        }

        let assets: [Asset]
        let metadata: Metadata
    }

    let items: [Item]
}

enum ManifestBuilder {
    static func buildPlistData(
        ipaURL: URL,
        iconURL: URL? = nil,
        bundleIdentifier: String,
        version: String,
        title: String,
        subtitle: String? = "Appleseum OTA"
    ) throws -> Data {
        var assets: [OTAManifestPayload.Item.Asset] = [
            .init(kind: "software-package", url: ipaURL.absoluteString)
        ]

        if let iconURL {
            assets.append(.init(kind: "display-image", url: iconURL.absoluteString))
        }

        let payload = OTAManifestPayload(
            items: [
                .init(
                    assets: assets,
                    metadata: .init(
                        bundleIdentifier: bundleIdentifier,
                        bundleVersion: version,
                        kind: "software",
                        title: title,
                        subtitle: subtitle
                    )
                )
            ]
        )

        let encoder = PropertyListEncoder()
        encoder.outputFormat = .xml
        return try encoder.encode(payload)
    }

    static func installURL(manifestURL: URL) -> URL? {
        var components = URLComponents()
        components.scheme = "itms-services"
        components.host = ""
        components.queryItems = [
            URLQueryItem(name: "action", value: "download-manifest"),
            URLQueryItem(name: "url", value: manifestURL.absoluteString)
        ]
        // Apple itms-services ожидает itms-services://?action=download-manifest&url=...
        guard let encoded = manifestURL.absoluteString
            .addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=+?")))
        else {
            return components.url
        }
        return URL(string: "itms-services://?action=download-manifest&url=\(encoded)")
    }
}
