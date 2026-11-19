import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { CropsService } from './crops.service.js';

/**
 * Resolves a user-typed crop name to a row in `crops`.
 *
 * When the name is unknown the pipeline stops here with the message the
 * proposal specifies. The AI bootstrap from step 2a of the proposal is
 * deliberately NOT wired yet:
 *
 *   1. it needs a working API key, which the project does not have right now;
 *   2. it is the one path whose failure mode is "silently invented agronomy",
 *      so it should be added behind a flag once the deterministic path is
 *      measured.
 *
 * The seam is this method: call Claude, validate the answer against explicit
 * ranges, persist with source = AI / reviewed = false, and return the row.
 * Contract and prompt: docs/AI_INTEGRATION.md §5 and §8.
 */
@Injectable()
export class CropResolverService {
  constructor(private readonly crops: CropsService) {}

  async resolve(rawName: string) {
    const key = this.crops.normalize(rawName);

    if (key.length < 2) {
      throw new UnprocessableEntityException(
        'Tanaman tidak valid / Tanaman tidak dikenali.',
      );
    }

    const crop = await this.crops.findByNameOrAlias(key);
    if (crop) {
      return crop;
    }

    // TODO(AI step 2a): bootstrap the crop profile here, then jump to the same
    // validation the seed data goes through (see prisma/data/crops.json ranges).
    throw new UnprocessableEntityException(
      `Tanaman tidak valid / "${rawName}" tidak dikenali.`,
    );
  }
}
