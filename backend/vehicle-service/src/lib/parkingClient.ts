import axios from 'axios';

const internalHeaders = () => ({
  'x-internal-key': process.env.INTERNAL_SERVICE_KEY || 'internal-key',
});

export interface ParkingInfo {
  code: string;
  parkingName: string;
  feePerHour: number;
  availableSpaces: number;
}

export async function getParkingByCode(code: string): Promise<ParkingInfo> {
  const baseUrl = process.env.PARKING_SERVICE_URL || 'http://localhost:3002';
  const { data } = await axios.get(`${baseUrl}/api/parking/internal/code/${code}`, {
    headers: internalHeaders(),
  });
  return data;
}

export async function decrementParkingSpace(code: string): Promise<void> {
  const baseUrl = process.env.PARKING_SERVICE_URL || 'http://localhost:3002';
  await axios.post(`${baseUrl}/api/parking/internal/decrement/${code}`, {}, {
    headers: internalHeaders(),
  });
}

export async function incrementParkingSpace(code: string): Promise<void> {
  const baseUrl = process.env.PARKING_SERVICE_URL || 'http://localhost:3002';
  await axios.post(`${baseUrl}/api/parking/internal/increment/${code}`, {}, {
    headers: internalHeaders(),
  });
}

export function calculateFee(entryTime: Date, exitTime: Date, feePerHour: number): number {
  const diffMs = exitTime.getTime() - entryTime.getTime();
  const hours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
  return hours * feePerHour;
}

export function generateTicketNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `TKT-${timestamp}-${random}`;
}

export function generateBillNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `BILL-${timestamp}-${random}`;
}
