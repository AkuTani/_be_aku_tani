-- CreateTable
CREATE TABLE `pests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `class_key` VARCHAR(100) NOT NULL,
    `name_id` VARCHAR(255) NOT NULL,
    `scientific_name` VARCHAR(255) NULL,
    `category` VARCHAR(100) NULL,
    `is_pest` BOOLEAN NOT NULL DEFAULT true,
    `symptoms` TEXT NOT NULL,
    `affected_plants` TEXT NOT NULL,
    `organic_solution` TEXT NOT NULL,
    `chemical_solution` TEXT NOT NULL,
    `prevention` TEXT NOT NULL,
    `sources` JSON NULL,
    `verified` BOOLEAN NOT NULL DEFAULT false,
    `verified_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pests_class_key_key`(`class_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pest_scans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `plant_id` INTEGER NULL,
    `image_key` VARCHAR(500) NOT NULL,
    `image_hash` VARCHAR(64) NOT NULL,
    `image_mime` VARCHAR(50) NOT NULL,
    `image_size` INTEGER NOT NULL,
    `image_width` INTEGER NULL,
    `image_height` INTEGER NULL,
    `model_version` VARCHAR(100) NOT NULL,
    `model_status` VARCHAR(50) NULL,
    `inference_request_id` VARCHAR(100) NULL,
    `inference_latency_ms` INTEGER NULL,
    `detection_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `pest_scans_user_id_created_at_idx`(`user_id`, `created_at`),
    INDEX `pest_scans_plant_id_idx`(`plant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pest_detections` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `scan_id` INTEGER NOT NULL,
    `pest_id` INTEGER NULL,
    `class_key` VARCHAR(100) NOT NULL,
    `class_id` INTEGER NULL,
    `class_known` BOOLEAN NOT NULL DEFAULT true,
    `confidence` FLOAT NOT NULL,
    `bbox_x1` FLOAT NOT NULL,
    `bbox_y1` FLOAT NOT NULL,
    `bbox_x2` FLOAT NOT NULL,
    `bbox_y2` FLOAT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pest_detections_scan_id_idx`(`scan_id`),
    INDEX `pest_detections_pest_id_idx`(`pest_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pests` ADD CONSTRAINT `pests_verified_by_id_fkey` FOREIGN KEY (`verified_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pest_scans` ADD CONSTRAINT `pest_scans_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pest_scans` ADD CONSTRAINT `pest_scans_plant_id_fkey` FOREIGN KEY (`plant_id`) REFERENCES `plants`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pest_detections` ADD CONSTRAINT `pest_detections_scan_id_fkey` FOREIGN KEY (`scan_id`) REFERENCES `pest_scans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pest_detections` ADD CONSTRAINT `pest_detections_pest_id_fkey` FOREIGN KEY (`pest_id`) REFERENCES `pests`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
