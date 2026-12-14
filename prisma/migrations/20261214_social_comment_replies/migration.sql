-- Add threaded replies support to SocialComment
ALTER TABLE `SocialComment`
  ADD COLUMN `parentId` VARCHAR(191) NULL,
  ADD INDEX `SocialComment_postId_parentId_createdAt_id_idx`(`postId`, `parentId`, `createdAt`, `id`),
  ADD INDEX `SocialComment_parentId_createdAt_idx`(`parentId`, `createdAt`),
  ADD CONSTRAINT `SocialComment_parentId_fkey`
    FOREIGN KEY (`parentId`) REFERENCES `SocialComment`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
