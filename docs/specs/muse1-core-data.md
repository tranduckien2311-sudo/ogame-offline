---
request_id: req-muse1-ogame-core-data-20261209
status: done
---

# OGame Core Balance Data & Formulas — Tài liệu tham chiếu cho Game Engine

> Baseline: OGame chính thức v7+ (class system) / v13.x. Số liệu đã đối chiếu với OGame Wiki
> (ogame.fandom.com) và Formula Thread v3 ngày 2026-12-09. Các hệ số vũ trụ (economy speed,
> fleet speed, debris factor...) được tách thành tham số cấu hình ở §0 để game offline có thể
> chỉnh mà không sửa bảng dữ liệu. Mọi chi phí làm tròn xuống (floor). `L` = cấp độ.

## §0. Quy ước chung & tham số vũ trụ

```json
{
  "conventions": {
    "cost_formula": "cost(level) = base_cost * cost_factor ^ (level - 1), floored to integer",
    "tech_bonus_per_level": 0.10,
    "combat_hull": "hull_points = structural_integrity / 10",
    "ids": "snake_case, stable across all tables (buildings, research, ships, defenses)"
  },
  "universe_parameters": {
    "economy_speed": 1,
    "fleet_speed": 1,
    "research_speed": 1,
    "debris_factor_ships": 0.30,
    "debris_factor_defenses": 0.0,
    "moon_chance_cap": 0.20,
    "loot_factor_active_target": 0.50,
    "loot_factor_inactive_target": 0.50,
    "loot_factor_inactive_target_discoverer": 0.75,
    "defense_repair_chance": 0.70,
    "base_production_metal_per_hour": 30,
    "base_production_crystal_per_hour": 15,
    "base_storage_capacity": 10000,
    "max_planet_fields_bonus_terraformer_per_level": 5
  }
}
```

Ghi chú: `economy_speed` nhân vào sản lượng mỏ, mức tiêu thụ deuterium của Lò Nhiệt Hạch,
dung lượng kho và chia thời gian xây/nghiên cứu/đóng tàu. `fleet_speed` chia thời gian bay.
`research_speed` chia thời gian nghiên cứu.

## §1. Buildings — 16 công trình

### 1.1 Resource buildings (8)

```json
[
  {
    "id": "metal_mine", "name_vi": "Mỏ Kim Loại", "name_en": "Metal Mine",
    "category": "resource",
    "base_cost": {"metal": 60, "crystal": 15, "deuterium": 0},
    "cost_factor": 1.5,
    "prerequisites": [],
    "production_per_hour": "30 * L * 1.1^L * economy_speed * (1 + 0.01 * plasma_tech) * (1 + position_bonus_metal)",
    "energy_consumption": "floor(10 * L * 1.1^L)",
    "effect": "Sản xuất Metal. Plasma Technology +1% sản lượng mỗi cấp."
  },
  {
    "id": "crystal_mine", "name_vi": "Mỏ Pha Lê", "name_en": "Crystal Mine",
    "category": "resource",
    "base_cost": {"metal": 48, "crystal": 24, "deuterium": 0},
    "cost_factor": 1.6,
    "prerequisites": [],
    "production_per_hour": "20 * L * 1.1^L * economy_speed * (1 + 0.0066 * plasma_tech) * (1 + position_bonus_crystal)",
    "energy_consumption": "floor(10 * L * 1.1^L)",
    "effect": "Sản xuất Crystal: 20 * L * 1.1^L mỗi giờ. Plasma Technology +0.66% sản lượng mỗi cấp. Bonus vị trí: slot 1 +30%, slot 2 +22.5%, slot 3 +15%."
  },
  {
    "id": "deuterium_synthesizer", "name_vi": "Nhà Máy Deuterium", "name_en": "Deuterium Synthesizer",
    "category": "resource",
    "base_cost": {"metal": 225, "crystal": 75, "deuterium": 0},
    "cost_factor": 1.5,
    "prerequisites": [],
    "production_per_hour": "10 * L * 1.1^L * (1.44 - 0.004 * T_max) * economy_speed * (1 + 0.0033 * plasma_tech)",
    "energy_consumption": "floor(20 * L * 1.1^L)",
    "effect": "Sản xuất Deuterium. T_max = nhiệt độ tối đa của hành tinh. Plasma Technology +0.33% sản lượng mỗi cấp."
  },
  {
    "id": "solar_plant", "name_vi": "Nhà Máy Điện Mặt Trời", "name_en": "Solar Plant",
    "category": "resource",
    "base_cost": {"metal": 75, "crystal": 30, "deuterium": 0},
    "cost_factor": 1.5,
    "prerequisites": [],
    "energy_production": "20 * L * 1.1^L",
    "energy_consumption": 0,
    "effect": "Sản xuất năng lượng cho hành tinh."
  },
  {
    "id": "fusion_reactor", "name_vi": "Lò Phản Ứng Nhiệt Hạch", "name_en": "Fusion Reactor",
    "category": "resource",
    "base_cost": {"metal": 900, "crystal": 360, "deuterium": 180},
    "cost_factor": 1.8,
    "prerequisites": [{"type": "research", "id": "energy_tech", "level": 3}, {"type": "building", "id": "deuterium_synthesizer", "level": 5}],
    "energy_production": "30 * L * (1.05 + 0.01 * energy_tech)^L",
    "deuterium_consumption_per_hour": "10 * L * 1.1^L * economy_speed",
    "effect": "Sản xuất năng lượng, đốt Deuterium. Energy Technology tăng hệ số (1.05 + 1%/cấp) mỗi cấp lò."
  },
  {
    "id": "metal_storage", "name_vi": "Kho Kim Loại", "name_en": "Metal Storage",
    "category": "storage",
    "base_cost": {"metal": 1000, "crystal": 0, "deuterium": 0},
    "cost_factor": 2.0,
    "prerequisites": [],
    "capacity": "5000 * floor(2.5 * e^(20 * L / 33)) * economy_speed  (L = 0 -> 10000 * economy_speed)",
    "effect": "Tăng sức chứa Metal. Sản xuất dừng khi đầy kho (giao hàng từ fleet vẫn vượt kho được)."
  },
  {
    "id": "crystal_storage", "name_vi": "Kho Pha Lê", "name_en": "Crystal Storage",
    "category": "storage",
    "base_cost": {"metal": 1000, "crystal": 500, "deuterium": 0},
    "cost_factor": 2.0,
    "prerequisites": [],
    "capacity": "5000 * floor(2.5 * e^(20 * L / 33)) * economy_speed  (L = 0 -> 10000 * economy_speed)",
    "effect": "Tăng sức chứa Crystal."
  },
  {
    "id": "deuterium_tank", "name_vi": "Bồn Chứa Deuterium", "name_en": "Deuterium Tank",
    "category": "storage",
    "base_cost": {"metal": 1000, "crystal": 1000, "deuterium": 0},
    "cost_factor": 2.0,
    "prerequisites": [],
    "capacity": "5000 * floor(2.5 * e^(20 * L / 33)) * economy_speed  (L = 0 -> 10000 * economy_speed)",
    "effect": "Tăng sức chứa Deuterium."
  }
]
```

Lưu ý §1.1:

- `position_bonus_crystal`: slot 1 = 0.30, slot 2 = 0.225, slot 3 = 0.15, slot khác = 0.
  Không có bonus vị trí cho Metal/Deuterium trong bản classic.
- Năng lượng: `production_factor = min(1, energy_produced / energy_consumed)`; nếu thiếu điện,
  sản lượng cả 3 mỏ nhân với hệ số này. Lò Nhiệt Hạch vẫn đốt Deuterium theo công thức trên.
- Vệ Tinh Mặt Trời (ship) sản xuất năng lượng: `floor(T_max / 4) + 20` mỗi vệ tinh.

### 1.2 Facilities (8)

```json
[
  {
    "id": "robotics_factory", "name_vi": "Nhà Máy Robot", "name_en": "Robotics Factory",
    "category": "facility",
    "base_cost": {"metal": 400, "crystal": 120, "deuterium": 200},
    "cost_factor": 2.0,
    "prerequisites": [],
    "effect": "Giảm thời gian xây công trình: mẫu số có (1 + robotics_level). Mở khóa Shipyard."
  },
  {
    "id": "shipyard", "name_vi": "Xưởng Đóng Tàu", "name_en": "Shipyard",
    "category": "facility",
    "base_cost": {"metal": 400, "crystal": 200, "deuterium": 100},
    "cost_factor": 2.0,
    "prerequisites": [{"type": "building", "id": "robotics_factory", "level": 2}],
    "effect": "Cho phép đóng tàu/phòng thủ. Giảm thời gian đóng: mẫu số có (1 + shipyard_level)."
  },
  {
    "id": "research_lab", "name_vi": "Phòng Nghiên Cứu", "name_en": "Research Lab",
    "category": "facility",
    "base_cost": {"metal": 200, "crystal": 400, "deuterium": 200},
    "cost_factor": 2.0,
    "prerequisites": [],
    "effect": "Cho phép nghiên cứu. Giảm thời gian nghiên cứu: mẫu số có (1 + lab_level_hiệu_dụng). Với Intergalactic Research Network, lab hiệu dụng = tổng cấp của (IRN_level + 1) lab cao nhất toàn đế chế."
  },
  {
    "id": "alliance_depot", "name_vi": "Trạm Đồng Minh", "name_en": "Alliance Depot",
    "category": "facility",
    "base_cost": {"metal": 20000, "crystal": 40000, "deuterium": 0},
    "cost_factor": 2.0,
    "prerequisites": [],
    "effect": "Cho phép fleet đồng minh đồn trú. Cung cấp 10000 Deuterium/giờ cho mỗi cấp depot cho fleet đồn trú."
  },
  {
    "id": "missile_silo", "name_vi": "Hầm Tên Lửa", "name_en": "Missile Silo",
    "category": "facility",
    "base_cost": {"metal": 20000, "crystal": 20000, "deuterium": 1000},
    "cost_factor": 2.0,
    "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}],
    "effect": "Chứa 10 tên lửa mỗi cấp. Tên Lửa Đánh Chặn chiếm 1 slot, Tên Lửa Liên Hành Tinh chiếm 2 slot. Tầm bắn IPM = 5 hệ sao mỗi cấp silo."
  },
  {
    "id": "nanite_factory", "name_vi": "Nhà Máy Nanite", "name_en": "Nanite Factory",
    "category": "facility",
    "base_cost": {"metal": 1000000, "crystal": 500000, "deuterium": 100000},
    "cost_factor": 2.0,
    "prerequisites": [{"type": "building", "id": "robotics_factory", "level": 10}, {"type": "research", "id": "computer_tech", "level": 10}],
    "effect": "Giảm một nửa thời gian xây/đóng mỗi cấp: mẫu số có 2^nanite_level."
  },
  {
    "id": "terraformer", "name_vi": "Máy Cải Tạo Hành Tinh", "name_en": "Terraformer",
    "category": "facility",
    "base_cost": {"metal": 0, "crystal": 50000, "deuterium": 100000},
    "cost_factor": 2.0,
    "prerequisites": [{"type": "building", "id": "nanite_factory", "level": 1}, {"type": "research", "id": "energy_tech", "level": 12}],
    "effect": "+5 ô xây dựng (fields) cho hành tinh mỗi cấp."
  },
  {
    "id": "space_dock", "name_vi": "Ụ Sửa Chữa", "name_en": "Space Dock",
    "category": "facility",
    "base_cost": {"metal": 200, "crystal": 0, "deuterium": 50},
    "cost_factor": 5.0,
    "energy_cost_base": 50,
    "energy_cost_factor": 2.5,
    "prerequisites": [{"type": "building", "id": "shipyard", "level": 2}],
    "effect": "Không tốn ô đất. Sau trận có trên 150000 đơn vị bị phá hủy, thu hồi một phần fleet thành wreck field: tỉ lệ thu hồi tăng theo cấp (vd cấp 1 thu ~31.5% ở DF 30%, cấp 4 thu ~35%). Wreck cháy sau 3 ngày nếu không thu. Class General: wreck từ fleet tấn công chỉ thu được khi fleet đã bay về."
  }
]
```

## §2. Research Technologies — 16 công nghệ

Tất cả: `cost(level) = base_cost * 2^(level - 1)`, làm tròn xuống. Thời gian nghiên cứu xem §6.3.

```json
[
  {"id": "energy_tech", "name_vi": "Công Nghệ Năng Lượng", "name_en": "Energy Technology",
   "base_cost": {"metal": 0, "crystal": 800, "deuterium": 400},
   "prerequisites": [{"type": "building", "id": "research_lab", "level": 1}],
   "effect": "Mở khóa Laser/Shielding/Plasma...; tăng năng lượng Lò Nhiệt Hạch theo (1.05 + 0.01 * level)^L; yêu cầu cho Graviton (cấp 12)."},
  {"id": "laser_tech", "name_vi": "Công Nghệ Laser", "name_en": "Laser Technology",
   "base_cost": {"metal": 200, "crystal": 100, "deuterium": 0},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 2}, {"type": "building", "id": "research_lab", "level": 1}],
   "effect": "Mở khóa Pháo Laser, Battlecruiser (cấp 12), Crawler (cấp 4)."},
  {"id": "ion_tech", "name_vi": "Công Nghệ Ion", "name_en": "Ion Technology",
   "base_cost": {"metal": 1000, "crystal": 300, "deuterium": 100},
   "prerequisites": [{"type": "research", "id": "laser_tech", "level": 5}, {"type": "research", "id": "energy_tech", "level": 4}, {"type": "building", "id": "research_lab", "level": 4}],
   "effect": "Mở khóa Cruiser (cấp 2), Pháo Ion (cấp 4)."},
  {"id": "hyperspace_tech", "name_vi": "Công Nghệ Siêu Không Gian", "name_en": "Hyperspace Technology",
   "base_cost": {"metal": 0, "crystal": 4000, "deuterium": 2000},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 5}, {"type": "research", "id": "shielding_tech", "level": 5}, {"type": "building", "id": "research_lab", "level": 7}],
   "effect": "Mở khóa Động Cơ Siêu Không Gian, Battlecruiser/Destroyer/Deathstar/Reaper."},
  {"id": "plasma_tech", "name_vi": "Công Nghệ Plasma", "name_en": "Plasma Technology",
   "base_cost": {"metal": 2000, "crystal": 4000, "deuterium": 1000},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 8}, {"type": "research", "id": "laser_tech", "level": 10}, {"type": "research", "id": "ion_tech", "level": 5}],
   "effect": "Sản lượng mỏ: Metal +1%/cấp, Crystal +0.66%/cấp, Deuterium +0.33%/cấp. Mở khóa Bomber (cấp 5), Tháp Plasma (cấp 7)."},
  {"id": "combustion_drive", "name_vi": "Động Cơ Đốt Trong", "name_en": "Combustion Drive",
   "base_cost": {"metal": 400, "crystal": 0, "deuterium": 600},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 1}, {"type": "building", "id": "research_lab", "level": 1}],
   "effect": "Tàu dùng động cơ đốt trong +10% tốc độ mỗi cấp."},
  {"id": "impulse_drive", "name_vi": "Động Cơ Xung Lực", "name_en": "Impulse Drive",
   "base_cost": {"metal": 2000, "crystal": 4000, "deuterium": 600},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 1}, {"type": "building", "id": "research_lab", "level": 2}],
   "effect": "Tàu dùng động cơ xung lực +20% tốc độ mỗi cấp. Tàu Chở Nhỏ chuyển sang Impulse ở cấp 5 (tốc độ x2)."},
  {"id": "hyperspace_drive", "name_vi": "Động Cơ Siêu Không Gian", "name_en": "Hyperspace Drive",
   "base_cost": {"metal": 10000, "crystal": 20000, "deuterium": 6000},
   "prerequisites": [{"type": "research", "id": "hyperspace_tech", "level": 3}, {"type": "building", "id": "research_lab", "level": 7}],
   "effect": "Tàu dùng động cơ siêu không gian +30% tốc độ mỗi cấp. Tàu Ném Bom chuyển sang Hyperspace ở cấp 8 (tốc độ 4000 -> 5000)."},
  {"id": "espionage_tech", "name_vi": "Công Nghệ Gián Điệp", "name_en": "Espionage Technology",
   "base_cost": {"metal": 200, "crystal": 1000, "deuterium": 200},
   "prerequisites": [{"type": "building", "id": "research_lab", "level": 3}],
   "effect": "Mỗi cấp mở thêm một tầng thông tin khi do thám (tài nguyên -> fleet -> phòng thủ -> công trình -> nghiên cứu). Mở khóa Tàu Do Thám (cấp 2), yêu cầu cho Astrophysics (cấp 4)."},
  {"id": "computer_tech", "name_vi": "Công Nghệ Máy Tính", "name_en": "Computer Technology",
   "base_cost": {"metal": 0, "crystal": 400, "deuterium": 600},
   "prerequisites": [{"type": "building", "id": "research_lab", "level": 1}],
   "effect": "Số fleet slot = computer_level + 1 (+2 nữa nếu class General). Yêu cầu cho Nanite (cấp 10) và IRN (cấp 8)."},
  {"id": "astrophysics", "name_vi": "Vật Lý Thiên Văn", "name_en": "Astrophysics",
   "base_cost": {"metal": 4000, "crystal": 8000, "deuterium": 4000},
   "prerequisites": [{"type": "research", "id": "espionage_tech", "level": 4}, {"type": "research", "id": "impulse_drive", "level": 3}, {"type": "building", "id": "research_lab", "level": 3}],
   "effect": "Số hành tinh tối đa = 1 + ceil(level / 2) (mỗi cấp lẻ +1 thuộc địa). Số expedition đồng thời = floor(sqrt(level)) (+2 nếu class Discoverer). Mở khóa Expedition từ cấp 1."},
  {"id": "irn", "name_vi": "Mạng Nghiên Cứu Liên Thiên Hà", "name_en": "Intergalactic Research Network",
   "base_cost": {"metal": 240000, "crystal": 400000, "deuterium": 160000},
   "prerequisites": [{"type": "research", "id": "computer_tech", "level": 8}, {"type": "research", "id": "hyperspace_tech", "level": 8}, {"type": "building", "id": "research_lab", "level": 10}],
   "effect": "Nối mạng các Phòng Nghiên Cứu: cấp lab hiệu dụng khi nghiên cứu = tổng cấp của (irn_level + 1) lab cao nhất."},
  {"id": "graviton_tech", "name_vi": "Công Nghệ Graviton", "name_en": "Graviton Technology",
   "base_cost": {"metal": 0, "crystal": 0, "deuterium": 0},
   "energy_required": 300000,
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 12}, {"type": "building", "id": "research_lab", "level": 12}],
   "effect": "Không tốn tài nguyên, yêu cầu 300000 năng lượng khả dụng trên hành tinh nghiên cứu. Mở khóa Sao Chết (cấp 1)."},
  {"id": "weapons_tech", "name_vi": "Công Nghệ Vũ Khí", "name_en": "Weapons Technology",
   "base_cost": {"metal": 800, "crystal": 200, "deuterium": 0},
   "prerequisites": [{"type": "building", "id": "research_lab", "level": 4}],
   "effect": "Sát thương mọi đơn vị chiến đấu +10% mỗi cấp."},
  {"id": "shielding_tech", "name_vi": "Công Nghệ Khiên", "name_en": "Shielding Technology",
   "base_cost": {"metal": 200, "crystal": 600, "deuterium": 0},
   "prerequisites": [{"type": "research", "id": "energy_tech", "level": 3}, {"type": "building", "id": "research_lab", "level": 6}],
   "effect": "Khiên mọi đơn vị chiến đấu +10% mỗi cấp."},
  {"id": "armour_tech", "name_vi": "Công Nghệ Giáp", "name_en": "Armour Technology",
   "base_cost": {"metal": 1000, "crystal": 0, "deuterium": 0},
   "prerequisites": [{"type": "building", "id": "research_lab", "level": 2}],
   "effect": "Độ bền vỏ (structural integrity) mọi đơn vị chiến đấu +10% mỗi cấp."}
]
```

## §3. Ships — 17 tàu

`drive`: combustion | impulse | hyperspace | none. `speed` = tốc độ gốc (chưa tính bonus động cơ).
Tốc độ thực = `base_speed * (1 + 0.10 * combustion)` / `(1 + 0.20 * impulse)` / `(1 + 0.30 * hyperspace)`
theo loại động cơ của tàu. `consumption` = deuterium tiêu thụ cơ bản mỗi tàu (xem công thức nhiên liệu §6.4).

```json
[
  {"id": "small_cargo", "name_vi": "Tàu Chở Nhỏ", "name_en": "Small Cargo",
   "cost": {"metal": 2000, "crystal": 2000, "deuterium": 0},
   "structural_integrity": 4000, "shield": 10, "attack": 5, "cargo": 5000,
   "base_speed": 5000, "fuel_consumption": 10, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 2}, {"type": "research", "id": "combustion_drive", "level": 2}],
   "notes": "Impulse Drive 5: chuyển sang động cơ xung lực, tốc độ 5000 -> 10000, tiêu thụ 10 -> 20."},
  {"id": "large_cargo", "name_vi": "Tàu Chở Lớn", "name_en": "Large Cargo",
   "cost": {"metal": 6000, "crystal": 6000, "deuterium": 0},
   "structural_integrity": 12000, "shield": 25, "attack": 5, "cargo": 25000,
   "base_speed": 7500, "fuel_consumption": 50, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 4}, {"type": "research", "id": "combustion_drive", "level": 6}],
   "notes": ""},
  {"id": "light_fighter", "name_vi": "Tiêm Kích Nhẹ", "name_en": "Light Fighter",
   "cost": {"metal": 3000, "crystal": 1000, "deuterium": 0},
   "structural_integrity": 4000, "shield": 10, "attack": 50, "cargo": 50,
   "base_speed": 12500, "fuel_consumption": 20, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}, {"type": "research", "id": "combustion_drive", "level": 1}],
   "notes": ""},
  {"id": "heavy_fighter", "name_vi": "Tiêm Kích Nặng", "name_en": "Heavy Fighter",
   "cost": {"metal": 6000, "crystal": 4000, "deuterium": 0},
   "structural_integrity": 10000, "shield": 25, "attack": 150, "cargo": 100,
   "base_speed": 10000, "fuel_consumption": 75, "drive": "impulse",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 3}, {"type": "research", "id": "impulse_drive", "level": 2}, {"type": "research", "id": "armour_tech", "level": 2}],
   "notes": ""},
  {"id": "cruiser", "name_vi": "Tuần Dương Hạm", "name_en": "Cruiser",
   "cost": {"metal": 20000, "crystal": 7000, "deuterium": 2000},
   "structural_integrity": 27000, "shield": 50, "attack": 400, "cargo": 800,
   "base_speed": 15000, "fuel_consumption": 300, "drive": "impulse",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 5}, {"type": "research", "id": "impulse_drive", "level": 4}, {"type": "research", "id": "ion_tech", "level": 2}],
   "notes": "Rapid Fire 6 vs Tiêm Kích Nhẹ, 10 vs Bệ Phóng Tên Lửa."},
  {"id": "battleship", "name_vi": "Thiết Giáp Hạm", "name_en": "Battleship",
   "cost": {"metal": 45000, "crystal": 15000, "deuterium": 0},
   "structural_integrity": 60000, "shield": 200, "attack": 1000, "cargo": 1500,
   "base_speed": 10000, "fuel_consumption": 500, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 7}, {"type": "research", "id": "hyperspace_drive", "level": 4}],
   "notes": ""},
  {"id": "colony_ship", "name_vi": "Tàu Thuộc Địa", "name_en": "Colony Ship",
   "cost": {"metal": 10000, "crystal": 20000, "deuterium": 10000},
   "structural_integrity": 30000, "shield": 100, "attack": 50, "cargo": 7500,
   "base_speed": 2500, "fuel_consumption": 1000, "drive": "impulse",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 4}, {"type": "research", "id": "impulse_drive", "level": 3}],
   "notes": "Bị phá hủy khi thuộc địa hóa thành công."},
  {"id": "recycler", "name_vi": "Tàu Tái Chế", "name_en": "Recycler",
   "cost": {"metal": 10000, "crystal": 6000, "deuterium": 2000},
   "structural_integrity": 16000, "shield": 10, "attack": 1, "cargo": 20000,
   "base_speed": 2000, "fuel_consumption": 300, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 4}, {"type": "research", "id": "combustion_drive", "level": 6}, {"type": "research", "id": "shielding_tech", "level": 2}],
   "notes": "Thu hoạch debris field. Class General +100% tốc độ; General/Discoverer có bonus cargo (xem §5)."},
  {"id": "espionage_probe", "name_vi": "Tàu Do Thám", "name_en": "Espionage Probe",
   "cost": {"metal": 0, "crystal": 1000, "deuterium": 0},
   "structural_integrity": 1000, "shield": 0.01, "attack": 0.01, "cargo": 5,
   "base_speed": 100000000, "fuel_consumption": 1, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 3}, {"type": "research", "id": "combustion_drive", "level": 3}, {"type": "research", "id": "espionage_tech", "level": 2}],
   "notes": "Tốc độ thực tế bị giới hạn bởi thời gian bay tối thiểu của công thức (§6.4)."},
  {"id": "bomber", "name_vi": "Tàu Ném Bom", "name_en": "Bomber",
   "cost": {"metal": 50000, "crystal": 25000, "deuterium": 15000},
   "structural_integrity": 75000, "shield": 500, "attack": 1000, "cargo": 500,
   "base_speed": 4000, "fuel_consumption": 700, "drive": "impulse",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 8}, {"type": "research", "id": "impulse_drive", "level": 6}, {"type": "research", "id": "plasma_tech", "level": 5}],
   "notes": "Hyperspace Drive 8: chuyển sang động cơ siêu không gian, tốc độ 4000 -> 5000. Chuyên phá phòng thủ: RF 20/20/10/10/5/5 vs RL/LL/HL/Ion/Gauss/Plasma."},
  {"id": "solar_satellite", "name_vi": "Vệ Tinh Mặt Trời", "name_en": "Solar Satellite",
   "cost": {"metal": 0, "crystal": 2000, "deuterium": 500},
   "structural_integrity": 2000, "shield": 1, "attack": 1, "cargo": 0,
   "base_speed": 0, "fuel_consumption": 0, "drive": "none",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}],
   "notes": "Không bay được. Sản xuất năng lượng: floor(T_max / 4) + 20 mỗi vệ tinh."},
  {"id": "destroyer", "name_vi": "Khu Trục Hạm", "name_en": "Destroyer",
   "cost": {"metal": 60000, "crystal": 50000, "deuterium": 15000},
   "structural_integrity": 110000, "shield": 500, "attack": 2000, "cargo": 2000,
   "base_speed": 5000, "fuel_consumption": 1000, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 9}, {"type": "research", "id": "hyperspace_drive", "level": 6}, {"type": "research", "id": "hyperspace_tech", "level": 5}],
   "notes": "RF 2 vs Battlecruiser, RF 10 vs Pháo Laser Nhẹ."},
  {"id": "deathstar", "name_vi": "Sao Chết", "name_en": "Deathstar",
   "cost": {"metal": 5000000, "crystal": 4000000, "deuterium": 1000000},
   "structural_integrity": 9000000, "shield": 50000, "attack": 200000, "cargo": 1000000,
   "base_speed": 100, "fuel_consumption": 1, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 12}, {"type": "research", "id": "hyperspace_drive", "level": 7}, {"type": "research", "id": "hyperspace_tech", "level": 6}, {"type": "research", "id": "graviton_tech", "level": 1}],
   "notes": "Không nhận bonus tốc độ class General. Có thể phá mặt trăng (nhiệm vụ Destroy); bản thân có tỉ lệ nổ theo đường kính mặt trăng. RF rất cao, xem §4."},
  {"id": "battlecruiser", "name_vi": "Tuần Dương Chiến Hạm", "name_en": "Battlecruiser",
   "cost": {"metal": 30000, "crystal": 40000, "deuterium": 15000},
   "structural_integrity": 70000, "shield": 400, "attack": 700, "cargo": 750,
   "base_speed": 10000, "fuel_consumption": 250, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 8}, {"type": "research", "id": "hyperspace_drive", "level": 5}, {"type": "research", "id": "hyperspace_tech", "level": 5}, {"type": "research", "id": "laser_tech", "level": 12}],
   "notes": "RF 3 vs Tàu Chở Nhỏ/Lớn, 4 vs Tiêm Kích Nặng/Tuần Dương Hạm, 7 vs Thiết Giáp Hạm."},
  {"id": "reaper", "name_vi": "Tàu Gặt Hái", "name_en": "Reaper",
   "cost": {"metal": 85000, "crystal": 55000, "deuterium": 20000},
   "structural_integrity": 140000, "shield": 700, "attack": 2800, "cargo": 7000,
   "base_speed": 7000, "fuel_consumption": 900, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 10}, {"type": "research", "id": "hyperspace_drive", "level": 7}, {"type": "research", "id": "hyperspace_tech", "level": 6}, {"type": "research", "id": "shielding_tech", "level": 6}],
   "class_locked": "general",
   "notes": "Chỉ class General đóng được. Tự thu hoạch debris ngay sau trận. RF 7 vs Thiết Giáp Hạm, 4 vs Tàu Ném Bom, 3 vs Khu Trục Hạm."},
  {"id": "pathfinder", "name_vi": "Tàu Tiên Phong", "name_en": "Pathfinder",
   "cost": {"metal": 8000, "crystal": 15000, "deuterium": 8000},
   "structural_integrity": 23000, "shield": 100, "attack": 200, "cargo": 12000,
   "base_speed": 10000, "fuel_consumption": 300, "drive": "hyperspace",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 5}, {"type": "research", "id": "hyperspace_drive", "level": 2}],
   "class_locked": "discoverer",
   "notes": "Chỉ class Discoverer đóng được. Khai thác debris trong expedition; có thể tìm thêm tàu/tài nguyên."},
  {"id": "crawler", "name_vi": "Tàu Khai Thác", "name_en": "Crawler",
   "cost": {"metal": 2000, "crystal": 2000, "deuterium": 1000},
   "structural_integrity": 4000, "shield": 1, "attack": 1, "cargo": 0,
   "base_speed": 0, "fuel_consumption": 0, "drive": "combustion",
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 5}, {"type": "research", "id": "combustion_drive", "level": 4}, {"type": "research", "id": "armour_tech", "level": 4}, {"type": "research", "id": "laser_tech", "level": 4}],
   "class_locked": "collector",
   "notes": "Chỉ class Collector đóng được (đã đóng rồi vẫn chạy nếu đổi class). Không bay được, tiêu thụ 50 năng lượng mỗi chiếc đang hoạt động. Mỗi crawler đang hoạt động +0.02% sản lượng mỗi loại tài nguyên; số crawler hoạt động tối đa = (metal_mine + crystal_mine + deuterium_synthesizer) * 8; Collector được x1.5 giới hạn và +50% hiệu quả, có thể ép xung 150% với gấp đôi năng lượng."}
]
```

## §3b. Defenses — 10 phòng thủ

Thời gian xây = công thức shipyard (§6.3) theo tổng Metal + Crystal. Phòng thủ bị phá có 70% được
sửa miễn phí sau trận. Hull chiến đấu = structural_integrity / 10.

```json
[
  {"id": "rocket_launcher", "name_vi": "Bệ Phóng Tên Lửa", "name_en": "Rocket Launcher",
   "cost": {"metal": 2000, "crystal": 0, "deuterium": 0},
   "structural_integrity": 2000, "shield": 20, "attack": 80,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}],
   "notes": "Pháo rẻ làm bia đỡ đạn. Dễ bị Rapid Fire: Cruiser 10, Bomber 20, Deathstar 200."},
  {"id": "light_laser", "name_vi": "Pháo Laser Nhẹ", "name_en": "Light Laser",
   "cost": {"metal": 1500, "crystal": 500, "deuterium": 0},
   "structural_integrity": 2000, "shield": 25, "attack": 100,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}, {"type": "research", "id": "energy_tech", "level": 1}, {"type": "research", "id": "laser_tech", "level": 3}],
   "notes": "Bia đỡ đạn chính, Cruiser không có RF vs loại này (Destroyer có RF 10)."},
  {"id": "heavy_laser", "name_vi": "Pháo Laser Nặng", "name_en": "Heavy Laser",
   "cost": {"metal": 6000, "crystal": 2000, "deuterium": 0},
   "structural_integrity": 8000, "shield": 100, "attack": 250,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 3}, {"type": "research", "id": "energy_tech", "level": 3}, {"type": "research", "id": "laser_tech", "level": 6}],
   "notes": "Một phát diệt 1 Tiêm Kích Nhẹ (khi tech ngang nhau)."},
  {"id": "gauss_cannon", "name_vi": "Pháo Gauss", "name_en": "Gauss Cannon",
   "cost": {"metal": 20000, "crystal": 15000, "deuterium": 2000},
   "structural_integrity": 35000, "shield": 200, "attack": 1100,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 6}, {"type": "research", "id": "energy_tech", "level": 6}, {"type": "research", "id": "weapons_tech", "level": 3}, {"type": "research", "id": "shielding_tech", "level": 1}],
   "notes": "Pháo lớn thứ hai, hiệu quả vs Cruiser/Battleship."},
  {"id": "ion_cannon", "name_vi": "Pháo Ion", "name_en": "Ion Cannon",
   "cost": {"metal": 5000, "crystal": 3000, "deuterium": 0},
   "structural_integrity": 8000, "shield": 500, "attack": 150,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 4}, {"type": "research", "id": "ion_tech", "level": 4}],
   "notes": "Khiên 500 — cao nhất trong các pháo thường. Giá 5000/3000 áp dụng từ v7 (trước đó 2000/6000). Có Rapid Fire 2 vs Reaper. Chỉ Bomber và Deathstar có RF vs loại này."},
  {"id": "plasma_turret", "name_vi": "Tháp Plasma", "name_en": "Plasma Turret",
   "cost": {"metal": 50000, "crystal": 50000, "deuterium": 30000},
   "structural_integrity": 100000, "shield": 300, "attack": 3000,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 8}, {"type": "research", "id": "plasma_tech", "level": 7}],
   "notes": "Pháo mạnh nhất. Deathstar KHÔNG có Rapid Fire vs Tháp Plasma."},
  {"id": "small_shield_dome", "name_vi": "Vòm Khiên Nhỏ", "name_en": "Small Shield Dome",
   "cost": {"metal": 10000, "crystal": 10000, "deuterium": 0},
   "structural_integrity": 20000, "shield": 2000, "attack": 1,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}, {"type": "research", "id": "shielding_tech", "level": 2}],
   "notes": "Tối đa 1 cái mỗi hành tinh. Không gây sát thương đáng kể."},
  {"id": "large_shield_dome", "name_vi": "Vòm Khiên Lớn", "name_en": "Large Shield Dome",
   "cost": {"metal": 50000, "crystal": 50000, "deuterium": 0},
   "structural_integrity": 100000, "shield": 10000, "attack": 1,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 6}, {"type": "research", "id": "shielding_tech", "level": 6}],
   "notes": "Tối đa 1 cái mỗi hành tinh. Cần có Vòm Khiên Nhỏ trước (theo cây yêu cầu)."},
  {"id": "anti_ballistic_missile", "name_vi": "Tên Lửa Đánh Chặn", "name_en": "Anti-Ballistic Missile",
   "cost": {"metal": 8000, "crystal": 2000, "deuterium": 0},
   "structural_integrity": 8000, "shield": 1, "attack": 1,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}, {"type": "building", "id": "missile_silo", "level": 2}],
   "notes": "Chặn 1 Tên Lửa Liên Hành Tinh bay tới theo tỉ lệ 1:1. Chiếm 1 slot silo."},
  {"id": "interplanetary_missile", "name_vi": "Tên Lửa Liên Hành Tinh", "name_en": "Interplanetary Missile",
   "cost": {"metal": 12500, "crystal": 2500, "deuterium": 10000},
   "structural_integrity": 15000, "shield": 1, "attack": 12000,
   "prerequisites": [{"type": "building", "id": "shipyard", "level": 1}, {"type": "building", "id": "missile_silo", "level": 4}],
   "notes": "Mỗi quả phá hủy 1 đơn vị phòng thủ (không phá được Vòm Khiên, không phá tàu). Tầm bắn 5 hệ sao mỗi cấp silo. Chiếm 2 slot silo."}
]
```

## §4. Rapid Fire

Khi một đơn vị bắn trúng mục tiêu mà nó có Rapid Fire `r`, xác suất bắn thêm một phát nữa là
`P = (r - 1) / r`; trung bình mỗi lượt nó bắn `r` phát (1 phát gốc + `r - 1` phát thêm).
Chỉ liệt kê các cặp có RF; cặp không có trong bảng = RF 1 (không bắn thêm).

```json
{
  "rapid_fire": {
    "small_cargo":      {"espionage_probe": 5, "solar_satellite": 5},
    "large_cargo":      {"espionage_probe": 5, "solar_satellite": 5},
    "light_fighter":    {"espionage_probe": 5, "solar_satellite": 5},
    "heavy_fighter":    {"espionage_probe": 5, "solar_satellite": 5, "small_cargo": 3},
    "cruiser":          {"espionage_probe": 5, "solar_satellite": 5, "light_fighter": 6, "rocket_launcher": 10},
    "battleship":       {"espionage_probe": 5, "solar_satellite": 5},
    "battlecruiser":    {"espionage_probe": 5, "solar_satellite": 5, "small_cargo": 3, "large_cargo": 3, "heavy_fighter": 4, "cruiser": 4, "battleship": 7},
    "colony_ship":      {"espionage_probe": 5, "solar_satellite": 5},
    "recycler":         {"espionage_probe": 5, "solar_satellite": 5},
    "bomber":           {"espionage_probe": 5, "solar_satellite": 5, "rocket_launcher": 20, "light_laser": 20, "heavy_laser": 10, "ion_cannon": 10, "gauss_cannon": 5, "plasma_turret": 5},
    "destroyer":        {"espionage_probe": 5, "solar_satellite": 5, "battlecruiser": 2, "light_laser": 10},
    "reaper":           {"espionage_probe": 5, "solar_satellite": 5, "battleship": 7, "bomber": 4, "destroyer": 3},
    "deathstar":        {"espionage_probe": 1250, "solar_satellite": 1250, "small_cargo": 250, "large_cargo": 250, "light_fighter": 200, "heavy_fighter": 100, "cruiser": 33, "battleship": 30, "battlecruiser": 15, "colony_ship": 250, "recycler": 250, "bomber": 25, "destroyer": 5, "reaper": 10, "rocket_launcher": 200, "light_laser": 200, "heavy_laser": 100, "ion_cannon": 100, "gauss_cannon": 50},
    "ion_cannon":       {"reaper": 2}
  },
  "rapid_fire_probability": "P_extra_shot = (r - 1) / r ; average_shots_per_round = r",
  "notes": [
    "Espionage Probe, Solar Satellite, Pathfinder, Crawler: không có Rapid Fire khi bắn.",
    "Các phòng thủ khác (ngoài Ion Cannon vs Reaper): không có Rapid Fire khi bắn.",
    "Deathstar KHÔNG có Rapid Fire vs Plasma Turret, Small/Large Shield Dome.",
    "Đơn vị đã bị phá vẫn ở trong trận đến hết round (có thể bị nhắm bắn phí phát)."
  ]
}
```

## §5. Character Classes — 3 class

Chọn lần đầu miễn phí; đổi class tốn 500000 Dark Matter. Mỗi class mở 1 tàu độc quyền
(`class_locked` trong §3). Alliance class (Trader / Researcher / Warrior) là lớp cộng thêm,
không thuộc phạm vi tài liệu này.

```json
[
  {
    "id": "collector", "name_vi": "Nhà Thu Thập", "name_en": "Collector",
    "class_ship": "crawler",
    "bonuses": {
      "mine_production": 0.25,
      "energy_production": 0.10,
      "cargo_ship_speed": 1.00,
      "cargo_ship_cargo_capacity": 0.25,
      "crawler_bonus": 0.50,
      "crawler_active_cap_multiplier": 1.50,
      "crawler_overload_efficiency": 1.50,
      "crawler_overload_energy_multiplier": 2.0,
      "dark_matter_discount_finish_buildings": 0.10
    },
    "notes": "Ép xung crawler lên 150% hiệu quả với gấp đôi năng lượng. Crawler đã đóng vẫn hoạt động nếu đổi class, nhưng không đóng mới được."
  },
  {
    "id": "general", "name_vi": "Tướng Quân", "name_en": "General",
    "class_ship": "reaper",
    "bonuses": {
      "combat_ship_speed": 1.00,
      "recycler_speed": 1.00,
      "deathstar_speed_bonus": 0.0,
      "fuel_consumption_multiplier": 0.75,
      "combat_research_virtual_levels": 2,
      "extra_fleet_slots": 2,
      "extra_moon_fields": 5,
      "fleet_speed_steps_percent": 5,
      "wreck_field_on_attack": true,
      "recycler_cargo_bonus": "extra",
      "pathfinder_cargo_bonus": "extra",
      "dark_matter_discount_finish_shipyard": 0.10
    },
    "notes": "Giảm tiêu thụ deuterium 25% (mặc định, tùy vũ trụ). +2 cấp ảo cho Weapons/Shielding/Armour trong chiến đấu. Chọn tốc độ fleet theo bước 5% thay vì 10%. Wreck field cũng hình thành khi tấn công, không chỉ khi phòng thủ."
  },
  {
    "id": "discoverer", "name_vi": "Nhà Thám Hiểm", "name_en": "Discoverer",
    "class_ship": "pathfinder",
    "bonuses": {
      "extra_expedition_slots": 2,
      "expedition_enemy_chance_multiplier": 0.50,
      "expedition_find_size_bonus": "scales with universe economy_speed (v13.1+: áp dụng cho cả 3 class)",
      "research_time_multiplier": 0.75,
      "planet_size_on_colonize": 0.10,
      "sensor_phalanx_range": 0.20,
      "expedition_debris_visible_in_galaxy": true,
      "loot_factor_inactive_target": 0.75,
      "dark_matter_discount_finish_research": 0.10
    },
    "notes": "Nghiên cứu nhanh hơn 25%. +10% kích thước hành tinh khi thuộc địa (~21% số ô). Expedition ít gặp địch hơn 50%. Từ v13.1, bonus kích thước expedition theo economy_speed không còn độc quyền Discoverer."
  }
]
```

## §6. Core Formulas

### 6.1 Sản lượng tài nguyên / giờ

```
metal_per_hour   = 30*L_metal*1.1^L_metal * E * (1 + 0.01*plasma) * (1 + pos_metal)
                 + 30*E            (sản lượng gốc, không cần mỏ)
crystal_per_hour = 20*L_crystal*1.1^L_crystal * E * (1 + 0.0066*plasma) * (1 + pos_crystal)
                 + 15*E
deuterium_per_hour = 10*L_deut*1.1^L_deut * (1.44 - 0.004*T_max) * E * (1 + 0.0033*plasma)
E = economy_speed; L_* = cấp mỏ; T_max = nhiệt độ tối đa hành tinh
pos_crystal: slot 1 = 0.30, slot 2 = 0.225, slot 3 = 0.15, khác = 0
```

Áp dụng lần lượt theo thứ tự: sản lượng mỏ thô -> hệ số năng lượng -> crawler -> bonus class:

```
production_factor = min(1, energy_produced / energy_consumed)
crawler_bonus = active_crawlers * 0.0002 * (1.5 nếu Collector)
final = (base + mine_output * production_factor) * (1 + crawler_bonus) * (1 + 0.25 nếu Collector)
```

Số crawler hoạt động tối đa = `(L_metal + L_crystal + L_deut) * 8 * (1.5 nếu Collector)`.
Mỗi crawler đang hoạt động tiêu thụ 50 năng lượng. Năng lượng vệ tinh:
`energy_per_satellite = floor(T_max / 4) + 20`.

### 6.2 Sức chứa kho

```
capacity(L) = 10000 * E                          (L = 0)
capacity(L) = 5000 * floor(2.5 * e^(20*L/33)) * E  (L >= 1)
```

Ví dụ kiểm chứng: kho Metal cấp 12, E = 1 -> 18 005 000.

### 6.3 Thời gian xây / nghiên cứu / đóng tàu (giây, làm tròn xuống, tối thiểu 1 giây)

```
build_time    = (metal + crystal) * 3600 / (2500 * (1 + robotics) * 2^nanite * E)
research_time = (metal + crystal) * 3600 / (1000 * (1 + lab_hiệu_dụng) * E * research_speed)
                * 0.75 nếu class Discoverer
ship_time     = (metal + crystal) * 3600 / (2500 * (1 + shipyard) * 2^nanite * E)   (mỗi chiếc)
```

- Chỉ Metal + Crystal tính vào thời gian; Deuterium không tính.
- Công trình ở cấp hiện tại 0–4 (nâng lên cấp 1–5) được giảm thêm: nhân thời gian với `2 / (7 - cấp_hiện_tại)`
  (vd nâng từ cấp 0: nhân 2/7; từ cấp 4: nhân 2/3; từ cấp 5 trở lên: không giảm).
- `lab_hiệu_dụng` = cấp lab của hành tinh đang nghiên cứu, hoặc tổng (IRN + 1) lab cao nhất nếu có IRN.
- Thời gian phá dỡ (demolish) = chi phí + thời gian như xây cấp đó.

### 6.4 Fleet: khoảng cách, thời gian bay, nhiên liệu

```
distance:
  cùng tọa độ (cùng hành tinh)      = 5
  cùng hệ sao                       = 1000 + 5 * |Δposition|
  cùng thiên hà, khác hệ sao        = 2700 + 95 * |Δsystem|
  khác thiên hà                     = 20000 * |Δgalaxy|

flight_time_seconds = ( (35000 / speed_percent) * sqrt(distance * 10 / slowest_speed) + 10 ) / fleet_speed
  speed_percent = 10..100 (General chọn theo bước 5)
  slowest_speed = tốc độ thực (đã tính bonus động cơ) của tàu chậm nhất trong fleet

fuel_consumption = Σ (count * base_consumption) * distance / 35000 * (1 + speed_percent/100)^2
  làm tròn lên thành số nguyên deuterium; trừ vào cargo khi fleet xuất phát
```

Ví dụ kiểm chứng: 100 Thiết Giáp Hạm (tiêu thụ 500/chiếc), cùng hệ sao cách 5 vị trí
(distance = 1025), tốc độ 100%, fleet_speed = 1:
`flight_time = (350 * sqrt(1025*10/10000) + 10) ≈ 364 giây`;
`fuel = 50000 * 1025/35000 * 4 ≈ 5857 deuterium`.

### 6.5 Combat — 6 rounds

```
effective_attack  = attack  * (1 + 0.10 * weapons_tech  (+2 cấp ảo nếu General))
effective_shield  = shield  * (1 + 0.10 * shielding_tech (+2 cấp ảo nếu General))
effective_hull    = structural_integrity / 10 * (1 + 0.10 * armour_tech (+2 cấp ảo nếu General))

Mỗi round:
  1. Mỗi đơn vị bắn 1 lần vào mục tiêu ngẫu nhiên bên địch (+ phát thêm theo Rapid Fire §4).
  2. Khiên hấp thụ sát thương trước; khiên hồi đầy vào đầu round sau.
     SHIELD BOUNCE: nếu effective_attack < 1% * effective_shield của mục tiêu -> phát bắn
     bị chặn hoàn toàn, không gây sát thương vỏ (vd Tiêm Kích Nhẹ attack 50 vs khiên Sao Chết
     50000: 50 < 500 -> bounce).
  3. Sát thương vượt khiên trừ vào hull. Nếu hull còn < 70% tối đa: sau mỗi phát trúng,
     tỉ lệ nổ = (1 - hull_hiện_tại / hull_tối_đa) — vd hull còn 50% -> 50% nổ ngay sau phát đó.
  4. Đơn vị bị phá vẫn ở lại trận đến hết round rồi mới bị loại.
Sau 6 round: bên nào còn đơn vị thì thắng; cả hai còn -> hòa (defender giữ hành tinh).
```

Sau trận:

```
debris_metal   = 0.30 * Σ metal_cost của tàu/phòng thủ bị phá (phòng thủ: 0 trừ khi vũ trụ bật debris_factor_defenses)
debris_crystal = 0.30 * Σ crystal_cost tương ứng
moon_chance = min(0.20, (debris_metal + debris_crystal) / 100000)
loot = tối đa 50% tài nguyên trên hành tinh bị tấn công (75% nếu mục tiêu inactive và attacker là Discoverer)
defense_repair = 70% phòng thủ bị phá được sửa miễn phí
wreck_field: class General — fleet bị phá tạo wreck để thu hồi qua Space Dock
```

## §7. Check vectors (dùng để test engine)

| Test | Input | Kết quả kỳ vọng |
|---|---|---|
| Giá Mỏ Kim Loại cấp 10 | base 60/15, factor 1.5 | 2306 metal, 576 crystal |
| Sản lượng Mỏ Kim Loại cấp 10, E=5 | 30*10*1.1^10*5 | 3890/giờ; tiêu thụ điện 259 |
| Kho Metal cấp 12, E=1 | 5000*floor(2.5*e^(240/33)) | 18 005 000 |
| Thời gian xây Nanite cấp 4 | cost M+C = 12 000 000; robotics 10, nanite 3, E=6 | 32 727 giây |
| Tốc độ Tàu Chở Nhỏ | Impulse Drive 5 | 10000 (từ 5000), tiêu thụ 20 |
| RF Deathstar vs Probe | r = 1250 | P bắn thêm = 99.92%, trung bình 1250 phát |
| Moon chance | debris 1 000 000 metal+crystal | 10% (cap 20%) |
| Sản lượng Deuterium | synth cấp 10, T_max = 40 | 10*10*1.1^10*(1.44-0.16) ≈ 332/giờ (E=1, plasma 0) |

## §8. Ghi chú & giới hạn

- Số liệu Ion Cannon (5000 metal / 3000 crystal) là giá từ OGame v7 trở đi; bản pre-v7 là 2000/6000.
- Không bao gồm: Lifeforms, Officers, Alliance classes, Marketplace, Expedition loot tables chi tiết,
  và các vật phẩm Dark Matter — các lớp này tách thành tài liệu riêng nếu cần.
- Universe parameters (§0) là giá trị mặc định của vũ trụ chuẩn; game offline nên expose chúng
  trong file cấu hình, không hard-code vào bảng dữ liệu.
- Nguồn đối chiếu: OGame Wiki (Ships, Defense, Rapid Fire, Ion Cannon, Space Dock, Fleet, Buildings),
  Formula Thread v3 (board.en.ogame.gameforge.com), ogame.life class guide — truy cập 2026-12-09.
  Một số prerequisite ít dùng (vd Shipyard cho Space Dock, yêu cầu lab cho Shielding) lấy theo
  Dependency Tree chuẩn của OGame; nếu engine dùng cây yêu cầu khác thì chỉnh trong JSON §1–§3.
