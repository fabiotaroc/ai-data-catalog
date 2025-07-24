import { PrismaClient } from './generated/prisma';

// Use the same database URL as Supabase
const databaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('https://', '')
  .replace('.supabase.co', '.supabase.co:5432')
  .replace('/auth/v1', '') + '/postgres';

// Create a proper PostgreSQL connection string
const constructDatabaseUrl = () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL is not defined');
  }
  
  // Extract project reference from Supabase URL
  const projectRef = supabaseUrl.match(/https:\/\/([^\.]+)\.supabase\.co/)?.[1];
  if (!projectRef) {
    throw new Error('Invalid Supabase URL format');
  }
  
  // Construct PostgreSQL connection string
  // Note: You'll need to provide the database password
  const password = process.env.SUPABASE_DB_PASSWORD || 'your_db_password';
  return `postgresql://postgres:${password}@db.${projectRef}.supabase.co:5432/postgres?schema=public&sslmode=require`;
};

// Global Prisma client instance
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || constructDatabaseUrl(),
    },
  },
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma; 