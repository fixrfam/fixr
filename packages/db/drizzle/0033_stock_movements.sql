CREATE TABLE `stock_movements` (
	`id` varchar(25) NOT NULL,
	`part_id` varchar(25) NOT NULL,
	`type` enum('manual_entry','manual_exit','correction','service_order','purchase_order') NOT NULL,
	`quantity` int NOT NULL,
	`balance_after` int NOT NULL,
	`reason` varchar(255),
	`employee_id` varchar(25),
	`service_order_item_id` varchar(25),
	`created_at` timestamp(3) NOT NULL DEFAULT now(3),
	CONSTRAINT `stock_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `stock_movements_service_order_item_id_unique` UNIQUE(`service_order_item_id`)
);
--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_employee_id_employees_id_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_service_order_item_id_service_order_items_id_fk` FOREIGN KEY (`service_order_item_id`) REFERENCES `service_order_items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `stock_movements_part_created_idx` ON `stock_movements` (`part_id`,`created_at`);