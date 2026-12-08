import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type OfficerDirectoryRecord } from "@/lib/api";
import { queryKeys } from "@/lib/query";

interface UseScopedOfficersOptions {
    stationIds?: string[];
    enabled?: boolean;
}

interface UseScopedOfficersResult {
    officers: OfficerDirectoryRecord[];
    isLoading: boolean;
    error: string | null;
    refresh: () => Promise<void>;
}

export function useScopedOfficers(options: UseScopedOfficersOptions = {}): UseScopedOfficersResult {
    const { stationIds, enabled = true } = options;

    const stationFilter = useMemo(() => {
        if (!stationIds || stationIds.length === 0) return undefined;
        const unique = Array.from(new Set(stationIds.filter(Boolean)));
        return unique.length > 0 ? unique : undefined;
    }, [stationIds]);

    const officersQuery = useQuery({
        queryKey: queryKeys.users.officers(stationFilter),
        queryFn: () => api.users.officers(stationFilter),
        enabled,
    });

    const refresh = async () => {
        await officersQuery.refetch();
    };

    const error = officersQuery.error instanceof Error ? officersQuery.error.message : null;

    return {
        officers: officersQuery.data?.officers ?? [],
        isLoading: officersQuery.isLoading,
        error,
        refresh,
    };
}
