import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download } from 'lucide-react';
import { buildItmsServicesUrl, buildManifestPlist } from '../utils/manifestGenerator';
import { downloadTextFile } from '../utils/zipBuilder';

export interface ManifestFormState {
  title: string;
  bundleId: string;
  version: string;
  ipaUrl: string;
  manifestUrl: string;
  iconUrl: string;
}

interface ManifestWorkbenchProps {
  form: ManifestFormState;
  onChange: (next: ManifestFormState) => void;
  onNotify: (message: string) => void;
}

export function ManifestWorkbench({ form, onChange, onNotify }: ManifestWorkbenchProps) {
  const [copiedXml, setCopiedXml] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const xml = useMemo(
    () =>
      buildManifestPlist({
        manifestUrl: form.manifestUrl,
        ipaUrl: form.ipaUrl,
        iconUrl: form.iconUrl,
        bundleId: form.bundleId,
        bundleVersion: form.version,
        title: form.title,
        subtitle: 'Appleseum OTA',
      }),
    [form]
  );

  const itmsLink = useMemo(() => buildItmsServicesUrl(form.manifestUrl), [form.manifestUrl]);

  const isHttpsIpa = form.ipaUrl.trim().toLowerCase().startsWith('https://');
  const isHttpsManifest = form.manifestUrl.trim().toLowerCase().startsWith('https://');

  const update = (key: keyof ManifestFormState, value: string) => {
    onChange({ ...form, [key]: value });
  };

  const copyText = async (text: string, label: string, kind: 'xml' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'xml') {
        setCopiedXml(true);
        setTimeout(() => setCopiedXml(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      onNotify(`Скопировано: ${label}`);
    } catch {
      onNotify('Не удалось скопировать в буфер обмена');
    }
  };

  const downloadPlist = () => {
    downloadTextFile(xml, 'manifest.plist', 'application/xml;charset=utf-8');
    onNotify('Скачан файл manifest.plist');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#0F172A]">Генератор manifest.plist и ссылки itms-services://</h2>
        <p className="text-sm text-[#475569] mt-0.5">
          Точная копия логики <span className="font-mono text-[13px] text-[#0F172A]">ManifestBuilder.swift</span> для проверки OTA-установки в Safari на iOS/iPadOS.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">Название приложения</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-[#334155]">Bundle Identifier</label>
              <input
                type="text"
                value={form.bundleId}
                onChange={(e) => update('bundleId', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#334155]">Версия</label>
              <input
                type="text"
                value={form.version}
                onChange={(e) => update('version', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">URL файла .ipa</label>
            <input
              type="url"
              value={form.ipaUrl}
              onChange={(e) => update('ipaUrl', e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">URL самого manifest.plist</label>
            <input
              type="url"
              value={form.manifestUrl}
              onChange={(e) => update('manifestUrl', e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">URL иконки (необязательно)</label>
            <input
              type="url"
              value={form.iconUrl}
              onChange={(e) => update('iconUrl', e.target.value)}
              placeholder="https://ota.example.com/icon.png"
              className="w-full px-3 py-2 text-xs font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#0066CC]"
            />
          </div>

          {(!isHttpsIpa || !isHttpsManifest) && (
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-2.5 text-xs text-[#92400E]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Для срабатывания <span className="font-mono">itms-services://</span> iOS требует HTTPS с доверенным сертификатом для обоих адресов.
              </span>
            </div>
          )}
        </div>

        {/* Outputs */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#0F172A]">Ссылка установки для Safari</h3>
              <button
                type="button"
                onClick={() => copyText(itmsLink, 'itms-services:// ссылка', 'link')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Скопировано' : 'Копировать ссылку'}</span>
              </button>
            </div>
            <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-mono text-xs text-[#0066CC] break-all">
              {itmsLink}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#0F172A] font-mono">manifest.plist</h3>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(xml, 'manifest.plist', 'xml')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedXml ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedXml ? 'Скопировано' : 'Копировать XML'}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadPlist}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать .plist</span>
                </button>
              </div>
            </div>
            <pre className="p-5 bg-[#0B1220] text-[#E2E8F0] font-mono text-xs leading-relaxed overflow-x-auto code-scroll">
              {xml}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
