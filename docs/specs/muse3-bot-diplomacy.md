---
request_id: req-muse3-ogame-bot-diplomacy-20261209
status: done
---

# Autonomous Bot AI, Diplomacy & Vietnamese Dialogue Pack

Thiết kế offline 100%: Utility AI chấm điểm hành động mỗi decision tick, không cần LLM. Mọi bảng dưới đây là JSON hợp lệ, nạp trực tiếp vào game data. Số template thoại: **104** (4 archetype × 13 event × 2 biến thể).

## 1. Bot Archetypes & Utility AI

Utility của một hành động: `U = Σ(weight_i × normalized_gain_i) − risk_penalty × (1 − win_probability) − opportunity_cost`. Bot chọn hành động có U cao nhất nếu vượt ngưỡng archetype; nếu không, tích lũy tài nguyên / fleetsave. `spend_weights` cộng đúng 1.0 cho mỗi archetype.

```json
{
  "miner": {
    "name_vi": "Thợ Mỏ",
    "spend_weights": {
      "mines": 0.34,
      "energy": 0.14,
      "storage": 0.1,
      "facilities": 0.08,
      "research": 0.12,
      "ships": 0.1,
      "defense": 0.07,
      "lifeforms": 0.05
    },
    "espionage": {
      "probes_per_target": 4,
      "scan_cadence_min": 90,
      "rescan_if_stale_h": 12,
      "target_score_min": 0.35
    },
    "attack": {
      "min_profit_ratio": 2.2,
      "min_win_probability": 0.92,
      "min_net_profit_metal_equiv": 250000,
      "recycler_followup": "send_if_debris_metal_equiv>=50000_and_eta_gap_min<=10",
      "max_fleet_committed_pct": 0.45
    },
    "fleetsave": {
      "trigger": "incoming_hostile_eta_min<=20_and_attacker_power_ratio>=0.7",
      "lead_time_min": 8,
      "method": "deploy_to_moon_or_ally_acs_defend",
      "recall_after_impact_min": 5,
      "save_cargo_pct": 0.95
    },
    "personality": {
      "aggression": 0.15,
      "risk_tolerance": 0.25,
      "loyalty": 0.75,
      "greed": 0.65
    }
  },
  "turtle": {
    "name_vi": "Pháo Đài",
    "spend_weights": {
      "mines": 0.22,
      "energy": 0.12,
      "storage": 0.08,
      "facilities": 0.1,
      "research": 0.14,
      "ships": 0.08,
      "defense": 0.21,
      "lifeforms": 0.05
    },
    "espionage": {
      "probes_per_target": 6,
      "scan_cadence_min": 120,
      "rescan_if_stale_h": 18,
      "target_score_min": 0.45
    },
    "attack": {
      "min_profit_ratio": 2.8,
      "min_win_probability": 0.96,
      "min_net_profit_metal_equiv": 400000,
      "recycler_followup": "send_if_debris_metal_equiv>=80000_and_eta_gap_min<=5",
      "max_fleet_committed_pct": 0.3
    },
    "fleetsave": {
      "trigger": "incoming_hostile_eta_min<=25_and_attacker_power_ratio>=0.9",
      "lead_time_min": 10,
      "method": "deploy_to_moon_behind_defense",
      "recall_after_impact_min": 10,
      "save_cargo_pct": 0.9
    },
    "personality": {
      "aggression": 0.1,
      "risk_tolerance": 0.15,
      "loyalty": 0.85,
      "greed": 0.35
    }
  },
  "fleeter": {
    "name_vi": "Hạm Đội",
    "spend_weights": {
      "mines": 0.16,
      "energy": 0.08,
      "storage": 0.05,
      "facilities": 0.09,
      "research": 0.16,
      "ships": 0.34,
      "defense": 0.04,
      "lifeforms": 0.08
    },
    "espionage": {
      "probes_per_target": 8,
      "scan_cadence_min": 35,
      "rescan_if_stale_h": 4,
      "target_score_min": 0.25
    },
    "attack": {
      "min_profit_ratio": 1.6,
      "min_win_probability": 0.85,
      "min_net_profit_metal_equiv": 150000,
      "recycler_followup": "always_send_if_debris_metal_equiv>=30000",
      "max_fleet_committed_pct": 0.8
    },
    "fleetsave": {
      "trigger": "incoming_hostile_eta_min<=15_and_attacker_power_ratio>=0.55",
      "lead_time_min": 4,
      "method": "deploy_slow_speed_or_moon_phalanx_dodge",
      "recall_after_impact_min": 2,
      "save_cargo_pct": 1.0
    },
    "personality": {
      "aggression": 0.7,
      "risk_tolerance": 0.65,
      "loyalty": 0.6,
      "greed": 0.55
    }
  },
  "raider": {
    "name_vi": "Cướp Biển",
    "spend_weights": {
      "mines": 0.1,
      "energy": 0.06,
      "storage": 0.04,
      "facilities": 0.07,
      "research": 0.12,
      "ships": 0.42,
      "defense": 0.03,
      "lifeforms": 0.16
    },
    "espionage": {
      "probes_per_target": 5,
      "scan_cadence_min": 25,
      "rescan_if_stale_h": 3,
      "target_score_min": 0.18
    },
    "attack": {
      "min_profit_ratio": 1.35,
      "min_win_probability": 0.78,
      "min_net_profit_metal_equiv": 75000,
      "recycler_followup": "send_if_debris_metal_equiv>=20000_and_no_hostile_phalanx",
      "max_fleet_committed_pct": 0.9
    },
    "fleetsave": {
      "trigger": "incoming_hostile_eta_min<=12_and_attacker_power_ratio>=0.45",
      "lead_time_min": 3,
      "method": "harvest_debris_field_slow_fleetsave",
      "recall_after_impact_min": 1,
      "save_cargo_pct": 1.0
    },
    "personality": {
      "aggression": 0.9,
      "risk_tolerance": 0.85,
      "loyalty": 0.35,
      "greed": 0.9
    }
  }
}
```

### Quy tắc chung
- **Espionage:** chỉ scan mục tiêu trong tầm phalanx/sensor hoặc đã biết tọa độ; điểm mục tiêu = tài nguyên ước tính / (phòng thủ + hạm đội ước tính). Scan lại khi dữ liệu cũ hơn `rescan_if_stale_h`.
- **Attack:** chỉ tấn công khi `expected_loot / expected_losses ≥ min_profit_ratio` **và** `win_probability ≥ min_win_probability` **và** lợi nhuận ròng ≥ ngưỡng; mô phỏng trận đánh bằng combat simulator nội bộ (Monte Carlo 30 lần, lấy trung vị).
- **Recycler follow-up:** gửi recycler sao cho tới sau impact 1–10 phút tùy archetype; hủy nếu phalanx địch xuất hiện trên đường về.
- **Fleet Save:** khi phát hiện hạm đội thù địch đang tới và thỏa `trigger`, bot dispatch fleet + cargo theo `method` trước impact `lead_time_min` phút; recall sau impact. Không fleetsave nếu phòng thủ + ACS đồng minh đủ thắng (win_probability phòng thủ ≥ 0.8) — trừ Raider/Fleeter ưu tiên bảo toàn fleet.
- **Chống kẹt:** nếu tài nguyên vượt 90% kho chứa, ép chi tiêu vào hạng mục weight cao nhất khả thi; nếu năng lượng âm, ưu tiên energy bất kể weight.

### Difficulty (không cheat tài nguyên)
```json
{
  "easy": {
    "decision_tick_min": [
      45,
      90
    ],
    "espionage_accuracy": 0.65,
    "profit_estimate_error_pct": 25,
    "fleetsave_reaction_probability": 0.45,
    "fleetsave_lead_time_multiplier": 0.6,
    "coordination": "solo_only",
    "resource_bonus": 0
  },
  "normal": {
    "decision_tick_min": [
      20,
      45
    ],
    "espionage_accuracy": 0.85,
    "profit_estimate_error_pct": 12,
    "fleetsave_reaction_probability": 0.75,
    "fleetsave_lead_time_multiplier": 1.0,
    "coordination": "acs_defend_allies",
    "resource_bonus": 0
  },
  "hard": {
    "decision_tick_min": [
      8,
      20
    ],
    "espionage_accuracy": 0.97,
    "profit_estimate_error_pct": 4,
    "fleetsave_reaction_probability": 0.95,
    "fleetsave_lead_time_multiplier": 1.4,
    "coordination": "acs_attack_and_defend_with_timing",
    "resource_bonus": 0
  }
}
```

Độ khó chỉ đổi nhịp ra quyết định, độ chính xác thông tin và phản xạ fleetsave/phối hợp ACS. `resource_bonus = 0` ở mọi mức.

## 2. Diplomacy & Alliance

Quan hệ `relation ∈ [-100, +100]`, clamp sau mỗi sự kiện, decay 1 điểm/ngày về 0. Ngưỡng: `≤-60` thù địch/có thể tuyên chiến, `-59..-20` lạnh nhạt, `-19..+19` trung lập, `+20..+59` thân thiện, `≥+60` đồng minh tin cậy.

### Relation modifiers
```json
{
  "espionage_detected": -4,
  "espionage_detected_repeat_within_24h": -8,
  "attack_launched": -15,
  "attack_won_by_bot": -10,
  "attack_lost_by_bot": -20,
  "planet_destroyed_or_moon_destruction_attempt": -40,
  "trade_accepted": 6,
  "trade_completed_fair": 4,
  "tribute_paid": 10,
  "tribute_demanded": -8,
  "nap_signed": 15,
  "nap_broken": -50,
  "alliance_joined": 20,
  "acs_defense_helped": 18,
  "acs_attack_helped": 14,
  "acs_request_ignored": -6,
  "gift_sent_no_strings": 5,
  "war_declared": -35,
  "daily_decay_toward_0": 1,
  "clamp": [
    -100,
    100
  ]
}
```

### Decision formulas
- **NAP accept:** `relation ≥ -10 AND relative_power = bot_power/player_power ≥ 0.5 AND NOT recently_attacked_by_player(48h)`; nếu `relation ≥ +30` luôn accept. Bot Raider yêu cầu thêm `relation ≥ +10`.
- **Alliance invite/apply:** `relation ≥ +35 AND alliance_size < cap AND archetype_compatibility ≥ 0.5` (Miner/Turtle tương thích cao, Raider thấp với Turtle); leader bot duyệt theo đa số thành viên có relation ≥ +20 với ứng viên.
- **Trade accept:** `value_received / value_given ≥ fairness_floor` với floor: Miner 0.95, Turtle 1.0, Fleeter 1.05, Raider 1.15; cộng bonus `+0.001 × relation` vào tỉ lệ chấp nhận. Tỉ giá quy đổi mặc định metal:crystal:deuterium = 3:2:1.
- **Tribute demand (bot đòi):** đòi khi `relative_power ≥ 1.8 AND relation ≤ +10`, lượng đòi = 5–15% sản lượng ngày của mục tiêu. **Tribute accept (bot trả):** trả khi `demander_power / bot_power ≥ 2.0 AND tribute ≤ 20% dự trữ AND win_probability_phòng_thủ < 0.35`; Turtle gần như không bao giờ trả (ngưỡng power ≥ 3.5), Miner trả sớm nhất (≥1.6).
- **ACS Defend request:** đồng minh accept khi `relation ≥ +25 AND ETA_kịp AND fleet_rủi_ro ≤ 40% tổng fleet`; Miner/Turtle gửi tối đa 30%, Fleeter 70%.
- **ACS Attack request:** accept khi `relation ≥ +40 AND profit_ratio_chung ≥ archetype.min_profit_ratio × 0.9 AND phần chia loot theo đóng góp fleet`.
- **War declaration:** khi `relation ≤ -60` hoặc bị phá NAP; kết thúc chiến tranh khi relation hồi trên -30 qua cống phẩm/thương mại hoặc sau 7 ngày không giao tranh.

### Pre-formed Bot Alliances (universe creation)
```json
[
  {
    "tag": "LUA",
    "name": "Liên Minh Lò Lửa",
    "theme": "Miner industrial bloc",
    "members": {
      "miner": 4,
      "turtle": 2,
      "fleeter": 1,
      "raider": 0
    },
    "stance": "defensive_trade"
  },
  {
    "tag": "THAN",
    "name": "Thần Phong Hạm",
    "theme": "Fleeter honor fleet",
    "members": {
      "miner": 1,
      "turtle": 0,
      "fleeter": 4,
      "raider": 1
    },
    "stance": "acs_attack"
  },
  {
    "tag": "DA",
    "name": "Pháo Đài Đá",
    "theme": "Turtle fortress pact",
    "members": {
      "miner": 2,
      "turtle": 4,
      "fleeter": 0,
      "raider": 0
    },
    "stance": "fortress_nap"
  },
  {
    "tag": "BAO",
    "name": "Bão Đêm",
    "theme": "Raider free captains",
    "members": {
      "miner": 0,
      "turtle": 0,
      "fleeter": 2,
      "raider": 4
    },
    "stance": "opportunistic_war"
  },
  {
    "tag": "SINH",
    "name": "Hội Sinh Tồn",
    "theme": "Lifeforms research commune",
    "members": {
      "miner": 2,
      "turtle": 1,
      "fleeter": 1,
      "raider": 1
    },
    "stance": "research_trade"
  }
]
```

Mỗi liên minh preset chiếm 5–7 bot trong tổng 20–30 bot; bot còn lại độc lập và có thể gia nhập/rời liên minh theo formula trên. Quan hệ nội bộ liên minh khởi tạo +50, giữa các liên minh đối địch (THAN–BAO, LUA–BAO) khởi tạo -30.

## 3. Vietnamese Diplomacy Message Templates (104)

Placeholder hỗ trợ: `{playerName}`, `{botName}`, `{planetName}`, `{metal}`, `{crystal}`, `{deuterium}`. Chọn ngẫu nhiên có trọng số, tránh lặp lại template vừa dùng trong 5 tin nhắn gần nhất của cùng bot.

```json
{
  "miner": {
    "espionage_caught": [
      "Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. {playerName}, tàu do thám của ngươi vừa bị bắt trên {planetName}. Đừng thử lại.",
      "{playerName}, ta thấy bóng tàu của ngươi quanh {planetName}. Tài nguyên là máu của đế chế này — lần sau sẽ có hậu quả. — {botName}"
    ],
    "under_attack": [
      "{playerName}, hạm đội của ngươi đang tiến về {planetName}! Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Ta sẽ không ngồi yên.",
      "Báo động đỏ tại {planetName}! Tài nguyên là máu của đế chế này. {playerName}, ngươi đã chọn sai mục tiêu. — {botName}"
    ],
    "won_battle": [
      "Trận chiến tại {planetName} đã kết thúc, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Hãy rút kinh nghiệm.",
      "{playerName}, ngươi để lại mảnh vỡ quanh {planetName}. Tài nguyên là máu của đế chế này — cảm ơn vì bài học. — {botName}"
    ],
    "lost_battle": [
      "Ngươi thắng trận này tại {planetName}, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Ta sẽ trở lại mạnh hơn.",
      "{planetName} đã chịu tổn thất, {playerName}. Tài nguyên là máu của đế chế này, nhưng món nợ này chưa xóa. — {botName}"
    ],
    "nap_accept": [
      "Ta chấp nhận hiệp ước không xâm phạm, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Hãy giữ lời.",
      "Được, {playerName}, NAP có hiệu lực từ nay. Tài nguyên là máu của đế chế này. Đừng phá vỡ nó. — {botName}"
    ],
    "nap_reject": [
      "Ta từ chối NAP, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Chưa đủ tin tưởng.",
      "Không, {playerName}. Tài nguyên là máu của đế chế này. Hành động của ngươi chưa xứng với một hiệp ước. — {botName}"
    ],
    "alliance_join": [
      "Chào mừng {playerName} đến với liên minh! Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Cùng nhau ta mạnh hơn.",
      "{playerName}, từ nay chúng ta là đồng minh. Tài nguyên là máu của đế chế này. Hãy phối hợp khi cần ACS. — {botName}"
    ],
    "trade_accept": [
      "Chấp nhận trao đổi: {metal} kim loại, {crystal} tinh thể, {deuterium} deuterium. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu, {playerName}.",
      "Thỏa thuận xong, {playerName}. Hàng sẽ tới {planetName}. Tài nguyên là máu của đế chế này. — {botName}"
    ],
    "trade_reject": [
      "Giá chưa hợp lý, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Hãy đề nghị lại công bằng hơn.",
      "Ta từ chối thương vụ này. Tài nguyên là máu của đế chế này. {metal} kim loại là chưa đủ, {playerName}. — {botName}"
    ],
    "tribute_accept": [
      "Được, ta sẽ gửi cống phẩm {metal} kim loại và {crystal} tinh thể, {playerName}. Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu.",
      "Cống phẩm sẽ tới {planetName}. Tài nguyên là máu của đế chế này. Mong ngươi giữ yên, {playerName}. — {botName}"
    ],
    "tribute_reject": [
      "Không cống phẩm nào hết, {playerName}! Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Muốn lấy thì tự đến mà lấy.",
      "Ta không quỳ gối vì {metal} kim loại. Tài nguyên là máu của đế chế này, {playerName}. — {botName}"
    ],
    "acs_defend_coming": [
      "Đồng minh {playerName}, hạm đội ACS của ta đang tới {planetName}! Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Giữ vững!",
      "Ta đến phòng thủ cùng ngươi tại {planetName}, {playerName}. Tài nguyên là máu của đế chế này. — {botName}"
    ],
    "war_declared": [
      "{playerName}, từ giờ chúng ta có chiến tranh! Mỏ của tôi vẫn đang chạy, nhưng tôi không mù đâu. Chuẩn bị đi.",
      "Tuyên chiến với {playerName}! Tài nguyên là máu của đế chế này. {planetName} sẽ là chiến trường đầu tiên. — {botName}"
    ]
  },
  "turtle": {
    "espionage_caught": [
      "Tường thành của tôi đã nghe thấy rồi. {playerName}, tàu do thám của ngươi vừa bị bắt trên {planetName}. Đừng thử lại.",
      "{playerName}, ta thấy bóng tàu của ngươi quanh {planetName}. Pháo đài này không dễ lung lay — lần sau sẽ có hậu quả. — {botName}"
    ],
    "under_attack": [
      "{playerName}, hạm đội của ngươi đang tiến về {planetName}! Tường thành của tôi đã nghe thấy rồi. Ta sẽ không ngồi yên.",
      "Báo động đỏ tại {planetName}! Pháo đài này không dễ lung lay. {playerName}, ngươi đã chọn sai mục tiêu. — {botName}"
    ],
    "won_battle": [
      "Trận chiến tại {planetName} đã kết thúc, {playerName}. Tường thành của tôi đã nghe thấy rồi. Hãy rút kinh nghiệm.",
      "{playerName}, ngươi để lại mảnh vỡ quanh {planetName}. Pháo đài này không dễ lung lay — cảm ơn vì bài học. — {botName}"
    ],
    "lost_battle": [
      "Ngươi thắng trận này tại {planetName}, {playerName}. Tường thành của tôi đã nghe thấy rồi. Ta sẽ trở lại mạnh hơn.",
      "{planetName} đã chịu tổn thất, {playerName}. Pháo đài này không dễ lung lay, nhưng món nợ này chưa xóa. — {botName}"
    ],
    "nap_accept": [
      "Ta chấp nhận hiệp ước không xâm phạm, {playerName}. Tường thành của tôi đã nghe thấy rồi. Hãy giữ lời.",
      "Được, {playerName}, NAP có hiệu lực từ nay. Pháo đài này không dễ lung lay. Đừng phá vỡ nó. — {botName}"
    ],
    "nap_reject": [
      "Ta từ chối NAP, {playerName}. Tường thành của tôi đã nghe thấy rồi. Chưa đủ tin tưởng.",
      "Không, {playerName}. Pháo đài này không dễ lung lay. Hành động của ngươi chưa xứng với một hiệp ước. — {botName}"
    ],
    "alliance_join": [
      "Chào mừng {playerName} đến với liên minh! Tường thành của tôi đã nghe thấy rồi. Cùng nhau ta mạnh hơn.",
      "{playerName}, từ nay chúng ta là đồng minh. Pháo đài này không dễ lung lay. Hãy phối hợp khi cần ACS. — {botName}"
    ],
    "trade_accept": [
      "Chấp nhận trao đổi: {metal} kim loại, {crystal} tinh thể, {deuterium} deuterium. Tường thành của tôi đã nghe thấy rồi, {playerName}.",
      "Thỏa thuận xong, {playerName}. Hàng sẽ tới {planetName}. Pháo đài này không dễ lung lay. — {botName}"
    ],
    "trade_reject": [
      "Giá chưa hợp lý, {playerName}. Tường thành của tôi đã nghe thấy rồi. Hãy đề nghị lại công bằng hơn.",
      "Ta từ chối thương vụ này. Pháo đài này không dễ lung lay. {metal} kim loại là chưa đủ, {playerName}. — {botName}"
    ],
    "tribute_accept": [
      "Được, ta sẽ gửi cống phẩm {metal} kim loại và {crystal} tinh thể, {playerName}. Tường thành của tôi đã nghe thấy rồi.",
      "Cống phẩm sẽ tới {planetName}. Pháo đài này không dễ lung lay. Mong ngươi giữ yên, {playerName}. — {botName}"
    ],
    "tribute_reject": [
      "Không cống phẩm nào hết, {playerName}! Tường thành của tôi đã nghe thấy rồi. Muốn lấy thì tự đến mà lấy.",
      "Ta không quỳ gối vì {metal} kim loại. Pháo đài này không dễ lung lay, {playerName}. — {botName}"
    ],
    "acs_defend_coming": [
      "Đồng minh {playerName}, hạm đội ACS của ta đang tới {planetName}! Tường thành của tôi đã nghe thấy rồi. Giữ vững!",
      "Ta đến phòng thủ cùng ngươi tại {planetName}, {playerName}. Pháo đài này không dễ lung lay. — {botName}"
    ],
    "war_declared": [
      "{playerName}, từ giờ chúng ta có chiến tranh! Tường thành của tôi đã nghe thấy rồi. Chuẩn bị đi.",
      "Tuyên chiến với {playerName}! Pháo đài này không dễ lung lay. {planetName} sẽ là chiến trường đầu tiên. — {botName}"
    ]
  },
  "fleeter": {
    "espionage_caught": [
      "Hạm đội của tôi đã rời cảng. {playerName}, tàu do thám của ngươi vừa bị bắt trên {planetName}. Đừng thử lại.",
      "{playerName}, ta thấy bóng tàu của ngươi quanh {planetName}. Tốc độ và thời điểm quyết định tất cả — lần sau sẽ có hậu quả. — {botName}"
    ],
    "under_attack": [
      "{playerName}, hạm đội của ngươi đang tiến về {planetName}! Hạm đội của tôi đã rời cảng. Ta sẽ không ngồi yên.",
      "Báo động đỏ tại {planetName}! Tốc độ và thời điểm quyết định tất cả. {playerName}, ngươi đã chọn sai mục tiêu. — {botName}"
    ],
    "won_battle": [
      "Trận chiến tại {planetName} đã kết thúc, {playerName}. Hạm đội của tôi đã rời cảng. Hãy rút kinh nghiệm.",
      "{playerName}, ngươi để lại mảnh vỡ quanh {planetName}. Tốc độ và thời điểm quyết định tất cả — cảm ơn vì bài học. — {botName}"
    ],
    "lost_battle": [
      "Ngươi thắng trận này tại {planetName}, {playerName}. Hạm đội của tôi đã rời cảng. Ta sẽ trở lại mạnh hơn.",
      "{planetName} đã chịu tổn thất, {playerName}. Tốc độ và thời điểm quyết định tất cả, nhưng món nợ này chưa xóa. — {botName}"
    ],
    "nap_accept": [
      "Ta chấp nhận hiệp ước không xâm phạm, {playerName}. Hạm đội của tôi đã rời cảng. Hãy giữ lời.",
      "Được, {playerName}, NAP có hiệu lực từ nay. Tốc độ và thời điểm quyết định tất cả. Đừng phá vỡ nó. — {botName}"
    ],
    "nap_reject": [
      "Ta từ chối NAP, {playerName}. Hạm đội của tôi đã rời cảng. Chưa đủ tin tưởng.",
      "Không, {playerName}. Tốc độ và thời điểm quyết định tất cả. Hành động của ngươi chưa xứng với một hiệp ước. — {botName}"
    ],
    "alliance_join": [
      "Chào mừng {playerName} đến với liên minh! Hạm đội của tôi đã rời cảng. Cùng nhau ta mạnh hơn.",
      "{playerName}, từ nay chúng ta là đồng minh. Tốc độ và thời điểm quyết định tất cả. Hãy phối hợp khi cần ACS. — {botName}"
    ],
    "trade_accept": [
      "Chấp nhận trao đổi: {metal} kim loại, {crystal} tinh thể, {deuterium} deuterium. Hạm đội của tôi đã rời cảng, {playerName}.",
      "Thỏa thuận xong, {playerName}. Hàng sẽ tới {planetName}. Tốc độ và thời điểm quyết định tất cả. — {botName}"
    ],
    "trade_reject": [
      "Giá chưa hợp lý, {playerName}. Hạm đội của tôi đã rời cảng. Hãy đề nghị lại công bằng hơn.",
      "Ta từ chối thương vụ này. Tốc độ và thời điểm quyết định tất cả. {metal} kim loại là chưa đủ, {playerName}. — {botName}"
    ],
    "tribute_accept": [
      "Được, ta sẽ gửi cống phẩm {metal} kim loại và {crystal} tinh thể, {playerName}. Hạm đội của tôi đã rời cảng.",
      "Cống phẩm sẽ tới {planetName}. Tốc độ và thời điểm quyết định tất cả. Mong ngươi giữ yên, {playerName}. — {botName}"
    ],
    "tribute_reject": [
      "Không cống phẩm nào hết, {playerName}! Hạm đội của tôi đã rời cảng. Muốn lấy thì tự đến mà lấy.",
      "Ta không quỳ gối vì {metal} kim loại. Tốc độ và thời điểm quyết định tất cả, {playerName}. — {botName}"
    ],
    "acs_defend_coming": [
      "Đồng minh {playerName}, hạm đội ACS của ta đang tới {planetName}! Hạm đội của tôi đã rời cảng. Giữ vững!",
      "Ta đến phòng thủ cùng ngươi tại {planetName}, {playerName}. Tốc độ và thời điểm quyết định tất cả. — {botName}"
    ],
    "war_declared": [
      "{playerName}, từ giờ chúng ta có chiến tranh! Hạm đội của tôi đã rời cảng. Chuẩn bị đi.",
      "Tuyên chiến với {playerName}! Tốc độ và thời điểm quyết định tất cả. {planetName} sẽ là chiến trường đầu tiên. — {botName}"
    ]
  },
  "raider": {
    "espionage_caught": [
      "Ha, thú vị đấy. {playerName}, tàu do thám của ngươi vừa bị bắt trên {planetName}. Đừng thử lại.",
      "{playerName}, ta thấy bóng tàu của ngươi quanh {planetName}. Kho báu không tự đến với kẻ nhát gan — lần sau sẽ có hậu quả. — {botName}"
    ],
    "under_attack": [
      "{playerName}, hạm đội của ngươi đang tiến về {planetName}! Ha, thú vị đấy. Ta sẽ không ngồi yên.",
      "Báo động đỏ tại {planetName}! Kho báu không tự đến với kẻ nhát gan. {playerName}, ngươi đã chọn sai mục tiêu. — {botName}"
    ],
    "won_battle": [
      "Trận chiến tại {planetName} đã kết thúc, {playerName}. Ha, thú vị đấy. Hãy rút kinh nghiệm.",
      "{playerName}, ngươi để lại mảnh vỡ quanh {planetName}. Kho báu không tự đến với kẻ nhát gan — cảm ơn vì bài học. — {botName}"
    ],
    "lost_battle": [
      "Ngươi thắng trận này tại {planetName}, {playerName}. Ha, thú vị đấy. Ta sẽ trở lại mạnh hơn.",
      "{planetName} đã chịu tổn thất, {playerName}. Kho báu không tự đến với kẻ nhát gan, nhưng món nợ này chưa xóa. — {botName}"
    ],
    "nap_accept": [
      "Ta chấp nhận hiệp ước không xâm phạm, {playerName}. Ha, thú vị đấy. Hãy giữ lời.",
      "Được, {playerName}, NAP có hiệu lực từ nay. Kho báu không tự đến với kẻ nhát gan. Đừng phá vỡ nó. — {botName}"
    ],
    "nap_reject": [
      "Ta từ chối NAP, {playerName}. Ha, thú vị đấy. Chưa đủ tin tưởng.",
      "Không, {playerName}. Kho báu không tự đến với kẻ nhát gan. Hành động của ngươi chưa xứng với một hiệp ước. — {botName}"
    ],
    "alliance_join": [
      "Chào mừng {playerName} đến với liên minh! Ha, thú vị đấy. Cùng nhau ta mạnh hơn.",
      "{playerName}, từ nay chúng ta là đồng minh. Kho báu không tự đến với kẻ nhát gan. Hãy phối hợp khi cần ACS. — {botName}"
    ],
    "trade_accept": [
      "Chấp nhận trao đổi: {metal} kim loại, {crystal} tinh thể, {deuterium} deuterium. Ha, thú vị đấy, {playerName}.",
      "Thỏa thuận xong, {playerName}. Hàng sẽ tới {planetName}. Kho báu không tự đến với kẻ nhát gan. — {botName}"
    ],
    "trade_reject": [
      "Giá chưa hợp lý, {playerName}. Ha, thú vị đấy. Hãy đề nghị lại công bằng hơn.",
      "Ta từ chối thương vụ này. Kho báu không tự đến với kẻ nhát gan. {metal} kim loại là chưa đủ, {playerName}. — {botName}"
    ],
    "tribute_accept": [
      "Được, ta sẽ gửi cống phẩm {metal} kim loại và {crystal} tinh thể, {playerName}. Ha, thú vị đấy.",
      "Cống phẩm sẽ tới {planetName}. Kho báu không tự đến với kẻ nhát gan. Mong ngươi giữ yên, {playerName}. — {botName}"
    ],
    "tribute_reject": [
      "Không cống phẩm nào hết, {playerName}! Ha, thú vị đấy. Muốn lấy thì tự đến mà lấy.",
      "Ta không quỳ gối vì {metal} kim loại. Kho báu không tự đến với kẻ nhát gan, {playerName}. — {botName}"
    ],
    "acs_defend_coming": [
      "Đồng minh {playerName}, hạm đội ACS của ta đang tới {planetName}! Ha, thú vị đấy. Giữ vững!",
      "Ta đến phòng thủ cùng ngươi tại {planetName}, {playerName}. Kho báu không tự đến với kẻ nhát gan. — {botName}"
    ],
    "war_declared": [
      "{playerName}, từ giờ chúng ta có chiến tranh! Ha, thú vị đấy. Chuẩn bị đi.",
      "Tuyên chiến với {playerName}! Kho báu không tự đến với kẻ nhát gan. {planetName} sẽ là chiến trường đầu tiên. — {botName}"
    ]
  }
}
```
