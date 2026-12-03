import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await currentUser();
  if (!me) redirect("/api/auth/logout"); // phiên hết hiệu lực: xóa cookie để không bị vòng lặp chuyển trang
  return <AppShell me={me}>{children}</AppShell>;
}
