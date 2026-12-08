import { useMemo } from "react";
import { usePersonnelOfficersQuery } from "@/lib/query";

export type PersonnelLiveTransport = "polling" | "websocket";

type UseLivePersonnelOptions = {
    transport?: PersonnelLiveTransport;
    pollingIntervalMs?: number;
    enabled?: boolean;
};

export const useLivePersonnel = (options?: UseLivePersonnelOptions) => {
    const requestedTransport = options?.transport ?? "polling";
    const transport = requestedTransport === "websocket" ? "polling" : requestedTransport;

    const query = usePersonnelOfficersQuery({
        enabled: options?.enabled ?? true,
        refetchIntervalMs: transport === "polling" ? (options?.pollingIntervalMs ?? 3000) : undefined,
    });

    const officers = useMemo(() => query.data?.officers ?? [], [query.data?.officers]);

    return {
        ...query,
        officers,
        transport,
        requestedTransport,
        isConnected: !query.isError,
        lastSyncedAt: query.dataUpdatedAt,
    };
};
