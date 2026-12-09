import { BotArchetype, LifeformRace } from '../types/game';

export interface PresetAllianceDef {
  id: string;
  tag: string;
  name: string;
  description: string;
  preferredArchetypes: BotArchetype[];
  preferredRaces: LifeformRace[];
}

export const PRESET_ALLIANCES: PresetAllianceDef[] = [
  {
    id: 'ally_iron',
    tag: 'IRON',
    name: 'Liên Minh Thiết Giáp',
    description:
      'Tập hợp các đế chế khai khoáng và phòng thủ kiên cố. Ưu tiên giao thương công bằng, hiệp ước hòa bình và chi viện ACS khi thành viên bị tập kích.',
    preferredArchetypes: ['miner', 'turtle'],
    preferredRaces: ['rocktal', 'humans'],
  },
  {
    id: 'ally_nova',
    tag: 'NOVA',
    name: 'Hạm Đội Hắc Tinh',
    description:
      'Liên minh của những đô đốc hiếu chiến nhất thiên hà. Săn lùng bãi mảnh vỡ, tổ chức liên kích ACS và áp đặt quyền lực tuyệt đối trên quỹ đạo.',
    preferredArchetypes: ['fleeter', 'raider'],
    preferredRaces: ['mechas', 'humans'],
  },
  {
    id: 'ally_astr',
    tag: 'ASTR',
    name: 'Hội Đồng Thiên Hà',
    description:
      'Tổ chức khoa học, thám hiểm và ngoại giao trung lập. Chào đón các nhà thám hiểm và thương nhân cùng chia sẻ tri thức liên sao.',
    preferredArchetypes: ['miner', 'fleeter'],
    preferredRaces: ['kaelesh', 'humans'],
  },
  {
    id: 'ally_aegs',
    tag: 'AEGS',
    name: 'Pháo Đài Vĩnh Cửu',
    description:
      'Bất khả xâm phạm trước mọi cơn bão hạm đội. Các thành viên cam kết bảo vệ lẫn nhau bằng hệ thống pháo đài plasma và hạm đội trực chiến.',
    preferredArchetypes: ['turtle', 'miner'],
    preferredRaces: ['rocktal', 'mechas'],
  },
];

export type DiplomacyEvent =
  | 'espionage_caught'
  | 'under_attack'
  | 'won_battle'
  | 'lost_battle'
  | 'nap_accept'
  | 'nap_reject'
  | 'alliance_join'
  | 'alliance_reject'
  | 'trade_accept'
  | 'trade_reject'
  | 'tribute_accept'
  | 'tribute_reject'
  | 'acs_defend_coming'
  | 'war_declared'
  | 'chat_reply';

export const DIPLOMACY_TEMPLATES: Record<BotArchetype, Record<DiplomacyEvent, string[]>> = {
  miner: {
    espionage_caught: [
      'Chào {playerName}, radar của {planetName} vừa phát hiện tàu do thám của ngài. Tôi chỉ là người khai khoáng hòa bình, mong ngài đừng động binh.',
      '{playerName}, tàu do thám của ngài đã làm gián đoạn dây chuyền mỏ tại {planetName}. Nếu cần trao đổi tài nguyên, hãy nhắn tin thay vì rình mò!',
      'Tôi đã ghi nhận tín hiệu do thám từ đế chế {playerName}. {botName} không muốn chiến tranh, nhưng kho hàng của tôi không dễ cướp đâu.',
    ],
    under_attack: [
      'Cảnh báo {playerName}! Hạm đội của ngài đang lao về {planetName}! Tôi đã kích hoạt lệnh rút tài nguyên và báo động tới các đồng minh!',
      'Thật đáng thất vọng, {playerName}. {botName} luôn giữ trung lập mà ngài lại tấn công {planetName}. Ngài sẽ chẳng thu được bao nhiêu ngoài sự thù hận.',
      'Dừng ngay cuộc tấn công vào {planetName}, {playerName}! Hạm đội vận tải của tôi đang thực hiện Fleet Save rồi.',
    ],
    won_battle: [
      'Hệ thống phòng thủ tại {planetName} đã đẩy lùi cuộc tập kích của {playerName}. Hãy coi đây là lời cảnh cáo lịch sự từ {botName}.',
      'Kinh tế vững mạnh tạo nên lớp giáp kiên cố. Cảm ơn đống mảnh vỡ ngài để lại ngoài quỹ đạo {planetName}, {playerName}!',
    ],
    lost_battle: [
      '{playerName}, ngài đã cướp đi thành quả lao động ở {planetName}. {botName} sẽ ghi nhớ món nợ này và tăng cường phòng thủ gấp đôi.',
      'Trận đánh tại {planetName} khiến mỏ của tôi thiệt hại nặng. Đừng nghĩ ngài có thể cướp bóc mãi không bị trừng phạt, {playerName}.',
    ],
    nap_accept: [
      'Tuyệt vời, {playerName}! {botName} hoàn toàn đồng ý ký Hiệp ước Không xâm phạm (NAP). Hòa bình là nền tảng của thịnh vượng.',
      'Chấp thuận NAP với {playerName}. Từ nay biên giới giữa chúng ta sẽ yên bình để tập trung phát triển khai khoáng.',
      'Một đề nghị sáng suốt! {botName} chính thức phê chuẩn Hiệp ước Hòa bình cùng đế chế {playerName}.',
    ],
    nap_reject: [
      'Xin lỗi {playerName}, {botName} chưa thể tin tưởng ngài vào lúc này. Hãy chứng tỏ thiện chí qua giao thương trước khi bàn chuyện NAP.',
      'Hội đồng kinh tế của tôi vừa bác bỏ đề xuất NAP từ {playerName}. Quá khứ hành quân của ngài khiến chúng tôi lo ngại.',
    ],
    alliance_join: [
      'Chào mừng {playerName} gia nhập liên minh cùng {botName}! Hãy cùng xây dựng đế chế kinh tế hùng mạnh nhất thiên hà.',
      'Rất hân hạnh được sát cánh bên {playerName}. Mọi tuyến giao thương và hỗ trợ phòng thủ đã mở khóa cho ngài!',
    ],
    alliance_reject: [
      'Rất tiếc {playerName}, liên minh của {botName} đang ưu tiên những thành viên có uy tín ngoại giao cao hơn. Hẹn ngài dịp khác.',
      'Đề nghị liên minh của {playerName} tạm thời chưa được phê duyệt. Hãy cải thiện quan hệ với chúng tôi trước nhé.',
    ],
    trade_accept: [
      'Giao dịch hoàn tất! {botName} đã chuyển tàu vận tải trao đổi {metal} Kim loại, {crystal} Tinh thể và {deuterium} Deuterium với {playerName}.',
      'Thỏa thuận rất công bằng, {playerName}! Hàng hóa đã rời cảng {planetName}. Mong được hợp tác lâu dài.',
      'Chấp nhận thương vụ! Đối tác uy tín như {playerName} luôn được ưu tiên tại kho hàng của {botName}.',
    ],
    trade_reject: [
      'Tỷ giá này không có lợi cho các mỏ của tôi, {playerName}. {botName} xin từ chối thương vụ lần này.',
      'Kho dự trữ tại {planetName} hiện chưa sẵn sàng đáp ứng yêu cầu trao đổi của {playerName}. Xin hẹn lần sau.',
    ],
    tribute_accept: [
      'Để tránh đổ máu vô ích tại {planetName}, {botName} chấp nhận cống nạp {metal} Kim loại, {crystal} Tinh thể và {deuterium} Deuterium cho {playerName}.',
      'Ngài thắng rồi, {playerName}. Hãy nhận lấy {metal} M / {crystal} C / {deuterium} D và để yên cho các công nhân của tôi làm việc.',
    ],
    tribute_reject: [
      'Dù là thương nhân, {botName} cũng không bao giờ cúi đầu trước sự tống tiền của {playerName}! Muốn lấy tài nguyên thì tự đến mà thử!',
      'Đòi cống nạp sao, {playerName}? Hệ thống phòng thủ của {planetName} sẽ là câu trả lời duy nhất ngài nhận được.',
    ],
    acs_defend_coming: [
      'Giữ vững phòng tuyến nhé {playerName}! Hạm đội hộ tống của {botName} đã xuất kích ACS Defend tới chi viện cho ngài!',
      'Đồng minh không bao giờ bỏ rơi nhau! {botName} đang điều phi đội tiếp viện bay tới bảo vệ hành tinh của {playerName} ngay lập tức.',
    ],
    war_declared: [
      'Ngài đã ép một đế chế hòa bình phải cầm vũ khí, {playerName}! {botName} chính thức tuyên chiến và phong tỏa mọi giao thương!',
      'Hết đường thương lượng rồi, {playerName}. Toàn bộ tài nguyên từ mỏ của {botName} từ nay sẽ dồn để đóng chiến hạm chống lại ngài!',
    ],
    chat_reply: [
      'Chào chỉ huy {playerName}, sản lượng mỏ dạo này thế nào? Nếu thừa Deuterium hay Tinh thể, hãy đề nghị giao thương với {botName} nhé!',
      'Thiên hà luôn đầy biến động, {playerName}. Giữ quan hệ tốt với các thương nhân như {botName} luôn là nước đi khôn ngoan.',
    ],
  },

  fleeter: {
    espionage_caught: [
      'Ồ, {playerName} dám phái tàu do thám vào quỹ đạo {planetName} sao? Coi chừng hạm đội chủ lực của {botName} ghé thăm lại đấy!',
      'Cảm biến quân sự đã khóa mục tiêu tàu do thám của {playerName}. Đừng đùa với lửa nếu ngài chưa sẵn sàng mất sạch hạm đội.',
      'Tàu do thám của ngài vừa bị phát hiện tại {planetName}, {playerName}. {botName} đánh giá cao sự táo bạo — hoặc ngây thơ — của ngài.',
    ],
    under_attack: [
      'Hấp dẫn đấy, {playerName}! Ngài thực sự dám dẫn quân tấn công {planetName} sao? Hạm đội của {botName} đang cơ động đón lõng ngài!',
      'Báo động chiến đấu! {playerName} đang tiến công {planetName}. Đừng hối hận khi thấy bãi mảnh vỡ tàu của ngài phủ kín quỹ đạo!',
      'Tấn công một Đô đốc Hạm đội ngay tại căn cứ? {botName} đã khởi động Fleet Save và chuẩn bị phản công vào nhà ngài, {playerName}!',
    ],
    won_battle: [
      'Chiến thắng vang dội thuộc về {botName}! Hạm đội của {playerName} đã tan thành mảnh vỡ ngoài quỹ đạo {planetName}. Tàu tái chế của tôi đang tới dọn dẹp đây!',
      'Đẳng cấp chiến thuật đã lên tiếng! Cảm ơn chiến lợi phẩm và vinh quang ngài mang tới, {playerName}.',
    ],
    lost_battle: [
      'Khá lắm {playerName}! Ngài đã đánh bại phi đội của tôi tại {planetName}. {botName} thừa nhận tài chỉ huy của ngài — nhưng trận tái đấu sẽ sớm đến thôi.',
      'Một thất bại đau đớn tại {planetName}. Các xưởng tàu của {botName} đang hoạt động hết công suất để phục thù {playerName}!',
    ],
    nap_accept: [
      'Được thôi, {playerName}. {botName} tôn trọng thực lực của ngài và đồng ý ký Hiệp ước Không xâm phạm để hai bên rảnh tay đi săn kẻ khác.',
      'Chấp nhận NAP! Một đồng minh đáng gờm như {playerName} có lợi hơn nhiều so với một kẻ thù ngay sát sườn.',
    ],
    nap_reject: [
      'Hòa bình ư, {playerName}? Chiến hạm của {botName} được đóng để chiến đấu chứ không phải để nằm gỉ sét ở cảng!',
      '{botName} từ chối NAP với {playerName}. Trong thiên hà này, kẻ mạnh viết ra luật lệ.',
    ],
    alliance_join: [
      'Hoan nghênh chiến hữu {playerName}! Cùng {botName}, chúng ta sẽ thống trị mọi chiến trường và chia nhau những bãi mảnh vỡ béo bở nhất!',
      'Chào mừng {playerName} vào hàng ngũ! Hãy giữ động cơ luôn nóng cho các phi vụ liên kích ACS sắp tới!',
    ],
    alliance_reject: [
      'Hạm đội của ngài chưa đủ tiêu chuẩn để đứng chung chiến tuyến với {botName}, {playerName}. Hãy chứng minh bản lĩnh trên chiến trường trước!',
      'Từ chối đơn gia nhập của {playerName}. Chúng tôi chỉ tuyển những Đô đốc thực thụ.',
    ],
    trade_accept: [
      'Đồng ý đổi hàng, {playerName}! Đặc biệt là Deuterium — nhiên liệu là máu của hạm đội {botName}. Chuyến hàng {metal}M / {crystal}C / {deuterium}D đã lên đường!',
      'Thương vụ nhanh gọn! {botName} đã chuyển tài nguyên xong cho {playerName}. Có thêm Deuterium cứ gọi tôi.',
    ],
    trade_reject: [
      'Không hứng thú, {playerName}. {botName} cần giữ tài nguyên để đóng thêm Tàu Chiến Hạng Nặng và Tuần Dương Hạm.',
      'Thương vụ này quá bất lợi cho hạm đội của tôi. Hủy bỏ, {playerName}.',
    ],
    tribute_accept: [
      'Tạm chấp nhận nhượng bộ chiến thuật! {botName} gửi {metal} Kim loại, {crystal} Tinh thể và {deuterium} Deuterium cho {playerName} để bảo toàn lực lượng.',
      'Lần này ngài áp đảo hơn, {playerName}. Cầm lấy cống phẩm rồi rút quân đi, nhưng đừng chủ quan!',
    ],
    tribute_reject: [
      'Cống nạp cho {playerName} ư?! Nực cười! Hãy mang toàn bộ chiến hạm của ngài tới {planetName} mà thử cướp từ tay {botName}!',
      '{botName} thà cháy rụi giữa vũ trụ chứ không bao giờ nộp một gram Kim loại nào cho {playerName}!',
    ],
    acs_defend_coming: [
      'Bật tăng tốc tối đa! Hạm đội chủ lực của {botName} đang lao tới ACS Defend cho {playerName}. Kẻ tấn công sắp ăn đòn bất ngờ rồi!',
      'Yên tâm đi {playerName}, quân tiếp viện của {botName} đang trên đường tới tọa độ của ngài. Hãy chuẩn bị thu gom mảnh vỡ địch!',
    ],
    war_declared: [
      'Chiến tranh đã bùng nổ! {botName} chính thức tuyên bố săn lùng mọi hạm đội và hành tinh thuộc quyền {playerName}!',
      'Kèn xuất trận đã vang lên, {playerName}! Từ giờ không còn nhân nhượng nữa — hãy giữ chặt tàu của ngài nếu còn kịp!',
    ],
    chat_reply: [
      'Chào {playerName}. Radar của {botName} vừa quét thấy vài mục tiêu béo bở gần đây — ngài có đủ hạm đội để đi săn cùng không?',
      'Nhớ luôn Fleet Save trước khi rời bàn chỉ huy nhé {playerName}. Lời khuyên chân thành từ một Đô đốc kỳ cựu.',
    ],
  },

  turtle: {
    espionage_caught: [
      'Tàu do thám của {playerName} vừa lướt qua lớp khiên phòng thủ dày đặc của {planetName}. Ngài thấy hàng trăm pháo Plasma chưa?',
      'Cứ tự nhiên nhìn ngắm công sự tại {planetName} đi, {playerName}. {botName} đảm bảo bất kỳ hạm đội nào bén mảng tới sẽ hóa tro bụi.',
      'Phát hiện do thám từ {playerName}. Lời khuyên chân thành: đừng lãng phí nhiên liệu thử sức với tường thành của {botName}.',
    ],
    under_attack: [
      '{playerName} đang tấn công pháo đài {planetName} sao? Các tháp Pháo Plasma và Khiên Vòm của {botName} đã nạp đầy năng lượng đón tiếp ngài!',
      'Báo động phòng thủ tại {planetName}! Ngài đang tự đâm đầu vào bức tường thép bất khả xâm phạm của {botName}, {playerName}.',
      'Cứ tiến vào đi, {playerName}. Pháo đài {planetName} sẽ biến chiến hạm của ngài thành bãi sắt vụn!',
    ],
    won_battle: [
      'Như đã cảnh báo, bức tường phòng thủ của {botName} tại {planetName} đứng vững tuyệt đối trước {playerName}. Chúc ngài may mắn lần sau!',
      'Không một hạm đội liều lĩnh nào có thể xuyên thủng {planetName}. Hầu hết công sự của {botName} đã tự phục hồi ngay sau trận!',
    ],
    lost_battle: [
      'Không thể tin nổi... {playerName} đã xuyên thủng tuyến phòng ngự của {planetName}! {botName} sẽ dựng lại gấp ba số Pháo Plasma!',
      'Ngài đã phá hủy lớp ngoài của {planetName}, {playerName}. Nhưng một Pháo Đài thực thụ sẽ luôn tái sinh kiên cố hơn xưa.',
    ],
    nap_accept: [
      '{botName} đồng ý ký NAP với {playerName}. Không ai phải mất tàu và cũng không ai phải sửa pháo đài — quá hợp lý.',
      'Chấp thuận Hiệp ước Hòa bình cùng {playerName}. Pháo đài của tôi sẽ hạ trạng thái cảnh báo đỏ đối với hạm đội ngài.',
    ],
    nap_reject: [
      '{botName} chỉ tin vào Khiên Vòm và Pháo Gauss, không tin vào những tờ giấy hứa hẹn của {playerName}.',
      'Từ chối NAP. Nếu {playerName} không tấn công tôi, tôi cũng sẽ chẳng động đến ngài — đơn giản vậy thôi.',
    ],
    alliance_join: [
      'Chào mừng {playerName} vào vòng bảo hộ của liên minh! Cùng {botName}, chúng ta sẽ dựng nên chiến tuyến vững chắc nhất thiên hà.',
      'Đoàn kết là bức tường mạnh nhất. Rất vui khi có {playerName} gia nhập hàng ngũ phòng thủ cùng {botName}!',
    ],
    alliance_reject: [
      'Liên minh của {botName} chỉ mở cửa cho những chỉ huy đáng tin cậy. Đề nghị của {playerName} tạm bị từ chối.',
      'Rất tiếc {playerName}, chúng tôi chưa thấy sự tương đồng về chiến lược phòng thủ lâu dài với ngài.',
    ],
    trade_accept: [
      'Chấp nhận giao dịch! {botName} đã chuyển {metal} Kim loại, {crystal} Tinh thể và {deuterium} Deuterium cho {playerName}. Có thêm nguyên liệu xây pháo đài rồi!',
      'Giao dịch thông suốt, {playerName}. Kho dự trữ an toàn tại {planetName} luôn chào đón những đối tác nghiêm túc.',
    ],
    trade_reject: [
      'Không đổi đâu, {playerName}. {botName} đang cần toàn bộ số tài nguyên này để nâng cấp tuyến phòng thủ hành tinh.',
      'Đề xuất trao đổi từ {playerName} chưa hợp lý với kho dự trữ chiến lược của {botName}.',
    ],
    tribute_accept: [
      'Tính toán thiệt hại cho thấy nộp {metal} M / {crystal} C / {deuterium} D rẻ hơn là xây lại công sự. {botName} tạm chấp nhận yêu cầu của {playerName}.',
      'Được thôi {playerName}, cầm lấy tài nguyên rồi tránh xa quỹ đạo {planetName} ra.',
    ],
    tribute_reject: [
      'Ngài đòi cống nạp từ một Pháo Đài sao, {playerName}? Hài hước thật! Thử mang quân tới {planetName} xem ai mới là kẻ mất trắng!',
      'Không bao giờ! Công sự của {botName} sẵn sàng nghiền nát mọi hạm đội của {playerName} dám tiến lại gần.',
    ],
    acs_defend_coming: [
      'Khiên bảo vệ đã sẵn sàng! {botName} đang điều phi đội phòng thủ tới đóng quân ACS Defend tại hành tinh của {playerName}!',
      'Đừng lo {playerName}, quân chi viện của {botName} đang tới củng cố hàng phòng ngự cho ngài ngay lập tức!',
    ],
    war_declared: [
      'Ngài muốn chiến tranh với {botName}, {playerName}? Vậy hãy chuẩn bị tinh thần đối mặt với tên lửa liên hành tinh và pháo đài thép!',
      'Tuyên chiến chính thức được xác nhận! Mọi kênh ngoại giao với {playerName} đã bị đóng băng hoàn toàn.',
    ],
    chat_reply: [
      'An toàn là trên hết, {playerName}. Một lớp Pháo Plasma dày tại nhà giúp ngài ngủ ngon mỗi đêm — kinh nghiệm xương máu của {botName} đấy.',
      'Chào {playerName}, quỹ đạo {planetName} hôm nay vẫn yên bình tuyệt đối dưới mái vòm khiên năng lượng.',
    ],
  },

  raider: {
    espionage_caught: [
      'Haha, {playerName} đang dòm ngó căn cứ cướp biển {planetName} của {botName} à? Cẩn thận kẻo thợ săn lại biến ngài thành con mồi đấy!',
      'Tàu do thám của {playerName} vừa chạy thoát trong gang tấc khỏi {planetName}. Lần sau tôi sẽ gửi chiến hạm sang đáp lễ tận nhà!',
      'Thú vị đấy {playerName}! Ngài đang tò mò xem {botName} cất chiến lợi phẩm ở đâu sao? Tới mà lấy nếu đủ bản lĩnh!',
    ],
    under_attack: [
      'Chà, {playerName} dám đánh úp {planetName} cơ đấy! Hạm đội cơ động của {botName} đã chuồn mang theo tài nguyên rồi — chúc ngài đánh vào tường không khí!',
      'Cuộc tập kích bất ngờ hay lắm, {playerName}! Nhưng {botName} không bao giờ để mồi ngon nằm im chờ bị cướp đâu!',
      'Ngài chọc nhầm ổ ong rồi, {playerName}! Sau khi né đòn tại {planetName}, {botName} sẽ càn quét từng thuộc địa của ngài!',
    ],
    won_battle: [
      'Hahaha! Khoang hàng của {botName} đã chật cứng chiến lợi phẩm từ {playerName}! Cảm ơn vì đã tích trữ tài nguyên hộ tôi nhé!',
      'Nhanh, gọn và đẫm máu! Hạm đội {botName} vừa ghi thêm một chiến tích nữa trước {playerName}!',
    ],
    lost_battle: [
      'Chết tiệt! {playerName} đã giăng bẫy hạm đội của tôi ở {planetName}! Đừng vội mừng — {botName} sẽ quay lại đòi cả vốn lẫn lãi!',
      'Hôm nay ngài gặp may đấy {playerName}. Lần tới hạm đội đột kích của {botName} sẽ mạnh gấp đôi!',
    ],
    nap_accept: [
      'Được thôi {playerName}, tạm ký NAP nhé. Ngoài kia còn đầy mỏ giàu không phòng thủ hơn để {botName} đi cướp!',
      'Thỏa thuận hòa bình tạm thời với {playerName} đã được chốt. Miễn ngài đừng cản đường các chuyến đột kích của {botName}.',
    ],
    nap_reject: [
      'Ký hòa bình với con mồi béo bở như {playerName} ư? Không đời nào! {botName} thích tiếng nổ pháo hơn tiếng ký giấy!',
      'Bác bỏ NAP! Kho hàng của {playerName} trông quá hấp dẫn để {botName} có thể làm ngơ.',
    ],
    alliance_join: [
      'Quá đã, {playerName}! Có thêm đồng bọn máu chiến sát cánh cùng {botName}, cả thiên hà này sắp rung chuyển rồi!',
      'Chào mừng {playerName} lên tàu chiến! Chia chiến lợi phẩm công bằng, càn quét không khoan nhượng!',
    ],
    alliance_reject: [
      '{botName} chỉ đi săn cùng những kẻ tàn nhẫn nhất. {playerName} vẫn còn quá hiền để vào nhóm của tôi!',
      'Từ chối! Liên minh cướp bóc của {botName} không có chỗ cho kẻ chậm chạp.',
    ],
    trade_accept: [
      'Giao dịch chợ đen thành công! {botName} vừa gửi {metal} M / {crystal} C / {deuterium} D sang cho {playerName}. Nhớ giữ bí mật nguồn gốc lô hàng nhé!',
      'Được việc đấy {playerName}! Đổi hàng xong là tôi lại đủ nhiên liệu cho chuyến cướp đêm nay!',
    ],
    trade_reject: [
      'Giá cắt cổ thế {playerName}? {botName} thà tự mang tàu sang lấy miễn phí còn hơn đổi kiểu này!',
      'Hủy kèo! {botName} không thích bị ép giá khi buôn bán.',
    ],
    tribute_accept: [
      'Hừm, lần này hạm đội ngài đông hơn thật, {playerName}. Cầm lấy {metal} M / {crystal} C / {deuterium} D đi — {botName} biết lúc nào cần lùi bước!',
      'Đành chịu thiệt một ván vậy, {playerName}. Cống phẩm đã gửi, nhưng sổ thù vặt của {botName} vừa thêm tên ngài!',
    ],
    tribute_reject: [
      'Đòi tống tiền ngược lại cướp biển {botName} sao, {playerName}?! Đúng là chuyện cười hay nhất thiên hà hôm nay!',
      'Còn lâu nhé {playerName}! Muốn lấy tài nguyên của {botName} thì bước qua xác hạm đội đột kích của tôi trước đã!',
    ],
    acs_defend_coming: [
      'Có kẻ dám đụng vào đồng minh của {botName} à?! Hạm đội đột kích đang lao hết tốc lực sang ACS Defend cho {playerName} để bẫy ngược chúng!',
      'Giữ chân địch lại nhé {playerName}! {botName} đang ập tới nghiền nát lũ dám tấn công ngài!',
    ],
    war_declared: [
      'Tuyệt vời! {botName} chính thức tuyên bố chiến tranh toàn diện với {playerName}! Chuẩn bị đón bão chiến hạm đi là vừa!',
      'Không còn luật lệ nữa, {playerName}! Mọi hành tinh của ngài đều là mục tiêu săn đuổi ưu tiên số 1 của {botName}!',
    ],
    chat_reply: [
      'Này {playerName}, dạo này kho Kim loại của ngài đầy chưa? Hỏi thăm thuần túy thôi, {botName} không có ý đồ gì đâu... chắc thế!',
      'Thiên hà rộng lớn lắm {playerName}, hoặc là kẻ đi săn, hoặc là con mồi. {botName} chọn làm kẻ đi săn!',
    ],
  },
};

export interface DiplomacyTemplateVars {
  playerName?: string;
  botName?: string;
  planetName?: string;
  metal?: number | string;
  crystal?: number | string;
  deuterium?: number | string;
}

export function renderDiplomacyTemplate(
  archetype: BotArchetype,
  event: DiplomacyEvent,
  vars: DiplomacyTemplateVars,
  rng: () => number = Math.random
): string {
  const pool = DIPLOMACY_TEMPLATES[archetype]?.[event] ?? DIPLOMACY_TEMPLATES.miner[event];
  const idx = Math.floor(rng() * pool.length) % pool.length;
  let text = pool[idx];

  const replacements: Record<string, string> = {
    '{playerName}': String(vars.playerName ?? 'Chỉ huy'),
    '{botName}': String(vars.botName ?? 'Đế chế'),
    '{planetName}': String(vars.planetName ?? 'Hành tinh'),
    '{metal}': Number(vars.metal ?? 0).toLocaleString('vi-VN'),
    '{crystal}': Number(vars.crystal ?? 0).toLocaleString('vi-VN'),
    '{deuterium}': Number(vars.deuterium ?? 0).toLocaleString('vi-VN'),
  };

  for (const [token, val] of Object.entries(replacements)) {
    text = text.split(token).join(val);
  }
  return text;
}
