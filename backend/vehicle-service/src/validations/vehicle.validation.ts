import { z } from 'zod';

export const entrySchema = z.object({
  plateNumber: z.string().min(1, 'Plate number is required.').max(20),
  parkingCode: z.string().min(1, 'Parking code is required.'),
});

export const exitSchema = z.object({
  ticketNumber: z.string().optional(),
  carEntryId: z.string().uuid().optional(),
}).refine((data) => data.ticketNumber || data.carEntryId, {
  message: 'Ticket number or car entry ID is required.',
});
