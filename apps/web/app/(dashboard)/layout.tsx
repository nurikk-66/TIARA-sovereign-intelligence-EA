"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import { isAuthenticated } from "@/lib/auth";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }
    setChecked(true);
  }, [router]);

  if (!checked) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <span className="material-symbols-outlined text-primary animate-spin text-3xl">
          progress_activity
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface-container-lowest">
      <Sidebar />
      <div className="flex-1 ml-[280px] flex flex-col">{children}</div>
    </div>
  );
}
