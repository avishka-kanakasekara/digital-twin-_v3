import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './views/organization/Dashboard';
import { EmployeeTwin } from './views/employee/EmployeeTwin';
import { OrgSimulator } from './views/organization/OrgSimulator';
import { CareerCoach } from './views/employee/CareerCoach';
import { GamificationHub } from './views/employee/GamificationHub';
import { LearningHub } from './views/employee/LearningHub';
import { WorkforcePlanning } from './views/organization/WorkforcePlanning';
import { TeamAssemblyStudio } from './views/organization/TeamAssemblyStudio';
import { TalentMarketplace } from './views/organization/TalentMarketplace';
import { RoleArchitectStudio } from './views/organization/RoleArchitectStudio';
import { StrategyRoleArchitect } from './views/organization/StrategyRoleArchitect';
import { SuccessionKnowledgeTransfer } from './views/organization/SuccessionKnowledgeTransfer';
import { AdminSettings } from './views/admin/AdminSettings';
import { SettingsProvider } from './context/SettingsContext';
import { canAccessOrgTwin, useAuth } from './contexts/AuthContext';
import { AuthPage } from './views/auth/AuthPage';

function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="auth-boot">Checking your session…</div>;
  if (!user) return <AuthPage />;

  const orgTwinAllowed = canAccessOrgTwin(user);
  const requireOrgTwin = (element: React.ReactElement) =>
    orgTwinAllowed ? element : <Navigate to="/employee-twin" replace />;

  return (
    <SettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={requireOrgTwin(<Dashboard />)} />
            <Route path="employee-twin" element={<EmployeeTwin />} />
            <Route path="career-coach" element={<CareerCoach />} />
            <Route path="gamification-hub" element={<GamificationHub />} />
            <Route path="learning-hub" element={<LearningHub />} />
            <Route path="radar" element={requireOrgTwin(<WorkforcePlanning initialTab="radar" />)} />
            <Route path="simulator" element={requireOrgTwin(<OrgSimulator />)} />
            <Route path="workforce" element={requireOrgTwin(<WorkforcePlanning />)} />
            <Route path="team-builder" element={requireOrgTwin(<TeamAssemblyStudio />)} />
            <Route path="team-assembly" element={requireOrgTwin(<TeamAssemblyStudio />)} />
            <Route path="team assembly" element={requireOrgTwin(<TeamAssemblyStudio />)} />
            <Route path="talent-marketplace" element={requireOrgTwin(<TalentMarketplace />)} />
            <Route path="role-architect" element={requireOrgTwin(<RoleArchitectStudio />)} />
            <Route path="role%20architect" element={requireOrgTwin(<RoleArchitectStudio />)} />
            <Route path="role architect" element={requireOrgTwin(<RoleArchitectStudio />)} />
            <Route path="strategy-architect" element={requireOrgTwin(<StrategyRoleArchitect />)} />
            <Route path="succession" element={requireOrgTwin(<SuccessionKnowledgeTransfer />)} />
            <Route path="admin/settings" element={requireOrgTwin(<AdminSettings />)} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SettingsProvider>
  );
}

export default App;
