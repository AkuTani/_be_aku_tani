-- CreateTable
CREATE TABLE `plants` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `canonical_name` VARCHAR(255) NOT NULL,
    `scientific_name` VARCHAR(255) NULL,
    `description` VARCHAR(1000) NOT NULL,
    `temp_min_c` FLOAT NOT NULL,
    `temp_max_c` FLOAT NOT NULL,
    `humidity_min_pct` INTEGER NOT NULL,
    `humidity_max_pct` INTEGER NOT NULL,
    `wind_max_kmh` FLOAT NOT NULL,
    `rain_tolerance` ENUM('NONE', 'LIGHT', 'MODERATE', 'HEAVY') NOT NULL,
    `water_need` ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL,
    `light_need` ENUM('FULL_SUN', 'PARTIAL_SHADE', 'SHADE') NOT NULL,
    `suitable_months` VARCHAR(100) NOT NULL,
    `soil_notes` VARCHAR(1000) NULL,
    `source` ENUM('AI', 'CURATED') NOT NULL,
    `verified` BOOLEAN NOT NULL DEFAULT false,
    `verified_by_id` INTEGER NULL,
    `model_id` VARCHAR(255) NULL,
    `prompt_version` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `plants_canonical_name_key`(`canonical_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `plant_aliases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `plant_id` INTEGER NOT NULL,
    `alias` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `plant_aliases_alias_key`(`alias`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `plants` ADD CONSTRAINT `plants_verified_by_id_fkey` FOREIGN KEY (`verified_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `plant_aliases` ADD CONSTRAINT `plant_aliases_plant_id_fkey` FOREIGN KEY (`plant_id`) REFERENCES `plants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
