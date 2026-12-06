import { levelOf, type CritResult } from './criteria';
// Nhận xét theo cách của cán bộ đánh giá QĐ 2429: điều kiện xếp mức, phát hiện theo mức độ, việc cần làm trước, điểm thường soát từng chương.
// Hàm thuần (không đọc tệp) để dùng ở trình duyệt; điểm đầu vào là điểm ĐÃ gồm chấm tay tại chỗ.
export type CritLite = { id: string; ch: number; pts: number; mark: '' | '*' | '***'; title: string; site: boolean };
export type FormLite = { id: string; title: string; code: string; ch: number; sample: boolean; level: 'filled' | 'partial' | 'setup' | 'blank' | 'unknown'; criteria: { id: string }[] };
export type Finding = { sev: 'critical' | 'major' | 'minor' | 'info'; crit: string; ch: number; title: string; detail: string; action: string };
export type PlanItem = { crit: string; ch: number; title: string; mark: string; gain: number; todo: string[] };
export type Eligibility = { byScore: number; level: number; ok: boolean; starMissing: number; triMissing: number; text: string };
export const SEV_LABEL = { critical: 'Nghiêm trọng', major: 'Quan trọng', minor: 'Cần bổ sung', info: 'Lưu ý' } as const;
const REAL: FormLite['level'][] = ['filled', 'partial'];

export function buildReview(criteria: CritLite[], results: Record<string, CritResult>, pct: number, forms: FormLite[]) {
  const formsOf = (id: string) => forms.filter((f) => !f.sample && f.criteria.some((c) => c.id === id));
  const sampleOf = (id: string) => forms.filter((f) => f.sample && f.criteria.some((c) => c.id === id));
  const bad = (id: string) => results[id]?.status !== 'du';
  const stars = criteria.filter((c) => c.mark === '*'), tris = criteria.filter((c) => c.mark === '***');
  const starMissing = stars.filter((c) => bad(c.id)).length, triMissing = tris.filter((c) => bad(c.id)).length;
  const byScore = levelOf(pct);
  let level = byScore, text: string, ok = true;
  if (starMissing) { ok = false; level = 0; text = `Chưa đủ điều kiện xếp mức: còn ${starMissing} tiêu chí bắt buộc (*) chưa đạt hoặc chưa đánh giá. Phải đạt đủ tiêu chí (*) thì mới xét mức theo tỷ lệ điểm.`; }
  else if (triMissing) { level = Math.min(byScore, 2); ok = level === byScore; text = `Đã đạt đủ tiêu chí (*). Còn ${triMissing} tiêu chí (***) chưa đạt: tối đa mức ${Math.min(byScore, 2)} (mức 3 trở lên cần đạt đủ (***)).`; }
  else text = `Đã đạt đủ tiêu chí bắt buộc (*) và (***): mức theo tỷ lệ điểm là mức ${byScore || 'chưa xếp'}.`;
  const eligibility: Eligibility = { byScore, level, ok, starMissing, triMissing, text };

  const findings: Finding[] = [];
  for (const c of criteria) {
    const r = results[c.id]; if (!r) continue;
    const mand = c.mark === '*' ? 'critical' : c.mark === '***' ? 'major' : null;
    if (r.status === 'thieu' || r.status === 'mot-phan') {
      findings.push({ sev: mand || (c.pts >= 2 ? 'major' : 'minor'), crit: c.id, ch: c.ch, title: c.title,
        detail: (r.status === 'thieu' ? 'Không có hồ sơ chứng minh. ' : 'Mới có một phần hồ sơ. ') + (r.missing.length ? 'Thiếu: ' + r.missing.join('; ') + '.' : r.manual ? 'Đánh giá tại chỗ chưa đạt.' : ''),
        action: r.manual ? 'Khắc phục tại chỗ rồi chấm lại tiêu chí.' : 'Bổ sung đúng hồ sơ còn thiếu vào thư mục chương tương ứng (nút “Thêm tệp”).' });
    } else if (r.status === 'tai-cho') {
      findings.push({ sev: mand || 'info', crit: c.id, ch: c.ch, title: c.title, detail: 'Tiêu chí chỉ kiểm chứng được tại chỗ, chưa được đánh giá.', action: 'Tự đi kiểm tra thực tế như cán bộ đánh giá rồi bấm Đạt / Một phần / Không đạt.' });
    } else {
      // Đủ hồ sơ: nhưng cán bộ sẽ hỏi hồ sơ THỰC HIỆN (biểu mẫu đã điền), không chỉ biểu mẫu trống.
      const fs = formsOf(c.id);
      if (!fs.length && sampleOf(c.id).length) findings.push({ sev: mand ? 'major' : 'info', crit: c.id, ch: c.ch, title: c.title, detail: `Trong thư viện chỉ có ${sampleOf(c.id).length} bản mẫu tham khảo (đã điền minh họa), chưa có hồ sơ thực hiện của PXN.`, action: 'Lập hồ sơ thật của PXN theo đúng khuôn mẫu (xem “Hướng dẫn điền”) và lưu vào thư viện.' });
      if (fs.length) {
        const done = fs.filter((f) => REAL.includes(f.level)).length;
        if (done === 0) findings.push({ sev: mand ? 'major' : 'info', crit: c.id, ch: c.ch, title: c.title, detail: `Có đủ ${fs.length} biểu mẫu nhưng chưa thấy dữ liệu thực hiện (mẫu còn trống hoặc mới có thông tin chung).`, action: 'Chuẩn bị hồ sơ đã điền thật (bản giấy hoặc nhập trong app) để xuất trình khi đánh giá.' });
        else if (done < fs.length && mand) findings.push({ sev: 'info', crit: c.id, ch: c.ch, title: c.title, detail: `Mới ${done}/${fs.length} biểu mẫu có dữ liệu thực hiện.`, action: 'Hoàn thiện các biểu mẫu còn trống hoặc điền một phần.' });
      }
    }
  }
  const order = { critical: 0, major: 1, minor: 2, info: 3 } as const;
  findings.sort((a, b) => order[a.sev] - order[b.sev] || a.ch - b.ch || a.crit.localeCompare(b.crit, 'vi', { numeric: true }));

  const plan: PlanItem[] = criteria.filter((c) => ['thieu', 'mot-phan'].includes(results[c.id]?.status)).map((c) => {
    const r = results[c.id];
    return { crit: c.id, ch: c.ch, title: c.title, mark: c.mark, gain: c.pts - r.earned, todo: r.missing.length ? r.missing : ['Khắc phục tại chỗ'] };
  }).sort((a, b) => ({ '*': 0, '***': 1, '': 2 } as Record<string, number>)[a.mark] - ({ '*': 0, '***': 1, '': 2 } as Record<string, number>)[b.mark] || b.gain - a.gain || a.crit.localeCompare(b.crit, 'vi', { numeric: true }));
  const counts = { critical: 0, major: 0, minor: 0, info: 0 } as Record<Finding['sev'], number>; findings.forEach((f) => counts[f.sev]++);
  return { eligibility, findings, plan, counts, gain: plan.reduce((a, p) => a + p.gain, 0) };
}

// Điểm cán bộ đánh giá thường soát ở từng chương (tham khảo ISO 15189 / QĐ 2429; luôn đối chiếu quy trình đã ban hành của PXN).
export const CHAPTER_FOCUS: Record<number, string[]> = {
  1: ['Quyết định thành lập/giấy phép còn hiệu lực; sổ tay chất lượng, chính sách và mục tiêu chất lượng có ký ban hành và nhân viên biết nội dung.', 'Họp xem xét của lãnh đạo ít nhất 1 lần/năm: đủ nội dung đầu vào, có kết luận, việc giao có người chịu trách nhiệm/hạn và được theo dõi.', 'Chỉ số chất lượng đủ 3 giai đoạn (trước/trong/sau xét nghiệm) có số liệu thật và biểu đồ.'],
  2: ['Danh mục tài liệu cập nhật; tại nơi làm việc chỉ có bản hiện hành (kiểm tra bản cũ đã thu hồi chưa).', 'Tài liệu có đủ mã, ngày ban hành, lần sửa đổi, chữ ký; có lịch sử sửa đổi và soát xét định kỳ.', 'Hồ sơ lưu đúng nơi, có thời hạn lưu; hủy hồ sơ có biên bản.'],
  3: ['Hồ sơ nhân sự đủ: lý lịch, bằng cấp, mô tả công việc, tiêm chủng, khám sức khỏe, đào tạo.', 'Đào tạo định hướng cho nhân viên mới, kế hoạch đào tạo liên tục, đánh giá năng lực định kỳ hằng năm (***).', 'Danh sách người được ký duyệt kết quả và chữ ký mẫu; quyết định bổ nhiệm Trưởng PXN, nhân viên QLCL.'],
  4: ['Sổ tay dịch vụ khách hàng/lấy mẫu đã phân phối cho khoa lâm sàng (có chữ ký nhận).', 'Khảo sát sự hài lòng có phân tích kết quả và có hành động từ kết quả.', 'Khiếu nại được ghi sổ, giải quyết, lưu hành động khắc phục; PXN chuyển gửi được đánh giá.'],
  5: ['Mỗi thiết bị có lý lịch, danh mục cập nhật, nhãn tình trạng; hướng dẫn sử dụng tiếng Việt tại thiết bị.', 'Hiệu chuẩn/kiểm định và bảo dưỡng đúng kế hoạch, có chứng nhận (tiêu chí 5.11 ***, 5.12 *); nhiệt kế, pipet có hồ sơ hiệu chuẩn.', 'Nhật ký sử dụng liên tục, nhân viên vận hành được đào tạo; thiết bị hỏng/ngừng dùng có dán nhãn và hồ sơ sửa chữa.'],
  6: ['Chương trình/kế hoạch đánh giá nội bộ hằng năm bao phủ toàn bộ hệ thống (***).', 'Đánh giá viên độc lập với lĩnh vực được đánh giá; có báo cáo phát hiện và báo cáo kết quả.', 'Hành động khắc phục/phòng ngừa từ đánh giá nội bộ được thực hiện đúng hạn và lưu hồ sơ.'],
  7: ['Quy trình lựa chọn nhà cung cấp, danh sách nhà cung cấp được chấp thuận; PXN tham gia xây dựng nhu cầu và nghiệm thu (*).', 'Kiểm tra chất lượng khi nhập (lô, hạn dùng, điều kiện vận chuyển), quản lý kho theo hạn dùng, vật tư hết hạn được cách ly có nhãn.', 'Bảng chỉ dẫn an toàn hóa chất (MSDS) sẵn có; hóa chất độc hại lưu đúng quy định.'],
  8: ['Chương nhiều điểm nhất: SOP cho MỌI xét nghiệm đang thực hiện (***); quy trình nhận/từ chối mẫu.', 'Nội kiểm: 2 mức cho định lượng (*), chứng âm/dương cho định tính (*), bán định lượng (*), thực hiện trước/đồng thời mẫu bệnh nhân (*), Levey-Jennings và xem xét định kỳ.', 'Nội kiểm không đạt: tìm nguyên nhân, khắc phục rồi mới tiếp tục và có quyết định với kết quả đã trả (***); ngoại kiểm/so sánh liên phòng (*); thẩm định/xác nhận phương pháp (***).', 'Trả kết quả, sửa đổi kết quả (giữ kết quả ban đầu), lưu và hủy bệnh phẩm đúng quy định.'],
  9: ['Bảo mật thông tin khách hàng có quy định và cam kết của nhân viên (***).', 'Phân quyền truy cập LIS/phần mềm, sao lưu dữ liệu định kỳ có phiếu kiểm tra, kế hoạch dự phòng khi hệ thống hỏng hoặc bảo trì.'],
  10: ['Quy định nhận biết và kiểm soát sự không phù hợp bằng văn bản (***), sổ theo dõi ghi đủ.', 'Hành động khắc phục: nguyên nhân gốc, biện pháp, hạn, đánh giá hiệu quả; hành động phòng ngừa phải được xem xét đánh giá hiệu quả (***).'],
  11: ['Kế hoạch cải tiến liên tục; theo dõi định kỳ chỉ số chất lượng (*) và dùng kết quả để cải tiến; có biểu đồ xu hướng.', 'Hành động cải tiến được xem xét định kỳ và đánh giá hiệu quả (***).'],
  12: ['Sổ tay an toàn đủ nội dung (***) và có phân công nhân viên phụ trách an toàn (***).', 'Kiểm soát ra vào khu vực xét nghiệm, theo dõi nhiệt độ/độ ẩm, tủ an toàn sinh học và khử nhiễm có nhật ký.', 'Thiết bị an toàn (bình chữa cháy, vòi rửa mắt, bộ sơ cứu) đủ và được kiểm tra định kỳ; quản lý chất thải đúng quy định; phòng sạch sẽ, có biển cảnh báo.'],
};
