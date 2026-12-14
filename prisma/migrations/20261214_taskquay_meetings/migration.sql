-- CreateTable
CREATE TABLE `Meeting` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(32) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `hostId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NULL,
    `taskId` VARCHAR(191) NULL,
    `departmentId` VARCHAR(191) NULL,
    `status` ENUM('SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NULL,
    `durationMin` INTEGER NOT NULL DEFAULT 45,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `recurrence` ENUM('NONE', 'DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY') NOT NULL DEFAULT 'NONE',
    `recurrenceRule` VARCHAR(255) NULL,
    `recurrenceEndAt` DATETIME(3) NULL,
    `remindMinutes` INTEGER NOT NULL DEFAULT 10,
    `reminderSentAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `endedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `accessPolicy` ENUM('WORKSPACE_ONLY', 'INVITED_ONLY', 'GUEST_ALLOWED') NOT NULL DEFAULT 'WORKSPACE_ONLY',
    `waitingRoomEnabled` BOOLEAN NOT NULL DEFAULT true,
    `isLocked` BOOLEAN NOT NULL DEFAULT false,
    `encryptionMode` ENUM('STANDARD_DTLS', 'E2EE') NOT NULL DEFAULT 'STANDARD_DTLS',
    `retentionDays` INTEGER NOT NULL DEFAULT 90,
    `allowChat` BOOLEAN NOT NULL DEFAULT true,
    `allowScreenShare` BOOLEAN NOT NULL DEFAULT true,
    `allowReactions` BOOLEAN NOT NULL DEFAULT true,
    `allowPolls` BOOLEAN NOT NULL DEFAULT true,
    `allowQa` BOOLEAN NOT NULL DEFAULT true,
    `allowMic` BOOLEAN NOT NULL DEFAULT true,
    `allowCamera` BOOLEAN NOT NULL DEFAULT true,
    `allowGuestChat` BOOLEAN NOT NULL DEFAULT true,
    `allowGuestHistory` BOOLEAN NOT NULL DEFAULT false,
    `autoRecord` BOOLEAN NOT NULL DEFAULT false,
    `autoTranscribe` BOOLEAN NOT NULL DEFAULT false,
    `allowAiNotes` BOOLEAN NOT NULL DEFAULT true,
    `mediaProvider` VARCHAR(32) NOT NULL DEFAULT 'auto',
    `livekitRoomName` VARCHAR(128) NULL,
    `spotlightPeerId` VARCHAR(128) NULL,
    `broadcastStatus` ENUM('IDLE', 'STARTING', 'LIVE', 'STOPPED', 'FAILED') NOT NULL DEFAULT 'IDLE',
    `broadcastUrl` VARCHAR(500) NULL,
    `broadcastEgressId` VARCHAR(128) NULL,
    `externalCalendarProvider` VARCHAR(32) NULL,
    `externalCalendarEventId` VARCHAR(255) NULL,
    `sipPin` VARCHAR(16) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Meeting_code_key`(`code`),
    INDEX `Meeting_hostId_startsAt_idx`(`hostId`, `startsAt`),
    INDEX `Meeting_projectId_startsAt_idx`(`projectId`, `startsAt`),
    INDEX `Meeting_taskId_startsAt_idx`(`taskId`, `startsAt`),
    INDEX `Meeting_departmentId_startsAt_idx`(`departmentId`, `startsAt`),
    INDEX `Meeting_status_startsAt_idx`(`status`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingInvite` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(96) NOT NULL,
    `email` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NULL,
    `role` ENUM('HOST', 'CO_HOST', 'PARTICIPANT', 'GUEST', 'VIEW_ONLY') NOT NULL DEFAULT 'PARTICIPANT',
    `maxUses` INTEGER NULL,
    `useCount` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,
    `rsvpStatus` ENUM('GOING', 'MAYBE', 'DECLINED') NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `MeetingInvite_token_key`(`token`),
    INDEX `MeetingInvite_meetingId_idx`(`meetingId`),
    INDEX `MeetingInvite_userId_idx`(`userId`),
    INDEX `MeetingInvite_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingParticipant` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `guestTokenHash` VARCHAR(128) NULL,
    `displayName` VARCHAR(120) NOT NULL,
    `email` VARCHAR(191) NULL,
    `role` ENUM('HOST', 'CO_HOST', 'PARTICIPANT', 'GUEST', 'VIEW_ONLY') NOT NULL DEFAULT 'PARTICIPANT',
    `status` ENUM('WAITING', 'ADMITTED', 'DENIED', 'REMOVED', 'LEFT') NOT NULL DEFAULT 'WAITING',
    `isCompanion` BOOLEAN NOT NULL DEFAULT false,
    `isBlocked` BOOLEAN NOT NULL DEFAULT false,
    `canPublishAudio` BOOLEAN NOT NULL DEFAULT true,
    `canPublishVideo` BOOLEAN NOT NULL DEFAULT true,
    `canShareScreen` BOOLEAN NOT NULL DEFAULT true,
    `canChat` BOOLEAN NOT NULL DEFAULT true,
    `handRaisedAt` DATETIME(3) NULL,
    `breakoutRoomId` VARCHAR(191) NULL,
    `joinedAt` DATETIME(3) NULL,
    `leftAt` DATETIME(3) NULL,
    `totalDurationSec` INTEGER NOT NULL DEFAULT 0,
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MeetingParticipant_meetingId_status_idx`(`meetingId`, `status`),
    INDEX `MeetingParticipant_meetingId_userId_idx`(`meetingId`, `userId`),
    INDEX `MeetingParticipant_meetingId_guestTokenHash_idx`(`meetingId`, `guestTokenHash`),
    INDEX `MeetingParticipant_breakoutRoomId_idx`(`breakoutRoomId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingBreakoutRoom` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `isOpen` BOOLEAN NOT NULL DEFAULT true,
    `endsAt` DATETIME(3) NULL,
    `helpRequestedAt` DATETIME(3) NULL,
    `announcement` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingBreakoutRoom_meetingId_idx`(`meetingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingChatMessage` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `breakoutRoomId` VARCHAR(191) NULL,
    `participantId` VARCHAR(191) NULL,
    `senderUserId` VARCHAR(191) NULL,
    `senderName` VARCHAR(120) NOT NULL,
    `isGuest` BOOLEAN NOT NULL DEFAULT false,
    `content` TEXT NOT NULL,
    `visibleToGuests` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingChatMessage_meetingId_breakoutRoomId_createdAt_idx`(`meetingId`, `breakoutRoomId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingPoll` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `question` VARCHAR(300) NOT NULL,
    `options` JSON NOT NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT false,
    `isClosed` BOOLEAN NOT NULL DEFAULT false,
    `showResults` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingPoll_meetingId_createdAt_idx`(`meetingId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingPollVote` (
    `id` VARCHAR(191) NOT NULL,
    `pollId` VARCHAR(191) NOT NULL,
    `voterKey` VARCHAR(128) NOT NULL,
    `voterName` VARCHAR(120) NOT NULL,
    `optionIndex` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingPollVote_pollId_idx`(`pollId`),
    UNIQUE INDEX `MeetingPollVote_pollId_voterKey_key`(`pollId`, `voterKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingQaItem` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `authorParticipantId` VARCHAR(191) NULL,
    `authorUserId` VARCHAR(191) NULL,
    `authorName` VARCHAR(120) NOT NULL,
    `question` TEXT NOT NULL,
    `answer` TEXT NULL,
    `isAnswered` BOOLEAN NOT NULL DEFAULT false,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `isHidden` BOOLEAN NOT NULL DEFAULT false,
    `upvoteCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MeetingQaItem_meetingId_createdAt_idx`(`meetingId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingQaUpvote` (
    `id` VARCHAR(191) NOT NULL,
    `qaItemId` VARCHAR(191) NOT NULL,
    `voterKey` VARCHAR(128) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingQaUpvote_qaItemId_idx`(`qaItemId`),
    UNIQUE INDEX `MeetingQaUpvote_qaItemId_voterKey_key`(`qaItemId`, `voterKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingRecording` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(32) NOT NULL DEFAULT 'local',
    `providerEgressId` VARCHAR(128) NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'READY', 'FAILED', 'DELETED') NOT NULL DEFAULT 'PENDING',
    `storagePath` VARCHAR(512) NULL,
    `externalUrl` VARCHAR(1000) NULL,
    `mimeType` VARCHAR(128) NULL,
    `fileSize` INTEGER NULL,
    `durationSec` INTEGER NULL,
    `startedById` VARCHAR(191) NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `errorMessage` TEXT NULL,

    UNIQUE INDEX `MeetingRecording_providerEgressId_key`(`providerEgressId`),
    INDEX `MeetingRecording_meetingId_status_idx`(`meetingId`, `status`),
    INDEX `MeetingRecording_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingTranscriptSegment` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `speakerName` VARCHAR(120) NOT NULL,
    `speakerUserId` VARCHAR(191) NULL,
    `language` VARCHAR(16) NOT NULL DEFAULT 'en',
    `text` TEXT NOT NULL,
    `translatedText` TEXT NULL,
    `translatedLang` VARCHAR(16) NULL,
    `offsetSec` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingTranscriptSegment_meetingId_offsetSec_createdAt_idx`(`meetingId`, `offsetSec`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingAiNote` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `summary` LONGTEXT NOT NULL,
    `decisions` JSON NOT NULL,
    `actionItems` JSON NOT NULL,
    `provider` VARCHAR(64) NOT NULL,
    `generatedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MeetingAiNote_meetingId_createdAt_idx`(`meetingId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingAuditEvent` (
    `id` VARCHAR(191) NOT NULL,
    `meetingId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `actorName` VARCHAR(120) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `targetId` VARCHAR(128) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MeetingAuditEvent_meetingId_createdAt_idx`(`meetingId`, `createdAt`),
    INDEX `MeetingAuditEvent_action_idx`(`action`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MeetingWebhookEvent` (
    `id` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(32) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `eventType` VARCHAR(64) NOT NULL,
    `payload` JSON NOT NULL,
    `processedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `MeetingWebhookEvent_eventId_key`(`eventId`),
    INDEX `MeetingWebhookEvent_provider_processedAt_idx`(`provider`, `processedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Meeting` ADD CONSTRAINT `Meeting_hostId_fkey` FOREIGN KEY (`hostId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Meeting` ADD CONSTRAINT `Meeting_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Meeting` ADD CONSTRAINT `Meeting_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Meeting` ADD CONSTRAINT `Meeting_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingInvite` ADD CONSTRAINT `MeetingInvite_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingInvite` ADD CONSTRAINT `MeetingInvite_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingInvite` ADD CONSTRAINT `MeetingInvite_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingParticipant` ADD CONSTRAINT `MeetingParticipant_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingParticipant` ADD CONSTRAINT `MeetingParticipant_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingParticipant` ADD CONSTRAINT `MeetingParticipant_breakoutRoomId_fkey` FOREIGN KEY (`breakoutRoomId`) REFERENCES `MeetingBreakoutRoom`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingBreakoutRoom` ADD CONSTRAINT `MeetingBreakoutRoom_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingChatMessage` ADD CONSTRAINT `MeetingChatMessage_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingChatMessage` ADD CONSTRAINT `MeetingChatMessage_breakoutRoomId_fkey` FOREIGN KEY (`breakoutRoomId`) REFERENCES `MeetingBreakoutRoom`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingPoll` ADD CONSTRAINT `MeetingPoll_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingPollVote` ADD CONSTRAINT `MeetingPollVote_pollId_fkey` FOREIGN KEY (`pollId`) REFERENCES `MeetingPoll`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingQaItem` ADD CONSTRAINT `MeetingQaItem_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingQaUpvote` ADD CONSTRAINT `MeetingQaUpvote_qaItemId_fkey` FOREIGN KEY (`qaItemId`) REFERENCES `MeetingQaItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingRecording` ADD CONSTRAINT `MeetingRecording_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingTranscriptSegment` ADD CONSTRAINT `MeetingTranscriptSegment_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingAiNote` ADD CONSTRAINT `MeetingAiNote_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MeetingAuditEvent` ADD CONSTRAINT `MeetingAuditEvent_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `Meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

