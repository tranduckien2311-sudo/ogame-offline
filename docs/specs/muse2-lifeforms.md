---
request_id: req-muse2-ogame-lifeforms-20261209
status: done
---

# 4 Lifeforms Races — Data & Mechanics (OGame-inspired, offline mobile)

> Tài liệu thiết kế tham khảo cho game mobile offline lấy cảm hứng từ OGame.
> Số liệu dưới đây là **bản cân bằng đề xuất cho mobile** (đơn giản hoá từ cơ chế
> Lifeforms gốc), không phải bảng số gốc 1:1 của OGame. Dùng trực tiếp làm
> spec dữ liệu cho code / cân bằng game.

## 1. Core Lifeform Mechanics

### 1.1 Dân số — tăng trưởng & sức chứa

- Mỗi hành tinh có 1 chủng Lifeform đang hoạt động và 1 dân số riêng của chủng đó.
- Dân số tăng theo giờ, càng gần sức chứa thì tăng càng chậm (logistic).
- Dân số mới chỉ sinh ra khi còn đủ lương thực (xem 1.2); hết lương thực thì
  dân số ngừng tăng và bắt đầu giảm.

```text
capacity        = SUM(building_pop_cap) + base_cap
base_cap        = 100

growth_per_hour = base_growth * (1 - population / capacity)
base_growth     = 20 + capacity * 0.02        # người/giờ, khi dân số còn thấp
growth_per_hour = MAX(0, growth_per_hour)    # = 0 khi population >= capacity
population(t+1) = population(t) + growth_per_hour   # làm tròn xuống, mỗi giờ
```

```json
{
  "population": {
    "base_capacity": 100,
    "base_growth_per_hour": "20 + capacity * 0.02",
    "growth_formula": "growth = base_growth * (1 - population / capacity), min 0",
    "capacity_formula": "capacity = 100 + SUM(building_population_cap)",
    "death_if_no_food": "population -= 1% per hour, min 0, until food > 0"
  }
}
```

### 1.2 Lương thực — sản xuất & tiêu thụ

- Lương thực (Food) là tài nguyên thứ 4 của Lifeforms, chỉ dùng cho dân số.
- Sản xuất từ công trình lương thực của chủng đang hoạt động (+ bonus tech).
- Tiêu thụ tỉ lệ với dân số. Thặng dư tích vào kho lương thực (có giới hạn);
  thiếu hụt thì dân số giảm (xem trên).

```text
food_production_per_hour = SUM(building_food_output) * (1 + SUM(tech_food_bonus))
food_consumption_per_hour = population * 0.01        # 1 Food / 100 dân / giờ
food_net_per_hour         = food_production_per_hour - food_consumption_per_hour
food_storage_cap          = 10000 + SUM(building_food_storage)
# food_net >= 0: tích trữ tới cap. food_net < 0: rút kho, kho = 0 thì dân số giảm.
```

```json
{
  "food": {
    "consumption_per_pop_per_hour": 0.01,
    "consumption_formula": "food_consumption = population * 0.01",
    "production_formula": "food_production = SUM(building_food) * (1 + SUM(tech_food_bonus))",
    "net_formula": "food_net = food_production - food_consumption",
    "base_storage": 10000,
    "storage_formula": "food_storage = 10000 + SUM(building_food_storage)"
  }
}
```

### 1.3 Chọn chủng cho mỗi hành tinh & đổi chủng

- Mỗi hành tinh chỉ có **1 chủng đang hoạt động** tại một thời điểm.
- Chọn chủng lần đầu: miễn phí, ngay khi mở Lifeforms trên hành tinh đó
  (yêu cầu: đã nghiên cứu Lifeform Technology / mở khoá Lifeforms).
- Đổi chủng: được phép, nhưng có chi phí và mất mát — để tránh đổi liên tục
  theo meta:
  - Cooldown: **7 ngày** (thời gian thực) giữa 2 lần đổi trên cùng hành tinh.
  - Chi phí đổi: **100.000 Metal + 50.000 Crystal + 25.000 Deuterium**.
  - Công trình & công nghệ của chủng cũ: **bị vô hiệu hoá / mất** (không hoàn
    tài nguyên). Dân số chủng cũ về 0; dân số chủng mới bắt đầu từ 100.
  - Công trình Lifeform không dùng chung giữa các chủng.

```json
{
  "race_selection": {
    "active_races_per_planet": 1,
    "first_selection_cost": 0,
    "switch_cooldown_days": 7,
    "switch_cost": { "metal": 100000, "crystal": 50000, "deuterium": 25000 },
    "on_switch": "Old race buildings + techs are lost (no refund); old population resets to 0; new race population starts at 100"
  }
}
```

### 1.4 Lifeform Technology Slots — mở khoá theo dân số

- Mỗi chủng có 3 Tier công nghệ. Tier mở theo **tổng dân số của chủng đó
  trên hành tinh** (không tính bonus tạm thời).
- Mỗi Tier mở 3 tech (tổng 9 tech/chủng, xem Mục 4). Slot công nghệ là
  cố định theo Tier — không cần mở slot riêng.

```json
{
  "tech_tier_unlock": [
    { "tier": 1, "population_required": 0,     "techs_unlocked": 3, "note": "Mở ngay khi chọn chủng" },
    { "tier": 2, "population_required": 1000,  "techs_unlocked": 3, "note": "Dân số chủng đạt 1.000" },
    { "tier": 3, "population_required": 10000, "techs_unlocked": 3, "note": "Dân số chủng đạt 10.000" }
  ],
  "tech_level_cap": 20,
  "tech_cost_scaling_note": "Cost(level) = base_cost * scaling_factor ^ (level - 1), làm tròn lên; xem scaling_factor từng tech ở Mục 4"
}
```

## 2. The 4 Races — Identity & Playstyle

```json
[
  {
    "id": "humans",
    "name_en": "Humans",
    "name_vi": "Con người",
    "archetype": "Balanced / Economy + Research",
    "playstyle": "Cân bằng toàn diện: kinh tế, nghiên cứu, hỗ trợ hạm đội và dân sự.",
    "lore_vi": "Con người thích nghi nhanh, xây đô thị lớn và nghiên cứu vượt trội. Lựa chọn an toàn cho mọi lối chơi, mạnh nhất ở kinh tế và nghiên cứu.",
    "strengths": ["+Nghiên cứu", "+Sản lượng tài nguyên cân bằng", "+Sức chứa dân số", "+Phòng thủ hành tinh"],
    "weaknesses": ["Không có bonus chiến đấu mạnh", "Không chuyên khai thác sâu"],
    "difficulty": "Dễ"
  },
  {
    "id": "rocktal",
    "name_en": "Rock'tal",
    "name_vi": "Rock'tal",
    "archetype": "Mining / Production specialist",
    "playstyle": "Chuyên khai thác: sản lượng mỏ cao, tiết kiệm năng lượng.",
    "lore_vi": "Sinh vật đá sống trong lòng hành tinh, khai thác kim loại và tinh thể hiệu quả hơn bất kỳ ai. Chủng của người chơi Miner.",
    "strengths": ["+Sản lượng Metal/Crystal cao", "+Tiết kiệm năng lượng", "+Tốc độ xây mỏ"],
    "weaknesses": ["Yếu chiến đấu", "Yếu thám hiểm / gián điệp"],
    "difficulty": "Dễ"
  },
  {
    "id": "mechas",
    "name_en": "Mechas",
    "name_vi": "Mechas",
    "archetype": "Combat / Fleet specialist",
    "playstyle": "Chuyên chiến đấu: hạm đội mạnh, tiết kiệm nhiên liệu, sửa chữa nhanh.",
    "lore_vi": "Cỗ máy chiến tranh tự nhân bản, tối ưu mọi con tàu cho tốc độ và hỏa lực. Chủng của người chơi Fleeter.",
    "strengths": ["+Sát thương / giáp tàu", "+Tốc độ tàu", "-Nhiên liệu", "+Sửa chữa sau trận"],
    "weaknesses": ["Sản lượng tài nguyên thấp", "Nghiên cứu chậm"],
    "difficulty": "Trung bình"
  },
  {
    "id": "kaelesh",
    "name_en": "Kaelesh",
    "name_vi": "Kaelesh",
    "archetype": "Expedition / Discovery specialist",
    "playstyle": "Chuyên thám hiểm: viễn chinh, thiên văn, gián điệp, loot khám phá.",
    "lore_vi": "Chủng tộc du mục giữa các vì sao, nhìn xa hơn mọi radar. Mạnh nhất ở viễn chinh, do thám và khám phá — chủng của người chơi Raider.",
    "strengths": ["+Loot viễn chinh", "+Astrophysics / số hành tinh", "+Gián điệp", "+Tốc độ viễn chinh"],
    "weaknesses": ["Kinh tế cơ bản yếu", "Phòng thủ hành tinh yếu"],
    "difficulty": "Khó"
  }
]
```

## 3. Lifeform Buildings — 8 iconic buildings / race (streamlined for mobile)

> Quy ước chung: `cost(level) = base_cost * scaling ^ (level - 1)`, làm tròn lên.
> `scaling_factor` mặc định 1.5 nếu không ghi khác. Energy là chi phí năng
> lượng duy trì mỗi cấp (số âm trong effect = tiêu thụ). Effect ghi theo cấp 1;
> bonus % cộng dồn theo cấp (trừ khi ghi khác).

### 3.1 Humans — Con người

```json
[
  { "id": "hum_residential", "race": "humans", "name_vi": "Khu dân cư", "base_cost": { "metal": 1000, "crystal": 500, "deuterium": 0, "energy": 0 }, "scaling_factor": 1.5, "effect": "+500 sức chứa dân số / cấp" },
  { "id": "hum_biosphere_farm", "race": "humans", "name_vi": "Trang trại sinh quyển", "base_cost": { "metal": 1500, "crystal": 800, "deuterium": 200, "energy": 10 }, "scaling_factor": 1.5, "effect": "+200 lương thực/giờ / cấp" },
  { "id": "hum_research_centre", "race": "humans", "name_vi": "Trung tâm nghiên cứu", "base_cost": { "metal": 3000, "crystal": 2000, "deuterium": 1000, "energy": 20 }, "scaling_factor": 1.6, "effect": "+5% tốc độ nghiên cứu / cấp" },
  { "id": "hum_academy", "race": "humans", "name_vi": "Học viện khoa học", "base_cost": { "metal": 5000, "crystal": 4000, "deuterium": 2000, "energy": 30 }, "scaling_factor": 1.6, "effect": "+4% sản lượng Crystal / cấp; +100 sức chứa dân số / cấp" },
  { "id": "hum_food_silo", "race": "humans", "name_vi": "Kho lương thực", "base_cost": { "metal": 2000, "crystal": 1000, "deuterium": 0, "energy": 5 }, "scaling_factor": 1.5, "effect": "+10000 kho lương thực / cấp" },
  { "id": "hum_fusion_plant", "race": "humans", "name_vi": "Nhà máy hợp hạch", "base_cost": { "metal": 4000, "crystal": 2500, "deuterium": 1500, "energy": 0 }, "scaling_factor": 1.6, "effect": "+100 năng lượng / cấp" },
  { "id": "hum_skyscraper", "race": "humans", "name_vi": "Tháp chọc trời", "base_cost": { "metal": 8000, "crystal": 5000, "deuterium": 2000, "energy": 50 }, "scaling_factor": 1.7, "effect": "+1000 sức chứa dân số / cấp; +2% sản lượng Metal / cấp" },
  { "id": "hum_planetary_shield", "race": "humans", "name_vi": "Khiên hành tinh", "base_cost": { "metal": 10000, "crystal": 8000, "deuterium": 5000, "energy": 100 }, "scaling_factor": 1.7, "effect": "+10% sức mạnh phòng thủ / cấp" }
]
```

### 3.2 Rock'tal — Rock'tal

```json
[
  { "id": "rok_mining_tunnels", "race": "rocktal", "name_vi": "Hầm mỏ sâu", "base_cost": { "metal": 1200, "crystal": 400, "deuterium": 0, "energy": 10 }, "scaling_factor": 1.5, "effect": "+6% sản lượng Metal / cấp" },
  { "id": "rok_crystal_quarry", "race": "rocktal", "name_vi": "Mỏ tinh thể", "base_cost": { "metal": 1500, "crystal": 800, "deuterium": 0, "energy": 10 }, "scaling_factor": 1.5, "effect": "+6% sản lượng Crystal / cấp" },
  { "id": "rok_geothermal", "race": "rocktal", "name_vi": "Địa nhiệt", "base_cost": { "metal": 2500, "crystal": 1500, "deuterium": 500, "energy": 0 }, "scaling_factor": 1.6, "effect": "+150 năng lượng / cấp" },
  { "id": "rok_stone_habitat", "race": "rocktal", "name_vi": "Hang đá cư trú", "base_cost": { "metal": 800, "crystal": 300, "deuterium": 0, "energy": 0 }, "scaling_factor": 1.5, "effect": "+600 sức chứa dân số / cấp" },
  { "id": "rok_fungal_farm", "race": "rocktal", "name_vi": "Trang trại nấm đá", "base_cost": { "metal": 1200, "crystal": 600, "deuterium": 100, "energy": 5 }, "scaling_factor": 1.5, "effect": "+180 lương thực/giờ / cấp" },
  { "id": "rok_refinery", "race": "rocktal", "name_vi": "Nhà máy luyện kim", "base_cost": { "metal": 4000, "crystal": 2000, "deuterium": 1000, "energy": 30 }, "scaling_factor": 1.6, "effect": "+4% sản lượng Metal + Crystal / cấp; -5% năng lượng tiêu thụ của mỏ / cấp" },
  { "id": "rok_deep_core", "race": "rocktal", "name_vi": "Lõi hành tinh", "base_cost": { "metal": 8000, "crystal": 4000, "deuterium": 2000, "energy": 50 }, "scaling_factor": 1.7, "effect": "+5% sản lượng Deuterium / cấp; +500 sức chứa dân số / cấp" },
  { "id": "rok_ore_silo", "race": "rocktal", "name_vi": "Kho quặng", "base_cost": { "metal": 2000, "crystal": 1000, "deuterium": 0, "energy": 5 }, "scaling_factor": 1.5, "effect": "+15000 kho Metal/Crystal / cấp" }
]
```

### 3.3 Mechas — Mechas

```json
[
  { "id": "mec_assembly_line", "race": "mechas", "name_vi": "Dây chuyền lắp ráp", "base_cost": { "metal": 2000, "crystal": 1000, "deuterium": 500, "energy": 20 }, "scaling_factor": 1.5, "effect": "+8% tốc độ đóng tàu / cấp" },
  { "id": "mec_repair_bay", "race": "mechas", "name_vi": "Xưởng sửa chữa", "base_cost": { "metal": 3000, "crystal": 2000, "deuterium": 1000, "energy": 20 }, "scaling_factor": 1.6, "effect": "+10% tỉ lệ hồi tàu sau trận (tối đa 70%) / cấp, cộng 2 điểm %/cấp" },
  { "id": "mec_fuel_synthesizer", "race": "mechas", "name_vi": "Máy tổng hợp nhiên liệu", "base_cost": { "metal": 2500, "crystal": 1500, "deuterium": 800, "energy": 15 }, "scaling_factor": 1.5, "effect": "+5% sản lượng Deuterium / cấp; -3% nhiên liệu bay / cấp" },
  { "id": "mec_nanite_hive", "race": "mechas", "name_vi": "Tổ nanite", "base_cost": { "metal": 1500, "crystal": 800, "deuterium": 200, "energy": 10 }, "scaling_factor": 1.5, "effect": "+400 sức chứa dân số / cấp; +3% tốc độ xây dựng / cấp" },
  { "id": "mec_energy_core", "race": "mechas", "name_vi": "Lõi năng lượng", "base_cost": { "metal": 4000, "crystal": 2500, "deuterium": 1000, "energy": 0 }, "scaling_factor": 1.6, "effect": "+120 năng lượng / cấp" },
  { "id": "mec_bio_reactor", "race": "mechas", "name_vi": "Lò phản ứng sinh học", "base_cost": { "metal": 1200, "crystal": 600, "deuterium": 100, "energy": 5 }, "scaling_factor": 1.5, "effect": "+150 lương thực/giờ / cấp" },
  { "id": "mec_war_forge", "race": "mechas", "name_vi": "Lò rèn chiến tranh", "base_cost": { "metal": 8000, "crystal": 5000, "deuterium": 3000, "energy": 60 }, "scaling_factor": 1.7, "effect": "+4% sát thương tàu / cấp; +2% giáp tàu / cấp" },
  { "id": "mec_shipyard_hub", "race": "mechas", "name_vi": "Trung tâm xưởng tàu", "base_cost": { "metal": 10000, "crystal": 6000, "deuterium": 3000, "energy": 80 }, "scaling_factor": 1.7, "effect": "+6% tốc độ đóng tàu / cấp; +500 sức chứa dân số / cấp" }
]
```

### 3.4 Kaelesh — Kaelesh

```json
[
  { "id": "kae_observatory", "race": "kaelesh", "name_vi": "Đài thiên văn", "base_cost": { "metal": 2000, "crystal": 2000, "deuterium": 1000, "energy": 20 }, "scaling_factor": 1.6, "effect": "+5% tốc độ nghiên cứu Astrophysics / cấp; +1 ô viễn chinh ở cấp 5/10" },
  { "id": "kae_cloaking_spire", "race": "kaelesh", "name_vi": "Tháp tàng hình", "base_cost": { "metal": 3000, "crystal": 2500, "deuterium": 1500, "energy": 30 }, "scaling_factor": 1.6, "effect": "+8% sức mạnh gián điệp / cấp; -5% khả năng bị phát hiện / cấp" },
  { "id": "kae_star_garden", "race": "kaelesh", "name_vi": "Vườn sao", "base_cost": { "metal": 1200, "crystal": 800, "deuterium": 200, "energy": 5 }, "scaling_factor": 1.5, "effect": "+200 lương thực/giờ / cấp" },
  { "id": "kae_sanctuary", "race": "kaelesh", "name_vi": "Thánh địa", "base_cost": { "metal": 1000, "crystal": 500, "deuterium": 0, "energy": 0 }, "scaling_factor": 1.5, "effect": "+500 sức chứa dân số / cấp" },
  { "id": "kae_expedition_port", "race": "kaelesh", "name_vi": "Cảng viễn chinh", "base_cost": { "metal": 4000, "crystal": 3000, "deuterium": 2000, "energy": 25 }, "scaling_factor": 1.6, "effect": "+10% loot viễn chinh / cấp; +5% tốc độ viễn chinh / cấp" },
  { "id": "kae_psionic_relay", "race": "kaelesh", "name_vi": "Trạm tâm linh", "base_cost": { "metal": 5000, "crystal": 4000, "deuterium": 2000, "energy": 40 }, "scaling_factor": 1.6, "effect": "+4% tốc độ nghiên cứu / cấp; +100 sức chứa dân số / cấp" },
  { "id": "kae_solar_sail", "race": "kaelesh", "name_vi": "Cánh buồm mặt trời", "base_cost": { "metal": 2500, "crystal": 1500, "deuterium": 500, "energy": 0 }, "scaling_factor": 1.5, "effect": "+130 năng lượng / cấp" },
  { "id": "kae_archive", "race": "kaelesh", "name_vi": "Kho lưu trữ cổ", "base_cost": { "metal": 6000, "crystal": 5000, "deuterium": 3000, "energy": 50 }, "scaling_factor": 1.7, "effect": "+6% loot khám phá / cấp; +2% tốc độ tàu viễn chinh / cấp" }
]
```

## 4. Lifeform Technologies — 9 techs / race

> Quy ước: `bonus_per_level` là % mỗi cấp, cộng dồn tuyến tính
> (ví dụ +5%/cấp, cấp 10 = +50%). Cap cấp 20/tech trừ khi ghi khác.
> Cost theo công thức ở Mục 1.4.

### 4.1 Humans

```json
[
  { "id": "hum_tech_logistics", "race": "humans", "tier": 1, "name_vi": "Hậu cần đô thị", "base_cost": { "metal": 2000, "crystal": 1000, "deuterium": 500 }, "scaling_factor": 1.5, "bonus_per_level": "+4% sản lượng Metal" },
  { "id": "hum_tech_biotech", "race": "humans", "tier": 1, "name_vi": "Công nghệ sinh học", "base_cost": { "metal": 1500, "crystal": 1200, "deuterium": 300 }, "scaling_factor": 1.5, "bonus_per_level": "+5% sản lượng lương thực" },
  { "id": "hum_tech_civic", "race": "humans", "tier": 1, "name_vi": "Quản trị dân sự", "base_cost": { "metal": 1800, "crystal": 900, "deuterium": 400 }, "scaling_factor": 1.5, "bonus_per_level": "+3% sức chứa dân số" },
  { "id": "hum_tech_research", "race": "humans", "tier": 2, "name_vi": "Phương pháp nghiên cứu", "base_cost": { "metal": 5000, "crystal": 4000, "deuterium": 2000 }, "scaling_factor": 1.6, "bonus_per_level": "+4% tốc độ nghiên cứu" },
  { "id": "hum_tech_trade", "race": "humans", "tier": 2, "name_vi": "Thương mại liên sao", "base_cost": { "metal": 4000, "crystal": 3000, "deuterium": 1500 }, "scaling_factor": 1.6, "bonus_per_level": "+4% sản lượng Crystal" },
  { "id": "hum_tech_shield", "race": "humans", "tier": 2, "name_vi": "Khiên năng lượng", "base_cost": { "metal": 6000, "crystal": 4000, "deuterium": 2000 }, "scaling_factor": 1.6, "bonus_per_level": "+5% sức mạnh phòng thủ" },
  { "id": "hum_tech_metropolis", "race": "humans", "tier": 3, "name_vi": "Siêu đô thị", "base_cost": { "metal": 12000, "crystal": 8000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+5% sản lượng toàn tài nguyên" },
  { "id": "hum_tech_fleet_support", "race": "humans", "tier": 3, "name_vi": "Hỗ trợ hạm đội", "base_cost": { "metal": 10000, "crystal": 7000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+3% tốc độ tàu; -2% nhiên liệu bay" },
  { "id": "hum_tech_ai_admin", "race": "humans", "tier": 3, "name_vi": "Quản trị AI", "base_cost": { "metal": 15000, "crystal": 10000, "deuterium": 6000 }, "scaling_factor": 1.7, "bonus_per_level": "+5% tốc độ xây dựng" }
]
```

### 4.2 Rock'tal

```json
[
  { "id": "rok_tech_mining", "race": "rocktal", "tier": 1, "name_vi": "Kỹ thuật khai mỏ", "base_cost": { "metal": 2000, "crystal": 800, "deuterium": 300 }, "scaling_factor": 1.5, "bonus_per_level": "+5% sản lượng Metal" },
  { "id": "rok_tech_crystal", "race": "rocktal", "tier": 1, "name_vi": "Tinh chế tinh thể", "base_cost": { "metal": 1800, "crystal": 1200, "deuterium": 300 }, "scaling_factor": 1.5, "bonus_per_level": "+5% sản lượng Crystal" },
  { "id": "rok_tech_geothermal", "race": "rocktal", "tier": 1, "name_vi": "Năng lượng địa nhiệt", "base_cost": { "metal": 1500, "crystal": 1000, "deuterium": 500 }, "scaling_factor": 1.5, "bonus_per_level": "+5% sản lượng năng lượng; -2% năng lượng tiêu thụ của mỏ" },
  { "id": "rok_tech_deep_drill", "race": "rocktal", "tier": 2, "name_vi": "Khoan sâu", "base_cost": { "metal": 5000, "crystal": 3000, "deuterium": 1500 }, "scaling_factor": 1.6, "bonus_per_level": "+4% sản lượng Metal + Crystal" },
  { "id": "rok_tech_efficiency", "race": "rocktal", "tier": 2, "name_vi": "Hiệu suất khai thác", "base_cost": { "metal": 4000, "crystal": 2500, "deuterium": 1200 }, "scaling_factor": 1.6, "bonus_per_level": "+3% sản lượng Deuterium" },
  { "id": "rok_tech_storage", "race": "rocktal", "tier": 2, "name_vi": "Kho chứa quặng", "base_cost": { "metal": 3000, "crystal": 2000, "deuterium": 1000 }, "scaling_factor": 1.6, "bonus_per_level": "+10% sức chứa kho tài nguyên" },
  { "id": "rok_tech_planet_core", "race": "rocktal", "tier": 3, "name_vi": "Khai thác lõi hành tinh", "base_cost": { "metal": 12000, "crystal": 7000, "deuterium": 4000 }, "scaling_factor": 1.7, "bonus_per_level": "+6% sản lượng toàn tài nguyên" },
  { "id": "rok_tech_seismic", "race": "rocktal", "tier": 3, "name_vi": "Cảm biến địa chấn", "base_cost": { "metal": 10000, "crystal": 6000, "deuterium": 4000 }, "scaling_factor": 1.7, "bonus_per_level": "+5% tốc độ xây mỏ; +3% sức mạnh phòng thủ" },
  { "id": "rok_tech_magma", "race": "rocktal", "tier": 3, "name_vi": "Năng lượng magma", "base_cost": { "metal": 14000, "crystal": 8000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+8% sản lượng năng lượng" }
]
```

### 4.3 Mechas

```json
[
  { "id": "mec_tech_weapons", "race": "mechas", "tier": 1, "name_vi": "Vũ khí plasma", "base_cost": { "metal": 2500, "crystal": 1200, "deuterium": 500 }, "scaling_factor": 1.5, "bonus_per_level": "+4% sát thương tàu" },
  { "id": "mec_tech_armor", "race": "mechas", "tier": 1, "name_vi": "Giáp nano", "base_cost": { "metal": 2200, "crystal": 1000, "deuterium": 400 }, "scaling_factor": 1.5, "bonus_per_level": "+4% giáp tàu" },
  { "id": "mec_tech_engine", "race": "mechas", "tier": 1, "name_vi": "Động cơ ion", "base_cost": { "metal": 2000, "crystal": 1500, "deuterium": 800 }, "scaling_factor": 1.5, "bonus_per_level": "+3% tốc độ tàu; -3% nhiên liệu bay" },
  { "id": "mec_tech_repair", "race": "mechas", "tier": 2, "name_vi": "Tự sửa chữa", "base_cost": { "metal": 5000, "crystal": 3500, "deuterium": 2000 }, "scaling_factor": 1.6, "bonus_per_level": "+2 điểm % tỉ lệ hồi tàu sau trận / cấp" },
  { "id": "mec_tech_shipyard", "race": "mechas", "tier": 2, "name_vi": "Tối ưu xưởng tàu", "base_cost": { "metal": 4500, "crystal": 3000, "deuterium": 1500 }, "scaling_factor": 1.6, "bonus_per_level": "+5% tốc độ đóng tàu" },
  { "id": "mec_tech_targeting", "race": "mechas", "tier": 2, "name_vi": "Ngắm bắn tự động", "base_cost": { "metal": 5500, "crystal": 3500, "deuterium": 1800 }, "scaling_factor": 1.6, "bonus_per_level": "+3% sát thương tàu; +2% tốc độ tàu" },
  { "id": "mec_tech_warmachine", "race": "mechas", "tier": 3, "name_vi": "Cỗ máy chiến tranh", "base_cost": { "metal": 12000, "crystal": 8000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+5% sát thương + giáp tàu" },
  { "id": "mec_tech_fuel", "race": "mechas", "tier": 3, "name_vi": "Nhiên liệu hiệu suất cao", "base_cost": { "metal": 10000, "crystal": 6000, "deuterium": 6000 }, "scaling_factor": 1.7, "bonus_per_level": "-4% nhiên liệu bay; +4% sản lượng Deuterium" },
  { "id": "mec_tech_swarm", "race": "mechas", "tier": 3, "name_vi": "Bầy đàn máy móc", "base_cost": { "metal": 15000, "crystal": 9000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+6% tốc độ đóng tàu; +3% tốc độ xây dựng" }
]
```

### 4.4 Kaelesh

```json
[
  { "id": "kae_tech_espionage", "race": "kaelesh", "tier": 1, "name_vi": "Gián điệp tâm linh", "base_cost": { "metal": 2000, "crystal": 1800, "deuterium": 800 }, "scaling_factor": 1.5, "bonus_per_level": "+6% sức mạnh gián điệp" },
  { "id": "kae_tech_expedition", "race": "kaelesh", "tier": 1, "name_vi": "Dẫn đường viễn chinh", "base_cost": { "metal": 2200, "crystal": 1500, "deuterium": 1000 }, "scaling_factor": 1.5, "bonus_per_level": "+6% loot viễn chinh" },
  { "id": "kae_tech_astrophysics", "race": "kaelesh", "tier": 1, "name_vi": "Thiên văn học", "base_cost": { "metal": 2500, "crystal": 2000, "deuterium": 1000 }, "scaling_factor": 1.5, "bonus_per_level": "+4% tốc độ nghiên cứu Astrophysics; +1 cấp Astrophysics hiệu dụng mỗi 5 cấp" },
  { "id": "kae_tech_cloak", "race": "kaelesh", "tier": 2, "name_vi": "Tàng hình hạm đội", "base_cost": { "metal": 5000, "crystal": 4000, "deuterium": 2500 }, "scaling_factor": 1.6, "bonus_per_level": "+4% tốc độ tàu viễn chinh; -3% khả năng bị phát hiện" },
  { "id": "kae_tech_discovery", "race": "kaelesh", "tier": 2, "name_vi": "Khám phá di tích", "base_cost": { "metal": 4500, "crystal": 3500, "deuterium": 2000 }, "scaling_factor": 1.6, "bonus_per_level": "+5% loot khám phá / di tích" },
  { "id": "kae_tech_sensor", "race": "kaelesh", "tier": 2, "name_vi": "Cảm biến tầm xa", "base_cost": { "metal": 4000, "crystal": 3000, "deuterium": 1500 }, "scaling_factor": 1.6, "bonus_per_level": "+5% tầm do thám; +3% loot viễn chinh" },
  { "id": "kae_tech_void", "race": "kaelesh", "tier": 3, "name_vi": "Du hành hư không", "base_cost": { "metal": 12000, "crystal": 9000, "deuterium": 6000 }, "scaling_factor": 1.7, "bonus_per_level": "+8% loot viễn chinh; +5% tốc độ viễn chinh" },
  { "id": "kae_tech_psionic", "race": "kaelesh", "tier": 3, "name_vi": "Sức mạnh tâm linh", "base_cost": { "metal": 11000, "crystal": 8000, "deuterium": 5000 }, "scaling_factor": 1.7, "bonus_per_level": "+8% sức mạnh gián điệp; +4% tốc độ nghiên cứu" },
  { "id": "kae_tech_starmap", "race": "kaelesh", "tier": 3, "name_vi": "Bản đồ sao cổ", "base_cost": { "metal": 14000, "crystal": 10000, "deuterium": 6000 }, "scaling_factor": 1.7, "bonus_per_level": "+1 ô viễn chinh mỗi 10 cấp; +6% loot khám phá" }
]
```

## 5. Bot Race Pairing Recommendation

| Bot archetype | Race đề xuất | Vì sao phù hợp | Race phụ |
|---|---|---|---|
| Miner | **Rock'tal** | Sản lượng mỏ + năng lượng cao nhất, đúng core loop của Miner | Humans |
| Turtle | **Humans** | Khiên hành tinh + dân số / kho lớn, thủ chắc, nghiên cứu phòng thủ nhanh | Rock'tal |
| Fleeter | **Mechas** | Sát thương, tốc độ, tiết kiệm nhiên liệu, hồi tàu sau trận — toàn bộ kit chiến đấu | Kaelesh |
| Raider | **Kaelesh** | Loot viễn chinh, gián điệp, tốc độ viễn chinh — đúng lối đánh nhanh / cướp bóc | Mechas |

```json
{
  "bot_race_pairing": [
    { "bot": "Miner", "race": "rocktal", "alt_race": "humans", "reason_vi": "Sản lượng mỏ và năng lượng cao nhất" },
    { "bot": "Turtle", "race": "humans", "alt_race": "rocktal", "reason_vi": "Khiên hành tinh, dân số và kho lớn, thủ chắc" },
    { "bot": "Fleeter", "race": "mechas", "alt_race": "kaelesh", "reason_vi": "Sát thương, tốc độ, nhiên liệu, hồi tàu sau trận" },
    { "bot": "Raider", "race": "kaelesh", "alt_race": "mechas", "reason_vi": "Loot viễn chinh, gián điệp, tốc độ viễn chinh" }
  ],
  "balance_note": "Mỗi bot chỉ dùng 1 chủng / hành tinh chính; hành tinh phụ có thể chọn chủng khác để đa dạng kinh tế. Không cho 2 bot cùng archetype dùng cùng chủng trên cùng cụm hành tinh để tránh đơn điệu."
}
```

## Ghi chú cân bằng nhanh

- Tổng cộng: **4 chủng, 32 công trình (8/chủng), 36 công nghệ (9/chủng, 3/Tier)**.
- Mọi bonus % đều cộng dồn tuyến tính theo cấp, cap cấp 20 — dễ cân bằng trên mobile.
- Nếu muốn rút gọn thêm: giữ Tier 1 + 2 cho bản đầu, Tier 3 mở ở update sau khi dân số đạt 10.000.
