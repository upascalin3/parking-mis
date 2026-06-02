import {
  fetchAllEntries,
  fetchParkingSummary,
  fetchTodayStats,
  fetchParkings,
} from '../lib/clients';
import { cacheGet, cacheSet } from '../lib/redis';
import type { Logger } from '@parking/shared';

export class ReportService {
  constructor(private readonly logger: Logger) {}

  async getEnteredCarsReport(filters: {
    startDateTime?: string;
    endDateTime?: string;
    parkingCode?: string;
  }) {
    const entries = await fetchAllEntries();
    let filtered = entries;

    if (filters.startDateTime) {
      const start = new Date(filters.startDateTime);
      filtered = filtered.filter((e) => new Date(e.entryDatetime) >= start);
    }
    if (filters.endDateTime) {
      const end = new Date(filters.endDateTime);
      filtered = filtered.filter((e) => new Date(e.entryDatetime) <= end);
    }
    if (filters.parkingCode) {
      filtered = filtered.filter(
        (e) => e.parkingCode.toUpperCase() === filters.parkingCode!.toUpperCase()
      );
    }

    return filtered.map((e) => ({
      plateNumber: e.plateNumber,
      parking: e.parkingCode,
      entryTime: e.entryDatetime,
      ticketNumber: e.ticketNumber ?? null,
    }));
  }

  async getOutgoingCarsReport(filters: { startDateTime?: string; endDateTime?: string }) {
    const entries = await fetchAllEntries();
    let filtered = entries.filter((e) => e.status === 'EXITED' && e.exitDatetime);

    if (filters.startDateTime) {
      const start = new Date(filters.startDateTime);
      filtered = filtered.filter((e) => new Date(e.exitDatetime!) >= start);
    }
    if (filters.endDateTime) {
      const end = new Date(filters.endDateTime);
      filtered = filtered.filter((e) => new Date(e.exitDatetime!) <= end);
    }

    const report = filtered.map((e) => {
      const hoursParked =
        e.hoursParked ?? this.calculateHours(e.entryDatetime, e.exitDatetime!);
      return {
        plateNumber: e.plateNumber,
        entryTime: e.entryDatetime,
        exitTime: e.exitDatetime,
        hoursParked,
        amountCharged: e.chargedAmount,
        ticketNumber: e.ticketNumber ?? null,
        billNumber: e.billNumber ?? null,
      };
    });

    const totalRevenue = report.reduce((sum, r) => sum + r.amountCharged, 0);

    return { data: report, totalRevenue };
  }

  async getDashboardStats(token: string) {
    const [parkingSummary, todayStats, entries] = await Promise.all([
      fetchParkingSummary(),
      fetchTodayStats(token),
      fetchAllEntries(),
    ]);

    const todayRevenue = entries
      .filter((e) => {
        if (!e.exitDatetime) return false;
        const exitDate = new Date(e.exitDatetime);
        const today = new Date();
        return (
          exitDate.getFullYear() === today.getFullYear() &&
          exitDate.getMonth() === today.getMonth() &&
          exitDate.getDate() === today.getDate()
        );
      })
      .reduce((sum, e) => sum + e.chargedAmount, 0);

    const recentEntries = entries
      .sort((a, b) => new Date(b.entryDatetime).getTime() - new Date(a.entryDatetime).getTime())
      .slice(0, 10)
      .map((e) => ({
        plateNumber: e.plateNumber,
        parkingCode: e.parkingCode,
        entryTime: e.entryDatetime,
        status: e.status,
        ticketNumber: e.ticketNumber,
      }));

    const recentExits = entries
      .filter((e) => e.exitDatetime)
      .sort((a, b) => new Date(b.exitDatetime!).getTime() - new Date(a.exitDatetime!).getTime())
      .slice(0, 10)
      .map((e) => ({
        plateNumber: e.plateNumber,
        parkingCode: e.parkingCode,
        exitTime: e.exitDatetime,
        amountCharged: e.chargedAmount,
        billNumber: e.billNumber,
      }));

    const stats = {
      totalParkings: parkingSummary.totalParkings,
      totalCarsParked: todayStats.carsParked,
      todayRevenue,
      availableSpaces: parkingSummary.availableSpaces,
      todayEntries: todayStats.todayEntries,
      todayExits: todayStats.todayExits,
      recentEntries,
      recentExits,
    };

    this.logger.info('Dashboard stats generated');
    return stats;
  }

  async getRevenueAnalytics() {
    const entries = await fetchAllEntries();
    const exited = entries.filter((e) => e.status === 'EXITED' && e.exitDatetime);

    const dailyRevenue: Record<string, number> = {};
    for (const e of exited) {
      const day = new Date(e.exitDatetime!).toISOString().split('T')[0];
      dailyRevenue[day] = (dailyRevenue[day] || 0) + e.chargedAmount;
    }

    const revenueChart = Object.entries(dailyRevenue)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, revenue]) => ({ date, revenue }));

    const parkings = (await fetchParkings()) as Array<{
      code: string;
      parkingName: string;
      totalSpaces: number;
      availableSpaces: number;
    }>;
    const parkingUsage = parkings.map((p) => ({
        code: p.code,
        name: p.parkingName,
        occupied: p.totalSpaces - p.availableSpaces,
        total: p.totalSpaces,
        usagePercent: Math.round(((p.totalSpaces - p.availableSpaces) / p.totalSpaces) * 100),
      })
    );

    return { revenueChart, parkingUsage };
  }

  private calculateHours(entryTime: string, exitTime: string): number {
    const diffMs = new Date(exitTime).getTime() - new Date(entryTime).getTime();
    return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
  }
}
