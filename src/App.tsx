import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  RotateCcw,
  Save,
  Sliders,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { UniverseSettings } from './types/game';
import { ToastNotice, useGameStore } from './store/useGameStore';
import { Onboarding } from './ui/Onboarding';
import { TopBar } from './ui/TopBar';
import { BottomNav, MainTab } from './ui/BottomNav';
import { OverviewView } from './ui/OverviewView';
import { EconomyBuildView } from './ui/EconomyBuildView';
import { FleetGalaxyView } from './ui/FleetGalaxyView';
import { ScienceLifeformsView } from './ui/ScienceLifeformsView';
import { DiplomacyMessagesView } from './ui/DiplomacyMessagesView';
import { TradeEconomyView } from './ui/TradeEconomyView';
import { ShopVipView } from './ui/ShopVipView';
import { StatsBonusView } from './ui/StatsBonusView';
import { ASSET_APP_ICON } from './ui/assets';

export const App: React.FC = () => {
  const store = useGameStore();
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);

  const hasGame = Boolean(store.state && store.humanPlayer && store.activePlanet);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab, hasGame]);

  if (store.loading) {
    return (
      <div className="min-h-screen bg-space-950 flex flex-col items-center justify-center gap-3 px-4">
        <img
          src={ASSET_APP_ICON}
          alt="OGame Offline"
          className="w-16 h-16 rounded-2xl border border-cyan-500/40 shadow-lg shadow-cyan-500/20"
        />
        <div className="text-sm font-semibold text-cyan-300 animate-pulse">
          Đang tải dữ liệu Thiên Hà...
        </div>
      </div>
    );
  }

  if (!store.state || !store.humanPlayer || !store.activePlanet) {
    return (
      <>
        <Onboarding onStart={store.startNewGame} onImportSave={store.importSave} />
        <ToastBanner toast={store.toast} offsetBottom="bottom-5" />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-space-950 text-slate-100">
      <TopBar
        state={store.state}
        player={store.humanPlayer}
        planets={store.myPlanets}
        activePlanet={store.activePlanet}
        now={store.now}
        incomingAttackCount={store.incomingAttackCount}
        onSelectPlanet={store.selectPlanet}
        onTogglePause={store.togglePause}
        onOpenShop={() => setShopOpen(true)}
        onOpenStats={() => setStatsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="max-w-2xl mx-auto px-3 pt-3 pb-24">
        {activeTab === 'overview' && (
          <OverviewView store={store} onJumpToTab={(t) => setActiveTab(t)} />
        )}
        {activeTab === 'economy' && <EconomyBuildView store={store} />}
        {activeTab === 'fleet' && <FleetGalaxyView store={store} />}
        {activeTab === 'science' && <ScienceLifeformsView store={store} />}
        {activeTab === 'trade' && <TradeEconomyView store={store} />}
        {activeTab === 'diplomacy' && <DiplomacyMessagesView store={store} />}
      </main>

      <BottomNav
        activeTab={activeTab}
        unreadMessages={store.unreadMessagesCount}
        incomingAttacks={store.incomingAttackCount}
        claimableTradeCount={store.claimableTradeCount}
        onChangeTab={setActiveTab}
      />

      {shopOpen && <ShopVipView store={store} onClose={() => setShopOpen(false)} />}
      {statsOpen && <StatsBonusView store={store} onClose={() => setStatsOpen(false)} />}

      {settingsOpen && (
        <SettingsModal
          settings={store.state.settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(partial) => {
            store.updateSettings(partial);
            setSettingsOpen(false);
          }}
          onExport={() => store.exportSave()}
          onImport={(json) => {
            if (store.importSave(json)) {
              setSettingsOpen(false);
            }
          }}
          onReset={async () => {
            await store.resetUniverse();
            setSettingsOpen(false);
            setActiveTab('overview');
          }}
        />
      )}

      <ToastBanner toast={store.toast} offsetBottom="bottom-20" />
    </div>
  );
};

interface SettingsModalProps {
  settings: UniverseSettings;
  onClose: () => void;
  onSave: (partial: Partial<UniverseSettings>) => void;
  onExport: () => void;
  onImport: (jsonText: string) => void;
  onReset: () => Promise<void>;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onClose,
  onSave,
  onExport,
  onImport,
  onReset,
}) => {
  const [ecoSpeed, setEcoSpeed] = useState(settings.ecoSpeed);
  const [fleetSpeed, setFleetSpeed] = useState(settings.fleetSpeed);
  const [researchSpeed, setResearchSpeed] = useState(settings.researchSpeed);
  const [debrisFactor, setDebrisFactor] = useState(settings.debrisFactor);
  const [pauseWhenClosed, setPauseWhenClosed] = useState(settings.pauseWhenClosed);
  const [ollamaEndpoint, setOllamaEndpoint] = useState(settings.ollamaEndpoint ?? '');
  const [ollamaModel, setOllamaModel] = useState(settings.ollamaModel ?? 'qwen3.5:4b');
  const [importText, setImportText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImport(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ecoSpeed,
      fleetSpeed,
      researchSpeed,
      debrisFactor,
      pauseWhenClosed,
      ollamaEndpoint: ollamaEndpoint.trim() || undefined,
      ollamaModel: ollamaModel.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-space-900 border-t sm:border border-space-700 rounded-t-3xl sm:rounded-3xl p-4 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-space-800">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-bold text-white">Cài Đặt & Sao Lưu Thiên Hà</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-space-800 text-slate-300 hover:text-white"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Speed & Simulation Settings */}
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="space-y-2.5 bg-space-950/70 border border-space-800 rounded-2xl p-3.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Tốc Độ Vũ Trụ
            </div>

            <SliderField
              label="Tốc độ Kinh tế"
              display={`x${ecoSpeed}`}
              min={1}
              max={25}
              step={1}
              value={ecoSpeed}
              onChange={setEcoSpeed}
            />
            <SliderField
              label="Tốc độ Hạm đội"
              display={`x${fleetSpeed}`}
              min={1}
              max={10}
              step={1}
              value={fleetSpeed}
              onChange={setFleetSpeed}
            />
            <SliderField
              label="Tốc độ Nghiên cứu"
              display={`x${researchSpeed}`}
              min={1}
              max={30}
              step={1}
              value={researchSpeed}
              onChange={setResearchSpeed}
            />
            <SliderField
              label="Tỷ lệ Mảnh vỡ"
              display={`${Math.round(debrisFactor * 100)}%`}
              min={0.3}
              max={0.8}
              step={0.1}
              value={debrisFactor}
              onChange={setDebrisFactor}
            />

            <label className="flex items-center justify-between gap-3 pt-2 border-t border-space-800 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-white">
                  Tự động tạm dừng khi đóng ứng dụng
                </div>
                <div className="text-[11px] text-slate-400">
                  Bật để bảo toàn tài nguyên & tránh bị tập kích khi offline.
                </div>
              </div>
              <input
                type="checkbox"
                checked={pauseWhenClosed}
                onChange={(e) => setPauseWhenClosed(e.target.checked)}
                className="w-5 h-5 accent-cyan-400 rounded cursor-pointer shrink-0"
              />
            </label>
          </div>

          {/* Optional Local Ollama Endpoint */}
          <div className="space-y-2 bg-space-950/70 border border-space-800 rounded-2xl p-3.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-purple-400" />
              Ollama Nội Bộ (Tùy chọn cho hội thoại AI)
            </div>
            <p className="text-[11px] text-slate-400">
              Để trống để dùng 100% mẫu hội thoại offline. Nếu chạy Ollama trên máy, nhập endpoint:
            </p>
            <input
              type="url"
              value={ollamaEndpoint}
              onChange={(e) => setOllamaEndpoint(e.target.value)}
              placeholder="http://127.0.0.1:11434"
              className="w-full bg-space-900 border border-space-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <input
              type="text"
              value={ollamaModel}
              onChange={(e) => setOllamaModel(e.target.value)}
              placeholder="qwen3.5:4b"
              className="w-full bg-space-900 border border-space-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-space-950 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            Lưu Cài Đặt
          </button>
        </form>

        {/* Export / Import JSON Save */}
        <div className="space-y-2.5 bg-space-950/70 border border-space-800 rounded-2xl p-3.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Sao Lưu & Khôi Phục (JSON)
          </div>
          <button
            type="button"
            onClick={onExport}
            className="w-full py-2.5 rounded-xl bg-space-800 hover:bg-space-700 border border-space-600 text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Xuất Tệp Sao Lưu JSON
          </button>

          <div className="pt-2 border-t border-space-800 space-y-2">
            <label className="block text-[11px] text-slate-400">
              Nhập từ tệp .json hoặc dán nội dung JSON:
            </label>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-300 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-space-800 file:text-cyan-300"
            />
            <textarea
              rows={2}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Dán chuỗi JSON sao lưu vào đây..."
              className="w-full bg-space-900 border border-space-700 rounded-xl p-2 text-xs text-slate-200 placeholder-slate-500"
            />
            <button
              type="button"
              disabled={!importText.trim()}
              onClick={() => onImport(importText)}
              className="w-full py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5" />
              Khôi Phục Từ JSON
            </button>
          </div>
        </div>

        {/* Danger Zone: Reset Universe */}
        <div className="bg-rose-500/10 border border-rose-500/35 rounded-2xl p-3.5 space-y-2">
          <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Khởi Tạo Lại Thiên Hà
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Xóa Dữ Liệu & Tạo Thiên Hà Mới
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-rose-200">
                Hành động này sẽ xóa toàn bộ tiến trình lưu hiện tại. Hãy xuất JSON trước nếu muốn giữ lại!
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="py-2 rounded-xl bg-space-800 text-slate-300 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void onReset()}
                  className="py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                >
                  Xác nhận xóa
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SliderFieldProps {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  display,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono font-bold text-cyan-300">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-cyan-400 h-1.5 bg-space-800 rounded-lg cursor-pointer"
    />
  </div>
);

const ToastBanner: React.FC<{ toast: ToastNotice | null; offsetBottom: string }> = ({
  toast,
  offsetBottom,
}) => {
  if (!toast) return null;
  return (
    <div className={`fixed ${offsetBottom} inset-x-0 z-50 px-3 pointer-events-none`}>
      <div
        className={`max-w-md mx-auto rounded-2xl px-3.5 py-2.5 border shadow-xl backdrop-blur-md flex items-center gap-2 text-xs font-semibold ${
          toast.type === 'ok'
            ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
            : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
        }`}
      >
        {toast.type === 'ok' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : (
          <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
        )}
        <span className="leading-snug">{toast.text}</span>
      </div>
    </div>
  );
};

export default App;
