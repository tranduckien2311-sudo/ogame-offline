import React, { useState } from 'react';
import { Rocket, Shield, Compass, Pickaxe, Upload, Sparkles } from 'lucide-react';
import { CHARACTER_CLASSES } from '../data/coreCatalog';
import { ALL_LIFEFORM_RACES, LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import { CharacterClass, LifeformRace, UniverseSettings } from '../types/game';
import { ASSET_APP_ICON, getLifeformEmblemAsset } from './assets';

interface OnboardingProps {
  onStart: (
    playerName: string,
    characterClass: CharacterClass,
    primaryRace: LifeformRace,
    settings: Partial<UniverseSettings>
  ) => void;
  onImportSave: (jsonText: string) => boolean;
}

const SPEED_PRESETS = [
  { id: 'classic', label: 'Cổ điển (x2)', ecoSpeed: 2, fleetSpeed: 1, researchSpeed: 4 },
  { id: 'standard', label: 'Tiêu chuẩn (x5)', ecoSpeed: 5, fleetSpeed: 2, researchSpeed: 10 },
  { id: 'turbo', label: 'Siêu tốc (x15)', ecoSpeed: 15, fleetSpeed: 4, researchSpeed: 25 },
] as const;

export const Onboarding: React.FC<OnboardingProps> = ({ onStart, onImportSave }) => {
  const [name, setName] = useState('Chỉ Huy Vega');
  const [characterClass, setCharacterClass] = useState<CharacterClass>('collector');
  const [race, setRace] = useState<LifeformRace>('humans');
  const [speedId, setSpeedId] = useState<(typeof SPEED_PRESETS)[number]['id']>('standard');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const preset = SPEED_PRESETS.find((p) => p.id === speedId) ?? SPEED_PRESETS[1];
    onStart(name.trim() || 'Chỉ Huy', characterClass, race, {
      ecoSpeed: preset.ecoSpeed,
      fleetSpeed: preset.fleetSpeed,
      researchSpeed: preset.researchSpeed,
    });
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportSave(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const classIcon = (cls: CharacterClass) => {
    if (cls === 'collector') return <Pickaxe className="w-5 h-5 text-amber-400" />;
    if (cls === 'general') return <Shield className="w-5 h-5 text-rose-400" />;
    return <Compass className="w-5 h-5 text-purple-400" />;
  };

  return (
    <div className="min-h-screen bg-space-950 text-slate-100 px-4 py-6 pb-12 max-w-xl mx-auto">
      <div className="text-center mb-6">
        <img
          src={ASSET_APP_ICON}
          alt="OGame Offline"
          className="w-16 h-16 mx-auto mb-3 rounded-2xl border border-cyan-500/40 shadow-lg shadow-cyan-500/20 object-cover"
        />
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-medium mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          100% Offline Mobile PWA • 24 AI Empires
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">OGame Offline</h1>
        <p className="text-sm text-slate-400 mt-1">
          Xây dựng đế chế liên hành tinh, phát triển Chủng tộc Lifeforms, ngoại giao và chinh phục thiên hà.
        </p>
      </div>

      <form onSubmit={handleLaunch} className="space-y-5">
        {/* Commander Name */}
        <section className="bg-space-900/90 border border-space-700 rounded-2xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Tên Chỉ Huy
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            placeholder="Nhập tên chỉ huy của bạn..."
            className="w-full rounded-xl bg-space-950 border border-space-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </section>

        {/* Character Class */}
        <section className="bg-space-900/90 border border-space-700 rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Chọn Hệ Nhân Vật (Character Class)
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            {(['collector', 'general', 'discoverer'] as CharacterClass[]).map((cls) => {
              const info = CHARACTER_CLASSES[cls];
              const selected = characterClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setCharacterClass(cls)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    selected
                      ? 'bg-cyan-500/15 border-cyan-400 shadow-sm shadow-cyan-500/20'
                      : 'bg-space-950/60 border-space-700/80 hover:border-space-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {classIcon(cls)}
                    <span className="font-semibold text-sm text-white">{info.nameVi}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{info.summaryVi}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Starting Lifeform Race */}
        <section className="bg-space-900/90 border border-space-700 rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Chủng Tộc Khởi Đầu (Lifeforms)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {ALL_LIFEFORM_RACES.map((r) => {
              const info = LIFEFORMS_CATALOG[r];
              const selected = race === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRace(r)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    selected
                      ? `${info.accentBg} ${info.accentBorder} ring-1 ring-white/20`
                      : 'bg-space-950/60 border-space-700/80 hover:border-space-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={getLifeformEmblemAsset(r)}
                      alt={info.nameVi}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/15 bg-space-950"
                    />
                    <div className="min-w-0">
                      <div className={`font-semibold text-sm truncate ${selected ? info.accentText : 'text-white'}`}>
                        {info.nameVi}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{info.taglineVi}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-300 mt-3 bg-space-950/70 rounded-xl p-2.5 border border-space-800">
            {LIFEFORMS_CATALOG[race].specialtyVi}
          </p>
        </section>

        {/* Universe Speed */}
        <section className="bg-space-900/90 border border-space-700 rounded-2xl p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Tốc Độ Thiên Hà
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SPEED_PRESETS.map((p) => {
              const selected = speedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSpeedId(p.id)}
                  className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all ${
                    selected
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-space-950/60 border-space-700 text-slate-300'
                  }`}
                >
                  <div>{p.label}</div>
                  <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                    Bay x{p.fleetSpeed} • NC x{p.researchSpeed}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <button
          type="submit"
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 active:scale-[0.99] transition"
        >
          <Rocket className="w-4 h-4" />
          Khởi Tạo Thiên Hà & Bắt Đầu
        </button>
      </form>

      {/* Import Existing Save */}
      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => setShowImport((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300"
        >
          <Upload className="w-3.5 h-3.5" />
          Đã có bản sao lưu JSON? Khôi phục ngay
        </button>

        {showImport && (
          <div className="mt-3 bg-space-900 border border-space-700 rounded-2xl p-3.5 text-left space-y-2.5">
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileImport}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-space-700 file:text-cyan-300"
            />
            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Hoặc dán trực tiếp chuỗi JSON sao lưu vào đây..."
              className="w-full bg-space-950 border border-space-700 rounded-xl p-2.5 text-xs text-slate-200"
            />
            <button
              type="button"
              onClick={() => onImportSave(importText)}
              className="w-full py-2 rounded-xl bg-space-700 hover:bg-space-600 text-xs font-semibold text-white"
            >
              Khôi Phục Từ JSON
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
