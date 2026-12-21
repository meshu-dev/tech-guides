CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`category` text DEFAULT 'Misc' NOT NULL,
	`date` text,
	`summary` text DEFAULT '' NOT NULL,
	`url` text NOT NULL,
	`markdown` text,
	`html` text,
	`notion_edited_at` text,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_slug_unique` ON `posts` (`slug`);--> statement-breakpoint
CREATE INDEX `posts_date_idx` ON `posts` (`date`);