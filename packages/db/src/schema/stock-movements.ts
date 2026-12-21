import { createId } from "@paralleldrive/cuid2";
import { sql } from "drizzle-orm";
import {
	foreignKey,
	index,
	int,
	mysqlEnum,
	mysqlTable,
	timestamp,
	varchar,
} from "drizzle-orm/mysql-core";
import { employees } from "./employees";
import { parts } from "./parts";
import { purchaseOrderItems } from "./purchase-orders";
import { serviceOrderItems } from "./service-order-items";

export const stockMovementTypeValues = [
	"manual_entry",
	"manual_exit",
	"correction",
	"service_order",
	"purchase_order",
] as const;

export const stockMovementTypeEnum = mysqlEnum("type", stockMovementTypeValues);

/**
 * Every change to a part's stock: what kind, how many (signed: positive
 * enters, negative leaves) and the balance right after it. `parts.stock` keeps
 * the current balance and only changes together with a row here, through
 * `InventoryRepository.move()`.
 *
 * Rows are never edited or deleted. A part with movements can't be deleted:
 * the parts service refuses it. The foreign key still cascades so that
 * deleting a company (which cascades to its parts) isn't blocked.
 *
 * `service_order_item_id` is set on `service_order` movements only, and is
 * unique: a part line of an order is taken from the stock at most once. A line
 * of an approved order without a movement is short of stock.
 *
 * `purchase_order_item_id` is set on `purchase_order` movements only. An item
 * can be received in parts, so it may have several movements.
 */
export const stockMovements = mysqlTable(
	"stock_movements",
	{
		id: varchar("id", { length: 25 })
			.$defaultFn(() => createId())
			.primaryKey(),
		partId: varchar("part_id", { length: 25 })
			.references(() => parts.id, { onDelete: "cascade" })
			.notNull(),
		type: stockMovementTypeEnum.notNull(),
		quantity: int("quantity").notNull(),
		balanceAfter: int("balance_after").notNull(),
		reason: varchar("reason", { length: 255 }),
		/** Who did it; null when the system did (e.g. an estimate approved by the customer). */
		employeeId: varchar("employee_id", { length: 25 }).references(
			() => employees.id,
			{ onDelete: "set null" }
		),
		serviceOrderItemId: varchar("service_order_item_id", {
			length: 25,
		})
			.references(() => serviceOrderItems.id, { onDelete: "set null" })
			.unique(),
		purchaseOrderItemId: varchar("purchase_order_item_id", { length: 25 }),
		// Milliseconds, so movements made in the same second keep their order.
		createdAt: timestamp("created_at", { fsp: 3 })
			.default(sql`now(3)`)
			.notNull(),
	},
	(table) => [
		index("stock_movements_part_created_idx").on(table.partId, table.createdAt),
		index("stock_movements_purchase_order_item_idx").on(
			table.purchaseOrderItemId
		),
		// Named: the default name is longer than MySQL's 64 characters.
		foreignKey({
			name: "stock_movements_purchase_order_item_fk",
			columns: [table.purchaseOrderItemId],
			foreignColumns: [purchaseOrderItems.id],
		}).onDelete("set null"),
	]
);
