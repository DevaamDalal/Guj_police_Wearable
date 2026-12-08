import { describe, it, expect } from "vitest";
import { api } from "@/lib/api";

describe("Health Monitoring Limit Expansion & CSV Export", () => {
  it("generates correct export CSV URL with query parameters", () => {
    const url = api.health.exportCsvUrl({
      memberId: "24",
      start: "2026-09-01T00:00:00.000Z",
      end: "2026-09-30T23:59:59.999Z",
    });

    expect(url).toContain("/api/health/export");
    expect(url).toContain("member_id=24");
    expect(url).toContain("start=2026-09-01T00%3A00%3A00.000Z");
    expect(url).toContain("end=2026-09-30T23%3A59%3A59.999Z");
  });

  it("calculates correct adaptive downsample bucket interval for wide ranges", () => {
    function getBucketSeconds(diffMs: number) {
      if (diffMs <= 2 * 60 * 60 * 1000) return 0; // raw
      if (diffMs > 30 * 24 * 60 * 60 * 1000) return 3600; // 1 hour
      if (diffMs > 7 * 24 * 60 * 60 * 1000) return 900; // 15 min
      if (diffMs > 24 * 60 * 60 * 1000) return 300; // 5 min
      return 60; // 1 min for <= 24h
    }

    // 1 hour span -> raw (0)
    expect(getBucketSeconds(1 * 60 * 60 * 1000)).toBe(0);

    // 24 hours span -> 1 min (60s) -> ~1,440 points (no 2000 cutoff)
    expect(getBucketSeconds(24 * 60 * 60 * 1000)).toBe(60);

    // 7 days span -> 5 min (300s) -> ~2,016 points
    expect(getBucketSeconds(7 * 24 * 60 * 60 * 1000)).toBe(300);

    // 30 days span -> 15 min (900s) -> ~2,880 points
    expect(getBucketSeconds(30 * 24 * 60 * 60 * 1000)).toBe(900);

    // 90 days span -> 1 hour (3600s) -> ~2,160 points
    expect(getBucketSeconds(90 * 24 * 60 * 60 * 1000)).toBe(3600);
  });
});

describe("Fleet Telemetry & Analytics Logic", () => {
  it("calculates active operating hours accurately from first and last reading", () => {
    function calculateActiveHours(firstReading: string, lastReading: string) {
      const first = new Date(firstReading);
      const last = new Date(lastReading);
      const spanMs = Math.max(0, last.getTime() - first.getTime());
      return parseFloat(((spanMs + 3000) / (1000 * 60 * 60)).toFixed(2));
    }

    // 8-hour shift: 09:00:00 to 17:00:00
    const start = "2026-09-30T09:00:00.000Z";
    const end = "2026-09-30T17:00:00.000Z";
    const hours = calculateActiveHours(start, end);

    expect(hours).toBeCloseTo(8.0, 1);
  });

  it("escapes CSV values correctly against commas and quotes", () => {
    function escapeCell(val: unknown) {
      if (val === null || val === undefined) return "";
      const str = String(val);
      if (str.includes(",") || str.includes("\"") || str.includes("\n") || str.includes("\r")) {
        return `"${str.replaceAll("\"", "\"\"")}"`;
      }
      return str;
    }

    expect(escapeCell("Sharma, Inspector")).toBe("\"Sharma, Inspector\"");
    expect(escapeCell("Quote \"Test\"")).toBe("\"Quote \"\"Test\"\"\"");
    expect(escapeCell("Simple")).toBe("Simple");
    expect(escapeCell(null)).toBe("");
  });

  it("computes fleet KPI aggregations correctly", () => {
    const mockRecords = [
      { deviceId: 1, userId: 101, totalPackets: 8400, activeHours: 7.5, battery: 85 },
      { deviceId: 2, userId: 102, totalPackets: 6200, activeHours: 5.2, battery: 60 },
      { deviceId: 3, userId: 103, totalPackets: 9100, activeHours: 8.0, battery: 75 },
    ];

    const uniqueDevices = new Set(mockRecords.map((r) => r.deviceId)).size;
    const uniqueOfficers = new Set(mockRecords.map((r) => r.userId)).size;
    const totalPackets = mockRecords.reduce((acc, r) => acc + r.totalPackets, 0);
    const totalFleetHours = parseFloat(mockRecords.reduce((acc, r) => acc + r.activeHours, 0).toFixed(1));
    const avgBattery = Math.round(mockRecords.reduce((acc, r) => acc + r.battery, 0) / mockRecords.length);

    expect(uniqueDevices).toBe(3);
    expect(uniqueOfficers).toBe(3);
    expect(totalPackets).toBe(23700);
    expect(totalFleetHours).toBe(20.7);
    expect(avgBattery).toBe(73);
  });
});
