import { Card } from "@/components/ui";

const WEEK = [
  ["Thứ Hai", "0,5", "Họp nhóm 3 người: chốt việc trong tuần và nêu chỗ đang vướng."],
  ["Thứ Hai đến Thứ Năm", "8", "Mỗi ngày 2 giờ làm ticket thật bằng Claude Code và workflow chuẩn, ghi thời gian theo mẫu đo."],
  ["Thứ Sáu", "3", "Gom minh chứng vào portfolio, ghi chỉ số, review chéo kết quả của nhau."],
  ["Thứ Sáu", "0,5", "Cập nhật trạng thái và ghi chú trên trang này, chốt việc cho tuần sau."],
];
const RISKS = [
  ["Chưa có AEM sandbox", "Hạn cuối tháng 3 do nhóm DEV và trưởng nhóm phụ trách. Nếu quá hạn, Q3 thu hẹp agent về migration, upgrade và patch."],
  [
    "Khách hàng chính hạn chế đưa code lên AI bên ngoài",
    "Cần danh sách A·B·C trước cuối tháng 1. Khách chưa chốt coi là cấp C, chỉ kiểm chứng nội bộ. Minh chứng Lv.3 tháng 6 cần GĐ GCC công nhận pipeline nội bộ.",
  ],
  ["Mốc Lv.3 tháng 6 phụ thuộc vào một người", "Chỉ cần 1 trên 3 người nên không còn chỗ dự phòng. Nếu hồ sơ trễ, cả nhóm lỡ mốc 25%."],
  ["Phạm vi frontend chưa thống nhất", "Đối tác là nhóm AEM frontend Hàn Quốc, ở khác múi giờ và chưa có lịch họp. Cần mời họp từ giữa tháng 1."],
  [
    "Mục tiêu năng suất +25~30% còn tạm tính",
    "Số này chốt theo số đo thực vào tháng 6, sau đó đổi phải được GĐ GCC duyệt. Đo giá trị cơ sở đủ 4 tuần đầu để có số làm căn cứ.",
  ],
];

export function RoadmapRhythm() {
  return (
    <div className="space-y-5">
      <Card title="Một tuần làm việc, khoảng 12 giờ mỗi người">
        <p className="mb-4 text-sm text-muted">
          Bản V9 chuyển đổi ngay trong công việc thực, không mở khóa đào tạo riêng. Vì vậy phần lớn giờ nằm ở việc đang có, chỉ khác là làm bằng workflow chuẩn và ghi lại số đo.
        </p>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="py-2 pr-3 font-medium">Khi nào</th>
              <th className="py-2 pr-3 font-medium">Giờ</th>
              <th className="py-2 font-medium">Làm gì</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {WEEK.map(([when, hours, what]) => (
              <tr key={what} className="align-top">
                <td className="py-2 pr-3 font-medium">{when}</td>
                <td className="py-2 pr-3 tabular">{hours}</td>
                <td className="py-2">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm text-muted">Tuần có ngày chứng nhận (15, 20 và cuối tháng 3, 6, 9, 12): dành thêm giờ Thứ Sáu cho hồ sơ, bớt giờ ở các buổi làm ticket.</p>
      </Card>
      <Card title="Rủi ro cần theo dõi">
        <dl className="space-y-4">
          {RISKS.map(([t, d]) => (
            <div key={t}>
              <dt className="text-sm font-semibold text-navy-800">{t}</dt>
              <dd className="mt-0.5 text-sm text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
