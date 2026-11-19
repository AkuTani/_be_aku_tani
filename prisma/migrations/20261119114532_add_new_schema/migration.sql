/*
  Warnings:

  - Added the required column `adm4` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `district_id` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `province_id` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `regency_id` to the `users` table without a default value. This is not possible if the table is not empty.
  - Added the required column `village_id` to the `users` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `users` ADD COLUMN `address` VARCHAR(255) NULL,
    ADD COLUMN `adm4` VARCHAR(17) NOT NULL,
    ADD COLUMN `district_id` VARCHAR(30) NOT NULL,
    ADD COLUMN `province_id` VARCHAR(30) NOT NULL,
    ADD COLUMN `regency_id` VARCHAR(30) NOT NULL,
    ADD COLUMN `village_id` VARCHAR(30) NOT NULL;
