import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, Activity, Crosshair, BarChart3, AlertTriangle, Users2, Search, Building2, UserCircle, Briefcase, Trophy, Brain, BrainCircuit, Settings, LogOut, Bell, UserCog, ShieldCheck, Menu, X } from 'lucide-react';
import { transferAPI } from '../lib/api';
import { SearchModal } from './SearchModal';
import { Modal } from './Modal';
import { GlobalAIChatbot } from './chat/GlobalAIChatbot';
import { useAuth } from '../contexts/AuthContext';
import { useEmployee } from '../contexts/EmployeeContext';

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const { currentEmployee } = useEmployee();
  const person = currentEmployee || user;
  const initials = person?.initials || 'ME';
  const displayName = person?.full_name || 'Signed in';
  const displayRole = person?.role || 'Employee';
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const [transfers, setTransfers] = React.useState<Awaited<ReturnType<typeof transferAPI.notices>>>([]);
  React.useEffect(() => {
    let active = true;
    if (isNotificationsOpen) transferAPI.notices().then(rows => { if (active) setTransfers(rows); }).catch(() => { if (active) setTransfers([]); });
    return () => { active = false; };
  }, [isNotificationsOpen]);
  const [isProfileOpen, setIsProfileOpen] = React.useState(false);
  const [navOpen, setNavOpen] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  const orgNavItems = [
    { name: 'Organization Twin Dashboard', path: '/', icon: <LayoutDashboard size={20} /> },
    { name: 'Strategy Role Architect', path: '/strategy-architect', icon: <Crosshair size={20} /> },
    { name: 'Workforce Intelligence', path: '/workforce', icon: <BarChart3 size={20} /> },
    { name: 'Scenario Simulator', path: '/simulator', icon: <Activity size={20} /> },
    { name: 'Internal Talent Marketplace', path: '/talent-marketplace', icon: <Briefcase size={20} /> },
    { name: 'Team Builder Engine', path: '/team-builder', icon: <Users2 size={20} /> },
    { name: 'Succession Transfer Service', path: '/succession', icon: <ShieldCheck size={20} /> },
  ];

  const empNavItems = [
    { name: 'Personal Dashboard', path: '/employee-twin', icon: <Users size={20} /> },
    { name: 'Career Coach', path: '/career-coach', icon: <Crosshair size={20} /> },
    { name: 'Gamification Hub', path: '/gamification-hub', icon: <Trophy size={20} /> },
    { name: 'Learning Recommendation', path: '/learning-hub', icon: <Brain size={20} /> },
  ];


  return (
    <div className="app-shell flex h-screen overflow-hidden">
      {navOpen && <button type="button" className="nav-backdrop" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <aside className={`app-sidebar glass flex flex-col m-4 rounded-lg overflow-hidden border border-[var(--border-color)] ${navOpen ? 'is-open' : ''}`}>
        <div className="p-6 app-sidebar-head">
          <div>
          <h1 className="text-lg font-extrabold bg-clip-text text-transparent leading-tight" style={{ backgroundImage: 'linear-gradient(to right, var(--color-primary), var(--color-secondary))', WebkitBackgroundClip: 'text' }}>
            Culture Connect
          </h1>
          <p className="text-[11px] font-semibold text-secondary mt-1.5 leading-snug tracking-wide">
            Predictive Workforce Intelligence
          </p>
          </div>
          <button type="button" className="nav-close" aria-label="Close navigation" onClick={() => setNavOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 px-4 space-y-6 overflow-y-auto pb-4">
          
          {/* Organization Twin Section */}
          <div className="space-y-2">
            <div className="twin-section-header twin-section-header--org">
              <div className="twin-section-icon">
                <Building2 size={15} strokeWidth={2.5} />
              </div>
              <span className="twin-section-label">Organization Twin</span>
            </div>
            {orgNavItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors duration-150 ${
                    isActive
                      ? 'bg-white shadow-sm text-blue-600 font-bold border-slate-200/80'
                      : 'border-transparent text-slate-600 font-medium hover:bg-white/60 hover:text-slate-900'
                  }`
                }
              >
                {item.icon}
                <span className="text-sm">{item.name}</span>
              </NavLink>
            ))}
          </div>

          {/* Employee Twin Section */}
          <div className="space-y-2 pt-4">
            <div className="twin-section-header twin-section-header--emp">
              <div className="twin-section-icon">
                <UserCircle size={15} strokeWidth={2.5} />
              </div>
              <span className="twin-section-label">Employee Twin</span>
            </div>
            {empNavItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors duration-150 ${
                    isActive
                      ? 'bg-white shadow-sm text-blue-600 font-bold border-slate-200/80'
                      : 'border-transparent text-slate-600 font-medium hover:bg-white/60 hover:text-slate-900'
                  }`
                }
              >
                {item.icon}
                <span className="text-sm">{item.name}</span>
              </NavLink>
            ))}
          </div>
        </nav>
        <button onClick={() => setIsProfileOpen(true)} className="p-4 border-t border-[var(--border-subtle)] hover:bg-white/50 transition-colors text-left w-full cursor-pointer group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center text-white font-bold shadow-sm group-hover:shadow-md transition-shadow">
              {initials}
            </div>
            <div>
              <p className="text-sm font-semibold group-hover:text-primary transition-colors">{displayName}</p>
              <p className="text-xs text-tertiary">{displayRole}</p>
            </div>
          </div>
        </button>
      </aside>

      {/* Main Content */}
      <main className="app-main flex-1 flex flex-col overflow-hidden m-4 ml-0">
        <header className="app-topbar glass rounded-2xl mb-4 flex items-center justify-between px-6 border border-white/80 shadow-[0_4px_20px_rgb(0,0,0,0.03)] relative overflow-hidden bg-white/40 backdrop-blur-xl">
          <div className="absolute top-0 left-0 w-48 h-48 bg-blue-400/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 right-0 w-48 h-48 bg-purple-400/10 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="app-brand flex items-center gap-4 relative z-10">
            <button type="button" className="nav-toggle" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
              <Menu size={18} />
            </button>
            <div className="flex items-center justify-center w-10 h-10 rounded-[12px] bg-gradient-to-br from-indigo-500 to-blue-600 shadow-lg shadow-indigo-500/20 text-white shrink-0">
              <BrainCircuit size={20} strokeWidth={2.5} />
            </div>
            <div>
              <div className="app-brand-title flex items-center gap-2.5">
                <h2 className="text-[16px] font-black text-transparent bg-clip-text bg-gradient-to-r from-slate-900 to-slate-600 tracking-tight">Organization Digital Twin</h2>
                <span className="app-badge px-2 py-0.5 rounded-md bg-gradient-to-r from-emerald-50 to-emerald-100/50 border border-emerald-200/60 text-emerald-700 text-[9px] font-extrabold uppercase tracking-widest flex items-center gap-1.5 shadow-sm shadow-emerald-500/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_5px_rgba(16,185,129,0.8)]"></span> AI Active
                </span>
              </div>
              <p className="app-brand-sub text-[11px] font-semibold text-slate-500 mt-0.5 tracking-wide">Real-time predictive workforce intelligence models</p>
            </div>
          </div>

          <div className="app-tools flex items-center gap-4 relative z-10">
            <button 
              onClick={() => setIsSearchOpen(true)}
              className="app-search h-10 rounded-xl bg-white/70 border-2 border-white px-3 flex items-center justify-between text-sm text-slate-400 hover:border-blue-100 hover:text-slate-600 hover:shadow-[0_4px_15px_rgba(59,130,246,0.15)] hover:bg-white transition-all cursor-pointer shadow-[0_2px_10px_rgba(0,0,0,0.03)] group"
            >
              <div className="flex items-center gap-2 overflow-hidden mr-2">
                <Search size={16} className="shrink-0 group-hover:text-blue-500 transition-colors"/> 
                <span className="app-search-label truncate whitespace-nowrap font-medium text-[13px]">Search insights, employees, skills...</span>
              </div>
              <div className="shrink-0 flex items-center">
                <kbd className="hidden sm:flex items-center justify-center h-5 px-2 text-[10px] font-extrabold bg-slate-100/50 border border-slate-200/50 rounded-md shadow-sm text-slate-400 group-hover:text-blue-500 group-hover:bg-blue-50/50 group-hover:border-blue-100 transition-colors uppercase tracking-wider">Ctrl K</kbd>
              </div>
            </button>
            <button 
              onClick={() => setIsNotificationsOpen(true)}
              className="w-10 h-10 rounded-xl bg-white/70 flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 hover:border-rose-100 transition-all shadow-[0_2px_10px_rgba(0,0,0,0.03)] border-2 border-white relative group"
            >
              <Bell size={18} className="group-hover:animate-swing" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white shadow-[0_0_8px_rgba(244,63,94,0.6)]"></span>
            </button>
          </div>
        </header>
        <div className="app-content flex-1 overflow-y-auto pr-2" style={{ scrollbarWidth: 'thin' }}>
          <Outlet />
        </div>
      </main>

      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      
      <Modal isOpen={isNotificationsOpen} onClose={() => setIsNotificationsOpen(false)} title="System Notifications">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 max-h-[300px] overflow-y-auto pr-2">
            {transfers.map(n => <button key={n.id} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left" onClick={() => {setIsNotificationsOpen(false); navigate('/succession?role='+encodeURIComponent(n.id));}}>
              <b className="text-sm text-emerald-800">Knowledge transfer completed</b>
              <p className="mt-1 text-xs">{n.title} → {n.successor}</p>
              <time className="text-xs text-slate-500">{new Date(n.at).toLocaleString()}</time>
            </button>)}
            <div className="p-4 bg-warning-light/30 border border-warning/20 rounded-xl flex gap-3 items-start">
              <AlertTriangle size={18} className="text-warning shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-warning-dark">High Attrition Risk Detected</h4>
                <p className="text-xs text-secondary mt-1">David Chen's burnout score has reached 78. Immediate action recommended.</p>
                <span className="text-[10px] text-tertiary mt-2 block">10 minutes ago</span>
              </div>
            </div>
            <div className="p-4 bg-white border border-[var(--border-subtle)] rounded-xl flex gap-3 items-start">
              <Activity size={18} className="text-primary shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-primary">Model Retraining Complete</h4>
                <p className="text-xs text-secondary mt-1">The workforce prediction model has successfully incorporated new intervention data.</p>
                <span className="text-[10px] text-tertiary mt-2 block">2 hours ago</span>
              </div>
            </div>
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
          
          <h3 className="text-xl font-extrabold text-slate-800 mb-1">{displayName}</h3>
          <p className="text-sm font-bold text-slate-500 mb-8 uppercase tracking-wider">{displayRole}{person?.department ? ` • ${person.department}` : ''}</p>
          
          <div className="w-full flex flex-col gap-3 relative z-10">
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
