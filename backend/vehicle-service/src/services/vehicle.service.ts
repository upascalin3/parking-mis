import { prisma } from '../lib/prisma';
import {
  getParkingByCode,
  decrementParkingSpace,
  incrementParkingSpace,
  calculateFee,
  generateTicketNumber,
  generateBillNumber,
} from '../lib/parkingClient';
import { AppError } from '@parking/shared';
import type { Logger, EventPublisher } from '@parking/shared';
import { Decimal } from '@prisma/client/runtime/library';

export class VehicleService {
  constructor(
    private readonly logger: Logger,
    private readonly events: EventPublisher
  ) {}

  async registerEntry(plateNumber: string, parkingCode: string) {
    const parking = await getParkingByCode(parkingCode);
    if (parking.availableSpaces <= 0) {
      throw new AppError(400, 'Selected parking has no available spaces.');
    }

    const activeEntry = await prisma.carEntry.findFirst({
      where: {
        plateNumber: plateNumber.toUpperCase(),
        status: 'PARKED',
      },
    });
    if (activeEntry) {
      throw new AppError(409, 'Vehicle is already parked.');
    }

    await decrementParkingSpace(parkingCode);

    const entry = await prisma.carEntry.create({
      data: {
        plateNumber: plateNumber.toUpperCase(),
        parkingCode: parkingCode.toUpperCase(),
        entryDatetime: new Date(),
        status: 'PARKED',
      },
    });

    const ticketNumber = generateTicketNumber();
    const ticket = await prisma.ticket.create({
      data: {
        ticketNumber,
        carEntryId: entry.id,
      },
    });

    this.logger.info('Vehicle entry', {
      carEntryId: entry.id,
      plateNumber: entry.plateNumber,
      parkingCode: entry.parkingCode,
    });
    await this.events.publish('VEHICLE_ENTRY', {
      carEntryId: entry.id,
      plateNumber: entry.plateNumber,
      parkingCode: entry.parkingCode,
    });
    await this.events.publish('TICKET_GENERATED', {
      ticketNumber: ticket.ticketNumber,
      carEntryId: entry.id,
    });

    return {
      entry: this.formatEntry(entry),
      ticket: {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        generatedAt: ticket.generatedAt,
      },
    };
  }

  async registerExit(ticketNumber?: string, carEntryId?: string) {
    let entry;
    if (ticketNumber) {
      const ticket = await prisma.ticket.findUnique({
        where: { ticketNumber },
        include: { carEntry: true },
      });
      if (!ticket) {
        throw new AppError(404, 'Ticket not found.');
      }
      entry = ticket.carEntry;
    } else if (carEntryId) {
      entry = await prisma.carEntry.findUnique({ where: { id: carEntryId } });
      if (!entry) {
        throw new AppError(404, 'Car entry not found.');
      }
    } else {
      throw new AppError(400, 'Ticket number or car entry ID is required.');
    }

    if (entry.status === 'EXITED') {
      throw new AppError(400, 'Vehicle already exited.');
    }

    const parking = await getParkingByCode(entry.parkingCode);
    const exitTime = new Date();
    const chargedAmount = calculateFee(entry.entryDatetime, exitTime, parking.feePerHour);

    const updated = await prisma.carEntry.update({
      where: { id: entry.id },
      data: {
        exitDatetime: exitTime,
        chargedAmount: new Decimal(chargedAmount),
        status: 'EXITED',
      },
      include: { ticket: true },
    });

    await incrementParkingSpace(entry.parkingCode);

    const hoursParked = Math.max(
      1,
      Math.ceil((exitTime.getTime() - entry.entryDatetime.getTime()) / (1000 * 60 * 60))
    );

    const billNumber = generateBillNumber();
    const bill = await prisma.bill.create({
      data: {
        billNumber,
        carEntryId: updated.id,
        plateNumber: updated.plateNumber,
        parkingCode: updated.parkingCode,
        ticketNumber: updated.ticket?.ticketNumber,
        entryTime: updated.entryDatetime,
        exitTime: exitTime,
        hoursParked,
        feePerHour: new Decimal(parking.feePerHour),
        totalAmount: new Decimal(chargedAmount),
      },
    });

    this.logger.info('Vehicle exit', {
      carEntryId: entry.id,
      plateNumber: entry.plateNumber,
      chargedAmount,
    });
    await this.events.publish('VEHICLE_EXIT', {
      carEntryId: entry.id,
      plateNumber: entry.plateNumber,
      chargedAmount,
    });

    return {
      entry: this.formatEntry(updated),
      bill: {
        id: bill.id,
        billNumber: bill.billNumber,
        plateNumber: updated.plateNumber,
        parkingCode: updated.parkingCode,
        parkingName: parking.parkingName,
        entryTime: updated.entryDatetime,
        exitTime: updated.exitDatetime,
        hoursParked,
        feePerHour: parking.feePerHour,
        totalAmount: chargedAmount,
        ticketNumber: updated.ticket?.ticketNumber,
        generatedAt: bill.generatedAt,
      },
    };
  }

  async findAllForReports() {
    const entries = await prisma.carEntry.findMany({
      orderBy: { entryDatetime: 'desc' },
      include: { ticket: true, bill: true },
    });

    return entries.map((e) => ({
      id: e.id,
      plateNumber: e.plateNumber,
      parkingCode: e.parkingCode,
      entryDatetime: e.entryDatetime.toISOString(),
      exitDatetime: e.exitDatetime?.toISOString() ?? null,
      chargedAmount: Number(e.chargedAmount),
      status: e.status,
      ticketNumber: e.ticket?.ticketNumber,
      ticketGeneratedAt: e.ticket?.generatedAt.toISOString(),
      billNumber: e.bill?.billNumber,
      billGeneratedAt: e.bill?.generatedAt.toISOString(),
      hoursParked: e.bill?.hoursParked,
    }));
  }

  async listTickets(page: number, limit: number, skip: number) {
    const [tickets, total] = await Promise.all([
      prisma.ticket.findMany({
        skip,
        take: limit,
        orderBy: { generatedAt: 'desc' },
        include: { carEntry: true },
      }),
      prisma.ticket.count(),
    ]);

    return {
      tickets: tickets.map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        plateNumber: t.carEntry.plateNumber,
        parkingCode: t.carEntry.parkingCode,
        entryTime: t.carEntry.entryDatetime,
        status: t.carEntry.status,
        generatedAt: t.generatedAt,
      })),
      total,
    };
  }

  async listBills(page: number, limit: number, skip: number) {
    const [bills, total] = await Promise.all([
      prisma.bill.findMany({
        skip,
        take: limit,
        orderBy: { generatedAt: 'desc' },
      }),
      prisma.bill.count(),
    ]);

    return {
      bills: bills.map((b) => ({
        id: b.id,
        billNumber: b.billNumber,
        plateNumber: b.plateNumber,
        parkingCode: b.parkingCode,
        ticketNumber: b.ticketNumber,
        entryTime: b.entryTime,
        exitTime: b.exitTime,
        hoursParked: b.hoursParked,
        totalAmount: Number(b.totalAmount),
        generatedAt: b.generatedAt,
      })),
      total,
    };
  }

  async findAll(page: number, limit: number, skip: number, status?: string) {
    const where = status ? { status: status as 'PARKED' | 'EXITED' } : {};
    const [entries, total] = await Promise.all([
      prisma.carEntry.findMany({
        where,
        skip,
        take: limit,
        orderBy: { entryDatetime: 'desc' },
        include: { ticket: true },
      }),
      prisma.carEntry.count({ where }),
    ]);

    return {
      entries: entries.map((e) => ({
        ...this.formatEntry(e),
        ticketNumber: e.ticket?.ticketNumber,
      })),
      total,
    };
  }

  async getTodayStats() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [todayEntries, todayExits, carsParked] = await Promise.all([
      prisma.carEntry.count({ where: { entryDatetime: { gte: startOfDay } } }),
      prisma.carEntry.count({
        where: { exitDatetime: { gte: startOfDay }, status: 'EXITED' },
      }),
      prisma.carEntry.count({ where: { status: 'PARKED' } }),
    ]);

    return { todayEntries, todayExits, carsParked };
  }

  async getRecentEntries(limit = 10) {
    const entries = await prisma.carEntry.findMany({
      take: limit,
      orderBy: { entryDatetime: 'desc' },
      include: { ticket: true },
    });
    return entries.map((e) => ({
      ...this.formatEntry(e),
      ticketNumber: e.ticket?.ticketNumber,
    }));
  }

  async getRecentTickets(limit = 20) {
    const tickets = await prisma.ticket.findMany({
      take: limit,
      orderBy: { generatedAt: 'desc' },
      include: { carEntry: true },
    });
    return tickets.map((t) => ({
      id: t.id,
      ticketNumber: t.ticketNumber,
      plateNumber: t.carEntry.plateNumber,
      parkingCode: t.carEntry.parkingCode,
      entryTime: t.carEntry.entryDatetime,
      status: t.carEntry.status,
      generatedAt: t.generatedAt,
    }));
  }

  async getRecentBills(limit = 20) {
    const bills = await prisma.bill.findMany({
      take: limit,
      orderBy: { generatedAt: 'desc' },
    });
    return bills.map((b) => ({
      id: b.id,
      billNumber: b.billNumber,
      plateNumber: b.plateNumber,
      parkingCode: b.parkingCode,
      ticketNumber: b.ticketNumber,
      entryTime: b.entryTime,
      exitTime: b.exitTime,
      hoursParked: b.hoursParked,
      totalAmount: Number(b.totalAmount),
      generatedAt: b.generatedAt,
    }));
  }

  async getTodayTicketsAndBills() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [tickets, bills, parkedCount] = await Promise.all([
      prisma.ticket.findMany({
        where: { generatedAt: { gte: startOfDay } },
        orderBy: { generatedAt: 'desc' },
        include: { carEntry: true },
      }),
      prisma.bill.findMany({
        where: { generatedAt: { gte: startOfDay } },
        orderBy: { generatedAt: 'desc' },
      }),
      prisma.carEntry.count({ where: { status: 'PARKED' } }),
    ]);

    return {
      parkedCount,
      tickets: tickets.map((t) => ({
        ticketNumber: t.ticketNumber,
        plateNumber: t.carEntry.plateNumber,
        parkingCode: t.carEntry.parkingCode,
        entryTime: t.carEntry.entryDatetime,
        status: t.carEntry.status,
        generatedAt: t.generatedAt,
      })),
      bills: bills.map((b) => ({
        billNumber: b.billNumber,
        plateNumber: b.plateNumber,
        parkingCode: b.parkingCode,
        ticketNumber: b.ticketNumber,
        totalAmount: Number(b.totalAmount),
        exitTime: b.exitTime,
        generatedAt: b.generatedAt,
      })),
    };
  }

  private formatEntry(entry: {
    id: string;
    plateNumber: string;
    parkingCode: string;
    entryDatetime: Date;
    exitDatetime: Date | null;
    chargedAmount: Decimal;
    status: string;
  }) {
    return {
      id: entry.id,
      plateNumber: entry.plateNumber,
      parkingCode: entry.parkingCode,
      entryDatetime: entry.entryDatetime,
      exitDatetime: entry.exitDatetime,
      chargedAmount: Number(entry.chargedAmount),
      status: entry.status,
    };
  }
}
