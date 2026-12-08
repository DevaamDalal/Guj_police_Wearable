import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type AlertsResponse } from "@/lib/api";

const normalizeStationIds = (stationIds?: string[]) => {
    if (!stationIds || stationIds.length === 0) return [];
    return Array.from(new Set(stationIds.filter(Boolean))).sort();
};

export const queryKeys = {
    auth: {
        session: ["auth", "session"] as const,
    },
    meta: {
        dashboard: ["meta", "dashboard"] as const,
        districts: ["meta", "districts"] as const,
    },
    alerts: {
        list: ["alerts", "list"] as const,
    },
    devices: {
        list: ["devices", "list"] as const,
    },
    users: {
        officers: (stationIds?: string[]) => ["users", "officers", ...normalizeStationIds(stationIds)] as const,
    },
    personnel: {
        officers: ["personnel", "officers"] as const,
        list: (search = "") => ["personnel", "list", search] as const,
        routeHistory: (sessionId?: string, memberId?: string, date?: string) =>
            ["personnel", "routeHistory", sessionId, memberId, date] as const,
    },
    transfers: {
        list: ["transfers", "list"] as const,
    },
};

export const useDistrictsQuery = () =>
    useQuery({
        queryKey: queryKeys.meta.districts,
        queryFn: api.meta.districts,
    });

export const useDashboardMetaQuery = () =>
    useQuery({
        queryKey: queryKeys.meta.dashboard,
        queryFn: api.meta.dashboard,
    });

/**
 * How often the alert feed re-polls. An alert nobody sees until the next manual
 * page reload is not an alert, and the global query defaults (60s staleTime, no
 * refetch on focus) meant exactly that — so this query opts out of them.
 */
export const ALERTS_POLL_MS = 10_000;

export const useAlertsQuery = () =>
    useQuery({
        queryKey: queryKeys.alerts.list,
        queryFn: api.alerts.list,
        refetchInterval: ALERTS_POLL_MS,
        // Keep polling when the tab is backgrounded: a control room leaves this
        // on a wall display that nobody is clicking.
        refetchIntervalInBackground: true,
        refetchOnWindowFocus: true,
        staleTime: 0,
    });

/**
 * Acknowledge / resolve.
 *
 * Both write straight into the cached feed from the server's response so the
 * card settles immediately, then invalidate so the counts and any sibling feed
 * on screen catch up.
 */
const useAlertMutation = <TVars>(
    mutationFn: (vars: TVars) => Promise<{ alert: AlertsResponse["alerts"][number] }>,
) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn,
        onSuccess: ({ alert }) => {
            queryClient.setQueryData<AlertsResponse>(queryKeys.alerts.list, (prev) =>
                prev
                    ? { ...prev, alerts: prev.alerts.map((a) => (a.id === alert.id ? alert : a)) }
                    : prev,
            );
            queryClient.invalidateQueries({ queryKey: queryKeys.alerts.list });
        },
    });
};

export const useAcknowledgeAlertMutation = () =>
    useAlertMutation((id: string) => api.alerts.acknowledge(id));

export const useResolveAlertMutation = () =>
    useAlertMutation(({ id, note }: { id: string; note: string }) =>
        api.alerts.resolve(id, note),
    );

export const useDevicesQuery = () =>
    useQuery({
        queryKey: queryKeys.devices.list,
        queryFn: api.devices.list,
    });

export const useOfficersQuery = (stationIds?: string[], enabled = true) =>
    useQuery({
        queryKey: queryKeys.users.officers(stationIds),
        queryFn: () => api.users.officers(stationIds),
        enabled,
    });

export const usePersonnelQuery = (search?: string) =>
    useQuery({
        queryKey: queryKeys.personnel.list(search || ""),
        queryFn: () => api.personnel.list(search),
    });

type PersonnelOfficersQueryOptions = {
    enabled?: boolean;
    refetchIntervalMs?: number;
};

export const usePersonnelOfficersQuery = (options?: PersonnelOfficersQueryOptions) =>
    useQuery({
        queryKey: queryKeys.personnel.officers,
        queryFn: api.personnel.officers,
        enabled: options?.enabled ?? true,
        refetchInterval: options?.refetchIntervalMs ? options.refetchIntervalMs : false,
    });

export const useTransfersQuery = () =>
    useQuery({
        queryKey: queryKeys.transfers.list,
        queryFn: api.transfers.list,
    });

export const useRouteHistoryQuery = (
    params: { sessionId?: string; memberId?: string; date?: string },
    options?: { enabled?: boolean; refetchIntervalMs?: number }
) =>
    useQuery({
        queryKey: queryKeys.personnel.routeHistory(params.sessionId, params.memberId, params.date),
        queryFn: () => api.personnel.routeHistory(params),
        enabled: options?.enabled ?? true,
        refetchInterval: options?.refetchIntervalMs ?? false,
    });

export const useHealthHistoryQuery = (
    params: { memberId: string; start?: string; end?: string; raw?: boolean },
    options?: { enabled?: boolean }
) =>
    useQuery({
        queryKey: ["health", "history", params.memberId, params.start ?? null, params.end ?? null, params.raw ?? false],
        queryFn: () => api.health.history(params),
        enabled: options?.enabled ?? !!params.memberId,
    });

export const useFleetStatsQuery = (
    params?: { date?: string; search?: string },
    options?: { enabled?: boolean; refetchIntervalMs?: number }
) =>
    useQuery({
        queryKey: ["stats", "fleet", params?.date ?? null, params?.search ?? null],
        queryFn: () => api.stats.fleet(params),
        enabled: options?.enabled ?? true,
        refetchInterval: options?.refetchIntervalMs ?? false,
    });
