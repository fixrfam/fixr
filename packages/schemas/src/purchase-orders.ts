import { i18nMessage } from "@fixr/i18n";
import { z } from "zod";
import { getPaginatedDataSchema } from "./utils";

/** Every status of an order, in the order of `purchase_orders.status`. */
export const purchaseOrderStatuses = z.enum([
	"draft",
	"sent",
	"confirmed",
	"shipped",
	"partially_received",
	"received",
	"refused",
	"cancelled",
]);

export const purchaseOrderOrigins = z.enum(["manual", "low_stock"]);

export const purchaseOrderActorTypes = z.enum([
	"employee",
	"supplier",
	"system",
]);

export const purchaseOrderItemSchema = z.object({
	partId: z.string().cuid2(),
	quantity: z
		.number({ error: i18nMessage("validation.stock.quantityRequired") })
		.int(i18nMessage("validation.stock.quantityInteger"))
		.min(1, i18nMessage("validation.stock.quantityMin"))
		.max(
			100_000,
			i18nMessage("validation.purchaseOrder.quantityMax", { count: 100_000 })
		),
	/** Left out, the part's cost price is copied. */
	unitCost: z
		.number()
		.min(0, i18nMessage("validation.purchaseOrder.unitCostMin"))
		.max(99_999_999.99, i18nMessage("validation.purchaseOrder.unitCostMax"))
		.optional(),
});

const items = z
	.array(purchaseOrderItemSchema)
	.min(1, i18nMessage("validation.purchaseOrder.itemsRequired"))
	.max(200, i18nMessage("validation.purchaseOrder.itemsMax", { count: 200 }))
	.refine(
		(list) => new Set(list.map((item) => item.partId)).size === list.length,
		i18nMessage("validation.purchaseOrder.duplicatePart")
	);

const notes = z
	.string()
	.trim()
	.max(2000, i18nMessage("validation.purchaseOrder.notesMax", { count: 2000 }))
	.nullable()
	.optional();

/** @description Body schema for creating a draft purchase order */
export const createPurchaseOrderSchema = z.object({
	supplierId: z.string().cuid2(),
	notes,
	items,
});

/**
 * @description Body schema for editing a draft. `items`, when sent, replaces
 * the whole list. The supplier of an order doesn't change.
 */
export const patchPurchaseOrderSchema = z.object({
	notes,
	items: items.optional(),
});

/** @description Body schema for cancelling an order */
export const cancelPurchaseOrderSchema = z.object({ note: notes });

/** @description Body schema for receiving the parts of an order, in full or in part */
export const receivePurchaseOrderSchema = z.object({
	items: z
		.array(
			z.object({
				itemId: z.string().cuid2(),
				quantity: purchaseOrderItemSchema.shape.quantity,
			})
		)
		.min(1, i18nMessage("validation.purchaseOrder.itemsRequired"))
		.max(200, i18nMessage("validation.purchaseOrder.itemsMax", { count: 200 }))
		.refine(
			(list) => new Set(list.map((item) => item.itemId)).size === list.length,
			i18nMessage("validation.purchaseOrder.duplicatePart")
		),
	note: notes,
});

/** @description Query schema for listing purchase orders, newest first */
export const getPurchaseOrdersQuerySchema = getPaginatedDataSchema
	.omit({ query: true, sort: true })
	.extend({
		status: purchaseOrderStatuses.optional(),
		supplierId: z.string().cuid2().optional(),
	});

/** @description Query schema for the open orders of a set of parts */
export const getOpenPurchaseOrdersQuerySchema = z.object({
	/** Comma separated part ids, one page of parts at most. */
	// Runs twice (route validation, then the handler), so it accepts its own output.
	partIds: z.preprocess(
		(value) =>
			typeof value === "string" ? value.split(",").filter(Boolean) : value,
		z.array(z.string().cuid2()).min(1).max(100)
	),
});

export const purchaseOrderIdParamsSchema = z.object({
	purchaseOrderId: z.string().cuid2(),
});
