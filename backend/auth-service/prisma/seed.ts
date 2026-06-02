import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = 'admin@xwz.com';
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (!existing) {
    const password = await bcrypt.hash('Admin@123', 12);
    await prisma.user.create({
      data: {
        firstName: 'System',
        lastName: 'Admin',
        email: adminEmail,
        password,
        role: 'ADMIN',
      },
    });
    console.log('Admin user created: admin@xwz.com / Admin@123');
  }

  const attendantEmail = 'attendant@xwz.com';
  const existingAttendant = await prisma.user.findUnique({ where: { email: attendantEmail } });

  if (!existingAttendant) {
    const password = await bcrypt.hash('Attendant@123', 12);
    await prisma.user.create({
      data: {
        firstName: 'Parking',
        lastName: 'Attendant',
        email: attendantEmail,
        password,
        role: 'PARKING_ATTENDANT',
      },
    });
    console.log('Attendant user created: attendant@xwz.com / Attendant@123');
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
