import { Download, FileCode2, ShieldCheck, Smartphone } from 'lucide-react';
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
}

export function OverviewSection({
  fileCount,
  totalLines,
  onDownloadZip,
  onOpenFile,
  onOpenSimulator,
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
                  Swift 6 · SwiftUI · ZIPFoundation · Без локального сервера
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mt-0.5">
                  Appleseum: рабочий вход Apple Account и импорт IPA
                </h1>
              </div>
            </div>

            <p className="text-[15px] leading-relaxed text-[#475569]">
              Локальный OTA-сервер и <span className="font-mono text-[13px] text-[#0F172A]">itms-services://</span> полностью убраны. Проект переписан под надёжный вход в Apple Account (<span className="font-mono text-[13px] text-[#0F172A]">bag.xml</span>, ручные 302 POST-редиректы, 2FA, cookies, опциональный Anisette v3), поиск и экспорт приложений из App Store, а также реальный импорт, парсинг <span className="font-mono text-[13px] text-[#0F172A]">Info.plist</span> и очистку <span className="font-mono text-[13px] text-[#0F172A]">.ipa</span> через <span className="font-mono text-[13px] text-[#0F172A]">ZIPFoundation</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onDownloadZip}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Скачать проект (.zip)</span>
              </button>
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Открыть симулятор iOS</span>
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:border-l lg:border-[#E2E8F0] lg:pl-8 shrink-0">
            <div>
              <dt className="text-xs text-[#64748B]">Файлов в проекте</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{fileCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Строк кода</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{totalLines}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Вкладки iOS</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1">Поиск · Аккаунт · IPA</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Работа с ZIP</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1 font-mono">ZIPFoundation 0.9.19</dd>
            </div>
          </dl>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0066CC] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#475569]">
            <strong className="font-semibold text-[#0F172A]">Исправление ошибки с вашего скриншота:</strong> сообщение <span className="font-mono text-[12px]">The data couldn’t be read because it isn’t in the correct format.</span> возникало из-за отсутствия обработки 302-редиректов и слепого вызова <span className="font-mono text-[12px]">PropertyListSerialization</span> на не-plist ответе Apple. В обновлённом <span className="font-mono text-[12px]">AppleStoreClient.swift</span> это полностью устранено.
          </p>
        </div>
      </section>

      {/* Core principles */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Что изменено и портировано
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Версия сборки 2702</span>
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

      {/* Mapping table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Карта портированных модулей
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Нажмите на файл для просмотра кода</span>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">Подсистема</th>
                  <th className="py-3 px-5 whitespace-nowrap">Логика appleseum / ipatool</th>
                  <th className="py-3 px-5 whitespace-nowrap">Реализация Swift 6</th>
                  <th className="py-3 px-5 whitespace-nowrap">Статус</th>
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
                      {row.originalLogic}
                    </td>
                    <td className="py-3.5 px-5 text-[#0F172A] text-[13px]">
                      {row.swiftNative}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] text-[13px] whitespace-nowrap">
                      {row.statusLabel}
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

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <p className="text-sm leading-relaxed text-[#475569]">
            Папка <span className="font-mono text-[13px] text-[#0F172A]">ios/</span> полностью очищена от старого сервера и синхронизирована с новым кодом. После синхронизации с GitHub пайплайн автоматически скачает <span className="font-mono text-[13px] text-[#0F172A]">ZIPFoundation</span> через Swift Package Manager и соберёт свежий <span className="font-mono text-[13px] text-[#0F172A]">.ipa</span>.
          </p>
        </div>
      </section>

      {/* Engineering notes */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Разбор исправлений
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
