import { prisma } from '../lib/prisma';
import { cacheGet, cacheSet, cacheDel } from '../lib/redis';
import { AppError } from '@parking/shared';
import type { Logger, EventPublisher } from '@parking/shared';
import { Decimal } from '@prisma/client/runtime/library';

export class ParkingService {
  constructor(
    private readonly logger: Logger,
    private readonly events: EventPublisher
  ) {}

  async create(data: {
    code: string;
    parkingName: string;
    totalSpaces: number;
    location: string;
    feePerHour: number;
  }) {
    const existing = await prisma.parking.findUnique({ where: { code: data.code } });
    if (existing) {
      throw new AppError(409, 'Parking code already exists.');
    }

    const parking = await prisma.parking.create({
      data: {
        code: data.code.toUpperCase(),
        parkingName: data.parkingName,
        totalSpaces: data.totalSpaces,
        availableSpaces: data.totalSpaces,
        location: data.location,
        feePerHour: new Decimal(data.feePerHour),
      },
    });

    this.logger.info('Parking registered', { parkingId: parking.id, code: parking.code });
    await this.events.publish('PARKING_REGISTERED', {
      parkingId: parking.id,
      code: parking.code,
    });
    await cacheDel('parkings:*');

    return this.formatParking(parking);
  }

  async findAll(page: number, limit: number, skip: number) {
    const cacheKey = `parkings:page:${page}:limit:${limit}`;
    const cached = await cacheGet<{ parkings: unknown[]; total: number }>(cacheKey);
    if (cached) return cached;

    const [parkings, total] = await Promise.all([
      prisma.parking.findMany({ skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.parking.count(),
    ]);

    const result = {
      parkings: parkings.map((p) => this.formatParking(p)),
      total,
    };
    await cacheSet(cacheKey, result, 30);
    return result;
  }

  async findByCode(code: string) {
    const parking = await prisma.parking.findUnique({
      where: { code: code.toUpperCase() },
    });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }
    return this.formatParking(parking);
  }

  async findById(id: string) {
    const parking = await prisma.parking.findUnique({ where: { id } });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }
    return this.formatParking(parking);
  }

  async update(
    id: string,
    data: {
      parkingName?: string;
      totalSpaces?: number;
      location?: string;
      feePerHour?: number;
    }
  ) {
    const parking = await prisma.parking.findUnique({ where: { id } });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }

    let availableSpaces = parking.availableSpaces;
    if (data.totalSpaces !== undefined) {
      const occupied = parking.totalSpaces - parking.availableSpaces;
      if (data.totalSpaces < occupied) {
        throw new AppError(400, 'Total spaces cannot be less than occupied spaces.');
      }
      availableSpaces = data.totalSpaces - occupied;
    }

    const updated = await prisma.parking.update({
      where: { id },
      data: {
        parkingName: data.parkingName,
        totalSpaces: data.totalSpaces,
        availableSpaces,
        location: data.location,
        feePerHour: data.feePerHour !== undefined ? new Decimal(data.feePerHour) : undefined,
      },
    });

    this.logger.info('Parking updated', { parkingId: id });
    await this.events.publish('PARKING_UPDATED', { parkingId: id, code: updated.code });
    await cacheDel('parkings:*');

    return this.formatParking(updated);
  }

  async delete(id: string) {
    const parking = await prisma.parking.findUnique({ where: { id } });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }

    const occupied = parking.totalSpaces - parking.availableSpaces;
    if (occupied > 0) {
      throw new AppError(
        400,
        `Cannot delete parking with ${occupied} vehicle(s) currently parked. Process exits first.`
      );
    }

    await prisma.parking.delete({ where: { id } });

    this.logger.info('Parking deleted', { parkingId: id, code: parking.code });
    await this.events.publish('PARKING_DELETED', { parkingId: id, code: parking.code });
    await cacheDel('parkings:*');
  }

  async decrementSpace(code: string) {
    const parking = await prisma.parking.findUnique({
      where: { code: code.toUpperCase() },
    });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }
    if (parking.availableSpaces <= 0) {
      throw new AppError(400, 'Selected parking has no available spaces.');
    }

    const updated = await prisma.parking.update({
      where: { id: parking.id },
      data: { availableSpaces: { decrement: 1 } },
    });

    await cacheDel('parkings:*');
    return this.formatParking(updated);
  }

  async incrementSpace(code: string) {
    const parking = await prisma.parking.findUnique({
      where: { code: code.toUpperCase() },
    });
    if (!parking) {
      throw new AppError(404, 'Parking not found.');
    }

    const updated = await prisma.parking.update({
      where: { id: parking.id },
      data: {
        availableSpaces: {
          increment: parking.availableSpaces < parking.totalSpaces ? 1 : 0,
        },
      },
    });

    await cacheDel('parkings:*');
    return this.formatParking(updated);
  }

  async getSummary() {
    const [totalParkings, parkings] = await Promise.all([
      prisma.parking.count(),
      prisma.parking.findMany(),
    ]);

    const totalSpaces = parkings.reduce((sum, p) => sum + p.totalSpaces, 0);
    const availableSpaces = parkings.reduce((sum, p) => sum + p.availableSpaces, 0);

    return { totalParkings, totalSpaces, availableSpaces, occupiedSpaces: totalSpaces - availableSpaces };
  }

  private formatParking(parking: {
    id: string;
    code: string;
    parkingName: string;
    totalSpaces: number;
    availableSpaces: number;
    location: string;
    feePerHour: Decimal;
    createdAt: Date;
  }) {
    return {
      id: parking.id,
      code: parking.code,
      parkingName: parking.parkingName,
      totalSpaces: parking.totalSpaces,
      availableSpaces: parking.availableSpaces,
      location: parking.location,
      feePerHour: Number(parking.feePerHour),
      createdAt: parking.createdAt,
    };
  }
}
