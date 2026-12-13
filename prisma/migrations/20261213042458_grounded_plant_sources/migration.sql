-- AlterTable
ALTER TABLE `plants` ADD COLUMN `source_refs` JSON NULL,
    MODIFY `source` ENUM('AI', 'CURATED', 'GROUNDED') NOT NULL;
