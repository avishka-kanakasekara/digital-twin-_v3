import api from './api';

export interface RoleNotification {
  id: string;
  type: 'role_architect_match' | 'team_assembly_invite' | 'marketplace_opening';
  roleTitle: string;
  department: string;
  source: string;
  employeeId?: string;
  employeeName: string;
  fitScore: number;
  matchedSkills: string[];
  skillGaps: string[];
  timestamp: string;
  status: 'unread' | 'read' | 'applied';
  description?: string;
  channels?: string[];
}

const STORAGE_KEY = 'culture_connect_role_notifications';

export const getStoredNotifications = (): RoleNotification[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const fetchAndSyncNotifications = async (employeeId?: string): Promise<RoleNotification[]> => {
  try {
    const backendNotifs = await api.organization.getRoleNotifications(employeeId);
    if (Array.isArray(backendNotifs) && backendNotifs.length > 0) {
      const current = getStoredNotifications();
      const currentMap = new Map(current.map(n => [n.id, n]));

      // Merge backend notifications
      backendNotifs.forEach((bn: any) => {
        const mapped: RoleNotification = {
          id: bn.id,
          type: bn.type || 'role_architect_match',
          roleTitle: bn.roleTitle || bn.role_title,
          department: bn.department || bn.dept,
          source: bn.source || 'Role Architect AI Engine',
          employeeId: bn.employeeId || bn.employee_id,
          employeeName: bn.employeeName || bn.employee_name,
          fitScore: bn.fitScore || bn.fit_score || 90,
          matchedSkills: bn.matchedSkills || bn.matched_skills || [],
          skillGaps: bn.skillGaps || bn.skill_gaps || [],
          timestamp: bn.timestamp || 'Recent',
          status: bn.status || 'unread',
          description: bn.description,
          channels: bn.channels || ['Digital Talent Marketplace']
        };
        // Preserve applied state if user applied locally
        if (currentMap.has(mapped.id) && currentMap.get(mapped.id)?.status === 'applied') {
          mapped.status = 'applied';
        }
        currentMap.set(mapped.id, mapped);
      });

      const merged = Array.from(currentMap.values());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new Event('role_notifications_updated'));
      return merged;
    }
  } catch (err) {
    console.warn('Backend notifications sync fallback to local cache:', err);
  }
  return getStoredNotifications();
};

export const saveNotification = async (notification: RoleNotification): Promise<void> => {
  try {
    const current = getStoredNotifications();
    const updated = [notification, ...current.filter(n => n.id !== notification.id)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('role_notifications_updated'));

    // Asynchronously sync to backend
    api.organization.createRoleNotification(notification).catch((err: any) => {
      console.warn('Could not persist notification to backend:', err);
    });
  } catch (err) {
    console.error('Failed to save notification:', err);
  }
};

export const markNotificationApplied = async (id: string, roleTitle?: string, employeeId?: string): Promise<void> => {
  try {
    const current = getStoredNotifications();
    const updated = current.map(n => n.id === id ? { ...n, status: 'applied' as const } : n);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('role_notifications_updated'));

    // Sync to backend status & submit application record
    api.organization.updateRoleNotificationStatus(id, 'applied').catch(() => {});
    if (roleTitle) {
      api.organization.submitApplication({
        opportunity_id: id,
        opportunity_type: 'Role',
        opportunity_title: roleTitle,
        applicant_employee_id: employeeId || 'emp-101'
      }).catch(() => {});
    }
  } catch (err) {
    console.error('Failed to update notification:', err);
  }
};
