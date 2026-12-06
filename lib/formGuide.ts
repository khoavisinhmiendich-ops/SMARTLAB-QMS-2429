import type { FormFacts, FillLevel } from './formFill';
// Hướng dẫn điền biểu mẫu: (1) cấu trúc thật của biểu mẫu (cột/mục/chữ ký) lấy từ chính tệp, (2) hướng dẫn theo loại biểu mẫu,
// (3) ghi chú chuyên sâu cho nhóm biểu mẫu quan trọng (nội kiểm, ngoại kiểm, thiết bị...). Mang tính tham khảo theo ISO 15189 / QĐ 2429:
// khi khác với quy trình (QTQL/SOP) đã ban hành của PXN thì LUÔN theo quy trình của PXN.
export type Guide = {
  kind: string; kindLabel: string; purpose: string; when: string; who: string;
  fields: string[]; steps: string[]; rules: string[]; mistakes: string[]; assessor: string[]; extra: string[];
};
type Kind = { key: string; label: string; test: RegExp; purpose: string; when: string; who: string; steps: string[]; mistakes: string[]; assessor: string[] };
const KINDS: Kind[] = [
  { key: 'nhietdo', label: 'Biểu mẫu theo dõi nhiệt độ / điều kiện môi trường', test: /nhiệt độ|độ ẩm|điều kiện (môi trường|tủ)|tủ (lạnh|ấm|bảo ôn|mát)/i,
    purpose: 'Chứng minh thiết bị lưu giữ, phòng xét nghiệm luôn nằm trong giới hạn yêu cầu (hóa chất, sinh phẩm, mẫu, thiết bị) và có xử lý khi vượt giới hạn.',
    when: 'Mỗi ngày làm việc, đúng giờ quy định (tối thiểu 1 lần/ngày; theo quy trình của PXN có thể 2 lần/ngày). Ghi cả ngày nghỉ nếu thiết bị vẫn chứa hóa chất/mẫu (theo quy trình).',
    who: 'Nhân viên được phân công theo dõi thiết bị/khu vực; người phụ trách xem xét và ký cuối tháng.',
    steps: ['Ghi đủ thông tin đầu phiếu: tên thiết bị/khu vực, mã thiết bị, vị trí, tháng/năm, giới hạn cho phép (min–max) theo yêu cầu nhà sản xuất hoặc quy định PXN.', 'Mỗi lần đo ghi: ngày, giờ, nhiệt độ/độ ẩm thực tế đọc từ nhiệt kế/ẩm kế đang còn hạn hiệu chuẩn, ký tên người ghi.', 'So ngay với giới hạn cho phép. Trong giới hạn: đánh dấu đạt. Ngoài giới hạn: KHÔNG bỏ qua.', 'Khi ngoài giới hạn ghi ngay: thời điểm phát hiện, giá trị, hành động đã làm (chỉnh nhiệt độ, chuyển hóa chất/mẫu sang thiết bị khác, báo bảo trì), kết quả kiểm tra lại và ai quyết định tiếp tục sử dụng hay loại bỏ hóa chất.', 'Cuối tháng người phụ trách xem xét tổng thể, nhận xét xu hướng, ký và ghi ngày.'],
    mistakes: ['Bỏ trống ngày/giờ (đặc biệt thứ bảy, chủ nhật, ngày lễ) hoặc ghi bù nhiều ngày một lần.', 'Ghi cùng một giá trị cho cả tháng (cán bộ đánh giá nhận ra ngay là ghi giả).', 'Nhiệt độ ngoài giới hạn nhưng không có hành động khắc phục hoặc không có ký xem xét.', 'Nhiệt kế không có hồ sơ hiệu chuẩn, giới hạn min–max không ghi trên phiếu.'],
    assessor: ['Ngẫu nhiên chọn vài tháng: có đủ dữ liệu liên tục không, có ngày vượt giới hạn không và đã xử lý chưa?', 'Đối chiếu nhiệt kế thật tại tủ với giá trị ghi trong ngày đánh giá.', 'Có hồ sơ hiệu chuẩn nhiệt kế, có người ký xem xét hằng tháng không?'] },
  { key: 'nhatky', label: 'Nhật ký (sử dụng / vận hành / vệ sinh)', test: /nhật ký/i,
    purpose: 'Ghi lại hoạt động diễn ra hằng ngày (sử dụng máy, vệ sinh khử nhiễm, ra vào khu vực) để truy vết khi có sự cố hoặc khi cần xác minh.',
    when: 'Ghi tại thời điểm thực hiện (mỗi lần sử dụng / mỗi ca / mỗi ngày tùy nhật ký). Không ghi bù.',
    who: 'Người trực tiếp thực hiện công việc ghi và ký; người phụ trách xem xét định kỳ (thường hằng tháng).',
    steps: ['Điền đầu trang: tên thiết bị/khu vực, mã, tháng/năm.', 'Mỗi lần thực hiện ghi một dòng: ngày giờ, nội dung đã làm (loại xét nghiệm/hóa chất khử nhiễm/đối tượng ra vào), kết quả hoặc nhận xét, ký tên.', 'Có bất thường (máy báo lỗi, sự cố, nghi nhiễm chéo) ghi rõ ở cột ghi chú và dẫn chiếu phiếu sự cố/biên bản liên quan.', 'Hết tháng/hết trang: người phụ trách xem xét và ký.'],
    mistakes: ['Một người ký thay cho nhiều người hoặc ký hàng loạt cuối tháng.', 'Cột ghi chú để trống khi thực tế có sự cố.', 'Thiếu ngày làm việc trong tháng.'],
    assessor: ['Nhật ký có liên tục và khớp với số xét nghiệm/hoạt động thực tế (ví dụ số lần chạy máy so với sổ kết quả)?', 'Có chữ ký của từng người thực hiện, có xem xét định kỳ?'] },
  { key: 'so', label: 'Sổ theo dõi', test: /^\s*(\d+\.)?\s*(XN[ -])?BM [\d.]+\s+Sổ|\bSổ (theo dõi|giao nhận|trả|chạy lại|thu hồi|lưu|phân công|bàn giao)/i,
    purpose: 'Ghi chép liên tục, theo thứ tự thời gian một loại sự việc để có thể truy vết và thống kê.',
    when: 'Ghi ngay khi sự việc phát sinh (nhận mẫu, trả kết quả, khiếu nại, hủy mẫu…), không để dồn.',
    who: 'Nhân viên thực hiện công việc đó ghi; người phụ trách (QLCL/trưởng nhóm) kiểm tra, ký định kỳ.',
    steps: ['Trang đầu: tên sổ, ngày bắt đầu, người phụ trách; đánh số trang.', 'Mỗi sự việc một dòng, đúng thứ tự thời gian, điền đủ mọi cột (cột không áp dụng ghi “/” hoặc “KHÔNG”, không để trống).', 'Ghi bằng mực, không dùng bút xóa. Sửa sai: gạch một đường ngang, ghi lại đúng bên cạnh, ký và ghi ngày sửa.', 'Hết kỳ (tháng/quý): người phụ trách xem xét, tổng hợp số liệu bất thường, ký.', 'Sổ đầy: ghi ngày kết thúc, chuyển lưu theo quy định lưu hồ sơ.'],
    mistakes: ['Bỏ trống dòng giữa các nội dung (có thể bị nghi chèn thêm sau).', 'Thiếu chữ ký người thực hiện, người nhận, hoặc thiếu ngày giờ.', 'Ghi không khớp với các hồ sơ liên quan (phiếu kết quả, phiếu sự cố).'],
    assessor: ['Lấy một số dòng ngẫu nhiên truy ngược về phiếu/hồ sơ gốc: có khớp không?', 'Có đủ cột, đủ chữ ký, có xem xét định kỳ không?'] },
  { key: 'bienban', label: 'Biên bản', test: /biên bản/i,
    purpose: 'Ghi nhận chính thức một cuộc họp hoặc một việc đã xảy ra/được bàn giao, làm bằng chứng cho quyết định và việc cần làm.',
    when: 'Lập ngay sau cuộc họp/sự việc (trong vòng 1–3 ngày làm việc); họp xem xét của lãnh đạo ít nhất 1 lần/năm.',
    who: 'Người ghi biên bản (thư ký) lập; chủ trì và các bên liên quan ký.',
    steps: ['Ghi đủ: thời gian, địa điểm, thành phần tham dự (kèm danh sách ký tên), mục đích, chủ trì, thư ký.', 'Nội dung theo từng mục của chương trình họp/sự việc; ghi số liệu cụ thể thay vì nhận xét chung chung.', 'Kết luận và việc cần làm: mỗi việc ghi rõ người chịu trách nhiệm, hạn hoàn thành.', 'Chủ trì và thư ký ký, ghi ngày; phổ biến cho người liên quan; lưu hồ sơ.', 'Cuộc họp sau kiểm tra lại việc đã giao ở biên bản trước (đã xong/chưa, vì sao).'],
    mistakes: ['Không có danh sách ký tên hoặc thiếu người chủ trì ký.', 'Kết luận không có người chịu trách nhiệm/hạn hoàn thành nên không theo dõi được.', 'Nội dung họp không bám đủ các mục yêu cầu của tiêu chí.'],
    assessor: ['Có đủ nội dung bắt buộc, có kết luận và việc giao rõ người/hạn?', 'Việc giao ở cuộc họp trước đã được thực hiện chưa, có bằng chứng không?'] },
  { key: 'kehoach', label: 'Kế hoạch / Chương trình', test: /kế hoạch|chương trình/i,
    purpose: 'Chứng minh PXN chủ động lập kế hoạch (thời gian, người phụ trách, nguồn lực) trước khi thực hiện.',
    when: 'Lập trước kỳ thực hiện (thường đầu năm hoặc đầu kỳ); cập nhật khi có thay đổi.',
    who: 'Người phụ trách mảng công việc đề xuất; Trưởng khoa/PXN phê duyệt.',
    steps: ['Ghi mục tiêu và phạm vi của kế hoạch.', 'Liệt kê từng hoạt động: nội dung, thời gian (ngày/tháng cụ thể), người thực hiện, nguồn lực/kinh phí nếu có.', 'Trình người có thẩm quyền phê duyệt: ký, ghi ngày.', 'Trong năm: cập nhật cột kết quả/tiến độ (đã làm ngày nào, minh chứng ở đâu); hoạt động không làm được phải ghi lý do và dời lịch.', 'Cuối kỳ đánh giá mức độ thực hiện kế hoạch và đưa vào họp xem xét.'],
    mistakes: ['Chỉ có kế hoạch nhưng không cập nhật kết quả thực hiện.', 'Thiếu chữ ký phê duyệt hoặc ngày phê duyệt.', 'Hoạt động không có thời gian/người phụ trách cụ thể.'],
    assessor: ['Kế hoạch đã được phê duyệt chưa và thực hiện được bao nhiêu phần trăm?', 'Có minh chứng cho các hoạt động đã đánh dấu hoàn thành?'] },
  { key: 'baocao', label: 'Báo cáo', test: /báo cáo|tổng hợp|đánh giá kết quả/i,
    purpose: 'Tổng hợp số liệu và đánh giá kết quả của một kỳ để lãnh đạo ra quyết định cải tiến.',
    when: 'Theo kỳ quy định (tháng/quý/năm) hoặc ngay sau khi có sự cố/sự kiện cần báo cáo.',
    who: 'Người được giao lập báo cáo; người phụ trách/lãnh đạo duyệt.',
    steps: ['Ghi kỳ báo cáo và phạm vi (xét nghiệm/thiết bị/khu vực).', 'Điền số liệu thực tế của kỳ (không ước lượng), nêu rõ nguồn số liệu.', 'So với mục tiêu/ngưỡng chấp nhận; nhận xét xu hướng và nguyên nhân khi không đạt.', 'Đề xuất hành động (cải tiến, khắc phục) kèm người phụ trách và thời hạn.', 'Người lập và người duyệt ký, ghi ngày; đưa vào dữ liệu họp xem xét.'],
    mistakes: ['Báo cáo chỉ có số liệu mà không có đánh giá/đề xuất.', 'Số liệu không khớp sổ/phiếu gốc.', 'Thiếu chữ ký người duyệt.'],
    assessor: ['Số liệu có truy được về hồ sơ gốc không?', 'Báo cáo có dẫn tới hành động cải tiến cụ thể không?'] },
  { key: 'danhmuc', label: 'Danh mục / Danh sách', test: /danh mục|danh sách|sơ đồ|bảng phân công/i,
    purpose: 'Liệt kê đầy đủ, cập nhật các đối tượng được kiểm soát (tài liệu, thiết bị, hóa chất, nhân sự, nhà cung cấp…) để biết hiện có gì, ở đâu, tình trạng ra sao.',
    when: 'Lập khi bắt đầu quản lý; cập nhật ngay khi có thay đổi và rà soát định kỳ (ít nhất 1 lần/năm).',
    who: 'Người được phân công quản lý đối tượng đó lập và cập nhật; người phụ trách ký duyệt.',
    steps: ['Ghi ngày lập/cập nhật gần nhất và phiên bản.', 'Mỗi đối tượng một dòng, đủ mã số, tên, vị trí/người phụ trách, tình trạng, hạn hiệu lực/hiệu chuẩn nếu có.', 'Đối tượng thanh lý/hủy/hết hiệu lực không xóa mà ghi tình trạng và ngày.', 'Rà soát định kỳ, ký xác nhận và ghi ngày rà soát.'],
    mistakes: ['Danh mục lỗi thời (thiết bị/tài liệu đã đổi nhưng danh mục không cập nhật).', 'Thiếu mã số hoặc không khớp với thực tế đang sử dụng.', 'Không có ngày cập nhật, chữ ký duyệt.'],
    assessor: ['Chọn ngẫu nhiên vài mục ngoài thực tế đối chiếu với danh mục và ngược lại.', 'Danh mục có cập nhật gần đây và có người ký duyệt không?'] },
  { key: 'phieu', label: 'Phiếu', test: /phiếu/i,
    purpose: 'Ghi nhận từng sự việc/yêu cầu/kết quả riêng lẻ, có người đề xuất – người thực hiện – người xem xét.',
    when: 'Lập một phiếu cho mỗi sự việc ngay khi phát sinh hoặc theo chu kỳ đã định.',
    who: 'Người phát hiện/thực hiện lập; người phụ trách xem xét; lãnh đạo duyệt khi biểu mẫu yêu cầu.',
    steps: ['Điền mã/số phiếu và ngày lập.', 'Mô tả sự việc cụ thể: cái gì, ở đâu, khi nào, ai liên quan, số liệu (không viết chung chung).', 'Điền phần xử lý/đánh giá: hành động đã làm, kết quả, ngày hoàn thành.', 'Các bên liên quan ký, ghi ngày; lưu phiếu và vào sổ theo dõi tương ứng (nếu có).'],
    mistakes: ['Điền thiếu mục “nguyên nhân”, “hành động” hoặc “kết quả”.', 'Phiếu không vào sổ theo dõi nên không thống kê được.', 'Thiếu ngày hoặc chữ ký.'],
    assessor: ['Phiếu có điền đủ mọi mục, có ký, có kết quả xử lý?', 'Phiếu có khớp với sổ theo dõi và các hồ sơ liên quan?'] },
  { key: 'vanban', label: 'Văn bản hồ sơ (cam kết / mô tả / lý lịch / quy định)', test: /cam kết|bản mô tả|lý lịch|thẩm quyền|bản đăng ký|quy định|hướng dẫn|sổ tay/i,
    purpose: 'Hồ sơ gốc xác lập trách nhiệm, thẩm quyền hoặc thông tin định danh (nhân sự, thiết bị, cam kết bảo mật…).',
    when: 'Lập khi bắt đầu (tuyển dụng, nhập thiết bị, ban hành quy định); cập nhật khi có thay đổi và rà soát định kỳ.',
    who: 'Người liên quan điền và ký; lãnh đạo/người có thẩm quyền ký duyệt.',
    steps: ['Điền đầy đủ thông tin định danh (họ tên, vị trí/mã thiết bị, đơn vị).', 'Điền nội dung theo từng mục, đúng sự thật và có thể kiểm chứng bằng hồ sơ đi kèm (bằng cấp, chứng chỉ, hợp đồng…).', 'Người liên quan ký, ghi ngày; người có thẩm quyền duyệt, ghi ngày hiệu lực.', 'Lưu đúng nơi quy định (hồ sơ nhân sự/thiết bị), mỗi người/thiết bị một bản.'],
    mistakes: ['Thông tin không đồng nhất giữa các hồ sơ (tên, chức danh, mã thiết bị).', 'Thiếu ngày hiệu lực hoặc chữ ký duyệt.', 'Không cập nhật khi có thay đổi.'],
    assessor: ['Hồ sơ có đủ chữ ký, ngày và còn hiệu lực?', 'Thông tin có khớp với thực tế (nhân sự thực tế, thiết bị đang có)?'] },
];
const GENERIC: Kind = { key: 'chung', label: 'Biểu mẫu', test: /./, purpose: 'Ghi nhận hồ sơ chất lượng theo quy trình tương ứng của PXN.', when: 'Theo quy trình liên quan (QTQL/SOP) của PXN.', who: 'Người được phân công theo quy trình; người phụ trách xem xét và ký.', steps: ['Điền đầy đủ thông tin đầu phiếu (ngày, mã, người thực hiện).', 'Điền các mục theo đúng thực tế, không để trống (mục không áp dụng ghi “/”).', 'Ký, ghi ngày; lưu theo quy định.'], mistakes: ['Để trống mục, thiếu ngày hoặc chữ ký.'], assessor: ['Biểu mẫu có điền đủ, có ký, khớp thực tế?'] };

// Ghi chú chuyên sâu theo MÃ biểu mẫu (nhóm biểu mẫu cán bộ đánh giá soát kỹ nhất).
const NOTES: Record<string, { extra: string[]; fields?: string[] }> = {
  '5.8.4.01': { extra: ['Chạy nội kiểm TRƯỚC hoặc ĐỒNG THỜI với mẫu người bệnh (tiêu chí 8.11 bắt buộc *). Mỗi xét nghiệm định lượng chạy ít nhất 2 mức nồng độ (tiêu chí 8.7 bắt buộc *).', 'Đầu phiếu ghi: tên vật liệu kiểm soát, mức (QC1/QC2), số lô, hạn dùng, thiết bị, mã thiết bị.', 'Mỗi dòng một xét nghiệm: đơn vị, giá trị cho phép Min–Max (theo tờ hướng dẫn của vật liệu hoặc mean ± 2SD do PXN tự thiết lập), rồi điền kết quả từng lần chạy theo ngày.', 'Kết quả nằm ngoài Min–Max: không trả kết quả bệnh nhân của xét nghiệm đó cho tới khi xử lý (lập Phiếu sự cố nội kiểm 5.8.4.05, tiêu chí 8.12).', 'Cuối kỳ (tháng) đưa dữ liệu vào Phiếu xem xét định kỳ 5.8.4.03 và biểu đồ Levey-Jennings 5.8.4.02.'], fields: ['Tên vật liệu / mức / số lô / hạn dùng', 'Thiết bị – mã thiết bị', 'Xét nghiệm, đơn vị, Min–Max', 'Kết quả từng lần chạy (ngày/giờ)'] },
  '5.8.4.02': { extra: ['Biểu đồ Levey-Jennings: trục ngang là ngày/lần chạy, trục dọc là giá trị; kẻ đường mean và các đường ±1SD, ±2SD, ±3SD. Mỗi xét nghiệm – mỗi mức – mỗi lô một biểu đồ.', 'Mỗi lần chạy chấm một điểm; nối các điểm; khoanh điểm vi phạm quy tắc.', 'Quy tắc đánh giá (Westgard) thường dùng: 1-2s là cảnh báo; 1-3s, 2-2s, R-4s, 4-1s, 10x là loại bỏ/phải xử lý. Chỉ áp dụng đúng bộ quy tắc đã ghi trong quy trình nội kiểm 5.8.4 của PXN.', 'Mean và SD lấy từ biểu mẫu thiết lập giá trị kiểm soát (5.8.4.04) của đúng lô đang dùng.', 'Mẫu trong thư viện là bản tham khảo: dùng làm khuôn để lập biểu đồ cho từng xét nghiệm đang chạy.'] },
  '5.8.4.03': { extra: ['Xem xét định kỳ (khuyến nghị hằng tháng) kết quả nội kiểm của từng xét nghiệm.', 'Cần có: số điểm dữ liệu, mean và SD thực tế của tháng, CV%, so với mục tiêu, nhận xét xu hướng (trend) hoặc lệch (shift), các lần vi phạm và đã xử lý ra sao.', 'Người xem xét (QLCL/trưởng nhóm) ký và ghi ngày: đây là bằng chứng “xem xét định kỳ” mà cán bộ đánh giá hay hỏi.'] },
  '5.8.4.04': { extra: ['Dùng khi đưa lô vật liệu kiểm soát mới vào sử dụng: chạy song song với lô cũ, thu thập đủ số điểm dữ liệu theo quy trình của PXN (thường khoảng 20 giá trị trong nhiều ngày; có thể dùng giá trị tạm thời trong thời gian đầu) rồi tính mean, SD.', 'Ghi rõ lô, hạn dùng, ngày bắt đầu, người tính, ngày phê duyệt giá trị mới.', 'Không dùng giá trị của nhà sản xuất thay cho giá trị tự thiết lập nếu quy trình PXN yêu cầu tự thiết lập.'] },
  '5.8.4.05': { extra: ['Lập mỗi khi nội kiểm vi phạm quy tắc hoặc ngoài giới hạn.', 'Ghi: ngày giờ, xét nghiệm, mức, giá trị, quy tắc vi phạm, nguyên nhân (thuốc thử, hiệu chuẩn, bảo quản, thao tác, thiết bị), hành động khắc phục, kết quả chạy lại và QC đạt.', 'BẮT BUỘC ghi quyết định đối với kết quả người bệnh đã trả từ lần chạy trước khi phát hiện lỗi (xem lại, chạy lại, thu hồi nếu cần) — cán bộ đánh giá hỏi mục này (tiêu chí 8.12 bắt buộc ***).'] },
  '5.8.4.06': { extra: ['Ghi mỗi lần hiệu chuẩn (calibration) xét nghiệm: ngày, xét nghiệm, lô thuốc thử, lô chất hiệu chuẩn, lý do (đổi lô, QC lệch, sau bảo trì…), người thực hiện.', 'Sau hiệu chuẩn phải chạy nội kiểm và ghi kết quả đạt trước khi chạy mẫu người bệnh.'] },
  '5.8.5.01': { extra: ['Xét nghiệm định tính: chạy chứng âm và chứng dương (hoặc mẫu kiểm soát có kết quả biết trước) mỗi lần chạy/mỗi ngày theo quy trình 5.8.5 (tiêu chí 8.8 bắt buộc *).', 'Ghi: tên xét nghiệm, lô sinh phẩm/hạn dùng, kết quả chứng âm/dương so với kết quả mong đợi, người thực hiện.', 'Chứng không đúng như mong đợi: không trả kết quả, lập Sổ theo dõi sự cố nội kiểm 5.8.5.03.'] },
  '5.8.5.02': { extra: ['Xét nghiệm bán định lượng: nội kiểm bằng mẫu kèm bộ kít hoặc vật liệu khác (tiêu chí 8.9 bắt buộc *).', 'Ghi kết quả (S/CO, mức dương tính…) của mẫu kiểm soát so với khoảng chấp nhận của nhà sản xuất; đánh giá đạt/không đạt mỗi lần chạy.'] },
  '5.8.5.03': { extra: ['Ghi mọi sự cố nội kiểm định tính/bán định lượng: ngày, xét nghiệm, lô, hiện tượng, nguyên nhân, khắc phục, kết quả chạy lại, người duyệt.'] },
  '5.8.6.01': { extra: ['Ngoại kiểm (EQA) / so sánh liên phòng (tiêu chí 8.15 bắt buộc *): ghi chương trình, nhà tổ chức, chu kỳ, xét nghiệm tham gia.', 'Mẫu ngoại kiểm phải chạy như mẫu người bệnh, do nhân viên thường quy thực hiện; ghi ngày nhận mẫu, ngày chạy, người chạy, kết quả gửi đi.', 'Khi nhận báo cáo: ghi kết quả đánh giá (độ lệch/SDI/Z-score, đạt/không đạt). Không đạt: lập hành động khắc phục và theo dõi hiệu quả.'] },
  '5.8.6.02': { extra: ['Biên bản họp nhân viên xác nhận kết quả ngoại kiểm: ghi thành phần dự họp, kết quả từng chương trình, phân tích kết quả không đạt/đáng chú ý, hành động tiếp theo, chữ ký chủ trì và thư ký.'] },
  '5.8.6.03': { extra: ['Lịch phân công chạy ngoại kiểm: ghi chu kỳ, ngày chạy dự kiến, người được phân công luân phiên để mọi nhân viên có cơ hội chạy; cập nhật ngày chạy thực tế.'] },
  '5.5.1.01': { extra: ['Mỗi thiết bị một dòng: mã thiết bị, tên, hãng/model, số seri, vị trí, ngày đưa vào sử dụng, tình trạng (đang dùng/hỏng/thanh lý), lịch hiệu chuẩn tiếp theo. Cập nhật khi nhập/thanh lý thiết bị (tiêu chí 5.19).'] },
  '5.5.1.02': { extra: ['Lập khi nhận thiết bị mới: ghi ngày bàn giao, tình trạng thiết bị, phụ kiện, tài liệu kèm theo, kết quả kiểm tra ban đầu; các bên (bên giao, bên nhận, PXN) ký.'] },
  '5.5.1.03': { extra: ['Mỗi thiết bị một lý lịch: thông tin nhận dạng, nhà cung cấp, ngày lắp đặt, người được đào tạo sử dụng, lịch sử sửa chữa/bảo trì/hiệu chuẩn (ghi nối tiếp theo thời gian). Cập nhật sau mỗi lần sửa chữa (tiêu chí 5.16).'] },
  '5.5.1.04': { extra: ['Xem hướng dẫn chung cho biểu mẫu theo dõi nhiệt độ. Mỗi tủ/thiết bị lưu giữ hóa chất, sinh phẩm, mẫu một biểu mẫu riêng; ghi giới hạn nhiệt độ đúng theo yêu cầu bảo quản (ví dụ 2–8 °C cho đa số sinh phẩm miễn dịch, nhưng phải theo tờ hướng dẫn từng sinh phẩm).'] },
  '5.5.1.05': { extra: ['Mỗi lần sử dụng thiết bị ghi: ngày giờ, người sử dụng, loại xét nghiệm/số mẫu, tình trạng thiết bị, ký. Sự cố/báo lỗi ghi vào cột ghi chú và dẫn chiếu phiếu sự cố/biên bản gửi sửa chữa.'] },
  '5.5.1.06': { extra: ['Kế hoạch hiệu chuẩn và bảo dưỡng thiết bị (tiêu chí 5.11 bắt buộc ***, 5.12 bắt buộc *): liệt kê từng thiết bị ảnh hưởng đến kết quả (máy xét nghiệm, pipet, nhiệt kế, cân, tủ…), loại công việc (hiệu chuẩn/bảo dưỡng/kiểm định), chu kỳ theo hãng, ngày kế hoạch, ngày thực hiện thực tế, đơn vị thực hiện.', 'Cột “thực hiện” phải được cập nhật kèm chứng nhận hiệu chuẩn/biên bản bảo dưỡng đính kèm.'] },
  '5.5.1.07': { extra: ['Sau mỗi lần hiệu chuẩn/kiểm định: đối chiếu kết quả với tiêu chuẩn chấp nhận; ghi đạt/không đạt; thiết bị không đạt phải dán nhãn ngừng sử dụng và có hành động xử lý. Đính kèm chứng nhận hiệu chuẩn.'] },
  '5.5.1.08': { extra: ['Ghi từng lần bảo trì, bảo dưỡng theo hướng dẫn của nhà sản xuất: ngày, loại (hằng ngày/tuần/tháng/năm), công việc đã làm, người thực hiện, kết quả, ký xác nhận.'] },
  '5.1.3.02': { extra: ['Họp xem xét của lãnh đạo ít nhất 1 lần/năm (tiêu chí 1.11). Biên bản phải có đủ các mục đầu vào theo yêu cầu (tiêu chí 1.12): ví dụ kết quả đánh giá nội bộ, đánh giá bên ngoài, phản hồi/khiếu nại của khách hàng, chỉ số chất lượng, ngoại kiểm, sự không phù hợp – hành động khắc phục/phòng ngừa, nhân sự, thiết bị, nhà cung cấp… (đối chiếu danh sách a–p của bộ tiêu chí).', 'Mỗi mục có số liệu của năm, đánh giá và quyết định. Kết luận có việc giao, người chịu trách nhiệm, hạn hoàn thành; năm sau kiểm tra việc đã giao (tiêu chí 1.14).'] },
  '5.10.1.01': { extra: ['Sổ theo dõi sự không phù hợp (tiêu chí 10.1 bắt buộc ***, 10.2): mỗi sự việc không đúng quy trình (sai sót trước/trong/sau xét nghiệm, mẫu không đạt, nội kiểm lệch…) ghi một dòng: ngày, mô tả, nguồn phát hiện, mức độ, xử lý ngay, người ghi, liên kết phiếu báo cáo 5.10.1.02 và hành động khắc phục nếu có.'] },
  '5.10.2.01': { extra: ['Sổ theo dõi hành động khắc phục (tiêu chí 10.4, 6.9): mỗi hành động ghi nguyên nhân gốc, biện pháp, người phụ trách, hạn, ngày hoàn thành và đánh giá hiệu quả (đã hết tái diễn chưa). Hành động quá hạn phải có giải trình.'] },
  '5.10.3.01': { extra: ['Hành động phòng ngừa (tiêu chí 10.6 bắt buộc ***): ghi nguy cơ phát hiện được, biện pháp phòng ngừa, người phụ trách, hạn, và PHẢI có xem xét đánh giá hiệu quả sau khi thực hiện.'] },
  '5.12.1.03': { extra: ['Biểu mẫu theo dõi điều kiện môi trường (nhiệt độ, độ ẩm phòng): mỗi phòng/khu vực một biểu mẫu (PMD1, PMD2, PNC…). Ghi đủ ngày giờ, giá trị, giới hạn cho phép, người ghi; vượt giới hạn phải có hành động.'] },
  '5.12.1.14': { extra: ['Phiếu theo dõi khử nhiễm: ghi khu vực/thiết bị đã khử nhiễm, hóa chất và nồng độ, thời gian tiếp xúc, ngày giờ, người thực hiện, ký (tiêu chí 12.10).'] },
  '5.7.2.03': { extra: ['Kiểm tra chất lượng vật tư, hóa chất khi nhập: đối chiếu số lô, hạn dùng, tình trạng bao gói, điều kiện vận chuyển, chứng nhận; ghi kết quả chấp nhận hoặc từ chối và hành động xử lý.'] },
  '5.3.3.02': { extra: ['Đánh giá năng lực nhân viên (tiêu chí 3.13 bắt buộc ***, 3.9): đánh giá từng nhân viên theo từng nhóm công việc đang đảm nhiệm bằng nhiều cách (quan sát trực tiếp, kiểm tra kết quả mẫu đã biết, xem hồ sơ), ghi kết luận đủ/chưa đủ năng lực và kế hoạch đào tạo bổ sung; thực hiện định kỳ hằng năm và với nhân viên mới sau thời gian tập huấn.'] },
};
const codeOf = (title: string) => /\bBM\s+(5(?:\.\d+)+)/i.exec(title)?.[1] || '';
export function kindOf(title: string): Kind { return KINDS.find((k) => k.test.test(title.replace(/^\d+\./, ''))) || GENERIC; }

export function buildGuide(title: string, facts: FormFacts | null, level: FillLevel | 'sample'): Guide {
  const code = codeOf(title); const note = NOTES[code];
  const k = kindOf(title);
  const fields: string[] = [];
  if (facts) {
    const hdr = facts.tables.find((t) => t.header.filter(Boolean).length >= 3)?.header.filter(Boolean) || [];
    if (note?.fields) fields.push(...note.fields);
    else {
      const labs = [...new Set(facts.labels.map((l) => l.label))].filter((l) => l.length < 60).slice(0, 14);
      if (labs.length) fields.push('Các mục đầu phiếu / thông tin chung: ' + labs.join('; '));
      if (hdr.length) fields.push('Các cột trong bảng (điền từng dòng): ' + hdr.slice(0, 16).join(' | '));
    }
    if (facts.roles.length) fields.push('Chữ ký / xác nhận: ' + facts.roles.join('; '));
    if (facts.checks.total) fields.push('Có ' + facts.checks.total + ' ô đánh dấu (☐): chọn đúng phương án áp dụng.');
  } else if (note?.fields) fields.push(...note.fields);
  const rules = ['Điền bằng bút mực không xóa được hoặc nhập trực tiếp trong app (Chỉnh sửa trực tiếp, tự lưu); không dùng bút xóa/tẩy.', 'Sửa sai: gạch một đường ngang, viết lại bên cạnh, ký và ghi ngày sửa (trên app: sửa trực tiếp và ghi lý do ở ghi chú).', 'Ghi ngày dạng ngày/tháng/năm đầy đủ, giờ nếu có; chữ ký/họ tên của đúng người thực hiện.', 'Mục không áp dụng ghi “/” hoặc “KHÔNG”, không để ô trống (ô trống bị coi là chưa thực hiện).', 'Thông tin phải khớp các hồ sơ liên quan (mã thiết bị, số lô, tên người) và đúng thực tế.'];
  const extra = [...(note?.extra || [])];
  if (level === 'sample') extra.unshift('Tệp này là BẢN MẪU THAM KHẢO đã điền sẵn nội dung minh họa. Dùng để xem cách điền, KHÔNG tính là hồ sơ thực hiện của PXN: hãy lập hồ sơ thật của PXN theo đúng khuôn này.');
  return { kind: k.key, kindLabel: k.label, purpose: k.purpose, when: k.when, who: k.who, fields, steps: k.steps, rules, mistakes: k.mistakes, assessor: k.assessor, extra };
}
