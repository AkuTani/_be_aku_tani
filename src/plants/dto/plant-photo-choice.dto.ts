import { IsInt, Max, Min } from 'class-validator';

export class PlantPhotoChoiceDto {
  @IsInt()
  @Min(-1)
  @Max(3)
  index: number;
}

export const PLANT_PHOTO_CHOICE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    index: {
      type: 'integer',
      description:
        '-1 only if none of the images show a plant; otherwise the candidate index',
    },
  },
  required: ['index'],
} as const;
