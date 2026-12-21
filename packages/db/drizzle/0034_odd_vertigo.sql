CREATE TABLE `purchase_order_history` (
	`id` varchar(25) NOT NULL,
	`purchase_order_id` varchar(25) NOT NULL,
	`from_status` enum('draft','sent','confirmed','shipped','partially_received','received','refused','cancelled'),
	`to_status` enum('draft','sent','confirmed','shipped','partially_received','received','refused','cancelled') NOT NULL,
	`actor_type` enum('employee','supplier','system') NOT NULL,
	`employee_id` varchar(25),
	`note` text,
	`created_at` timestamp(3) NOT NULL DEFAULT now(3),
	CONSTRAINT `purchase_order_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_order_items` (
	`id` varchar(25) NOT NULL,
	`purchase_order_id` varchar(25) NOT NULL,
	`part_id` varchar(25),
	`sku` varchar(50) NOT NULL,
	`name` varchar(120) NOT NULL,
	`quantity` int NOT NULL,
	`unit_cost` decimal(10, 2) NOT NULL,
	`unavailable` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL DEFAULT 0,
	CONSTRAINT `purchase_order_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchase_order_items_order_part_unique` UNIQUE(`purchase_order_id`,`part_id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_orders` (
	`id` varchar(25) NOT NULL,
	`company_id` varchar(25) NOT NULL,
	`supplier_id` varchar(25) NOT NULL,
	`number` int NOT NULL,
	`status` enum('draft','sent','confirmed','shipped','partially_received','received','refused','cancelled') NOT NULL DEFAULT 'draft',
	`origin` enum('manual','low_stock') NOT NULL DEFAULT 'manual',
	`created_by` varchar(25),
	`notes` text,
	`sent_to` varchar(255),
	`expected_at` date,
	`tracking_code` varchar(100),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchase_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchase_orders_number_company_unique` UNIQUE(`company_id`,`number`)
);
--> statement-breakpoint
ALTER TABLE `stock_movements` ADD `purchase_order_item_id` varchar(25);--> statement-breakpoint
ALTER TABLE `purchase_order_history` ADD CONSTRAINT `purchase_order_history_purchase_order_id_purchase_orders_id_fk` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_order_history` ADD CONSTRAINT `purchase_order_history_employee_id_employees_id_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_purchase_order_id_purchase_orders_id_fk` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_company_id_companies_id_fk` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_created_by_employees_id_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `purchase_order_history_order_idx` ON `purchase_order_history` (`purchase_order_id`);--> statement-breakpoint
CREATE INDEX `purchase_orders_company_status_idx` ON `purchase_orders` (`company_id`,`status`);--> statement-breakpoint
CREATE INDEX `purchase_orders_supplier_idx` ON `purchase_orders` (`supplier_id`);--> statement-breakpoint
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_purchase_order_item_fk` FOREIGN KEY (`purchase_order_item_id`) REFERENCES `purchase_order_items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `stock_movements_purchase_order_item_idx` ON `stock_movements` (`purchase_order_item_id`);