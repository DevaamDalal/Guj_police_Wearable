/**
 * Live Data Hook for Dashboard Real-time Updates
 * 
 * This hook manages polling for live data updates every 3 seconds.
 * It simulates real-time data by cycling through synthetic CSV data rows.
 * 
 * ============================================================================
 * WEBSOCKET IMPLEMENTATION NOTES:
 * ============================================================================
 * 
 * To replace polling with WebSocket:
 * 
 * 1. Replace the useEffect polling logic with WebSocket connection:
 * 
 *    const wsRef = useRef<WebSocket | null>(null);
 *    
 *    useEffect(() => {
 *      // TODO [WEBSOCKET]: Replace with your WebSocket server URL
 *      const WS_URL = 'wss://your-server.com/dashboard/live';
 *      
 *      wsRef.current = new WebSocket(WS_URL);
 *      
 *      wsRef.current.onopen = () => {
 *        setIsConnected(true);
 *        setError(null);
 *      };
 *      
 *      wsRef.current.onmessage = (event) => {
 *        const message = JSON.parse(event.data);
 *        if (message.type === 'DATA_UPDATE') {
 *          setCurrentData(message.payload);
 *          setLastUpdated(new Date());
 *        }
 *      };
 *      
 *      wsRef.current.onerror = (error) => {
 *        setError('WebSocket connection error');
 *        setIsConnected(false);
 *      };
 *      
 *      wsRef.current.onclose = () => {
 *        setIsConnected(false);
 *        // Implement reconnection logic here
 *      };
 *      
 *      return () => {
 *        wsRef.current?.close();
 *      };
 *    }, []);
 * 
 * 2. Remove the setInterval polling mechanism
 * 
 * 3. Add reconnection logic with exponential backoff
 * 
 * 4. Handle WebSocket message types:
 *    - DATA_UPDATE: Full data row update
 *    - ALERT_NEW: New alert notification
 *    - OFFICER_UPDATE: Single officer status change
 *    - KPI_UPDATE: KPI metrics update
 * 
 * ============================================================================
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  DashboardDataRow, 
  getDataRowWithVariation, 
  getTotalRows 
} from '@/data/syntheticData';

/**
 * Configuration for the polling mechanism
 * TODO [WEBSOCKET]: Remove this when using WebSocket
 */
const POLLING_INTERVAL_MS = 3000; // Poll every 3 seconds

export interface LiveDataState {
  /** Current dashboard data */
  data: DashboardDataRow | null;
  /** Whether the data connection is active */
  isConnected: boolean;
  /** Whether data is currently being fetched */
  isLoading: boolean;
  /** Error message if connection fails */
  error: string | null;
  /** Timestamp of last successful update */
  lastUpdated: Date | null;
  /** Current row index (for debugging) */
  currentRowIndex: number;
  /** Whether polling is paused */
  isPaused: boolean;
}

export interface LiveDataActions {
  /** Pause/resume polling */
  togglePause: () => void;
  /** Force refresh data immediately */
  refresh: () => void;
  /** Reset to first data row */
  reset: () => void;
}

export type UseLiveDataReturn = LiveDataState & LiveDataActions;

/**
 * Hook for managing live dashboard data updates
 * 
 * @param enabled - Whether to start polling immediately (default: true)
 * @returns LiveDataState & LiveDataActions
 * 
 * @example
 * ```tsx
 * const { data, isConnected, togglePause } = useLiveData();
 * 
 * if (!data) return <Loading />;
 * 
 * return <Dashboard kpi={data.kpi} officers={data.officers} />;
 * ```
 */
export function useLiveData(enabled: boolean = true): UseLiveDataReturn {
  const [data, setData] = useState<DashboardDataRow | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [currentRowIndex, setCurrentRowIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  
  // Ref to track the interval
  // TODO [WEBSOCKET]: Replace with WebSocket ref
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  // Ref to track if we've started (prevent double-start in React StrictMode)
  const startedRef = useRef(false);
  
  // Ref to store current row index (avoids dependency issues)
  const rowIndexRef = useRef(0);
  
  /**
   * Fetch the next data row
   * TODO [WEBSOCKET]: This function will be replaced by WebSocket message handler
   */
  const fetchNextRow = useCallback(async () => {
    try {
      // Fetch from API
      // TODO [WEBSOCKET]: Remove this - data will come from WebSocket
      const newData = await getDataRowWithVariation(rowIndexRef.current);
      
      setData(newData);
      setLastUpdated(new Date());
      setIsLoading(false);
      setIsConnected(true);
      setError(null);
      
      // Move to next row
      const totalRows = await getTotalRows();
      const nextIndex = (rowIndexRef.current + 1) % (totalRows || 1);
      rowIndexRef.current = nextIndex;
      setCurrentRowIndex(nextIndex);
    } catch (err) {
      setError('Failed to fetch data');
      setIsConnected(false);
    }
  }, []); // No dependencies - uses refs instead

  /**
   * Toggle pause state
   */
  const togglePause = useCallback(() => {
    setIsPaused(prev => !prev);
  }, []);

  /**
   * Force refresh data immediately
   */
  const refresh = useCallback(() => {
    fetchNextRow();
  }, [fetchNextRow]);

  /**
   * Reset to first data row
   */
  const reset = useCallback(() => {
    rowIndexRef.current = 0;
    setCurrentRowIndex(0);
    setData(null);
    setIsLoading(true);
  }, []);

  /**
   * Polling Effect
   * 
   * TODO [WEBSOCKET]: Replace this entire useEffect with WebSocket connection logic
   * 
   * When implementing WebSocket:
   * 1. Create WebSocket connection on mount
   * 2. Handle onmessage to update state
   * 3. Handle onerror and onclose for reconnection
   * 4. Clean up connection on unmount
   */
  useEffect(() => {
    if (!enabled) return;
    
    // Prevent double initialization in React StrictMode
    if (startedRef.current) return;
    startedRef.current = true;

    // Initial fetch
    fetchNextRow();

    // Set up polling interval (only if not paused)
    // TODO [WEBSOCKET]: Remove setInterval - WebSocket will push updates
    const startPolling = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      
      if (!isPaused) {
        intervalRef.current = setInterval(() => {
          fetchNextRow();
        }, POLLING_INTERVAL_MS);
      }
    };

    startPolling();

    // Cleanup
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      startedRef.current = false;
    };
  }, [enabled, fetchNextRow]); // Removed isPaused from dependencies

  // Separate effect to handle pause/resume
  useEffect(() => {
    if (!enabled || !startedRef.current) return;

    if (isPaused) {
      // Clear interval when paused
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    } else {
      // Restart interval when resumed (only if not already running)
      if (!intervalRef.current) {
        intervalRef.current = setInterval(() => {
          fetchNextRow();
        }, POLLING_INTERVAL_MS);
      }
    }
  }, [isPaused, enabled, fetchNextRow]);

  return {
    data,
    isConnected,
    isLoading,
    error,
    lastUpdated,
    currentRowIndex,
    isPaused,
    togglePause,
    refresh,
    reset,
  };
}

/**
 * Hook for subscribing to specific data slices
 * Useful for components that only need part of the data
 * 
 * TODO [WEBSOCKET]: This hook can be extended to subscribe to specific
 * WebSocket channels for more granular updates
 */
export function useLiveDataSlice<T>(
  selector: (data: DashboardDataRow) => T,
  enabled: boolean = true
): { data: T | null; isLoading: boolean; isConnected: boolean } {
  const { data, isLoading, isConnected } = useLiveData(enabled);
  
  return {
    data: data ? selector(data) : null,
    isLoading,
    isConnected,
  };
}

export default useLiveData;
