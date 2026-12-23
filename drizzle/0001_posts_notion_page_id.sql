-- SQLite cannot put a new column after `id` or add a NOT NULL column without a default, so the table is rebuilt.
-- Each guide's id used to be the Notion page it came from, so that is what notion_page_id starts as, and the id becomes a new UUID (version 4).
-- The summary column is dropped.
CREATE TABLE `posts_new` (
	`id` text PRIMARY KEY NOT NULL,
	`notion_page_id` text NOT NULL,
	`category_id` integer NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`date` text,
	`markdown` text,
	`html` text,
	`status` text DEFAULT 'Not started' NOT NULL,
	`published_at` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posts_status_check" CHECK("status" in ('Not started', 'In progress', 'Done'))
);
--> statement-breakpoint
INSERT INTO `posts_new` (`id`, `notion_page_id`, `category_id`, `title`, `slug`, `date`, `markdown`, `html`, `status`, `published_at`, `created_at`, `updated_at`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))), `id`, `category_id`, `title`, `slug`, `date`, `markdown`, `html`, `status`, `published_at`, `created_at`, `updated_at` FROM `posts`;
--> statement-breakpoint
DROP TABLE `posts`;
--> statement-breakpoint
ALTER TABLE `posts_new` RENAME TO `posts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_notion_page_id_unique` ON `posts` (`notion_page_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_slug_unique` ON `posts` (`slug`);--> statement-breakpoint
CREATE INDEX `posts_date_idx` ON `posts` (`date`);--> statement-breakpoint
CREATE INDEX `posts_category_id_idx` ON `posts` (`category_id`);
