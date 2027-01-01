CREATE TABLE `payees` (
	`owner` text PRIMARY KEY NOT NULL,
	`vpa` text NOT NULL,
	`payee` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `payment_log` (
	`workspace` text NOT NULL,
	`booking` text NOT NULL,
	`action` text NOT NULL,
	`amount` integer NOT NULL,
	`method` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`workspace`, `booking`, `action`)
);
--> statement-breakpoint
CREATE TABLE `rental_settings` (
	`workspace` text NOT NULL,
	`item` text NOT NULL,
	`deposit` integer NOT NULL,
	PRIMARY KEY(`workspace`, `item`)
);
