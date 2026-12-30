import { create } from 'zustand';

export const useAuthStore = create((set, get) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,
  authNotice: null,

  setSession: (user) =>
    set({
      user,
      isAuthenticated: Boolean(user),
      isInitialized: true,
      authNotice: null,
    }),

  setInitialized: () => set({ isInitialized: true }),

  clearSession: (notice = null) =>
    set({
      user: null,
      isAuthenticated: false,
      isInitialized: true,
      authNotice: notice,
    }),

  clearNotice: () => set({ authNotice: null }),

  isAdmin: () => get().user?.role === 'admin',
  isStaff: () => get().user?.role === 'staff',
  isFacultyLeader: () => get().user?.role === 'faculty_leader',
  isLecturer: () => get().user?.role === 'lecturer',
  isStudent: () => get().user?.role === 'student',

  canWriteRecords: () => ['admin', 'staff'].includes(get().user?.role),
  canFilterByUnit: () => ['admin', 'staff'].includes(get().user?.role),
  canRunConversionDryRun: () => ['admin', 'staff'].includes(get().user?.role),
  canExportReports: () => ['admin', 'staff', 'faculty_leader'].includes(get().user?.role),
  canViewConversions: () => Boolean(get().user) && get().user?.role !== 'student',
  canViewBudget: () => ['admin', 'staff', 'faculty_leader'].includes(get().user?.role),
  canViewExpertSecrets: () => ['admin', 'staff'].includes(get().user?.role),
}));
