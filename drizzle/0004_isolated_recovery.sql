CREATE TABLE `drill_alerts` (
	`member` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_audit` (
	`revision` integer PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`recipient` text
);
--> statement-breakpoint
CREATE TABLE `drill_custody` (
	`item` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`billing` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_equipment` (
	`workspace` text NOT NULL,
	`id` text NOT NULL,
	`title` text NOT NULL,
	`kind` integer NOT NULL,
	`area` text NOT NULL,
	`provider` text NOT NULL,
	`mode` text NOT NULL,
	`rate` integer NOT NULL,
	`notes` text NOT NULL,
	`condition` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`workspace`, `id`)
);
--> statement-breakpoint
CREATE TABLE `drill_events` (
	`workspace` text NOT NULL,
	`revision` integer NOT NULL,
	`item` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`workspace`, `revision`)
);
--> statement-breakpoint
CREATE INDEX `drill_activity` ON `drill_events` (`workspace`,`created`);--> statement-breakpoint
CREATE TABLE `drill_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`start` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_members` (
	`member` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`email` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drill_members_id_unique` ON `drill_members` (`id`);--> statement-breakpoint
CREATE TABLE `drill_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`created` integer NOT NULL,
	`tried` integer NOT NULL,
	`attempts` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_payees` (
	`owner` text PRIMARY KEY NOT NULL,
	`vpa` text NOT NULL,
	`payee` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_payment_log` (
	`workspace` text NOT NULL,
	`booking` text NOT NULL,
	`action` text NOT NULL,
	`amount` integer NOT NULL,
	`method` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`workspace`, `booking`, `action`)
);
--> statement-breakpoint
CREATE TABLE `drill_pickup` (
	`booking` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`point` text NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drill_providers_owner_unique` ON `drill_providers` (`owner`);--> statement-breakpoint
CREATE TABLE `drill_receipts` (
	`booking` text PRIMARY KEY NOT NULL,
	`link` text NOT NULL,
	`amount` integer NOT NULL,
	`mode` text NOT NULL,
	`paid` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drill_receipts_link_unique` ON `drill_receipts` (`link`);--> statement-breakpoint
CREATE TABLE `drill_rental_settings` (
	`workspace` text NOT NULL,
	`item` text NOT NULL,
	`deposit` integer NOT NULL,
	PRIMARY KEY(`workspace`, `item`)
);
--> statement-breakpoint
CREATE TABLE `drill_requests` (
	`workspace` text NOT NULL,
	`id` text NOT NULL,
	`item` text NOT NULL,
	`borrower` text NOT NULL,
	`days` integer NOT NULL,
	`status` text NOT NULL,
	`pin` text NOT NULL,
	`created` integer NOT NULL,
	`picked` integer,
	PRIMARY KEY(`workspace`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drill_single_reservation` ON `drill_requests` (`workspace`,`item`) WHERE status IN ('requested','approved','active');--> statement-breakpoint
CREATE UNIQUE INDEX `drill_single_request` ON `drill_requests` (`workspace`,`item`,`borrower`) WHERE status IN ('requested','approved','active','waiting');--> statement-breakpoint
CREATE TABLE `drill_runs` (
	`release` text PRIMARY KEY NOT NULL,
	`started` integer NOT NULL,
	`completed` integer,
	`status` text NOT NULL,
	`phase` text NOT NULL,
	`verified` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `drill_saved` (
	`workspace` text NOT NULL,
	`item` text NOT NULL,
	PRIMARY KEY(`workspace`, `item`)
);
