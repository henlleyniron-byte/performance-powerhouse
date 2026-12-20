CREATE TABLE `biology_practice_revisions` (
	`user_id` text NOT NULL,
	`entry_id` text NOT NULL,
	`revision` integer NOT NULL,
	`schema_version` text NOT NULL,
	`payload_json` text NOT NULL,
	`saved_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `entry_id`, `revision`)
);
