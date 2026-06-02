import { z } from 'zod';

export const createParkingSchema = z.object({
  code: z.string().min(1).max(20),
  parkingName: z.string().min(1).max(150),
  totalSpaces: z.number().int().positive('Available spaces cannot be negative.'),
  location: z.string().min(1).max(255),
  feePerHour: z.number().positive('Fee must be greater than zero.'),
});

export const updateParkingSchema = z.object({
  parkingName: z.string().min(1).max(150).optional(),
  totalSpaces: z.number().int().positive().optional(),
  location: z.string().min(1).max(255).optional(),
  feePerHour: z.number().positive('Fee must be greater than zero.').optional(),
});
