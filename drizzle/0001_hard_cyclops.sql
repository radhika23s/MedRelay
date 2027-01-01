CREATE TABLE `alerts` (
	`member` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit` (
	`revision` integer PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`recipient` text
);
--> statement-breakpoint
CREATE TABLE `custody` (
	`item` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`billing` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `limits` (
	`key` text PRIMARY KEY NOT NULL,
	`start` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`created` integer NOT NULL,
	`tried` integer NOT NULL,
	`attempts` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pickup` (
	`booking` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `providers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`point` text NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `providers_owner_unique` ON `providers` (`owner`);--> statement-breakpoint
CREATE TABLE `receipts` (
	`booking` text PRIMARY KEY NOT NULL,
	`link` text NOT NULL,
	`amount` integer NOT NULL,
	`mode` text NOT NULL,
	`paid` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `receipts_link_unique` ON `receipts` (`link`);