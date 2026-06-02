import { z } from 'zod';

export const signupSchema = z.object({
  firstName: z
    .string()
    .min(2, 'Please enter a valid first name.')
    .max(100, 'Please enter a valid first name.'),
  lastName: z
    .string()
    .min(2, 'Please enter a valid last name.')
    .max(100, 'Please enter a valid last name.'),
  email: z.string().email('Please enter a valid email address.'),
  password: z
    .string()
    .min(8, 'Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character.')
    .regex(/[A-Z]/, 'Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character.')
    .regex(/[a-z]/, 'Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character.')
    .regex(/[0-9]/, 'Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character.')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number and one special character.'),
  confirmPassword: z.string(),
  role: z.enum(['ADMIN', 'PARKING_ATTENDANT']).optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match.',
  path: ['confirmPassword'],
});

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required.'),
});

export const updateUserSchema = z.object({
  firstName: z.string().min(2).max(100).optional(),
  lastName: z.string().min(2).max(100).optional(),
  role: z.enum(['ADMIN', 'PARKING_ATTENDANT']).optional(),
});
