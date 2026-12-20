import { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Eye,
  EyeOff,
  FolderPlus,
  Pencil,
  Search,
  Share2,
  SquareTerminal,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { AppIconMark } from './AppIconMark';

type SimTab = 'search' | 'account' | 'files';
type SimPolicy = 'portable' | 'personal';

interface SimArchive {
  id: string;
  displayName: string;
  bundleId: string;
  version: string;
  minOS: string;
  size: string;
  source: string;
  hasMetadata: boolean;
  hasSinf: boolean;
  shaShort: string;
}

const DEMO_SEARCH = [
  {
    id: 1,
    name: 'Telegram Messenger',
    seller: 'Telegram FZ-LLC',
    bundleId: 'ph.telegra.Telegraph',
    version: '11.4.2',
    minOS: '13.0',
    size: '162,4 МБ',
  },
  {
    id: 2,
    name: 'Obsidian',
    seller: 'Dynalist Inc.',
    bundleId: 'md.obsidian',
    version: '1.8.10',
    minOS: '15.0',
    size: '48,1 МБ',
  },
  {
    id: 3,
    name: 'Pocket Reader',
    seller: 'Archive Studio',
    bundleId: 'org.appleseum.reader',
    version: '1.9.3',
    minOS: '16.0',
    size: '18,2 МБ',
  },
];

interface IOSSimulatorProps {
  onNotify: (message: string) => void;
}

export function IOSSimulator({ onNotify }: IOSSimulatorProps) {
  const [tab, setTab] = useState<SimTab>('account');
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('RU');
  const [policy, setPolicy] = useState<SimPolicy>('portable');
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('name@icloud.com');
  const [password, setPassword] = useState('');
  const [anisetteUrl, setAnisetteUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [archives, setArchives] = useState<SimArchive[]>([
    {
      id: 'a1b2c3d4',
      displayName: 'Obsidian',
      bundleId: 'md.obsidian',
      version: '1.8.10',
      minOS: '15.0',
      size: '48,1 МБ',
      source: 'App Store (RU)',
      hasMetadata: false,
      hasSinf: true,
      shaShort: '9f4a21c8e7b03d12',
    },
    {
      id: 'e5f6a7b8',
      displayName: 'Legacy Notes',
      bundleId: 'com.example.legacynotes',
      version: '4.2.1',
      minOS: '14.0',
      size: '27,6 МБ',
      source: 'Импорт .ipa',
      hasMetadata: true,
      hasSinf: true,
      shaShort: '3c19d0a7f5e8420b',
    },
  ]);

  const [logs, setLogs] = useState<string[]>([
    'bag.xml -> https://auth.itunes.apple.com/auth/v1/native/fast/',
    'POST auth.itunes.apple.com/auth/v1/native/fast/',
    'Ожидание входа (демо-интерфейс без отправки пароля)',
  ]);

  const filteredSearch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_SEARCH;
    return DEMO_SEARCH.filter(
      (item) => item.name.toLowerCase().includes(q) || item.bundleId.toLowerCase().includes(q)
    );
  }, [query]);

  const pushLog = (msg: string) => {
    setLogs((prev) => [msg, ...prev].slice(0, 12));
  };

  const simulateImport = () => {
    const id = Math.random().toString(16).slice(2, 10);
    setArchives((prev) => [
      {
        id,
        displayName: 'Imported Utility',
        bundleId: 'com.example.imported',
        version: '2.3.0',
        minOS: '15.0',
        size: '34,8 МБ',
        source: 'Импорт .ipa',
        hasMetadata: policy === 'personal',
        hasSinf: true,
        shaShort: Math.random().toString(16).slice(2, 18),
      },
      ...prev,
    ]);
    pushLog(
      policy === 'portable'
        ? 'ZIPFoundation: прочитан Info.plist, удалён iTunesMetadata.plist'
        : 'ZIPFoundation: прочитан Info.plist, сохранены метаданные и sinf'
    );
    onNotify('Демо-импорт .ipa выполнен через логику ZIPFoundation');
  };

  const simulateDownload = (item: (typeof DEMO_SEARCH)[number]) => {
    const id = Math.random().toString(16).slice(2, 10);
    setArchives((prev) => [
      {
        id,
        displayName: item.name,
        bundleId: item.bundleId,
        version: item.version,
        minOS: item.minOS,
        size: item.size,
        source: `App Store (${region})`,
        hasMetadata: policy === 'personal',
        hasSinf: true,
        shaShort: Math.random().toString(16).slice(2, 18),
      },
      ...prev,
    ]);
    pushLog(`volumeStoreDownloadProduct (${item.id}) -> sinfs=1, policy=${policy}`);
    setTab('files');
    onNotify(`Пакет «${item.name}» добавлен в «Файлы IPA»`);
  };

  const stripMetadata = (id: string) => {
    setArchives((prev) =>
      prev.map((a) => (a.id === id ? { ...a, hasMetadata: false } : a))
    );
    pushLog('ZIPFoundation: удалены iTunesMetadata.plist и ZipMetadata.plist');
    onNotify('Личные метаданные удалены из архива');
  };

  const startRename = (a: SimArchive) => {
    setEditingId(a.id);
    setEditDraft(a.displayName);
  };

  const saveRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setArchives((prev) =>
      prev.map((a) => (a.id === id ? { ...a, displayName: trimmed } : a))
    );
    setEditingId(null);
    onNotify(`Переименовано: «${trimmed}»`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Dark Mode iPhone Preview matching user's screenshot */}
      <div className="xl:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[380px] bg-[#1C1C1E] rounded-[44px] p-3 border border-[#3A3A3C]">
          <div className="bg-[#000000] text-white rounded-[34px] overflow-hidden flex flex-col h-[690px]">
            {/* Status bar */}
            <div className="px-6 pt-3 pb-2 flex items-center justify-between text-[12px] font-semibold">
              <span className="tabular-nums">20:22</span>
              <div className="w-24 h-6 rounded-full bg-[#1C1C1E]" aria-hidden="true" />
              <span className="tabular-nums text-[11px]">Wi-Fi · 84%</span>
            </div>

            {/* Header */}
            <div className="px-5 pt-2 pb-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppIconMark size={26} />
                <h3 className="text-xl font-bold tracking-tight">
                  {tab === 'search' && 'Appleseum'}
                  {tab === 'account' && 'Аккаунт'}
                  {tab === 'files' && 'Файлы IPA'}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#94A3B8]">3 вкладки</span>
            </div>

            {/* Screen Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {tab === 'search' && (
                <>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Поиск в App Store"
                        className="w-full pl-9 pr-3 py-2 text-xs bg-[#1C1C1E] text-white placeholder-[#94A3B8] rounded-lg border border-white/10 focus:outline-none focus:border-[#0A84FF]"
                      />
                    </div>
                    <select
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="px-2.5 py-2 text-xs bg-[#1C1C1E] text-white rounded-lg border border-white/10"
                      aria-label="Регион App Store"
                    >
                      <option value="RU">RU</option>
                      <option value="US">US</option>
                      <option value="KZ">KZ</option>
                      <option value="TR">TR</option>
                    </select>
                  </div>

                  <div className="bg-[#1C1C1E] rounded-2xl divide-y divide-white/10 border border-white/10">
                    {filteredSearch.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold truncate">{item.name}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {item.seller} · v{item.version} · {item.size}
                          </div>
                          <div className="text-[10px] font-mono text-[#64748B] truncate">
                            {item.bundleId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => simulateDownload(item)}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg shrink-0 cursor-pointer"
                        >
                          Скачать
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'account' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] text-[#94A3B8] px-1 mb-1.5">
                      Вход в Apple Account (демо-экран, пароль никуда не отправляется)
                    </div>
                    <div className="bg-[#1C1C1E] rounded-2xl divide-y divide-white/10 border border-white/10">
                      <div className="p-3.5 space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">Apple ID (email)</label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@icloud.com"
                          className="w-full bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none"
                        />
                      </div>
                      <div className="p-3.5 space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">Пароль</label>
                        <div className="flex items-center gap-2">
                          <input
                            type={showPass ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Введите пароль Apple ID"
                            className="w-full bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass((v) => !v)}
                            className="text-[#94A3B8] hover:text-white cursor-pointer"
                            aria-label="Показать пароль"
                          >
                            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] px-1 mt-2 leading-snug">
                      Контрастные подписи видны в Dark Mode. В реальном приложении используется bag.xml, ручной 302 POST, 2FA и постоянный macOS GUID в Keychain.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      pushLog('Демо-проверка: реальный вход доступен в собранном iOS-приложении');
                      onNotify('В веб-симуляторе пароль никуда не отправляется');
                    }}
                    className="w-full py-3 rounded-2xl bg-[#0A84FF] hover:bg-[#0070E0] text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    Войти
                  </button>

                  <div className="bg-[#1C1C1E] rounded-2xl p-3.5 border border-white/10 space-y-1.5">
                    <label className="block text-[11px] text-[#94A3B8]">
                      URL Anisette v3 (необязательно)
                    </label>
                    <input
                      type="url"
                      value={anisetteUrl}
                      onChange={(e) => setAnisetteUrl(e.target.value)}
                      placeholder="https://your-anisette.example.com"
                      className="w-full bg-transparent text-xs font-mono text-white placeholder-[#64748B] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {tab === 'files' && (
                <div className="space-y-3">
                  <div className="bg-[#1C1C1E] rounded-2xl p-3 border border-white/10 space-y-2.5">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-black/50 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setPolicy('portable')}
                        className={`py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                          policy === 'portable' ? 'bg-[#3A3A3C] text-white' : 'text-[#94A3B8]'
                        }`}
                      >
                        Портативный IPA
                      </button>
                      <button
                        type="button"
                        onClick={() => setPolicy('personal')}
                        className={`py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                          policy === 'personal' ? 'bg-[#3A3A3C] text-white' : 'text-[#94A3B8]'
                        }`}
                      >
                        Личная копия
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={simulateImport}
                      className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[#0A84FF] bg-[#0A84FF]/15 rounded-xl cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4" />
                      <span>Импортировать .ipa из «Файлов»</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {archives.map((a) => (
                      <div key={a.id} className="bg-[#1C1C1E] rounded-2xl p-3.5 border border-white/10 space-y-2">
                        {editingId === a.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 text-xs bg-black text-white border border-[#0A84FF] rounded-md"
                            />
                            <button
                              type="button"
                              onClick={() => saveRename(a.id)}
                              className="p-1.5 bg-[#0A84FF] rounded-md cursor-pointer"
                              aria-label="Сохранить"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 bg-[#3A3A3C] rounded-md cursor-pointer"
                              aria-label="Отмена"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold truncate">{a.displayName}</div>
                              <div className="text-[11px] font-mono text-[#94A3B8] truncate">
                                {a.bundleId} · v{a.version}
                              </div>
                              <div className="text-[11px] text-[#94A3B8]">
                                {a.source} · iOS {a.minOS}+ · {a.size}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startRename(a)}
                                className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                                aria-label="Переименовать"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchives((p) => p.filter((x) => x.id !== a.id))}
                                className="p-1.5 text-[#94A3B8] hover:text-[#FF453A] cursor-pointer"
                                aria-label="Удалить"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="text-[10px] text-[#94A3B8] font-mono">
                          iTunesMetadata: {a.hasMetadata ? 'есть' : 'очищено'} · sinf: {a.hasSinf ? 'есть' : 'нет'} · SHA {a.shaShort.slice(0, 8)}
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onNotify(`ShareLink: ${a.displayName}.ipa`)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Экспорт .ipa</span>
                          </button>
                          {a.hasMetadata && (
                            <button
                              type="button"
                              onClick={() => stripMetadata(a.id)}
                              className="px-2.5 py-1.5 text-[11px] font-medium bg-[#3A3A3C] text-white rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Очистить
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 3-tab bottom bar (server removed!) */}
            <nav className="grid grid-cols-3 border-t border-white/10 bg-[#1C1C1E]/95 px-2 pt-2 pb-4 text-[10px] font-medium">
              {([
                { id: 'search', label: 'Поиск', icon: Search },
                { id: 'account', label: 'Аккаунт', icon: UserCircle2 },
                { id: 'files', label: 'Файлы IPA', icon: Archive },
              ] as const).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex flex-col items-center gap-1 py-1 cursor-pointer ${
                      active ? 'text-[#0A84FF]' : 'text-[#94A3B8]'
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

      {/* Right column: diagnostic & auth flow log */}
      <div className="xl:col-span-7 space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#0F172A]">Превью обновлённого приложения (без сервера)</h2>
          <p className="text-sm leading-relaxed text-[#475569]">
            В нижней панели остались только <strong>«Поиск»</strong>, <strong>«Аккаунт»</strong> и <strong>«Файлы IPA»</strong>. На экране входа исправлена читаемость полей в тёмной теме iOS, добавлены переключатель видимости пароля и поле для опционального URL Anisette v3.
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center gap-2">
            <SquareTerminal className="w-4 h-4 text-[#0066CC]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Журнал операций (Apple Auth и ZIPFoundation)
            </h3>
          </div>
          <div className="bg-[#0B1220] text-[#E2E8F0] font-mono text-xs divide-y divide-white/5 max-h-[340px] overflow-y-auto">
            {logs.map((line, i) => (
              <div key={i} className="px-5 py-2.5 leading-relaxed">
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
