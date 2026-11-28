import '../src/config/env.js';
import prisma from '../src/database/prisma.js';

export async function runRsvpAttendeeMigration() {
  console.log('--- Running Safe Additive Migration: RsvpResponse attendeeCount ---');

  // 1. Add attendeeCount column if not existing
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "RsvpResponse" ADD COLUMN IF NOT EXISTS "attendeeCount" INTEGER NOT NULL DEFAULT 1;
  `);

  // 2. Safely populate existing rows based on status and companionCount
  await prisma.$executeRawUnsafe(`
    UPDATE "RsvpResponse"
    SET "attendeeCount" = CASE 
      WHEN "status" = 'OUT' THEN 0 
      ELSE GREATEST(1, "companionCount" + 1)
    END
    WHERE "attendeeCount" = 1 OR "status" = 'OUT';
  `);

  console.log('✔ Additive migration completed successfully.');
}

if (process.argv[1]?.endsWith('run-rsvp-attendee-migration.js')) {
  runRsvpAttendeeMigration()
    .then(async () => {
      const rows = await prisma.rsvpResponse.findMany();
      console.log('Updated RsvpResponse rows:', rows);
      await prisma.$disconnect();
      process.exit(0);
    })
    .catch(async (e) => {
      console.error('Migration error:', e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
