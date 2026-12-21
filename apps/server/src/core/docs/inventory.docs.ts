import { getCompanyNestedDataSchema } from "@fixr/schemas/companies";
import {
	getStockMovementsQuerySchema,
	stockAdjustmentRequestSchema,
	stockMovementTypes,
} from "@fixr/schemas/inventory";
import { partIdParamsSchema } from "@fixr/schemas/parts";
import { serviceOrderIdParamsSchema } from "@fixr/schemas/service-orders";
import { paginatedDataSchema } from "@fixr/schemas/utils";
import type { FastifySchema } from "fastify";
import { z } from "zod";
import { partRecordSchema } from "./parts.docs";
import {
	companyScopedErrors,
	conflictError,
	notFoundError,
	pageOutOfBoundsError,
} from "./responses";
import { zodResponseSchema } from "./types";

const stockInsufficient = conflictError(
	"part_stock_insufficient",
	"The adjustment would leave the stock below zero."
);

const movementSchema = z.object({
	id: z.string(),
	type: stockMovementTypes,
	quantity: z.number().int(),
	balanceAfter: z.number().int(),
	reason: z.string().nullable(),
});

const movementRecordSchema = movementSchema.extend({
	createdAt: z.coerce.date(),
	part: z.object({ id: z.string(), sku: z.string(), name: z.string() }),
	employee: z.object({ id: z.string(), name: z.string() }).nullable(),
	serviceOrder: z.object({ id: z.string(), number: z.number() }).nullable(),
	purchaseOrder: z.object({ id: z.string(), number: z.number() }).nullable(),
});

const adjustStockSchema: FastifySchema = {
	tags: ["Inventory"],
	summary: "Adjust part stock",
	description: `
**Records a manual stock movement for a part.**

- \`{ "type": "manual_entry", "quantity": 5, "reason": "..." }\` adds units
- \`{ "type": "manual_exit", "quantity": 1, "reason": "..." }\` removes units
- \`{ "type": "correction", "countedStock": 12, "reason": "..." }\` sets the stock to what was counted; the difference is recorded

\`quantity\` is always positive: the type gives the direction. The older body \`{ "delta": -2 }\` (signed, non-zero) is still accepted as an entry or an exit.

The change is atomic, and an exit that would leave the stock below zero is refused (\`409 part_stock_insufficient\`). The response is the part with its new stock and the movement that was recorded.

Requires \`inventory:adjust\`.
`,
	params: getCompanyNestedDataSchema.extend(partIdParamsSchema.shape),
	body: stockAdjustmentRequestSchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Part stock adjusted successfully.",
			code: "adjust_part_stock_success",
			data: partRecordSchema.extend({ movement: movementSchema }),
		}).describe("Part stock adjusted successfully."),
		409: z.union([
			stockInsufficient,
			conflictError(
				"stock_correction_unchanged",
				"The counted stock is the same as the current stock."
			),
		]),
		...companyScopedErrors,
		404: notFoundError("part_not_found", "Part not found."),
	},
	security: [{ JWT: [] }],
};

const listMovementsSchema: FastifySchema = {
	tags: ["Inventory"],
	summary: "List stock movements",
	description: `
**Retrieves the company's stock movements, newest first (paginated)**

Optional filters (query string):
- \`partId\`: one part's history
- \`type\`: \`manual_entry\` | \`manual_exit\` | \`correction\` | \`service_order\` | \`purchase_order\`
- \`page\`, \`perPage\`

\`employee\` is null when the system made the movement (e.g. an estimate approved by the customer). \`serviceOrder\` is set on parts taken by an order, \`purchaseOrder\` on parts that arrived from one.

Requires \`inventory:read\`.
`,
	params: getCompanyNestedDataSchema,
	querystring: getStockMovementsQuerySchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Stock movements retrieved successfully.",
			code: "list_stock_movements_success",
			data: paginatedDataSchema(movementRecordSchema),
		}).describe("Stock movements retrieved successfully."),
		416: pageOutOfBoundsError,
		...companyScopedErrors,
	},
	security: [{ JWT: [] }],
};

const getSummarySchema: FastifySchema = {
	tags: ["Inventory"],
	summary: "Inventory summary",
	description: `
**Counts for the top of the inventory page, and what its charts draw**

- \`lowStock\`: parts with a minimum stock above zero and at or below it
- \`outOfStock\`: parts with no units, out of \`totalParts\`
- \`totalValue\`: sum of stock × cost price, in BRL
- \`ordersWaitingParts\`: orders being worked on with a part line still short of stock
- \`lowestParts\`: up to 5 parts furthest below their minimum, most urgent first
- \`daily\`: the last 30 days, oldest first, ending today (São Paulo time): units in and out, and at the end of each day the stock value and how many parts were low or empty. Past cost prices and minimums aren't stored, so those are estimated with today's.

Requires \`inventory:read\`.
`,
	params: getCompanyNestedDataSchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Inventory summary retrieved successfully.",
			code: "get_inventory_summary_success",
			data: z.object({
				lowStock: z.number().int(),
				outOfStock: z.number().int(),
				totalValue: z.number(),
				totalParts: z.number().int(),
				ordersWaitingParts: z.number().int(),
				lowestParts: z.array(
					z.object({
						id: z.string(),
						name: z.string(),
						stock: z.number().int(),
						minStock: z.number().int(),
					})
				),
				daily: z.array(
					z.object({
						date: z.string(),
						value: z.number(),
						entries: z.number().int(),
						exits: z.number().int(),
						lowStock: z.number().int(),
						outOfStock: z.number().int(),
					})
				),
			}),
		}).describe("Inventory summary retrieved successfully."),
		...companyScopedErrors,
	},
	security: [{ JWT: [] }],
};

const consumeServiceOrderSchema: FastifySchema = {
	tags: ["Inventory"],
	summary: "Take an order's parts from the stock",
	description: `
**Takes from the stock the part lines of an approved order that weren't taken yet.**

Parts leave the stock automatically when an order is approved. A line whose part didn't have enough stock then stays short; call this once the part arrives. Each line is all or nothing.

The response lists the line ids taken now (\`consumed\`) and those still short (\`short\`). Refused with \`409 service_order_not_approved\` before the order is approved.

Requires \`inventory:adjust\`.
`,
	params: getCompanyNestedDataSchema.extend(serviceOrderIdParamsSchema.shape),
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "The order's parts were taken from the stock where possible.",
			code: "consume_service_order_parts_success",
			data: z.object({
				consumed: z.array(z.string()),
				short: z.array(z.string()),
			}),
		}).describe("The order's parts were taken from the stock where possible."),
		409: conflictError(
			"service_order_not_approved",
			"The order's parts are only taken from the stock once it is approved."
		),
		...companyScopedErrors,
		404: notFoundError("service_order_not_found", "Service order not found."),
	},
	security: [{ JWT: [] }],
};

export const inventoryDocs = {
	adjustStockSchema,
	listMovementsSchema,
	getSummarySchema,
	consumeServiceOrderSchema,
};
