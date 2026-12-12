/**
 * Seeds the database with an admin account and sample events. Safe to re-run (uses upserts).
 * Admin credentials come from ADMIN_EMAIL / ADMIN_PASSWORD in .env.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type Category } from '@prisma/client';

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number, hour: number) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};

const events: Array<{ code: string; name: string; venue: string; category: Category; dateTime: Date; priceCents: number; seatsAvailable: number }> = [
  { code: 'CON-ARIJIT', name: 'Arijit Singh Live', venue: 'DY Patil Stadium, Mumbai', category: 'CONCERT', dateTime: at(12, 19), priceCents: 249900, seatsAvailable: 500 },
  { code: 'CON-JAZZ', name: 'Jazz by the Bay', venue: 'NCPA, Mumbai', category: 'CONCERT', dateTime: at(5, 20), priceCents: 120000, seatsAvailable: 80 },
  { code: 'CONF-REACT', name: 'React India Summit', venue: 'Goa Convention Centre', category: 'CONFERENCE', dateTime: at(20, 9), priceCents: 450000, seatsAvailable: 300 },
  { code: 'CONF-AI', name: 'AI Builders Meetup', venue: 'IIT Bombay, Powai', category: 'CONFERENCE', dateTime: at(8, 10), priceCents: 0, seatsAvailable: 150 },
  { code: 'SPT-IPL', name: 'IPL: Mumbai vs Chennai', venue: 'Wankhede Stadium, Mumbai', category: 'SPORTS', dateTime: at(15, 19), priceCents: 180000, seatsAvailable: 1000 },
  { code: 'SPT-ISL', name: 'ISL Football Final', venue: 'Salt Lake Stadium, Kolkata', category: 'SPORTS', dateTime: at(3, 18), priceCents: 75000, seatsAvailable: 0 },
  { code: 'THR-HAMLET', name: 'Hamlet', venue: 'Prithvi Theatre, Mumbai', category: 'THEATRE', dateTime: at(10, 18), priceCents: 60000, seatsAvailable: 40 },
  { code: 'THR-MUGHAL', name: 'Mughal-e-Azam: The Musical', venue: 'NMACC, Mumbai', category: 'THEATRE', dateTime: at(25, 19), priceCents: 350000, seatsAvailable: 120 },
  { code: 'CON-OLDROCK', name: 'Rock Night (past event)', venue: 'Hard Rock Cafe, Pune', category: 'CONCERT', dateTime: at(-2, 21), priceCents: 99900, seatsAvailable: 50 },
];

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'Admin@123';
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN', passwordHash },
    create: { name: 'Admin', email, passwordHash, role: 'ADMIN' },
  });

  for (const event of events) {
    await prisma.event.upsert({ where: { code: event.code }, update: event, create: event });
  }

  console.log(`Seeded admin (${email}) and ${events.length} events.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
