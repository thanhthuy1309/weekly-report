import "server-only";
import { getAiSettings } from "./aiSettings";
import { hasHangul, hasVietnamese, translateItems, type TranslateItem } from "./translate";

/**
 * Tự dịch khi lưu. Dịch lỗi (hoặc chưa cấu hình key) thì vẫn lưu bản gốc và trả về warning để báo người dùng.
 * Mỗi job: văn bản cần dịch + hàm gán kết quả.
 */
interface Job extends TranslateItem {
  apply: (out: string) => void;
}

async function run(jobs: Job[]): Promise<string | undefined> {
  if (!jobs.length) return;
  try {
    if (!(await getAiSettings()).apiKey) return "Chưa cấu hình Gemini (Admin › Tài khoản AI) nên chưa tự dịch, đã lưu bản gốc";
    const out = await translateItems(jobs.map(({ text, to }) => ({ text, to })));
    jobs.forEach((j, i) => out[i] && j.apply(out[i]));
  } catch (e) {
    return `Đã lưu bản gốc nhưng chưa dịch được: ${e instanceof Error ? e.message : e}`;
  }
}

/** Tasks: tên công việc → tiếng Anh (thay bản gốc); AI uses & Comment → "KR / VN" (bỏ qua nếu đã có chữ Hàn). */
export async function autoTranslateTask<T extends { task_name: string; ai_uses: string; comment: string }>(t: T): Promise<{ task: T; warning?: string }> {
  const task = { ...t };
  const jobs: Job[] = [];
  if (hasVietnamese(task.task_name)) jobs.push({ text: task.task_name, to: "en", apply: (o) => (task.task_name = o.slice(0, 300)) });
  for (const k of ["ai_uses", "comment"] as const) {
    const vn = task[k].trim();
    if (vn && !hasHangul(vn)) jobs.push({ text: vn, to: "ko", apply: (o) => (task[k] = `${o} / ${vn}`.slice(0, 2000)) });
  }
  return { task, warning: await run(jobs) };
}

/** Ô KR trống thì dịch từ ô VN. */
export async function fillKr<T extends Record<string, unknown>>(obj: T, pairs: [krKey: keyof T & string, vnKey: keyof T & string][]): Promise<{ data: T; warning?: string }> {
  const data = { ...obj };
  const jobs: Job[] = [];
  for (const [kr, vn] of pairs) {
    const v = String(data[vn] ?? "").trim();
    if (v && !String(data[kr] ?? "").trim()) jobs.push({ text: v, to: "ko", apply: (o) => ((data as Record<string, unknown>)[kr] = o) });
  }
  return { data, warning: await run(jobs) };
}

/** Team Text: mỗi dòng ô KR trống thì dịch từ VN (gom 1 lần gọi). */
export async function fillKrRows<T extends { kr: string; vn: string }>(rows: T[]): Promise<{ rows: T[]; warning?: string }> {
  const out = rows.map((r) => ({ ...r }));
  const jobs: Job[] = out.filter((r) => r.vn.trim() && !r.kr.trim()).map((r) => ({ text: r.vn, to: "ko", apply: (o) => (r.kr = o) }));
  return { rows: out, warning: await run(jobs) };
}
