/** Định dạng theo docs/FRONTEND.md (DO AIPSO SINH – không đổi kết quả hiển thị). */
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

/** 150000 → "150.000 ₫" */
export function formatVND(value: number): string {
  return money.format(value);
}

const dateParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

/** ISO UTC → "dd/MM/yyyy HH:mm" giờ Asia/Ho_Chi_Minh */
export function formatDate(iso: string | Date): string {
  const parts = Object.fromEntries(dateParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}
