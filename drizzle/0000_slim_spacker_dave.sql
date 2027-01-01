CREATE TABLE `equipment` (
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
CREATE TABLE `events` (
	`workspace` text NOT NULL,
	`revision` integer NOT NULL,
	`item` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`workspace`, `revision`)
);
--> statement-breakpoint
CREATE INDEX `activity` ON `events` (`workspace`,`created`);--> statement-breakpoint
CREATE TABLE `requests` (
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
CREATE UNIQUE INDEX `single_reservation` ON `requests` (`workspace`,`item`) WHERE status IN ('requested','approved','active');--> statement-breakpoint
CREATE UNIQUE INDEX `single_request` ON `requests` (`workspace`,`item`,`borrower`) WHERE status IN ('requested','approved','active','waiting');--> statement-breakpoint
CREATE TABLE `saved` (
	`workspace` text NOT NULL,
	`item` text NOT NULL,
	PRIMARY KEY(`workspace`, `item`)
);
