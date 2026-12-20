export interface ManifestInput {
  manifestUrl: string;
  ipaUrl: string;
  iconUrl?: string;
  bundleId: string;
  bundleVersion: string;
  title: string;
  subtitle?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildManifestPlist(input: ManifestInput): string {
  const iconAsset = input.iconUrl?.trim()
    ? `
        <dict>
          <key>kind</key>
          <string>display-image</string>
          <key>url</key>
          <string>${escapeXml(input.iconUrl.trim())}</string>
        </dict>`
    : '';

  const subtitleBlock = input.subtitle?.trim()
    ? `
        <key>subtitle</key>
        <string>${escapeXml(input.subtitle.trim())}</string>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>${escapeXml(input.ipaUrl.trim())}</string>
        </dict>${iconAsset}
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${escapeXml(input.bundleId.trim())}</string>
        <key>bundle-version</key>
        <string>${escapeXml(input.bundleVersion.trim())}</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>${escapeXml(input.title.trim())}</string>${subtitleBlock}
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
}

export function buildItmsServicesUrl(manifestUrl: string): string {
  return `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl.trim())}`;
}
