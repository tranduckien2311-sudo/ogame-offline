import type { LifeformRace, OfficerId, ShopItemId } from '../types/game';

export interface OfficerDefinition {
  id: OfficerId;
  nameVi: string;
  roleVi: string;
  race?: LifeformRace;
  perksVi: string[];
  cost7d: number;
  cost30d: number;
  asset: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
}

export interface ShopItemDefinition {
  id: ShopItemId;
  nameVi: string;
  category: 'booster' | 'speedup' | 'planet' | 'tactical' | 'expedition' | 'special';
  rarity: 'common' | 'rare' | 'gold' | 'epic' | 'artifact';
  costDm: number;
  descriptionVi: string;
  effectShortVi: string;
  expeditionDrop?: boolean;
  asset?: string;
  boosterStat?: 'metal' | 'crystal' | 'deuterium' | 'energy';
  boosterBonus?: number;
  boosterDurationMs?: number;
}

export const ALL_OFFICER_IDS: readonly OfficerId[] = [
  'commander',
  'admiral',
  'engineer',
  'geologist',
  'technocrat',
] as const;

export const CORE_OFFICER_IDS: readonly OfficerId[] = ALL_OFFICER_IDS;

export const RACE_OFFICER_IDS: readonly OfficerId[] = [
  'humanEnvoy',
  'rocktalForgemaster',
  'mechaOverlord',
  'kaeleshOracle',
] as const;

export const OFFICERS: Record<OfficerId, OfficerDefinition> = {
  commander: {
    id: 'commander',
    nameVi: 'Chỉ Huy Trưởng',
    roleVi: 'Commander • Quản Trị Đế Chế',
    perksVi: [
      'Mở rộng hàng chờ xây dựng từ 4 lên 8 công trình',
      'Điều phối nâng cấp công trình & Chủng tộc liên tục',
      'Góp phần kích hoạt Bộ Chỉ Huy Toàn Diện (5/5)',
    ],
    cost7d: 10_000,
    cost30d: 35_000,
    asset: './assets/officer_commander.webp',
    accentText: 'text-amber-300',
    accentBg: 'bg-amber-500/15',
    accentBorder: 'border-amber-500/40',
  },
  admiral: {
    id: 'admiral',
    nameVi: 'Đô Đốc Hạm Đội',
    roleVi: 'Admiral • Tác Chiến Không Gian',
    perksVi: [
      '+2 ô điều khiển hạm đội bay đồng thời',
      'Tối ưu chiến dịch tấn công, vận tải & thám hiểm song song',
      'Góp phần kích hoạt Bộ Chỉ Huy Toàn Diện (5/5)',
    ],
    cost7d: 10_000,
    cost30d: 35_000,
    asset: './assets/officer_admiral.webp',
    accentText: 'text-sky-300',
    accentBg: 'bg-sky-500/15',
    accentBorder: 'border-sky-500/40',
  },
  engineer: {
    id: 'engineer',
    nameVi: 'Kỹ Sư Trưởng',
    roleVi: 'Engineer • Hệ Thống Năng Lượng',
    perksVi: [
      '+10% tổng sản lượng năng lượng trên mọi hành tinh',
      'Duy trì 100% hiệu suất mỏ khi mở rộng khai thác',
      'Góp phần kích hoạt Bộ Chỉ Huy Toàn Diện (5/5)',
    ],
    cost7d: 10_000,
    cost30d: 35_000,
    asset: './assets/officer_engineer.webp',
    accentText: 'text-yellow-300',
    accentBg: 'bg-yellow-500/15',
    accentBorder: 'border-yellow-500/40',
  },
  geologist: {
    id: 'geologist',
    nameVi: 'Nhà Địa Chất',
    roleVi: 'Geologist • Khai Khoáng Siêu Cấp',
    perksVi: [
      '+10% sản lượng mỏ Kim Loại, Pha Lê & Deuterium',
      'Tăng lên +12% khi đủ Bộ Chỉ Huy 5 Sĩ Quan',
      'Góp phần kích hoạt Bộ Chỉ Huy Toàn Diện (5/5)',
    ],
    cost7d: 12_500,
    cost30d: 42_500,
    asset: './assets/officer_geologist.webp',
    accentText: 'text-emerald-300',
    accentBg: 'bg-emerald-500/15',
    accentBorder: 'border-emerald-500/40',
  },
  technocrat: {
    id: 'technocrat',
    nameVi: 'Nhà Kỹ Trị',
    roleVi: 'Technocrat • Viện Khoa Học Tối Cao',
    perksVi: [
      'Giảm 25% thời gian nghiên cứu mọi công nghệ',
      'Tăng tốc đột phá cấp động cơ & vũ khí hạm đội',
      'Góp phần kích hoạt Bộ Chỉ Huy Toàn Diện (5/5)',
    ],
    cost7d: 12_500,
    cost30d: 42_500,
    asset: './assets/officer_technocrat.webp',
    accentText: 'text-purple-300',
    accentBg: 'bg-purple-500/15',
    accentBorder: 'border-purple-500/40',
  },
  humanEnvoy: {
    id: 'humanEnvoy',
    nameVi: 'Thống Đốc Ngoại Giao Elena Vance',
    roleVi: 'Sĩ Quan Nhân Loại • Ngoại Giao & Hậu Cần',
    race: 'humans',
    perksVi: [
      '+25% tỷ lệ chấp thuận ngoại giao (NAP, Liên minh, Giao thương)',
      '+15% sức chứa khoang hàng toàn hạm đội',
      '-10% chi phí xây dựng công trình Chủng tộc (Lifeforms)',
      'Đồng Bộ Nhân Loại (+25% chỉ số) • Hội Đồng Liên Tộc (4/4)',
    ],
    cost7d: 15_000,
    cost30d: 50_000,
    asset: './assets/officer_human_envoy.webp',
    accentText: 'text-sky-300',
    accentBg: 'bg-sky-500/15',
    accentBorder: 'border-sky-400/45',
  },
  rocktalForgemaster: {
    id: 'rocktalForgemaster',
    nameVi: 'Đại Thợ Rèn Gorak Cự Thạch',
    roleVi: "Sĩ Quan Rock'tal • Khai Khoáng & Phòng Thủ",
    race: 'rocktal',
    perksVi: [
      'Tăng tỷ lệ sửa chữa phòng thủ sau chiến đấu từ 70% lên 85%',
      '+12% sản lượng Kim Loại & Pha Lê trên mọi hành tinh',
      '+15% giới hạn thưởng Crawler & Tàu Khoan Địa Chấn (50% → 65%)',
      "Đồng Bộ Rock'tal (+25% chỉ số) • Hội Đồng Liên Tộc (4/4)",
    ],
    cost7d: 15_000,
    cost30d: 50_000,
    asset: './assets/officer_rocktal_forgemaster.webp',
    accentText: 'text-amber-300',
    accentBg: 'bg-amber-500/15',
    accentBorder: 'border-amber-400/45',
  },
  mechaOverlord: {
    id: 'mechaOverlord',
    nameVi: 'Lõi Chiến Thuật Unit-09 Overlord',
    roleVi: 'Sĩ Quan Mechas • Tác Chiến & Xưởng Tàu',
    race: 'mechas',
    perksVi: [
      '+8% sức tấn công toàn hạm đội trong chiến đấu',
      '+10% tốc độ đóng tàu & phòng thủ tại Xưởng Tàu',
      'Tự động thu hồi ngay +10% mảnh vỡ chiến trường khi thắng trận tấn công',
      'Đồng Bộ Mechas (+25% chỉ số) • Hội Đồng Liên Tộc (4/4)',
    ],
    cost7d: 15_000,
    cost30d: 50_000,
    asset: './assets/officer_mecha_overlord.webp',
    accentText: 'text-rose-300',
    accentBg: 'bg-rose-500/15',
    accentBorder: 'border-rose-400/45',
  },
  kaeleshOracle: {
    id: 'kaeleshOracle',
    nameVi: 'Tiên Tri Không Gian Lyra Vô Cực',
    roleVi: 'Sĩ Quan Kaelesh • Thám Hiểm & Cảm Biến',
    race: 'kaelesh',
    perksVi: [
      '+35% cơ hội VCT & tìm tàu Thám Hiểm, giảm 50% rủi ro sự kiện xấu',
      '-15% chi phí nhiên liệu Deuterium cho mọi chuyến bay',
      '+2 tầm quét Cảm Biến Phalanx trên Mặt Trăng',
      'Đồng Bộ Kaelesh (+25% chỉ số) • Hội Đồng Liên Tộc (4/4)',
    ],
    cost7d: 15_000,
    cost30d: 50_000,
    asset: './assets/officer_kaelesh_oracle.webp',
    accentText: 'text-purple-300',
    accentBg: 'bg-purple-500/15',
    accentBorder: 'border-purple-400/45',
  },
};

export const OFFICERS_CATALOG = OFFICERS;

export const BOOSTER_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export const SHOP_ITEMS: Record<ShopItemId, ShopItemDefinition> = {
  booster_metal_30: {
    id: 'booster_metal_30',
    nameVi: 'Bộ Tăng Tốc Kim Loại +30%',
    category: 'booster',
    rarity: 'gold',
    costDm: 5_000,
    descriptionVi: 'Tăng +30% sản lượng Mỏ Kim Loại trên hành tinh được kích hoạt trong 7 ngày.',
    effectShortVi: '+30% Kim Loại • 7 ngày',
    boosterStat: 'metal',
    boosterBonus: 0.3,
    boosterDurationMs: BOOSTER_DURATION_MS,
  },
  booster_crystal_30: {
    id: 'booster_crystal_30',
    nameVi: 'Bộ Tăng Tốc Pha Lê +30%',
    category: 'booster',
    rarity: 'gold',
    costDm: 5_000,
    descriptionVi: 'Tăng +30% sản lượng Mỏ Pha Lê trên hành tinh được kích hoạt trong 7 ngày.',
    effectShortVi: '+30% Pha Lê • 7 ngày',
    boosterStat: 'crystal',
    boosterBonus: 0.3,
    boosterDurationMs: BOOSTER_DURATION_MS,
  },
  booster_deut_30: {
    id: 'booster_deut_30',
    nameVi: 'Bộ Tăng Tốc Deuterium +30%',
    category: 'booster',
    rarity: 'gold',
    costDm: 5_000,
    descriptionVi: 'Tăng +30% sản lượng Trạm Tổng Hợp Deuterium trên hành tinh trong 7 ngày.',
    effectShortVi: '+30% Deuterium • 7 ngày',
    boosterStat: 'deuterium',
    boosterBonus: 0.3,
    boosterDurationMs: BOOSTER_DURATION_MS,
  },
  booster_energy_30: {
    id: 'booster_energy_30',
    nameVi: 'Bộ Tăng Tốc Năng Lượng +30%',
    category: 'booster',
    rarity: 'gold',
    costDm: 4_000,
    descriptionVi: 'Tăng +30% tổng sản lượng năng lượng trên hành tinh được kích hoạt trong 7 ngày.',
    effectShortVi: '+30% Năng Lượng • 7 ngày',
    boosterStat: 'energy',
    boosterBonus: 0.3,
    boosterDurationMs: BOOSTER_DURATION_MS,
  },
  kraken_gold: {
    id: 'kraken_gold',
    nameVi: 'KRAKEN Vàng (-6 Giờ Xây Dựng)',
    category: 'speedup',
    rarity: 'gold',
    costDm: 6_000,
    descriptionVi: 'Rút ngắn ngay lập tức 6 giờ cho công trình đang xây dựng ở đầu hàng chờ trên hành tinh.',
    effectShortVi: '-6 giờ hàng chờ Xây dựng',
  },
  detroid_gold: {
    id: 'detroid_gold',
    nameVi: 'DETROID Vàng (-6 Giờ Xưởng Tàu)',
    category: 'speedup',
    rarity: 'gold',
    costDm: 6_000,
    descriptionVi: 'Rút ngắn ngay lập tức 6 giờ cho lô đóng tàu hoặc phòng thủ đang sản xuất tại Xưởng Tàu.',
    effectShortVi: '-6 giờ hàng chờ Xưởng tàu',
  },
  newtron_gold: {
    id: 'newtron_gold',
    nameVi: 'NEWTRON Vàng (-6 Giờ Nghiên Cứu)',
    category: 'speedup',
    rarity: 'gold',
    costDm: 6_000,
    descriptionVi: 'Rút ngắn ngay lập tức 6 giờ cho công nghệ đang được nghiên cứu trong Phòng Thí Nghiệm.',
    effectShortVi: '-6 giờ Nghiên cứu',
  },
  planet_fields_15: {
    id: 'planet_fields_15',
    nameVi: 'Mở Rộng Quỹ Đạo (+15 Ô Đất)',
    category: 'planet',
    rarity: 'epic',
    costDm: 12_000,
    descriptionVi: 'Tăng vĩnh viễn +15 ô đất xây dựng cho hành tinh hoặc Mặt Trăng đang chọn.',
    effectShortVi: '+15 ô đất vĩnh viễn',
  },
  moons_item: {
    id: 'moons_item',
    nameVi: 'M.O.O.N.S. (Tạo Mặt Trăng)',
    category: 'planet',
    rarity: 'epic',
    costDm: 25_000,
    descriptionVi: 'Kích hoạt chuỗi va chạm quỹ đạo để tạo ngay một Mặt Trăng có thể điều khiển quay quanh hành tinh hiện tại!',
    effectShortVi: 'Khởi tạo Mặt Trăng ngay lập tức',
  },
  // 13 Activatable Items (Expeditions, Auctions, Black Market & Quests)
  fleet_slot_plus_2: {
    id: 'fleet_slot_plus_2',
    nameVi: 'Bộ Khuếch Đại Điều Phối (+2 Ô Hạm Đội)',
    category: 'tactical',
    rarity: 'rare',
    costDm: 8_000,
    expeditionDrop: true,
    asset: './assets/item_fleet_slot_plus_2.webp',
    descriptionVi: 'Mở rộng mạng lưới chỉ huy, cộng thêm +2 ô điều khiển hạm đội bay đồng thời trong 7 ngày.',
    effectShortVi: '+2 ô hạm đội • 7 ngày',
  },
  expedition_slot_plus_1: {
    id: 'expedition_slot_plus_1',
    nameVi: 'Mô-đun Thám Hiểm (+1 Ô Thám Hiểm)',
    category: 'expedition',
    rarity: 'rare',
    costDm: 7_500,
    expeditionDrop: true,
    asset: './assets/item_expedition_slot_plus_1.webp',
    descriptionVi: 'Nâng cấp radar vùng sâu, tăng thêm +1 ô hạm đội Thám Hiểm đồng thời trong 7 ngày.',
    effectShortVi: '+1 ô thám hiểm • 7 ngày',
  },
  safe_expedition_beacon: {
    id: 'safe_expedition_beacon',
    nameVi: 'Đèn Hiệu Thám Hiểm An Toàn (×3)',
    category: 'expedition',
    rarity: 'rare',
    costDm: 6_500,
    expeditionDrop: true,
    asset: './assets/item_safe_expedition_beacon.webp',
    descriptionVi: 'Cấp +3 lượt Bảo Hiểm Thám Hiểm: 0% rủi ro hải tặc/chậm trễ và +40% cơ hội rơi vật phẩm quý!',
    effectShortVi: '+3 lượt 0% rủi ro & +40% rơi đồ',
  },
  emergency_shield_capacitor: {
    id: 'emergency_shield_capacitor',
    nameVi: 'Tụ Điện Khiên Khẩn Cấp (+40%)',
    category: 'tactical',
    rarity: 'rare',
    costDm: 7_000,
    expeditionDrop: true,
    asset: './assets/item_emergency_shield_capacitor.webp',
    descriptionVi: 'Bơm năng lượng khẩn cấp cho toàn bộ công trình phòng thủ hành tinh: +40% Giáp & Khiên trong 2 giờ!',
    effectShortVi: '+40% Giáp & Khiên thủ • 2 giờ',
  },
  hyperdrive_overcharger: {
    id: 'hyperdrive_overcharger',
    nameVi: 'Bộ Quá Tải Siêu Động Cơ (-30%)',
    category: 'tactical',
    rarity: 'epic',
    costDm: 9_000,
    expeditionDrop: true,
    asset: './assets/item_hyperdrive_overcharger.webp',
    descriptionVi: 'Ép xung động cơ siêu không gian toàn đế chế: -30% thời gian bay và -30% nhiên liệu Deuterium trong 3 giờ.',
    effectShortVi: '-30% thời gian bay & nhiên liệu • 3 giờ',
  },
  truce_jammer: {
    id: 'truce_jammer',
    nameVi: 'Máy Gây Nhiễu Đình Chiến (6 Giờ)',
    category: 'tactical',
    rarity: 'epic',
    costDm: 10_000,
    expeditionDrop: true,
    asset: './assets/item_truce_jammer.webp',
    descriptionVi: 'Phát trường nhiễu lượng tử che giấu hành tinh: toàn bộ đế chế AI bỏ qua do thám và tấn công trong 6 giờ.',
    effectShortVi: 'Chặn AI do thám & tấn công • 6 giờ',
  },
  nanite_repair_kit: {
    id: 'nanite_repair_kit',
    nameVi: 'Bộ Sửa Chữa Nanite (-50% Hàng Chờ)',
    category: 'speedup',
    rarity: 'epic',
    costDm: 11_000,
    expeditionDrop: true,
    asset: './assets/item_nanite_repair_kit.webp',
    descriptionVi: 'Giải phóng bầy robot nano cắt giảm 50% thời gian còn lại của TẤT CẢ hàng chờ Xây dựng, Xưởng tàu và Nghiên cứu!',
    effectShortVi: '-50% toàn bộ hàng chờ đang chạy',
  },
  ancient_artifact_core: {
    id: 'ancient_artifact_core',
    nameVi: 'Lõi Cổ Vật Thiên Hà',
    category: 'special',
    rarity: 'artifact',
    costDm: 18_000,
    expeditionDrop: true,
    asset: './assets/item_ancient_artifact_core.webp',
    descriptionVi: 'Cổ vật tối thượng: đặt lại ngay hồi chiêu Tuyệt Chiêu Chủng Tộc trên hành tinh hiện tại và tặng ngay +5.000 VCT!',
    effectShortVi: 'Hồi ngay Tuyệt Chiêu + 5.000 VCT',
  },
  lost_fleet_blueprint: {
    id: 'lost_fleet_blueprint',
    nameVi: 'Bản Thiết Kế Hạm Đội Thất Lạc',
    category: 'special',
    rarity: 'epic',
    costDm: 14_000,
    expeditionDrop: true,
    asset: './assets/item_lost_fleet_blueprint.webp',
    descriptionVi: 'Khôi phục tức thì một phi đội tàu chiến ngẫu nhiên (Tuần Dương Hạm, Chiến Cơ Hạng Nặng, Pathfinder hoặc Tàu Vận Tải) về cảng!',
    effectShortVi: 'Nhận ngay 1 phi đội tàu chiến',
  },
  lifeform_growth_serum: {
    id: 'lifeform_growth_serum',
    nameVi: 'Huyết Thanh Tăng Trưởng Chủng Tộc',
    category: 'planet',
    rarity: 'common',
    costDm: 5_500,
    expeditionDrop: true,
    asset: './assets/item_lifeform_growth_serum.webp',
    descriptionVi: 'Tăng +50% tốc độ tăng trưởng dân số và sản lượng lương thực Chủng tộc trên toàn đế chế trong 24 giờ.',
    effectShortVi: '+50% dân số & lương thực • 24 giờ',
  },
  debris_magnet: {
    id: 'debris_magnet',
    nameVi: 'Nam Châm Thu Gom Mảnh Vỡ',
    category: 'planet',
    rarity: 'common',
    costDm: 4_500,
    expeditionDrop: true,
    asset: './assets/item_debris_magnet.webp',
    descriptionVi: 'Kích hoạt trường hút từ tính quỹ đạo, thu hồi ngay lập tức 100% Kim Loại & Pha Lê trong bãi mảnh vỡ về kho!',
    effectShortVi: 'Thu ngay 100% mảnh vỡ quỹ đạo',
  },
  supply_crate: {
    id: 'supply_crate',
    nameVi: 'Hòm Tiếp Tế Liên Thiên Hà',
    category: 'special',
    rarity: 'rare',
    costDm: 8_500,
    expeditionDrop: true,
    asset: './assets/item_supply_crate.webp',
    descriptionVi: 'Mở hòm tiếp tế đặc biệt nhận ngay 1–2 vật phẩm kích hoạt ngẫu nhiên, tài nguyên dồi dào và Vật Chất Tối!',
    effectShortVi: '1–2 vật phẩm + Tài nguyên + VCT',
  },
  galactic_festival_pass: {
    id: 'galactic_festival_pass',
    nameVi: 'Thẻ Đại Lễ Hội Thiên Hà',
    category: 'special',
    rarity: 'common',
    costDm: 6_000,
    expeditionDrop: true,
    asset: './assets/item_galactic_festival_pass.webp',
    descriptionVi: 'Tổ chức lễ hội hòa bình toàn đế chế: tăng ngay +25 Lòng Dân (tối đa 100) và giảm -20 Chỉ số Hiếu Chiến (tối thiểu 0)!',
    effectShortVi: '+25 Lòng Dân • -20 Hiếu Chiến',
  },
};

export const SHOP_ITEMS_CATALOG = SHOP_ITEMS;

export const EXPEDITION_DROP_ITEM_IDS: readonly ShopItemId[] = [
  'fleet_slot_plus_2',
  'expedition_slot_plus_1',
  'safe_expedition_beacon',
  'emergency_shield_capacitor',
  'hyperdrive_overcharger',
  'truce_jammer',
  'nanite_repair_kit',
  'ancient_artifact_core',
  'lost_fleet_blueprint',
  'lifeform_growth_serum',
  'debris_magnet',
  'supply_crate',
  'galactic_festival_pass',
] as const;
