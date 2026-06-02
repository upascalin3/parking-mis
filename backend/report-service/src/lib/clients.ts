import axios from 'axios';

const internalKey = () => process.env.INTERNAL_SERVICE_KEY || 'xwz-internal-key';

function getVehicleServiceUrl() {
  return process.env.VEHICLE_SERVICE_URL || 'http://localhost:3003';
}

function getParkingServiceUrl() {
  return process.env.PARKING_SERVICE_URL || 'http://localhost:3002';
}

export interface CarEntry {
  id: string;
  plateNumber: string;
  parkingCode: string;
  entryDatetime: string;
  exitDatetime: string | null;
  chargedAmount: number;
  status: string;
  ticketNumber?: string;
  ticketGeneratedAt?: string;
  billNumber?: string;
  billGeneratedAt?: string;
  hoursParked?: number;
}

export async function fetchAllEntries(): Promise<CarEntry[]> {
  const { data } = await axios.get<CarEntry[]>(
    `${getVehicleServiceUrl()}/api/vehicle/internal/entries`,
    { headers: { 'x-internal-key': internalKey() } }
  );
  return data;
}

export async function fetchParkingSummary() {
  const { data } = await axios.get(`${getParkingServiceUrl()}/api/parking/internal/summary`, {
    headers: { 'x-internal-key': internalKey() },
  });
  return data;
}

export async function fetchTodayStats(_token: string) {
  const entries = await fetchAllEntries();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const todayEntries = entries.filter((e) => new Date(e.entryDatetime) >= startOfDay).length;
  const todayExits = entries.filter(
    (e) => e.exitDatetime && new Date(e.exitDatetime) >= startOfDay
  ).length;
  const carsParked = entries.filter((e) => e.status === 'PARKED').length;

  return { todayEntries, todayExits, carsParked };
}

export async function fetchParkings() {
  const { data } = await axios.get<{ data: unknown[]; total: number }>(
    `${getParkingServiceUrl()}/api/parking/internal/list`,
    {
      headers: { 'x-internal-key': internalKey() },
      params: { page: 1, limit: 100 },
    }
  );
  return data.data;
}
