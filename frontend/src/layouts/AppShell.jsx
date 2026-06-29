import { Outlet } from "react-router-dom";
import { Sidebar } from "@/components/Sidebar";
import { Toaster } from "@/components/ui/sonner";

export default function AppShell() {
  return (
    <div className="flex h-screen overflow-hidden bg-[#05050A] text-white">
      <Sidebar />
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
      <Toaster theme="dark" position="top-right" />
    </div>
  );
}
