"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  LogOut,
  Menu,
  Search,
  UserCheck,
  X,
  CheckCheck,
  ChevronRight,
  Monitor,
  Smartphone,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/ToastProvider";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  is_read: boolean;
  created_at: string;
}

interface AppShellProps {
  role: "vendor" | "agent" | "admin";
  portalTitle: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

export function AppShell({ role, portalTitle, navItems, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userName, setUserName] = useState("Demo User");
  const [userEmail, setUserEmail] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [markingRead, setMarkingRead] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [agentView, setAgentView] = useState<"web" | "mobile">("web");
  const isAgentMobile = role === "agent" && agentView === "mobile";

  useEffect(() => {
    const savedAgentView = localStorage.getItem("vendorhub-agent-view");
    if (savedAgentView === "mobile" || savedAgentView === "web") setAgentView(savedAgentView);
  }, []);

  function chooseAgentView(view: "web" | "mobile") {
    setAgentView(view);
    localStorage.setItem("vendorhub-agent-view", view);
    setSidebarOpen(false);
  }

  const loadSessionAndNotifications = useCallback(async () => {
    try {
      const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
      if (meRes.status === 401) {
        router.push("/login");
        return;
      }
      if (meRes.ok) {
        const me = await meRes.json();
        setUserName(me.user?.full_name || "User");
        setUserEmail(me.user?.email || "");
        setUnreadCount(me.unreadNotifications || 0);
      }
      const nRes = await fetch("/api/v1/notifications", { cache: "no-store" });
      if (nRes.ok) {
        const nData = await nRes.json();
        setNotifications(nData.notifications || []);
      }
    } catch {
      // Ignore transient polling failure
    }
  }, [router]);

  useEffect(() => {
    loadSessionAndNotifications();
    const interval = setInterval(loadSessionAndNotifications, 20000);
    return () => clearInterval(interval);
  }, [loadSessionAndNotifications]);

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function markAllRead() {
    if (markingRead || unreadCount === 0) return;
    setMarkingRead(true);
    try {
      const response = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });

      if (response.status === 401) {
        router.push("/login");
        return;
      }
      if (!response.ok) {
        showToast({ type: "error", title: "Could not update notifications", message: "Please try again." });
        return;
      }

      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      showToast({ type: "error", title: "Connection lost", message: "Notifications were not updated. Check your connection and try again." });
    } finally {
      setMarkingRead(false);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const target =
      role === "vendor"
        ? `/vendor/inventory?q=${encodeURIComponent(searchQuery.trim())}`
        : role === "agent"
          ? `/agent/collections?q=${encodeURIComponent(searchQuery.trim())}`
          : `/admin/inventory?q=${encodeURIComponent(searchQuery.trim())}`;
    router.push(target);
  }

  return (
    <div className={`min-h-dvh flex flex-col lg:flex-row bg-[#f5f7f8] ${isAgentMobile ? "agent-mobile-preview" : ""}`}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navigation Sidebar */}
      <aside
        className={`${isAgentMobile ? "hidden" : "fixed inset-y-0 left-0 z-50 w-68 transform bg-white border-r border-gray-200 transition-transform duration-200 lg:static lg:translate-x-0 flex flex-col"} ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <Link href={`/${role}`} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#42c8b7] text-slate-950 font-black text-lg shadow-xs">
              C
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-gray-900 leading-none">
                Cashify <span className="text-[#0f766e]">VendorHub</span>
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-gray-500">{portalTitle}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active =
              item.href === `/${role}`
                ? pathname === item.href
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setSidebarOpen(false)}
                className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#ecfdf9] text-[#0f766e] font-semibold border-l-4 border-[#0f766e]"
                    : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={active ? "text-[#0f766e]" : "text-gray-500 group-hover:text-gray-800"}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {active && <ChevronRight className="h-4 w-4 shrink-0 text-[#0f766e]" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-gray-100 p-4">
          <div className="rounded-xl bg-gray-50 p-3 border border-gray-200/70">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0f766e] text-white text-xs font-bold">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-gray-900">{userName}</p>
                <p className="truncate text-[11px] text-gray-500">{userEmail || role.toUpperCase()}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-xs">
          <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 ${isAgentMobile ? "hidden" : "lg:hidden"}`}
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <search className={`${isAgentMobile ? "hidden" : "hidden sm:block w-72 md:w-88"}`}>
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search device code, brand, batch..."
                    aria-label="Search inventory or batches"
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#0f766e] focus:bg-white focus:outline-none"
                  />
                </form>
              </search>
            </div>

            <div className="flex items-center gap-2.5">
              <span className={`${isAgentMobile ? "hidden" : "hidden md:inline-flex"} items-center gap-1.5 rounded-full border border-teal-200 bg-[#ecfdf9] px-3 py-1 text-xs font-semibold text-[#0f766e]`}>
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {role.toUpperCase()} PORTAL
              </span>

              {role === "agent" && (
                <div role="group" aria-label="Agent display mode" className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => chooseAgentView("mobile")}
                    aria-pressed={agentView === "mobile"}
                    aria-label="Preview agent app on mobile"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold ${agentView === "mobile" ? "bg-[#0f766e] text-white" : "text-gray-600 hover:bg-white"}`}
                  >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mobile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => chooseAgentView("web")}
                    aria-pressed={agentView === "web"}
                    aria-label="View agent app on web"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold ${agentView === "web" ? "bg-[#0f766e] text-white" : "text-gray-600 hover:bg-white"}`}
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Web</span>
                  </button>
                </div>
              )}

              <ThemeToggle />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Open notifications"
                  aria-expanded={notifOpen}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                >
                  <Bell className="h-4.5 w-4.5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-gray-200 bg-white shadow-xl z-50">
                    <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                      <p className="text-sm font-bold text-gray-900">Notifications</p>
                      <button
                        type="button"
                        onClick={markAllRead}
                        disabled={markingRead || unreadCount === 0}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f766e] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {markingRead ? "Updating..." : "Mark all read"}
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-gray-500 text-center">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 text-xs ${n.is_read ? "bg-white" : "bg-[#ecfdf9]/60"}`}
                          >
                            <p className="font-semibold text-gray-900">{n.title}</p>
                            <p className="mt-0.5 text-gray-600">{n.message}</p>
                            {n.link && (
                              <Link
                                href={n.link}
                                onClick={() => setNotifOpen(false)}
                                className="mt-1.5 inline-block font-semibold text-[#0f766e] hover:underline"
                              >
                                View details →
                              </Link>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className={`flex-1 p-4 lg:p-6 pb-20 lg:pb-8 ${isAgentMobile ? "agent-mobile-content" : ""}`}>{children}</main>
        {isAgentMobile && (
          <nav aria-label="Agent mobile navigation" className="agent-mobile-nav">
            {navItems.slice(0, 5).map((item) => {
              const active = item.href === "/agent" ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={active ? "agent-mobile-nav-link is-active" : "agent-mobile-nav-link"}>
                  <span aria-hidden="true">{item.icon}</span>
                  <span className="agent-mobile-nav-label">{item.label.replace("Assigned Collections", "Assigned").replace("Device Verification", "Verify").replace("Collection History", "History")}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
