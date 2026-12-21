import { createId } from "@paralleldrive/cuid2";
import { sql } from "drizzle-orm";
import {
	boolean,
	date,
	index,
	int,
	mysqlEnum,
	mysqlTable,
	text,
	timestamp,
	unique,
	varchar,
} from "drizzle-orm/mysql-core";
import { money } from "./columns";
import { companies } from "./companies";
import { employees } from "./employees";
import { parts } from "./parts";
import { suppliers } from "./suppliers";

export const purchaseOrderStatusValues = [
	"draft",
	"sent",
	"confirmed",
	"shipped",
	"partially_received",
	"received",
	"refused",
	"cancelled",
] as const;

/** `low_stock` orders are opened by the system when a part runs low. */
export const purchaseOrderOriginValues = ["manual", "low_stock"] as const;

export const purchaseOrderActorTypeValues = [
	"employee",
	"supplier",
	"system",
] as const;

/**
 * Parts a company orders from one supplier.
 *
 * `number` is sequential per company. The total (sum of the items), the dates
 * it was sent and confirmed and the reason it was refused are not columns: they
 * come from the items and from `purchase_order_history`.
 */
export const purchaseOrders = mysqlTable(
	"purchase_orders",
	{
		id: varchar("id", { length: 25 })
			.$defaultFn(() => createId())
			.primaryKey(),
		companyId: varchar("company_id", { length: 25 })
			.references(() => companies.id, { onDelete: "cascade" })
			.notNull(),
		supplierId: varchar("supplier_id", { length: 25 })
			.references(() => suppliers.id, { onDelete: "restrict" })
			.notNull(),
		number: int("number").notNull(),
		status: mysqlEnum("status", purchaseOrderStatusValues)
			.default("draft")
			.notNull(),
		origin: mysqlEnum("origin", purchaseOrderOriginValues)
			.default("manual")
			.notNull(),
		/** Null when the system created it, or the employee was deleted. */
		createdBy: varchar("created_by", { length: 25 }).references(
			() => employees.id,
			{ onDelete: "set null" }
		),
		notes: text("notes"),
		/** Where it was sent: the supplier may change their email later. */
		sentTo: varchar("sent_to", { length: 255 }),
		/** Delivery date and tracking code, informed by the supplier. */
		expectedAt: date("expected_at", { mode: "string" }),
		trackingCode: varchar("tracking_code", { length: 100 }),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.notNull()
			.$onUpdate(() => new Date()),
	},
	(table) => [
		unique("purchase_orders_number_company_unique").on(
			table.companyId,
			table.number
		),
		index("purchase_orders_company_status_idx").on(
			table.companyId,
			table.status
		),
		index("purchase_orders_supplier_idx").on(table.supplierId),
	]
);

/**
 * A part on a purchase order. SKU, name and cost are copied when it is added,
 * because an order that was sent can't change.
 *
 * The quantity received is not a column: it is the sum of the stock movements
 * pointing at the item.
 */
export const purchaseOrderItems = mysqlTable(
	"purchase_order_items",
	{
		id: varchar("id", { length: 25 })
			.$defaultFn(() => createId())
			.primaryKey(),
		purchaseOrderId: varchar("purchase_order_id", { length: 25 })
			.references(() => purchaseOrders.id, { onDelete: "cascade" })
			.notNull(),
		partId: varchar("part_id", { length: 25 }).references(() => parts.id, {
			onDelete: "set null",
		}),
		sku: varchar("sku", { length: 50 }).notNull(),
		name: varchar("name", { length: 120 }).notNull(),
		quantity: int("quantity").notNull(),
		unitCost: money("unit_cost").notNull(),
		/** Marked by the supplier. */
		unavailable: boolean("unavailable").notNull().default(false),
		position: int("position").notNull().default(0),
	},
	(table) => [
		unique("purchase_order_items_order_part_unique").on(
			table.purchaseOrderId,
			table.partId
		),
	]
);

/** Every status an order went through, and who moved it. */
export const purchaseOrderHistory = mysqlTable(
	"purchase_order_history",
	{
		id: varchar("id", { length: 25 })
			.$defaultFn(() => createId())
			.primaryKey(),
		purchaseOrderId: varchar("purchase_order_id", { length: 25 })
			.references(() => purchaseOrders.id, { onDelete: "cascade" })
			.notNull(),
		/** Null on creation. */
		fromStatus: mysqlEnum("from_status", purchaseOrderStatusValues),
		toStatus: mysqlEnum("to_status", purchaseOrderStatusValues).notNull(),
		actorType: mysqlEnum("actor_type", purchaseOrderActorTypeValues).notNull(),
		/** Only when `actorType` is `employee`. */
		employeeId: varchar("employee_id", { length: 25 }).references(
			() => employees.id,
			{ onDelete: "set null" }
		),
		note: text("note"),
		// Milliseconds, so changes made in the same second keep their order.
		createdAt: timestamp("created_at", { fsp: 3 })
			.default(sql`now(3)`)
			.notNull(),
	},
	(table) => [
		index("purchase_order_history_order_idx").on(table.purchaseOrderId),
	]
);
