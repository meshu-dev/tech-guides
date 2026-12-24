DROP INDEX `posts_date_idx`;--> statement-breakpoint
ALTER TABLE `posts` DROP COLUMN `date`;--> statement-breakpoint
CREATE INDEX `posts_created_at_idx` ON `posts` (`created_at`);
