import { PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

const prisma = new PrismaClient();

async function main() {
  const parkings = [
    {
      code: 'PK-A01',
      parkingName: 'Downtown Central Parking',
      totalSpaces: 100,
      location: 'KN 4 Ave, Kigali City Center',
      feePerHour: 500,
    },
    {
      code: 'PK-B02',
      parkingName: 'Airport Terminal Parking',
      totalSpaces: 200,
      location: 'Kigali International Airport',
      feePerHour: 800,
    },
    {
      code: 'PK-C03',
      parkingName: 'Mall West Parking',
      totalSpaces: 150,
      location: 'Kigali Heights Mall',
      feePerHour: 600,
    },
  ];

  for (const p of parkings) {
    await prisma.parking.upsert({
      where: { code: p.code },
      update: {},
      create: {
        ...p,
        availableSpaces: p.totalSpaces,
        feePerHour: new Decimal(p.feePerHour),
      },
    });
  }

  console.log('Parking locations seeded.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
