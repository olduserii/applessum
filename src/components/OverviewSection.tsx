import { ArrowRight, Download, FileCode2, ShieldCheck, Smartphone } from 'lucide-react';
import {
  CORE_PRINCIPLES,
  ENGINEERING_NOTES,
  PORT_MAPPING,
} from '../data/architectureMap';
import { AppIconMark } from './AppIconMark';

interface OverviewSectionProps {
  fileCount: number;
  totalLines: number;
  onDownloadZip: () => void;
  onOpenFile: (path: string) => void;
  onOpenSimulator: () => void;
  onOpenManifest: () => void;
}

export function OverviewSection({
  fileCount,
  totalLines,
  onDownloadZip,
  onOpenFile,
  onOpenSimulator,
  onOpenManifest,
}: OverviewSectionProps) {
  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-4">
              <AppIconMark size={52} />
              <div>
                <p className="text-xs font-medium text-[#475569] tabular-nums">
                  Swift 6 · SwiftUI · iOS 27.0 · База hyperion-cs/appleseum v1.2.1
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mt-0.5">
                  Нативный порт Appleseum с экспортом IPA из аккаунта
                </h1>
              </div>
            </div>

            <p className="text-[15px] leading-relaxed text-[#475569]">
              Полный XcodeGen-проект на Swift 6, который сохраняет основной принцип оригинальной Go-утилиты — установку приложений через локальный OTA-сервер и <span className="font-mono text-[13px] text-[#0F172A]">itms-services://</span> без кабеля, джейлбрейка и переподписания — и добавляет прямой экспорт <span className="font-mono text-[13px] text-[#0F172A]">.ipa</span> из истории покупок вашего Apple Account.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onDownloadZip}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Скачать проект Xcode (.zip)</span>
              </button>
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Открыть симулятор iOS 27</span>
              </button>
              <button
                type="button"
                onClick={onOpenManifest}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#0066CC] hover:text-[#004A99] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Генератор manifest.plist</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Compact summary strip */}
          <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:border-l lg:border-[#E2E8F0] lg:pl-8 shrink-0">
            <div>
              <dt className="text-xs text-[#64748B]">Файлов в проекте</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{fileCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Строк исходного кода</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{totalLines}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Целевая платформа</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1">iOS 27.0 / Swift 6</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Сборка</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1 font-mono">xcodegen generate</dd>
            </div>
          </dl>
        </div>

        {/* Security & honest environment notice */}
        <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0066CC] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#475569]">
            <strong className="font-semibold text-[#0F172A]">Важно о безопасности и среде выполнения:</strong> в соответствии с рекомендацией автора <span className="font-mono text-[12px]">hyperion-cs</span> никогда не вводите реальный пароль Apple ID в браузере или сторонних сборках. Интерактивный симулятор ниже работает локально на демонстрационных данных без запроса учётных данных, а настоящая авторизация происходит только на устройстве внутри <span className="font-mono text-[12px]">AppleStoreClient.swift</span> и Keychain.
          </p>
        </div>
      </section>

      {/* Core principles preserved */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Как сохранён основной принцип appleseum
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Версия v1.2.1 → iOS 27</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CORE_PRINCIPLES.map((item) => (
            <div
              key={item.index}
              className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-2"
            >
              <div className="text-xs font-mono text-[#0066CC] tabular-nums">{item.index}.</div>
              <h3 className="text-base font-semibold text-[#0F172A]">{item.title}</h3>
              <p className="text-sm leading-relaxed text-[#475569]">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture mapping table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Сопоставление модулей Go v1.2.1 и Swift 6
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Нажмите на файл для просмотра кода</span>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">Подсистема</th>
                  <th className="py-3 px-5 whitespace-nowrap">Оригинал (Go v1.2.1)</th>
                  <th className="py-3 px-5 whitespace-nowrap">Нативный порт (Swift 6 / iOS 27)</th>
                  <th className="py-3 px-5 whitespace-nowrap">Статус принципа</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">Файл</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {PORT_MAPPING.map((row) => (
                  <tr key={row.component} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-5 font-medium text-[#0F172A] whitespace-nowrap">
                      {row.component}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] font-mono text-xs">
                      {row.goOriginal}
                    </td>
                    <td className="py-3.5 px-5 text-[#0F172A] text-[13px]">
                      {row.swiftNative}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] text-[13px] whitespace-nowrap">
                      {row.principleStatus}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenFile(row.targetFile)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0066CC] hover:text-[#004A99] hover:underline cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>{row.targetFile.split('/').pop()}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* GitHub Actions auto-build IPA */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Автосборка IPA в GitHub Actions
          </h2>
          <button
            type="button"
            onClick={() => onOpenFile('.github/workflows/build-ipa.yml')}
            className="text-xs font-mono text-[#0066CC] hover:text-[#004A99] hover:underline whitespace-nowrap cursor-pointer"
          >
            .github/workflows/build-ipa.yml
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <p className="text-sm leading-relaxed text-[#475569]">
            Нативный проект уже размещён в папке <span className="font-mono text-[13px] text-[#0F172A]">ios/</span>, а пайплайн <span className="font-mono text-[13px] text-[#0F172A]">.github/workflows/build-ipa.yml</span> автоматически запускается на <span className="font-mono text-[13px] text-[#0F172A]">macos-latest</span> при push в <span className="font-mono text-[13px] text-[#0F172A]">main</span>, создании тега <span className="font-mono text-[13px] text-[#0F172A]">v*</span> или ручном запуске в разделе Actions.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4 space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A]">1. Unsigned IPA (по умолчанию, без секретов)</h3>
              <p className="text-xs leading-relaxed text-[#475569]">
                Сразу собирает готовый <span className="font-mono">Appleseum-v1.2.1-unsigned.ipa</span> + SHA-256 чексумму в артефактах Actions для SideStore, AltStore, TrollStore или собственной подписи.
              </p>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4 space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A]">2. Signed IPA (с сертификатом .p12)</h3>
              <p className="text-xs leading-relaxed text-[#475569]">
                Добавьте в GitHub Secrets <span className="font-mono">P12_BASE64</span>, <span className="font-mono">P12_PASSWORD</span>, <span className="font-mono">PROVISIONING_PROFILE_BASE64</span> и <span className="font-mono">APPLE_TEAM_ID</span> — соберётся подписанный <span className="font-mono">ad-hoc</span> или <span className="font-mono">development</span> архив.
              </p>
            </div>
          </div>

          <p className="text-xs text-[#64748B]">
            При создании тега вида <span className="font-mono text-[#0F172A]">v1.2.1</span> файл <span className="font-mono text-[#0F172A]">.ipa</span> автоматически прикрепляется к GitHub Release.
          </p>
        </div>
      </section>

      {/* Engineering constraints & build notes */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Технические детали и сборка под iOS 27
        </h2>
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {ENGINEERING_NOTES.map((note) => (
            <div key={note.title} className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6">
              <div className="md:col-span-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">{note.title}</h3>
                <p className="text-xs text-[#64748B] mt-1">{note.summary}</p>
              </div>
              <p className="md:col-span-7 text-sm leading-relaxed text-[#475569]">
                {note.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
