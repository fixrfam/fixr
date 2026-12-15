import { i18nMessage } from "@fixr/i18n";
import { z } from "zod";
import { adjustPartStockSchema } from "./parts";
import { getPaginatedDataSchema } from "./utils";

/** Every kind of stock movement, in the order of `stock_movements.type`. */
export const stockMovementTypes = z.enum([
	"manual_entry",
	"manual_exit",
	"correction",
	"service_order",
	"purchase_order",
]);

/** @description Optional free-text reason of a manual stock movement */
export const stockReasonSchema = z
	.string()
	.trim()
	.max(255, i18nMessage("validation.stock.reasonMax", { count: 255 }))
	.optional();

const reason = stockReasonSchema;

const quantity = z
	.number({ error: i18nMessage("validation.stock.quantityRequired") })
	.int(i18nMessage("validation.stock.quantityInteger"))
	.min(1, i18nMessage("validation.stock.quantityMin"));

/**
 * @description Body schema for a manual stock adjustment. Entries and exits
 * send how many units (always positive; the type gives the sign). A
 * correction sends the counted stock and the server works out the difference.
 */
/** @description A correction: the counted stock, the server works out the difference */
export const stockCorrectionSchema = z.object({
	type: z.literal("correction"),
	countedStock: z
		.number({ error: i18nMessage("validation.stock.countedStockRequired") })
		.int(i18nMessage("validation.stock.countedStockInteger"))
		.min(0, i18nMessage("validation.stock.countedStockMin")),
	reason,
});

export const stockAdjustmentSchema = z.discriminatedUnion(
	"type",
	[
		z.object({
			type: z.literal("manual_entry"),
			quantity,
			reason,
		}),
		z.object({
			type: z.literal("manual_exit"),
			quantity,
			reason,
		}),
		stockCorrectionSchema,
	],
	{ error: i18nMessage("validation.stock.typeRequired") }
);

/**
 * @description What `POST /parts/:partId/stock-adjustments` accepts: a typed
 * adjustment, or the older `{ delta }` body (positive is an entry, negative an
 * exit) that existing clients still send.
 */
export const stockAdjustmentRequestSchema = z.union([
	stockAdjustmentSchema,
	adjustPartStockSchema,
]);

/** @description Query schema for listing stock movements, newest first */
export const getStockMovementsQuerySchema = getPaginatedDataSchema
	.omit({ query: true, sort: true })
	.extend({
		partId: z.string().cuid2().optional(),
		type: stockMovementTypes.optional(),
	});
