import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { PlantsService } from '../plants/plants.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Source } from '../generated/prisma/enums.js';

function limitFromArgs(): number {
  const arg = process.argv.find((value) => value.startsWith('--limit='));

  if (!arg) {
    return 0;
  }

  const limit = Number(arg.split('=')[1]);
  return Number.isInteger(limit) && limit > 0 ? limit : 0;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const noAi = process.argv.includes('--no-ai');
  const onlyOld = process.argv.includes('--only-old');
  const limit = limitFromArgs();
  const app = await NestFactory.createApplicationContext(AppModule);
  const prisma = app.get(PrismaService);
  const plantsService = app.get(PlantsService);
  const plants = await prisma.plant.findMany({
    where: onlyOld ? { source: { not: Source.GROUNDED } } : undefined,
    orderBy: { id: 'asc' },
    take: limit > 0 ? limit : undefined,
    select: {
      id: true,
      canonical_name: true,
      source: true,
    },
  });

  let updated = 0;
  let failed = 0;

  try {
    for (const plant of plants) {
      try {
        await plantsService.regroundPlant(plant.id, {
          write: !dryRun,
          useAiDescription: !noAi,
          includeAiMonths: !noAi,
        });

        if (dryRun) {
          console.log(
            `DRY ${plant.id} ${plant.canonical_name} (${plant.source})`,
          );
        } else {
          updated += 1;
          console.log(
            `OK ${plant.id} ${plant.canonical_name} (${plant.source})`,
          );
        }
      } catch (error) {
        failed += 1;
        console.error(
          `FAIL ${plant.id} ${plant.canonical_name}: ${String(error)}`,
        );
      }
    }

    console.log(
      JSON.stringify({
        total: plants.length,
        updated,
        failed,
        dryRun,
        noAi,
        onlyOld,
        limit,
      }),
    );

    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
