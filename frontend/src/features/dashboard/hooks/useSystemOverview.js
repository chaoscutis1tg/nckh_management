import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../../stores/auth.store.js';
import { systemOverviewApi } from '../api/system.api.js';

export function useSystemOverview(academicYear = 'ALL') {
  const userId = useAuthStore((s) => s.user?._id || 'anon');

  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: systemOverviewApi.getHealth,
  });

  const modulesQuery = useQuery({
    queryKey: ['system', 'modules'],
    queryFn: systemOverviewApi.getModules,
  });

  const summaryQuery = useQuery({
    queryKey: ['system', 'dashboard', userId, academicYear],
    queryFn: () => systemOverviewApi.getDashboardSummary(academicYear),
  });

  const analyticsQuery = useQuery({
    queryKey: ['system', 'dashboard-analytics', userId, academicYear],
    queryFn: () => systemOverviewApi.getDashboardAnalytics({ forceRefresh: false, academicYear }),
  });

  return {
    health: healthQuery.data?.data || null,
    modules: modulesQuery.data?.data || [],
    summary: summaryQuery.data?.data || null,
    analytics: analyticsQuery.data?.data || null,
    isLoading:
      healthQuery.isLoading ||
      modulesQuery.isLoading ||
      summaryQuery.isLoading ||
      analyticsQuery.isLoading,
    isFetching:
      healthQuery.isFetching ||
      modulesQuery.isFetching ||
      summaryQuery.isFetching ||
      analyticsQuery.isFetching,
    error: healthQuery.error || modulesQuery.error || analyticsQuery.error || null,
    refetchAll: async () => {
      await systemOverviewApi.getDashboardAnalytics({ forceRefresh: true, academicYear });
      healthQuery.refetch();
      modulesQuery.refetch();
      summaryQuery.refetch();
      analyticsQuery.refetch();
    },
  };
}
