import { z } from 'zod';

export const reportFilterSchema = z.object({
  startDateTime: z.string().optional(),
  endDateTime: z.string().optional(),
  parkingCode: z.string().optional(),
});
