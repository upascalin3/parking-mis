import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { AppError } from '@parking/shared';
import type { Logger } from '@parking/shared';
import type { EventPublisher } from '@parking/shared';

const SALT_ROUNDS = 12;

function getSecrets() {
  return {
    access: process.env.JWT_ACCESS_SECRET || 'access-secret',
    refresh: process.env.JWT_REFRESH_SECRET || 'refresh-secret',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  };
}

function generateTokens(user: { id: string; email: string; role: string }) {
  const secrets = getSecrets();
  const payload = { userId: user.id, email: user.email, role: user.role };

  const accessToken = jwt.sign(payload, secrets.access, {
    expiresIn: secrets.accessExpiry as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign(payload, secrets.refresh, {
    expiresIn: secrets.refreshExpiry as jwt.SignOptions['expiresIn'],
  });

  return { accessToken, refreshToken };
}

function sanitizeUser(user: {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  createdAt: Date;
}) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export class AuthService {
  constructor(
    private readonly logger: Logger,
    private readonly events: EventPublisher
  ) {}

  async signup(data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    role?: 'ADMIN' | 'PARKING_ATTENDANT';
  }) {
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new AppError(409, 'Email already registered.');
    }

    const hashedPassword = await bcrypt.hash(data.password, SALT_ROUNDS);
    const userCount = await prisma.user.count();
    const role = data.role || (userCount === 0 ? 'ADMIN' : 'PARKING_ATTENDANT');

    const user = await prisma.user.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: hashedPassword,
        role,
      },
    });

    this.logger.info('User registered', { userId: user.id, email: user.email });
    await this.events.publish('USER_REGISTERED', { userId: user.id, email: user.email, role: user.role });

    const tokens = generateTokens(user);
    return { user: sanitizeUser(user), ...tokens };
  }

  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.');
    }

    this.logger.info('User login', { userId: user.id, email: user.email });
    await this.events.publish('USER_LOGIN', { userId: user.id, email: user.email });

    const tokens = generateTokens(user);
    return { user: sanitizeUser(user), ...tokens };
  }

  async refresh(refreshToken: string) {
    const secrets = getSecrets();
    try {
      const decoded = jwt.verify(refreshToken, secrets.refresh) as {
        userId: string;
        email: string;
        role: string;
      };

      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      if (!user) {
        throw new AppError(401, 'Invalid refresh token.');
      }

      return generateTokens(user);
    } catch {
      throw new AppError(401, 'Invalid or expired refresh token.');
    }
  }

  async getUsers(page: number, limit: number, skip: number) {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          createdAt: true,
        },
      }),
      prisma.user.count(),
    ]);

    return { users, total };
  }

  async getUserById(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError(404, 'User not found.');
    }

    return user;
  }

  async updateUser(
    id: string,
    data: { firstName?: string; lastName?: string; role?: 'ADMIN' | 'PARKING_ATTENDANT' }
  ) {
    await this.getUserById(id);
    const user = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return user;
  }

  async deleteUser(id: string) {
    await this.getUserById(id);
    await prisma.user.delete({ where: { id } });
  }
}
