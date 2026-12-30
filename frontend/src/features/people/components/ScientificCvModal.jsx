import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, Printer } from 'lucide-react';
import { Badge, Button, Modal, Spinner } from '../../../components/index.js';
import { formatDateVN } from '../../../lib/formatters.js';
import { peopleApi } from '../api/people.api.js';

const PERSON_TYPE_NAMES = {
  lecturer: 'Giảng viên',
  expert: 'Chuyên gia KHCN',
  student: 'Sinh viên NCKH',
};

function buildDocumentHtml(title, bodyHtml) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40" lang="vi">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page { size: A4 portrait; margin: 20mm 15mm 20mm 25mm; }
  @page WordSection1 { size: 210mm 297mm; margin: 20mm 15mm 20mm 25mm; }
  div.WordSection1 { page: WordSection1; }
  body { font-family: "Times New Roman", Times, serif; font-size: 12.5pt; color: #000000; line-height: 1.45; margin: 0; }
  .header-table { width: 100%; border-collapse: collapse; margin-bottom: 14pt; }
  .header-table td { border: none; text-align: center; vertical-align: top; }
  .line-short { width: 36%; height: 1px; background: #000; border-top: 1pt solid #000; margin: 3pt auto 5pt; }
  .line-motto { width: 56%; height: 1px; background: #000; border-top: 1pt solid #000; margin: 3pt auto 5pt; }
  h1 { font-size: 14.5pt; text-transform: uppercase; text-align: center; margin: 12pt 0 4pt; color: #000000; }
  .subtitle { text-align: center; font-style: italic; font-size: 11.5pt; margin-bottom: 14pt; }
  h2 { font-size: 12.5pt; text-transform: uppercase; margin: 14pt 0 6pt; color: #000000; border-bottom: 1pt solid #000000; padding-bottom: 2pt; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 6pt; font-size: 11pt; }
  table.data th, table.data td { border: 1pt solid #000000; padding: 5pt 7pt; text-align: left; vertical-align: top; }
  table.data th { background-color: #eef1fb; font-weight: bold; text-align: center; }
  .info-grid td { border: none; padding: 3pt 6pt; }
  .sign-table { width: 100%; margin-top: 22pt; border-collapse: collapse; page-break-inside: avoid; }
  .sign-table td { border: none; text-align: center; width: 33.33%; vertical-align: top; }
</style>
</head>
<body>
<div class="WordSection1">
${bodyHtml}
</div>
</body>
</html>`;
}

export function ScientificCvModal({ personId, open, onClose }) {
  const printContentRef = useRef(null);

  const dossierQuery = useQuery({
    queryKey: ['people', 'dossier', personId],
    enabled: Boolean(open && personId),
    queryFn: () => peopleApi.getDossier(personId),
  });

  const data = dossierQuery.data?.data;
  const person = data?.person;
  const quota = data?.quotaSummary || {};

  const handlePrintPdf = () => {
    if (!printContentRef.current || !person) return;
    const html = buildDocumentHtml(
      `Ly_Lich_Khoa_Hoc_${person.code}`,
      printContentRef.current.innerHTML
    );
    const win = window.open('', '_blank', 'width=960,height=800');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 250);
  };

  const handleDownloadWord = () => {
    if (!printContentRef.current || !person) return;
    const html = buildDocumentHtml(
      `Ly_Lich_Khoa_Hoc_${person.code}`,
      printContentRef.current.innerHTML
    );
    const blob = new Blob(['\ufeff', html], {
      type: 'application/msword;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ly_Lich_Khoa_Hoc_VHB_${person.code}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        person
          ? `Lý lịch Khoa học & Xác nhận Giờ NCKH – ${person.fullName}`
          : 'Phiếu Lý lịch Khoa học & Xác nhận Giờ NCKH'
      }
      description="Tổng hợp tự động toàn bộ đề tài, công bố, học liệu, SHTT và giờ chuẩn NCKH theo biểu mẫu Trường ĐH Victoria Hòa Bình."
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            Hỗ trợ xuất trực tiếp ra tệp <strong>Word (.doc)</strong> hoặc <strong>In / Lưu PDF</strong> chuẩn khổ A4.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={FileDown}
              disabled={!person}
              onClick={handleDownloadWord}
            >
              Tải bản Word (.doc)
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={Printer}
              disabled={!person}
              onClick={handlePrintPdf}
            >
              In / Lưu PDF
            </Button>
          </div>
        </div>
      }
    >
      {dossierQuery.isLoading ? (
        <div className="py-16 flex justify-center text-primary">
          <Spinner size="lg" />
        </div>
      ) : !person ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Không tải được dữ liệu lý lịch khoa học.
        </p>
      ) : (
        <div className="vhb-a4-paper rounded-xl border border-border bg-white p-5 sm:p-7 text-xs sm:text-sm text-slate-800 space-y-5">
          {/* Thanh tóm tắt giờ chuẩn trên UI */}
          {person.personType !== 'student' && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F4F6FE] border border-[#D4DDF7]">
              <div>
                <span className="text-xs font-semibold text-slate-600">
                  Tổng giờ NCKH đã chốt:{' '}
                </span>
                <strong className="text-base font-mono font-extrabold text-primary">
                  {Number(quota.totalHours || 0).toFixed(2)} giờ
                </strong>
                <span className="text-xs text-muted-foreground ml-2">
                  (Định mức chức danh: {quota.quotaHours ?? 120} giờ/năm)
                </span>
              </div>
              <Badge
                variant={
                  (quota.diffHours || 0) > 0
                    ? 'success'
                    : (quota.diffHours || 0) === 0
                      ? 'indigo'
                      : 'warning'
                }
              >
                {(quota.diffHours || 0) > 0
                  ? `Vượt định mức +${quota.diffHours} giờ (${quota.completionPct}%)`
                  : (quota.diffHours || 0) === 0
                    ? 'Đạt định mức (100%)'
                    : `Thiếu ${quota.diffHours} giờ (${quota.completionPct}%)`}
              </Badge>
            </div>
          )}

          {/* Nội dung chuẩn hóa để In PDF & Kết xuất Word (Nghị định 30/2020/NĐ-CP) */}
          <div ref={printContentRef} style={{ fontFamily: '"Times New Roman", Times, serif' }} className="space-y-4 text-black">
            <table className="header-table w-full text-center text-xs">
              <tbody>
                <tr>
                  <td className="w-[44%] align-top">
                    <p className="uppercase font-medium">TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH</p>
                    <p className="uppercase font-bold mt-0.5">
                      PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN
                    </p>
                    <div className="line-short w-24 border-t border-black mx-auto my-1" />
                    <p className="mt-1">Số: ....../XN-VHB-QLKH</p>
                  </td>
                  <td className="w-[56%] align-top">
                    <p className="uppercase font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                    <p className="font-bold mt-0.5">Độc lập - Tự do - Hạnh phúc</p>
                    <div className="line-motto w-40 border-t border-black mx-auto my-1" />
                    <p className="italic mt-1">
                      Hòa Bình, ngày {String(new Date().getDate()).padStart(2, '0')} tháng{' '}
                      {String(new Date().getMonth() + 1).padStart(2, '0')} năm{' '}
                      {new Date().getFullYear()}
                    </p>
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="text-center py-2">
              <h1 className="text-base sm:text-lg font-extrabold uppercase text-[#141B45]">
                LÝ LỊCH KHOA HỌC &amp; PHIẾU XÁC NHẬN KHỐI LƯỢNG NCKH
              </h1>
              <p className="subtitle text-xs text-muted-foreground italic">
                Trích xuất tự động từ Hệ thống Quản lý NCKH VHB ngày {formatDateVN(new Date())}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase text-[#141B45] border-b border-border pb-1 mb-2">
                I. Thông tin chung về nhân sự
              </h2>
              <table className="info-grid w-full text-xs">
                <tbody>
                  <tr>
                    <td className="py-1 w-1/2">
                      <strong>Họ và tên:</strong> {person.fullName}
                    </td>
                    <td className="py-1 w-1/2">
                      <strong>Mã hồ sơ:</strong> {person.code}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1">
                      <strong>Phân loại:</strong>{' '}
                      {PERSON_TYPE_NAMES[person.personType] || person.personType}
                    </td>
                    <td className="py-1">
                      <strong>Học vị / Chức danh:</strong> {person.academicDegree || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1">
                      <strong>Đơn vị công tác:</strong>{' '}
                      {person.unitId?.name || person.externalOrganization || '—'}
                    </td>
                    <td className="py-1">
                      <strong>Email / Điện thoại:</strong>{' '}
                      {[person.email, person.phone].filter(Boolean).join(' · ') || '—'}
                    </td>
                  </tr>
                  {(person.orcid || person.scopusId || person.hIndex !== null) && (
                    <tr>
                      <td colSpan={2} className="py-1">
                        <strong>Định danh học thuật quốc tế:</strong>{' '}
                        {[
                          person.orcid ? `ORCID: ${person.orcid}` : '',
                          person.scopusId ? `Scopus ID: ${person.scopusId}` : '',
                          person.hIndex !== null && person.hIndex !== undefined
                            ? `h-index: ${person.hIndex}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' | ')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase text-[#141B45] border-b border-border pb-1 mb-2">
                II. Đề tài &amp; Nhiệm vụ KHCN tham gia ({(data.projects?.length || 0) + (data.studentProjects?.length || 0)})
              </h2>
              <table className="data w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#EEF1FB]">
                    <th className="border border-slate-300 px-2.5 py-1.5 w-10">STT</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-32">Mã đề tài</th>
                    <th className="border border-slate-300 px-2.5 py-1.5">Tên đề tài / Nhiệm vụ</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-28">Cấp / Loại</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-24">Năm học</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(data.projects || []), ...(data.studentProjects || [])].length === 0 ? (
                    <tr>
                      <td colSpan={5} className="border border-slate-300 px-3 py-2 text-center italic">
                        Chưa có dữ liệu đề tài KHCN.
                      </td>
                    </tr>
                  ) : (
                    [...(data.projects || []), ...(data.studentProjects || [])].map((p, idx) => (
                      <tr key={p._id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{p.code}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{p.titleVi}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {p.level || 'NCKH Sinh viên'}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{p.academicYear}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase text-[#141B45] border-b border-border pb-1 mb-2">
                III. Bài báo Tạp chí &amp; Kỷ yếu Hội thảo khoa học ({data.publications?.length || 0})
              </h2>
              <table className="data w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#EEF1FB]">
                    <th className="border border-slate-300 px-2.5 py-1.5 w-10">STT</th>
                    <th className="border border-slate-300 px-2.5 py-1.5">Tên công trình công bố</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-48">Nơi công bố (Tạp chí / Hội thảo)</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-16">Năm</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.publications || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="border border-slate-300 px-3 py-2 text-center italic">
                        Chưa có dữ liệu công bố khoa học.
                      </td>
                    </tr>
                  ) : (
                    data.publications.map((pub, idx) => (
                      <tr key={pub._id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {pub.title}
                          {pub.doi ? ` (DOI: ${pub.doi})` : ''}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {pub.journalName || pub.conferenceName || '—'}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                          {pub.publishYear}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase text-[#141B45] border-b border-border pb-1 mb-2">
                IV. Giáo trình, Học liệu &amp; Văn bằng SHTT ({(data.teachingMaterials?.length || 0) + (data.ipAssets?.length || 0)})
              </h2>
              <table className="data w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#EEF1FB]">
                    <th className="border border-slate-300 px-2.5 py-1.5 w-10">STT</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-28">Mã hồ sơ</th>
                    <th className="border border-slate-300 px-2.5 py-1.5">Tên giáo trình / sách / tài sản SHTT</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 w-20">Năm</th>
                  </tr>
                </thead>
                <tbody>
                  {[...(data.teachingMaterials || []), ...(data.ipAssets || [])].length === 0 ? (
                    <tr>
                      <td colSpan={4} className="border border-slate-300 px-3 py-2 text-center italic">
                        Chưa có dữ liệu giáo trình / sở hữu trí tuệ.
                      </td>
                    </tr>
                  ) : (
                    [...(data.teachingMaterials || []), ...(data.ipAssets || [])].map((item, idx) => (
                      <tr key={item._id}>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{item.code}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">
                          {item.title || item.name}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                          {item.publishYear}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {person.personType !== 'student' && (
              <div>
                <h2 className="text-xs font-bold uppercase text-[#141B45] border-b border-border pb-1 mb-2">
                  V. Bảng xác nhận Điểm &amp; Giờ chuẩn NCKH đã chốt ({data.conversions?.length || 0} sản phẩm)
                </h2>
                <table className="data w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-[#EEF1FB]">
                      <th className="border border-slate-300 px-2.5 py-1.5">Mã &amp; Tên sản phẩm</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 w-28">Quy tắc</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 w-20">Tỷ lệ</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 w-20">Điểm</th>
                      <th className="border border-slate-300 px-2.5 py-1.5 w-24">Giờ chuẩn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.conversions || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="border border-slate-300 px-3 py-2 text-center italic">
                          Chưa có bản ghi chốt giờ NCKH.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {data.conversions.map((c) => (
                          <tr key={c._id}>
                            <td className="border border-slate-300 px-2.5 py-1.5">
                              <strong>{c.sourceCode}</strong> – {c.sourceTitle}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                              {c.ruleGroupCode} (v{c.ruleVersion})
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                              {(c.shareRatio * 100).toFixed(1)}%
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                              {Number(c.convertedPoints).toFixed(2)}
                            </td>
                            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-bold">
                              {Number(c.convertedHours).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-bold">
                          <td colSpan={3} className="border border-slate-300 px-2.5 py-1.5 text-right">
                            TỔNG CỘNG (Định mức yêu cầu: {quota.quotaHours} giờ)
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                            {Number(quota.totalPoints || 0).toFixed(2)}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-1.5 text-right text-[#141B45]">
                            {Number(quota.totalHours || 0).toFixed(2)} giờ
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <table className="sign-table w-full text-center text-xs pt-6">
              <tbody>
                <tr>
                  <td className="w-1/3 py-4">
                    <p className="font-bold uppercase">NGƯỜI KÊ KHAI</p>
                    <p className="italic">(Ký, ghi rõ họ tên)</p>
                    <div className="h-14" />
                    <p className="font-bold">{person.fullName}</p>
                  </td>
                  <td className="w-1/3 py-4">
                    <p className="font-bold uppercase">TRƯỞNG ĐƠN VỊ QUẢN LÝ</p>
                    <p className="italic">(Ký xác nhận)</p>
                    <div className="h-14" />
                    <p className="font-bold">{person.unitId?.name || ''}</p>
                  </td>
                  <td className="w-1/3 py-4">
                    <p className="font-bold uppercase">TRƯỞNG PHÒNG QLKH&amp;XB</p>
                    <p className="italic">(Ký tên, đóng dấu xác nhận)</p>
                    <div className="h-14" />
                    <p className="font-bold" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
