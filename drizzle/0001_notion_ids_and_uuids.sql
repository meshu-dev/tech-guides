-- SQLite cannot add a column after `id`, add a NOT NULL column without a default, or change a column's type, so the tables are rebuilt.
-- * posts: the summary column is dropped. notion_page_id is added after id and starts as the old id, which was the Notion page.
--   The id becomes a new UUID (version 4).
-- * categories: the id becomes a UUID too, and a notion_id column (the option's id in Notion) is added. Guides are pointed at the new ids.
-- The new posts table points at the new categories table, and renaming that table makes SQLite update the reference.
CREATE TABLE `category_ids` (`old_id` integer PRIMARY KEY NOT NULL, `new_id` text NOT NULL);
--> statement-breakpoint
INSERT INTO `category_ids` (`old_id`, `new_id`)
SELECT `id`, lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) FROM `categories`;
--> statement-breakpoint
CREATE TABLE `categories_new` (
	`id` text PRIMARY KEY NOT NULL,
	`notion_id` text,
	`name` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `categories_new` (`id`, `name`) SELECT `category_ids`.`new_id`, `categories`.`name` FROM `categories` JOIN `category_ids` ON `category_ids`.`old_id` = `categories`.`id`;
--> statement-breakpoint
CREATE TABLE `posts_new` (
	`id` text PRIMARY KEY NOT NULL,
	`notion_page_id` text NOT NULL,
	`category_id` text NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`date` text,
	`markdown` text,
	`html` text,
	`status` text DEFAULT 'Not started' NOT NULL,
	`published_at` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories_new`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posts_status_check" CHECK("status" in ('Not started', 'In progress', 'Done'))
);
--> statement-breakpoint
INSERT INTO `posts_new` (`id`, `notion_page_id`, `category_id`, `title`, `slug`, `date`, `markdown`, `html`, `status`, `published_at`, `created_at`, `updated_at`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
	`posts`.`id`, `category_ids`.`new_id`, `posts`.`title`, `posts`.`slug`, `posts`.`date`, `posts`.`markdown`, `posts`.`html`, `posts`.`status`, `posts`.`published_at`, `posts`.`created_at`, `posts`.`updated_at`
FROM `posts` JOIN `category_ids` ON `category_ids`.`old_id` = `posts`.`category_id`;
--> statement-breakpoint
DROP TABLE `posts`;
--> statement-breakpoint
DROP TABLE `categories`;
--> statement-breakpoint
DROP TABLE `category_ids`;
--> statement-breakpoint
ALTER TABLE `categories_new` RENAME TO `categories`;
--> statement-breakpoint
ALTER TABLE `posts_new` RENAME TO `posts`;
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_notion_id_unique` ON `categories` (`notion_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_notion_page_id_unique` ON `posts` (`notion_page_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_slug_unique` ON `posts` (`slug`);--> statement-breakpoint
CREATE INDEX `posts_date_idx` ON `posts` (`date`);--> statement-breakpoint
CREATE INDEX `posts_category_id_idx` ON `posts` (`category_id`);
