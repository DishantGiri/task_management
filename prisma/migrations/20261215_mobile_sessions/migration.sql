-- Native mobile app: sessions (rotating refresh tokens) and Expo push tokens.
-- Additive only: no existing table or column is altered.
CREATE TABLE `MobileSession` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `refreshTokenHash` VARCHAR(64) NOT NULL,
  `previousTokenHash` VARCHAR(64) NULL,
  `deviceName` VARCHAR(191) NULL,
  `platform` VARCHAR(32) NULL,
  `appVersion` VARCHAR(32) NULL,
  `provider` VARCHAR(32) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastUsedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `expiresAt` DATETIME(3) NOT NULL,
  `revokedAt` DATETIME(3) NULL,
  UNIQUE INDEX `MobileSession_refreshTokenHash_key`(`refreshTokenHash`),
  INDEX `MobileSession_userId_revokedAt_idx`(`userId`, `revokedAt`),
  INDEX `MobileSession_previousTokenHash_idx`(`previousTokenHash`),
  PRIMARY KEY (`id`),
  CONSTRAINT `MobileSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MobilePushToken` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `sessionId` VARCHAR(191) NULL,
  `token` VARCHAR(255) NOT NULL,
  `platform` VARCHAR(16) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `MobilePushToken_token_key`(`token`),
  INDEX `MobilePushToken_userId_idx`(`userId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `MobilePushToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `MobilePushToken_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `MobileSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
