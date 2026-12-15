-- AlterTable
ALTER TABLE `pest_scans` ADD COLUMN `advice` JSON NULL;

-- CreateTable
CREATE TABLE `pest_advices` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `image_hash` VARCHAR(64) NOT NULL,
    `model_version` VARCHAR(100) NOT NULL,
    `provider` VARCHAR(20) NOT NULL,
    `model_id` VARCHAR(100) NULL,
    `prompt_version` VARCHAR(100) NOT NULL,
    `advice` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pest_advices_image_hash_model_version_key`(`image_hash`, `model_version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
