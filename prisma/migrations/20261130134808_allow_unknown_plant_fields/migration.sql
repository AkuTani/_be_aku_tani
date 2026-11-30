-- AlterTable
ALTER TABLE `plants` MODIFY `temp_min_c` FLOAT NULL,
    MODIFY `temp_max_c` FLOAT NULL,
    MODIFY `humidity_min_pct` INTEGER NULL,
    MODIFY `humidity_max_pct` INTEGER NULL,
    MODIFY `wind_max_kmh` FLOAT NULL,
    MODIFY `rain_tolerance` ENUM('NONE', 'LIGHT', 'MODERATE', 'HEAVY') NULL,
    MODIFY `water_need` ENUM('LOW', 'MEDIUM', 'HIGH') NULL,
    MODIFY `light_need` ENUM('FULL_SUN', 'PARTIAL_SHADE', 'SHADE') NULL,
    MODIFY `suitable_months` VARCHAR(100) NULL;
