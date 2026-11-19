-- AlterTable
ALTER TABLE `users` ADD COLUMN `adm4` VARCHAR(20) NULL,
    ADD COLUMN `region_desa` VARCHAR(100) NULL,
    ADD COLUMN `region_kecamatan` VARCHAR(100) NULL,
    ADD COLUMN `region_kotkab` VARCHAR(150) NULL,
    ADD COLUMN `region_provinsi` VARCHAR(150) NULL,
    ADD COLUMN `soil_ph` DOUBLE NULL,
    ADD COLUMN `soil_type` ENUM('PASIR', 'LEMPUNG_BERPASIR', 'LEMPUNG', 'LEMPUNG_LIAT', 'LIAT', 'GAMBUT') NULL;

-- CreateTable
CREATE TABLE `crops` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NULL,
    `latinName` VARCHAR(150) NULL,
    `category` VARCHAR(50) NULL,
    `tempMinC` DOUBLE NULL,
    `tempMaxC` DOUBLE NULL,
    `humidityMin` DOUBLE NULL,
    `humidityMax` DOUBLE NULL,
    `rainfallMinMm` DOUBLE NULL,
    `rainfallMaxMm` DOUBLE NULL,
    `phMin` DOUBLE NULL,
    `phMax` DOUBLE NULL,
    `sunHoursMin` DOUBLE NULL,
    `growDaysMin` INTEGER NULL,
    `growDaysMax` INTEGER NULL,
    `waterNeed` ENUM('RENDAH', 'SEDANG', 'TINGGI') NULL,
    `notes` TEXT NULL,
    `source` ENUM('SEED', 'AI') NOT NULL DEFAULT 'SEED',
    `reviewed` BOOLEAN NOT NULL DEFAULT false,
    `promptVersion` VARCHAR(20) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `crops_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crop_aliases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cropId` INTEGER NOT NULL,
    `alias` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `crop_aliases_alias_key`(`alias`),
    INDEX `crop_aliases_cropId_idx`(`cropId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recommendations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `cropId` INTEGER NOT NULL,
    `adm4` VARCHAR(20) NOT NULL,
    `verdict` ENUM('BISA', 'KURANG_COCOK', 'TIDAK_DISARANKAN') NOT NULL,
    `score` INTEGER NOT NULL,
    `limitingFactors` JSON NULL,
    `perDay` JSON NULL,
    `bestWindowStart` DATETIME(3) NULL,
    `bestWindowEnd` DATETIME(3) NULL,
    `narrative` JSON NOT NULL,
    `narrativeSource` ENUM('TEMPLATE', 'CLAUDE') NOT NULL DEFAULT 'TEMPLATE',
    `weatherSnapshot` JSON NOT NULL,
    `model` VARCHAR(60) NULL,
    `promptVersion` VARCHAR(20) NULL,
    `inputTokens` INTEGER NULL,
    `outputTokens` INTEGER NULL,
    `latencyMs` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `recommendations_userId_created_at_idx`(`userId`, `created_at`),
    INDEX `recommendations_cropId_idx`(`cropId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `crop_aliases` ADD CONSTRAINT `crop_aliases_cropId_fkey` FOREIGN KEY (`cropId`) REFERENCES `crops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendations` ADD CONSTRAINT `recommendations_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendations` ADD CONSTRAINT `recommendations_cropId_fkey` FOREIGN KEY (`cropId`) REFERENCES `crops`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
