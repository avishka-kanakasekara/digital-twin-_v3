import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, Activity, Crosshair, BarChart3, AlertTriangle, Users2, Search, Building2, UserCircle, Briefcase, Trophy, Brain, Settings, LogOut, Bell, UserCog, ShieldCheck, Menu, X, ChevronRight } from 'lucide-react';
import { Modal } from './Modal';
import { GlobalAIChatbot } from './chat/GlobalAIChatbot';
import { canAccessEmployeeTwin, canAccessOrgTwin, useAuth } from '../contexts/AuthContext';
import { useEmployee } from '../contexts/EmployeeContext';
import api from '../lib/api';

interface SystemAlertItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  severity: 'warning' | 'critical' | 'info';
  source: 'notification' | 'anomaly';
  unread: boolean;
}

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const { currentEmployee, employees, setCurrentEmployee } = useEmployee();
  const orgTwinAllowed = canAccessOrgTwin(user);
  const employeeTwinAllowed = canAccessEmployeeTwin(user);
  const person = currentEmployee || user;
  const initials = person?.initials || 'ME';
  const displayName = person?.full_name || 'Signed in';
  const displayRole = person?.role || 'Employee';
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const searchContainerRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const [systemAlerts, setSystemAlerts] = React.useState<SystemAlertItem[]>([]);
  const [alertsLoading, setAlertsLoading] = React.useState(false);
  const [dismissedAnomalies, setDismissedAnomalies] = React.useState<string[]>([]);
  const [isProfileOpen, setIsProfileOpen] = React.useState(false);

  const loadNotifications = React.useCallback(async () => {
    setAlertsLoading(true);
    const items: SystemAlertItem[] = [];
    const [notifRes, anomRes] = await Promise.allSettled([
      api.organization.getRoleNotifications(),
      orgTwinAllowed ? api.organization.getAnomalies() : Promise.resolve({ anomalies: [] }),
    ]);

    if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value)) {
      notifRes.value.forEach((n: any) => {
        items.push({
          id: String(n.id),
          title: n.roleTitle ? `${n.roleTitle}${n.employeeName ? ` · ${n.employeeName}` : ''}` : 'Role Match Notification',
          description: n.description || 'New match or dispatch notification.',
          timestamp: n.timestamp || 'Recent',
          severity: 'info',
          source: 'notification',
          unread: (n.status || 'unread') === 'unread',
        });
      });
    }

    if (anomRes.status === 'fulfilled' && Array.isArray(anomRes.value?.anomalies)) {
      anomRes.value.anomalies.slice(0, 5).forEach((a: any, idx: number) => {
        const aid = `anom-${a.id || a.entity || idx}`;
        if (dismissedAnomalies.includes(aid)) return;
        items.push({
          id: aid,
          title: `${a.entity || 'Organizational Unit'} Telemetry Alert`,
          description: a.reason || a.description || 'Anomaly detected in organizational metrics.',
          timestamp: 'Live ML Monitor',
          severity: a.severity === 'critical' ? 'critical' : 'warning',
          source: 'anomaly',
          unread: true,
        });
      });
    }

    setSystemAlerts(items);
    setAlertsLoading(false);
  }, [orgTwinAllowed, dismissedAnomalies]);

  React.useEffect(() => {
    loadNotifications();
    const handler = () => loadNotifications();
    window.addEventListener('role_notifications_updated', handler);
    return () => window.removeEventListener('role_notifications_updated', handler);
  }, [loadNotifications]);

  const unreadAlertsCount = React.useMemo(
    () => systemAlerts.filter((a) => a.unread).length,
    [systemAlerts]
  );

  const handleDismissAlert = async (alert: SystemAlertItem) => {
    if (alert.source === 'notification') {
      await api.organization.updateRoleNotificationStatus(alert.id, 'read').catch(() => {});
      setSystemAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, unread: false } : a)));
    } else {
      setDismissedAnomalies((prev) => [...prev, alert.id]);
      setSystemAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    }
  };
  const [navOpen, setNavOpen] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    setNavOpen(false);
    setIsSearchOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const orgNavItems = [
    { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={16} strokeWidth={2} /> },
    { name: 'Role Architect', path: '/role-architect', icon: <Crosshair size={16} strokeWidth={2} /> },
    { name: 'Workforce Intelligence', path: '/workforce', icon: <BarChart3 size={16} strokeWidth={2} /> },
    { name: 'Scenario Simulator', path: '/simulator', icon: <Activity size={16} strokeWidth={2} /> },
    { name: 'Talent Marketplace', path: '/talent-marketplace', icon: <Briefcase size={16} strokeWidth={2} /> },
    { name: 'Team Assembly', path: '/team-builder', icon: <Users2 size={16} strokeWidth={2} /> },
    { name: 'Succession & Transfer', path: '/succession', icon: <ShieldCheck size={16} strokeWidth={2} /> },
  ];

  const empNavItems = [
    { name: 'Personal Twin', path: '/employee-twin', icon: <Users size={16} strokeWidth={2} /> },
    { name: 'Career Coach', path: '/career-coach', icon: <Crosshair size={16} strokeWidth={2} /> },
    { name: 'Gamification Hub', path: '/gamification-hub', icon: <Trophy size={16} strokeWidth={2} /> },
    { name: 'Learning Hub', path: '/learning-hub', icon: <Brain size={16} strokeWidth={2} /> },
  ];

  const searchablePages = React.useMemo(() => {
    const pages: { name: string; section: string; path: string }[] = [];
    if (orgTwinAllowed) {
      orgNavItems.forEach((item) => pages.push({ name: item.name, section: 'Organization Twin', path: item.path }));
      pages.push({ name: 'Admin Settings', section: 'System', path: '/admin/settings' });
    }
    if (employeeTwinAllowed) {
      empNavItems.forEach((item) => pages.push({ name: item.name, section: 'Employee Twin', path: item.path }));
    }
    return pages;
  }, [orgTwinAllowed, employeeTwinAllowed]);

  const searchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchedPages: [], matchedPeople: [] };

    const matchedPages = searchablePages
      .filter((p) => p.name.toLowerCase().includes(q) || p.section.toLowerCase().includes(q))
      .slice(0, 5);
    const matchedPeople = orgTwinAllowed
      ? employees
          .filter(
            (emp) =>
              emp.full_name?.toLowerCase().includes(q) ||
              emp.role?.toLowerCase().includes(q) ||
              emp.department?.toLowerCase().includes(q) ||
              emp.location?.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    return { matchedPages, matchedPeople };
  }, [searchQuery, searchablePages, employees, orgTwinAllowed]);

  const breadcrumb = React.useMemo(() => {
    const path = decodeURIComponent(location.pathname).toLowerCase();
    if (path === '/' || path === '') return { section: 'Organization Twin', page: 'Dashboard', subtitle: 'Executive overview of organizational health, workforce growth, and departmental performance.' };
    if (path.includes('role-architect') || path.includes('role architect')) return { section: 'Organization Twin', page: 'Role Architect', subtitle: 'Define a role. AI researches the market and suggests what it requires. You decide.' };
    if (path.includes('strategy-architect')) return { section: 'Organization Twin', page: 'Strategy Architect', subtitle: 'Architect future roles and bridge capability gaps against strategic workforce demands.' };
    if (path.includes('workforce') || path.includes('radar')) return { section: 'Organization Twin', page: 'Workforce Intelligence', subtitle: 'Monitor workforce capability gaps, at-risk roles, and succession health across teams.' };
    if (path.includes('simulator')) return { section: 'Organization Twin', page: 'Scenario Simulator', subtitle: 'Model headcount, operating cost, and reskilling scenarios against frozen baselines.' };
    if (path.includes('talent-marketplace')) return { section: 'Organization Twin', page: 'Digital Talent Marketplace', subtitle: 'Manage open internal roles, project gigs, and talent mobility pipeline across the organization.' };
    if (path.includes('team-builder') || path.includes('team-assembly') || path.includes('team assembly')) return { section: 'Organization Twin', page: 'Team Assembly', subtitle: 'Assemble cross-functional project squads, synthesize capabilities, match internal talent, and dispatch opportunities.' };
    if (path.includes('succession')) return { section: 'Organization Twin', page: 'Succession & Knowledge Transfer', subtitle: 'Ranked successors for business-critical roles, an HR-approved pairing, and tracked handovers so critical knowledge stays protected.' };
    if (path.includes('employee-twin')) return { section: 'Employee Twin', page: 'Personal Dashboard', subtitle: 'Real-time competency architecture, workload health, and career progression horizon.' };
    if (path.includes('career-coach')) return { section: 'Employee Twin', page: 'Career Coach', subtitle: 'Personalized career path guidance, skill gaps, and readiness coaching.' };
    if (path.includes('gamification-hub')) return { section: 'Employee Twin', page: 'Gamification Hub', subtitle: 'Track growth milestones, badges, and peer recognition.' };
    if (path.includes('learning-hub')) return { section: 'Employee Twin', page: 'Learning Recommendation', subtitle: 'Curated courses and hands-on learning mapped to your target skills.' };
    if (path.includes('admin/settings')) return { section: 'System', page: 'Admin Settings', subtitle: 'Manage departments, role definitions, skills, users, and system integrations.' };
    return { section: 'Organization Twin', page: 'Overview', subtitle: '' };
  }, [location.pathname]);


  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-all whitespace-nowrap ${
      isActive
        ? 'bg-blue-50/90 text-blue-700 font-semibold ring-1 ring-blue-200/70 shadow-[0_1px_2px_rgba(37,99,235,0.06)]'
        : 'text-slate-600 font-medium hover:bg-slate-100/70 hover:text-slate-900'
    }`;

  return (
    <div className="app-shell flex h-screen overflow-hidden">
      {navOpen && <button type="button" className="nav-backdrop" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <aside className={`app-sidebar bg-white/95 backdrop-blur-xl flex flex-col m-4 rounded-2xl overflow-hidden border border-slate-200/90 shadow-2xs ${navOpen ? 'is-open' : ''}`}>
        <div className="px-4 py-2.5 border-b border-slate-100 app-sidebar-head">
          <div className="min-w-0">
            <h1 className="text-base font-extrabold bg-clip-text text-transparent leading-tight" style={{ backgroundImage: 'linear-gradient(to right, var(--color-primary), var(--color-secondary))', WebkitBackgroundClip: 'text' }}>
              Culture Connect
            </h1>
            <p className="text-[10.5px] font-medium text-slate-400 mt-0.5 leading-snug truncate">
              Predictive Workforce Intelligence
            </p>
          </div>
          <button type="button" className="nav-close" aria-label="Close navigation" onClick={() => setNavOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 flex flex-col gap-3 px-2.5 py-3 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {/* Organization Twin Section (Admin & HR only) */}
          {orgTwinAllowed && (
            <div className="space-y-0.5">
              <div className="px-2.5 py-1.5 flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <Building2 size={12} className="text-blue-600" />
                </span>
                <span>Organization Twin</span>
              </div>
              {orgNavItems.map((item) => (
                <NavLink key={item.path} to={item.path} end={item.path === '/'} className={navLinkClass}>
                  <span className="w-4 h-4 flex items-center justify-center shrink-0">{item.icon}</span>
                  <span className="truncate">{item.name}</span>
                </NavLink>
              ))}
            </div>
          )}

          {/* Employee Twin Section (hidden for Admin accounts) */}
          {employeeTwinAllowed && (
            <div className={`space-y-0.5 ${orgTwinAllowed ? 'pt-2.5 border-t border-slate-100' : ''}`}>
              <div className="px-2.5 py-1.5 flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <UserCircle size={12} className="text-violet-600" />
                </span>
                <span>Employee Twin</span>
              </div>
              {empNavItems.map((item) => (
                <NavLink key={item.path} to={item.path} className={navLinkClass}>
                  <span className="w-4 h-4 flex items-center justify-center shrink-0">{item.icon}</span>
                  <span className="truncate">{item.name}</span>
                </NavLink>
              ))}
            </div>
          )}

          {/* Admin Settings link anchored at bottom for Admin & HR */}
          {orgTwinAllowed && (
            <div className="mt-auto pt-2.5 border-t border-slate-100 space-y-0.5">
              <NavLink to="/admin/settings" className={navLinkClass}>
                <span className="w-4 h-4 flex items-center justify-center shrink-0">
                  <Settings size={16} strokeWidth={2} />
                </span>
                <span className="truncate">Admin Settings</span>
              </NavLink>
            </div>
          )}
        </nav>

        <button onClick={() => setIsProfileOpen(true)} className="px-3.5 py-3 border-t border-slate-100 hover:bg-slate-50/90 transition-colors text-left w-full cursor-pointer group">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center text-white text-xs font-bold shadow-2xs shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors truncate">{displayName}</p>
                <p className="text-[10.5px] text-slate-400 truncate">{displayRole}</p>
              </div>
            </div>
            <ChevronRight size={14} className="text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
          </div>
        </button>
      </aside>

      {/* Main Content */}
      <main className="app-main flex-1 flex flex-col overflow-hidden m-4 ml-0">
        <header className="app-topbar glass rounded-2xl mb-4 flex items-center justify-between px-5 py-2.5 border border-white/80 shadow-[0_4px_20px_rgb(0,0,0,0.03)] relative z-30 overflow-visible bg-white/65 backdrop-blur-xl">
          <div className="app-brand flex items-center gap-3 relative z-10 min-w-0">
            <button type="button" className="nav-toggle" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
              <Menu size={18} />
            </button>
            <div className="min-w-0 flex flex-col">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-[13px] min-w-0">
                <span className="text-slate-400 font-semibold whitespace-nowrap hidden sm:inline">{breadcrumb.section}</span>
                <ChevronRight size={14} className="text-slate-300 shrink-0 hidden sm:inline" />
                <span className="text-slate-900 font-bold truncate">{breadcrumb.page}</span>
              </nav>
              {breadcrumb.subtitle && (
                <p className="text-[11px] text-slate-500 truncate mt-0.5 hidden md:block">
                  {breadcrumb.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="app-tools flex items-center gap-2.5 relative z-10 shrink-0">
            <div ref={searchContainerRef} className="relative">
              <div className="app-search h-9 rounded-xl bg-white border border-slate-200/90 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100/80 px-3 flex items-center gap-2 transition-all shadow-2xs">
                <Search size={14} className="text-slate-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  placeholder="Search pages, employees, roles..."
                  aria-label="Search workspace"
                  className="flex-1 min-w-0 bg-transparent outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer shrink-0"
                  >
                    <X size={13} />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center justify-center h-5 px-1.5 text-[10px] font-semibold bg-slate-100 border border-slate-200/80 rounded text-slate-400 shrink-0">
                    Ctrl K
                  </kbd>
                )}
              </div>

              {isSearchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-200/90 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {searchResults.matchedPages.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Matching Modules
                        </p>
                        {searchResults.matchedPages.map((p) => (
                          <button
                            key={p.path}
                            type="button"
                            onClick={() => {
                              navigate(p.path);
                              setIsSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <span className="text-xs font-semibold text-slate-800 truncate">{p.name}</span>
                            <span className="text-[10px] font-medium text-slate-400 shrink-0">{p.section}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.matchedPeople.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Employees
                        </p>
                        {searchResults.matchedPeople.map((emp) => (
                          <button
                            key={emp.id}
                            type="button"
                            onClick={() => {
                              setCurrentEmployee(emp);
                              navigate('/employee-twin');
                              setIsSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                {emp.initials || emp.full_name?.slice(0, 2).toUpperCase()}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 truncate">{emp.full_name}</p>
                                <p className="text-[10px] text-slate-500 truncate">{emp.role} · {emp.department}</p>
                              </div>
                            </div>
                            <ChevronRight size={13} className="text-slate-300 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.matchedPages.length === 0 && searchResults.matchedPeople.length === 0 && (
                      <div className="px-4 py-5 text-center text-xs text-slate-400">
                        No matches found for &ldquo;{searchQuery.trim()}&rdquo;
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button 
              onClick={() => {
                setIsNotificationsOpen(true);
                loadNotifications();
              }}
              className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center text-slate-500 hover:text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition-all shadow-2xs border border-slate-200/80 relative group cursor-pointer"
              aria-label="System Notifications"
            >
              <Bell size={16} />
              {unreadAlertsCount > 0 && (
                <span className="absolute top-1.5 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="hidden md:flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-xl bg-white/85 hover:bg-white border border-slate-200/80 transition-all shadow-2xs cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                {initials}
              </span>
              <span className="text-left leading-tight">
                <span className="block text-[11px] font-bold text-slate-900 whitespace-nowrap">{displayName}</span>
                <span className="block text-[9.5px] text-slate-400 whitespace-nowrap">{displayRole}</span>
              </span>
            </button>
          </div>
        </header>
        <div className="app-content flex-1 overflow-y-auto pr-2" style={{ scrollbarWidth: 'thin' }}>
          <Outlet />
        </div>
      </main>
      
      <Modal isOpen={isNotificationsOpen} onClose={() => setIsNotificationsOpen(false)} title="System Notifications">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 max-h-[340px] overflow-y-auto pr-1">
            {alertsLoading && systemAlerts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">Loading live alerts…</p>
            ) : systemAlerts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No active notifications or telemetry alerts.</p>
            ) : (
              systemAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-xl border flex gap-3 items-start justify-between ${
                    alert.severity === 'critical'
                      ? 'bg-rose-50/70 border-rose-200/80'
                      : alert.severity === 'warning'
                      ? 'bg-amber-50/70 border-amber-200/80'
                      : 'bg-slate-50/80 border-slate-200/80'
                  }`}
                >
                  <div className="flex gap-3 items-start min-w-0">
                    {alert.severity === 'info' ? (
                      <Activity size={16} className="text-blue-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle
                        size={16}
                        className={`shrink-0 mt-0.5 ${alert.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'}`}
                      />
                    )}
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 truncate">{alert.title}</h4>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">{alert.description}</p>
                      <span className="text-[10px] text-slate-400 mt-1.5 block">{alert.timestamp}</span>
                    </div>
                  </div>
                  {alert.unread && (
                    <button
                      type="button"
                      onClick={() => handleDismissAlert(alert)}
                      className="text-[10px] font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 rounded-lg bg-white border border-slate-200/80 shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <Modal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} title="User Profile Settings">
        <div className="flex flex-col items-center justify-center py-8 relative">
          <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl pointer-events-none opacity-30" style={{ backgroundColor: '#8b5cf6', transform: 'translate(20%, -40%)' }}></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 rounded-full blur-3xl pointer-events-none opacity-20" style={{ backgroundColor: '#3b82f6', transform: 'translate(-30%, 30%)' }}></div>
          
          <div className="relative group mb-5">
            <div className="absolute inset-0 rounded-full blur-md opacity-40 group-hover:opacity-70 transition-opacity duration-500" style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #8b5cf6 100%)' }}></div>
            <div className="w-24 h-24 rounded-full flex items-center justify-center text-white text-3xl font-black shadow-xl relative z-10 border-[3px]" style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)', borderColor: 'rgba(255,255,255,0.8)' }}>
              {initials}
            </div>
            <div className="absolute bottom-1 right-1 w-5 h-5 rounded-full border-2 bg-emerald-500 z-20" style={{ borderColor: '#ffffff' }}></div>
          </div>
          
          <h3 className="text-base font-bold text-slate-800 mb-1">{displayName}</h3>
          <p className="text-xs font-semibold text-slate-500 mb-6 uppercase tracking-wider">{displayRole}{person?.department ? ` • ${person.department}` : ''}</p>
          
          <div className="w-full flex flex-col gap-3 relative z-10">
            {orgTwinAllowed && (
              <button 
                onClick={() => {
                  setIsProfileOpen(false);
                  navigate('/admin/settings');
                }}
                className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold rounded-2xl transition-all shadow-sm hover:shadow text-left flex items-center justify-between border cursor-pointer group"
                style={{ borderColor: 'rgba(226, 232, 240, 0.8)' }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
                    <Settings size={16} strokeWidth={2.5} />
                  </div>
                  <span>Admin Dashboard</span>
                </div>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-slate-300 group-hover:text-indigo-400 transition-colors"><path d="m9 18 6-6-6-6"/></svg>
              </button>
            )}
            
            <button className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold rounded-2xl transition-all shadow-sm hover:shadow text-left flex items-center justify-between border cursor-pointer group" style={{ borderColor: 'rgba(226, 232, 240, 0.8)' }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full flex items-center justify-center bg-sky-50 text-sky-600 transition-colors group-hover:bg-sky-100">
                  <UserCog size={16} strokeWidth={2.5} />
                </div>
                <span>Manage Account Settings</span>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-slate-300 group-hover:text-sky-400 transition-colors"><path d="m9 18 6-6-6-6"/></svg>
            </button>
            
            <button className="w-full py-3.5 px-5 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold rounded-2xl transition-all shadow-sm hover:shadow text-left flex items-center justify-between border cursor-pointer group mb-2" style={{ borderColor: 'rgba(226, 232, 240, 0.8)' }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full flex items-center justify-center bg-amber-50 text-amber-600 transition-colors group-hover:bg-amber-100">
                  <Bell size={16} strokeWidth={2.5} />
                </div>
                <span>Notification Preferences</span>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-slate-300 group-hover:text-amber-400 transition-colors"><path d="m9 18 6-6-6-6"/></svg>
            </button>
            
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(false);
                logout();
              }}
              className="w-full py-4 px-5 text-white text-[15px] font-extrabold tracking-wide rounded-2xl transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 text-left flex items-center justify-center gap-3 border-none cursor-pointer group mt-3"
              style={{ background: 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)', boxShadow: '0 8px 20px -6px rgba(225, 29, 72, 0.5)' }}
            >
              <LogOut size={18} strokeWidth={2.5} className="group-hover:-translate-x-1 transition-transform" /> 
              <span>Log Out Securely</span>
            </button>
          </div>
        </div>
      </Modal>

      <GlobalAIChatbot />
    </div>
  );
};
