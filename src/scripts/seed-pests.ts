import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { PEST_CATALOG_SEED } from '../pests/pest-catalog.data.js';

async function main(): Promise<void> {
  const adapter = new PrismaMariaDb({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USERNAME,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DB,
    connectionLimit: 2,
  });
  const prisma = new PrismaClient({ adapter });

  try {
    for (const item of PEST_CATALOG_SEED) {
      const sources = item.sources as unknown as Prisma.InputJsonValue;

      await prisma.pest.upsert({
        where: { class_key: item.class_key },
        create: {
          class_key: item.class_key,
          name_id: item.name_id,
          scientific_name: item.scientific_name,
          category: item.category,
          is_pest: item.is_pest,
          symptoms: item.symptoms,
          affected_plants: item.affected_plants,
          organic_solution: item.organic_solution,
          chemical_solution: item.chemical_solution,
          prevention: item.prevention,
          sources,
          verified: false,
        },
        update: {
          name_id: item.name_id,
          scientific_name: item.scientific_name,
          category: item.category,
          is_pest: item.is_pest,
          symptoms: item.symptoms,
          affected_plants: item.affected_plants,
          organic_solution: item.organic_solution,
          chemical_solution: item.chemical_solution,
          prevention: item.prevention,
          sources,
        },
      });
    }

    console.log(
      `Seed katalog pests selesai: ${PEST_CATALOG_SEED.length} kelas.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Seed katalog pests gagal:', error);
  process.exit(1);
});
