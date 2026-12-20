import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  Download,
  ExternalLink,
  Network,
  Pencil,
  Search,
  Share2,
  SquareTerminal,
  Trash2,
  X,
} from 'lucide-react';
import { buildItmsServicesUrl } from '../utils/manifestGenerator';
import { AppIconMark } from './AppIconMark';

type SimTab = 'catalog' | 'account' | 'downloads' | 'server';
type SimServerMode = 'local' | 'lan' | 'public';
type SimExportPolicy = 'portable' | 'personal';

interface SimDownload {
  id: string;
  displayName: string;
  bundleId: string;
  version: string;
  size: string;
  source: string;
  policy: SimExportPolicy;
}

interface SimLog {
  id: string;
  method: string;
  path: string;
  status: number;
  time: string;
}

const DEMO_CATALOG = [
  {
    id: 'cat-1',
    title: 'Retro Archive Utility',
    developer: 'Appleseum Store',
    bundleId: 'org.appleseum.archive',
    version: '2.4.1',
    minIOS: '17.0',
    size: '42,6 МБ',
  },
  {
    id: 'cat-2',
    title: 'Pocket Reader Classic',
    developer: 'Appleseum Store',
    bundleId: 'org.appleseum.reader',
    version: '1.9.3',
    minIOS: '16.0',
    size: '18,2 МБ',
  },
  {
    id: 'cat-3',
    title: 'Field Notes Legacy',
    developer: 'Appleseum Store',
    bundleId: 'org.appleseum.fieldnotes',
    version: '3.1.0',
    minIOS: '18.0',
    size: '64,0 МБ',
  },
];

const DEMO_ACCOUNT_PURCHASES = [
  {
    id: 'acc-1',
    title: 'Удалённое приложение (из покупок)',
    bundleId: 'com.example.delistedapp',
    version: '4.12.0',
    buildId: '864219034',
    size: '118,4 МБ',
    delisted: true,
  },
  {
    id: 'acc-2',
    title: 'Мой старый клиент заметок',
    bundleId: 'com.example.classicnotes',
    version: '5.0.2',
    buildId: '851990211',
    size: '31,7 МБ',
    delisted: false,
  },
  {
    id: 'acc-3',
    title: 'Архивный видеоредактор',
    bundleId: 'com.example.vintagecut',
    version: '2.8.1',
    buildId: '839104552',
    size: '204,1 МБ',
    delisted: true,
  },
];

interface IOSSimulatorProps {
  onSendToManifest: (payload: { title: string; bundleId: string; version: string; ipaUrl: string }) => void;
  onNotify: (message: string) => void;
}

export function IOSSimulator({ onSendToManifest, onNotify }: IOSSimulatorProps) {
  const [tab, setTab] = useState<SimTab>('downloads');
  const [search, setSearch] = useState('');
  const [exportPolicy, setExportPolicy] = useState<SimExportPolicy>('portable');
  const [serverMode, setServerMode] = useState<SimServerMode>('local');
  const [urlPrefix, setUrlPrefix] = useState('/appleseum');
  const [publicDomain, setPublicDomain] = useState('https://ota.example.com');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [downloads, setDownloads] = useState<SimDownload[]>([
    {
      id: 'd1a2b3c4',
      displayName: 'Удалённое приложение (архив)',
      bundleId: 'com.example.delistedapp',
      version: '4.12.0',
      size: '118,4 МБ',
      source: 'Apple Account',
      policy: 'portable',
    },
    {
      id: 'e5f6a7b8',
      displayName: 'Pocket Reader Classic',
      bundleId: 'org.appleseum.reader',
      version: '1.9.3',
      size: '18,2 МБ',
      source: 'Appleseum Store',
      policy: 'portable',
    },
  ]);

  const [logs, setLogs] = useState<SimLog[]>([
    { id: 'l-1', method: 'GET', path: '/health', status: 200, time: '09:14:02' },
    { id: 'l-2', method: 'GET', path: '/manifest/d1a2b3c4.plist', status: 200, time: '09:14:15' },
  ]);

  const normalizedPrefix = useMemo(() => {
    const trimmed = urlPrefix.trim().replace(/^\/+|\/+$/g, '');
    return trimmed ? `/${trimmed}` : '';
  }, [urlPrefix]);

  const baseServerUrl = useMemo(() => {
    if (serverMode === 'local') return `https://127.0.0.1:8443${normalizedPrefix}`;
    if (serverMode === 'lan') return `https://192.168.1.42:8443${normalizedPrefix}`;
    return `${publicDomain.trim().replace(/\/+$/, '')}${normalizedPrefix}`;
  }, [serverMode, normalizedPrefix, publicDomain]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DEMO_CATALOG;
    return DEMO_CATALOG.filter(
      (item) => item.title.toLowerCase().includes(q) || item.bundleId.toLowerCase().includes(q)
    );
  }, [search]);

  const addLog = (method: string, path: string, status = 200) => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    setLogs((prev) => [{ id: crypto.randomUUID(), method, path, status, time }, ...prev].slice(0, 12));
  };

  const enqueueCatalog = (item: (typeof DEMO_CATALOG)[number]) => {
    const id = Math.random().toString(16).slice(2, 10);
    setDownloads((prev) => [
      {
        id,
        displayName: item.title,
        bundleId: item.bundleId,
        version: item.version,
        size: item.size,
        source: 'Appleseum Store',
        policy: 'portable',
      },
      ...prev,
    ]);
    addLog('POST', `/queue/${id}`);
    setTab('downloads');
    onNotify(`Пакет «${item.title}» добавлен в загрузки`);
  };

  const exportFromAccount = (item: (typeof DEMO_ACCOUNT_PURCHASES)[number]) => {
    const id = Math.random().toString(16).slice(2, 10);
    setDownloads((prev) => [
      {
        id,
        displayName: item.title,
        bundleId: item.bundleId,
        version: item.version,
        size: item.size,
        source: 'Apple Account',
        policy: exportPolicy,
      },
      ...prev,
    ]);
    addLog('GET', `/account/export/${item.buildId}.ipa`);
    setTab('downloads');
    onNotify(
      exportPolicy === 'portable'
        ? `Экспортирован портативный IPA (без iTunesMetadata.plist)`
        : `Экспортирована личная копия IPA`
    );
  };

  const startRename = (entry: SimDownload) => {
    setEditingId(entry.id);
    setEditDraft(entry.displayName);
  };

  const saveRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setDownloads((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, displayName: trimmed } : entry))
    );
    setEditingId(null);
    onNotify(`Название обновлено: «${trimmed}» (функция v1.2.1)`);
  };

  const deleteEntry = (id: string) => {
    setDownloads((prev) => prev.filter((entry) => entry.id !== id));
    onNotify('Запись удалена из очереди');
  };

  const simulateInstall = (entry: SimDownload) => {
    const manifestUrl = `${baseServerUrl}/manifest/${entry.id}.plist`;
    const ipaUrl = `${baseServerUrl}/ipa/${entry.id}.ipa`;
    addLog('GET', `${normalizedPrefix}/manifest/${entry.id}.plist`);
    addLog('GET', `${normalizedPrefix}/ipa/${entry.id}.ipa`);
    const itms = buildItmsServicesUrl(manifestUrl);
    onNotify(`Сформирован вызов itms-services:// для «${entry.displayName}»`);
    onSendToManifest({
      title: entry.displayName,
      bundleId: entry.bundleId,
      version: entry.version,
      ipaUrl,
    });
    void itms;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Left column: phone frame */}
      <div className="xl:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[380px] bg-[#0F172A] rounded-[44px] p-3 border border-[#334155]">
          <div className="bg-[#F2F2F7] rounded-[34px] overflow-hidden flex flex-col h-[690px]">
            {/* Status bar / Dynamic Island */}
            <div className="px-6 pt-3 pb-2 flex items-center justify-between text-[12px] font-semibold text-[#0F172A] bg-[#F2F2F7]">
              <span className="tabular-nums">09:41</span>
              <div className="w-24 h-6 rounded-full bg-[#0F172A]" aria-hidden="true" />
              <span className="tabular-nums text-[11px]">5G · 100%</span>
            </div>

            {/* Navigation header */}
            <div className="px-5 pt-2 pb-3 bg-[#F2F2F7] border-b border-[#E5E5EA] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppIconMark size={26} />
                <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">
                  {tab === 'catalog' && 'Каталог'}
                  {tab === 'account' && 'Экспорт IPA'}
                  {tab === 'downloads' && 'Загрузки'}
                  {tab === 'server' && 'Сервер'}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#64748B]">iOS 27</span>
            </div>

            {/* Screen body */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {tab === 'catalog' && (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Поиск в appleseum-store"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#0066CC]"
                    />
                  </div>
                  <div className="bg-white rounded-xl divide-y divide-[#E5E5EA] border border-[#E5E5EA]">
                    {filteredCatalog.map((item) => (
                      <div key={item.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#0F172A] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums truncate">
                            v{item.version} · iOS {item.minIOS}+ · {item.size}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => enqueueCatalog(item)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-md shrink-0 cursor-pointer"
                        >
                          Загрузить
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'account' && (
                <>
                  <div className="bg-white rounded-xl p-3 border border-[#E5E5EA] space-y-2">
                    <div className="text-[11px] text-[#64748B]">
                      Демо-профиль (без запроса пароля Apple ID)
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#0F172A]">user@example.com</span>
                      <span className="text-[11px] font-mono text-[#64748B]">Keychain</span>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-3 border border-[#E5E5EA] space-y-2">
                    <div className="text-[11px] font-medium text-[#475569]">Политика экспорта .ipa</div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                      <button
                        type="button"
                        onClick={() => setExportPolicy('portable')}
                        className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                          exportPolicy === 'portable' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                        }`}
                      >
                        Портативный IPA
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportPolicy('personal')}
                        className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                          exportPolicy === 'personal' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                        }`}
                      >
                        Личная копия
                      </button>
                    </div>
                    <p className="text-[11px] text-[#64748B] leading-snug">
                      {exportPolicy === 'portable'
                        ? 'Удаляет iTunesMetadata.plist и персональные привязки покупателя.'
                        : 'Сохраняет исходную привязку аккаунта для личной переустановки.'}
                    </p>
                  </div>

                  <div className="bg-white rounded-xl divide-y divide-[#E5E5EA] border border-[#E5E5EA]">
                    {DEMO_ACCOUNT_PURCHASES.map((item) => (
                      <div key={item.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#0F172A] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums truncate">
                            v{item.version} · {item.size}
                            {item.delisted ? ' · удалено из Store' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => exportFromAccount(item)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-md shrink-0 cursor-pointer"
                        >
                          Экспорт
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'downloads' && (
                <>
                  {downloads.length === 0 ? (
                    <div className="bg-white rounded-xl p-6 text-center border border-[#E5E5EA]">
                      <p className="text-sm font-medium text-[#0F172A]">Загрузок пока нет</p>
                      <p className="text-xs text-[#64748B] mt-1">
                        Добавьте пакет из «Каталог» или «Экспорт IPA».
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {downloads.map((entry) => (
                        <div
                          key={entry.id}
                          className="bg-white rounded-xl p-3 border border-[#E5E5EA] space-y-2.5"
                        >
                          {editingId === entry.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                className="flex-1 min-w-0 px-2 py-1 text-xs border border-[#0066CC] rounded-md focus:outline-none"
                                aria-label="Новое название записи"
                              />
                              <button
                                type="button"
                                onClick={() => saveRename(entry.id)}
                                className="p-1.5 text-white bg-[#0066CC] rounded-md cursor-pointer"
                                aria-label="Сохранить"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="p-1.5 text-[#475569] bg-[#F1F5F9] rounded-md cursor-pointer"
                                aria-label="Отмена"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[#0F172A] truncate">
                                  {entry.displayName}
                                </div>
                                <div className="text-[11px] text-[#64748B] tabular-nums">
                                  {entry.source} · v{entry.version} · {entry.size}
                                </div>
                                <div className="text-[11px] text-[#64748B] mt-0.5">
                                  {entry.policy === 'portable' ? 'Портативный (очищен)' : 'Личная копия'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startRename(entry)}
                                  className="p-1.5 text-[#475569] hover:text-[#0066CC] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                                  title="Переименовать (v1.2.1)"
                                  aria-label="Переименовать"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteEntry(entry.id)}
                                  className="p-1.5 text-[#475569] hover:text-[#DC2626] rounded-md hover:bg-[#FEF2F2] cursor-pointer"
                                  aria-label="Удалить"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => simulateInstall(entry)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-md cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Установить OTA</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onNotify(`Поделиться: ${entry.displayName}.ipa (ShareLink)`)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                              <span>IPA</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {tab === 'server' && (
                <div className="space-y-3">
                  <div className="bg-white rounded-xl p-3 border border-[#E5E5EA] space-y-2">
                    <div className="text-[11px] font-medium text-[#475569]">Режим NWListener</div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                      {([
                        ['local', '1 устр.'],
                        ['lan', 'LAN'],
                        ['public', 'Public'],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setServerMode(key)}
                          className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                            serverMode === key ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      {serverMode === 'local' && 'Loopback внутри приложения — без iSH.'}
                      {serverMode === 'lan' && 'Доступен второму iPhone/iPad в той же Wi-Fi сети.'}
                      {serverMode === 'public' && 'Работа за reverse-proxy с поддержкой --url-prefix.'}
                    </p>
                  </div>

                  <div className="bg-white rounded-xl p-3 border border-[#E5E5EA] space-y-2">
                    {serverMode === 'public' && (
                      <div>
                        <label className="text-[11px] text-[#64748B]">Публичный URL</label>
                        <input
                          type="text"
                          value={publicDomain}
                          onChange={(e) => setPublicDomain(e.target.value)}
                          className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-md"
                        />
                      </div>
                    )}
                    <div>
                      <label className="text-[11px] text-[#64748B]">URL Prefix</label>
                      <input
                        type="text"
                        value={urlPrefix}
                        onChange={(e) => setUrlPrefix(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                    <div className="pt-1 text-[11px] font-mono text-[#0066CC] break-all">
                      {baseServerUrl}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom iOS TabBar */}
            <nav className="grid grid-cols-4 border-t border-[#D1D1D6] bg-white/95 px-2 pt-2 pb-4 text-[10px] font-medium">
              {([
                { id: 'catalog', label: 'Каталог', icon: Search },
                { id: 'account', label: 'Экспорт IPA', icon: ArrowDownToLine },
                { id: 'downloads', label: 'Загрузки', icon: Download },
                { id: 'server', label: 'Сервер', icon: Network },
              ] as const).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex flex-col items-center gap-1 py-1 cursor-pointer transition-colors ${
                      active ? 'text-[#0066CC]' : 'text-[#64748B]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>

      {/* Right column: explanation + live simulated NWListener HTTP log */}
      <div className="xl:col-span-7 space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#0F172A]">Интерактивный прототип iOS 27</h2>
          <p className="text-sm leading-relaxed text-[#475569]">
            Попробуйте основные сценарии нативного приложения прямо здесь: перейдите в <strong>«Экспорт IPA»</strong> и экспортируйте приложение в портативном или личном формате, в <strong>«Загрузках»</strong> нажмите иконку карандаша, чтобы переименовать запись (функция релиза v1.2.1), или переключите режим сервера в <strong>«Сервер»</strong>.
          </p>
          <p className="text-xs text-[#64748B]">
            Нажатие <strong>«Установить OTA»</strong> записывает запросы <span className="font-mono">manifest.plist</span> и <span className="font-mono">.ipa</span> в журнал ниже и подставляет данные в генератор манифеста.
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <SquareTerminal className="w-4 h-4 text-[#0066CC]" />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Журнал запросов встроенного NWListener
              </h3>
            </div>
            <span className="text-xs font-mono text-[#64748B] truncate max-w-[240px]">
              {baseServerUrl}
            </span>
          </div>

          <div className="bg-[#0B1220] text-[#E2E8F0] font-mono text-xs divide-y divide-white/5 max-h-[340px] overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[#64748B] tabular-nums shrink-0">{log.time}</span>
                  <span className="text-[#93C5FD] font-semibold shrink-0">{log.method}</span>
                  <span className="text-[#E2E8F0] truncate">{log.path}</span>
                </div>
                <span className="text-[#86EFAC] tabular-nums shrink-0">{log.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
