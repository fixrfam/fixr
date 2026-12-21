import { getCompanyNestedDataSchema } from "@fixr/schemas/companies";
import {
	cancelPurchaseOrderSchema,
	createPurchaseOrderSchema,
	getOpenPurchaseOrdersQuerySchema,
	getPurchaseOrdersQuerySchema,
	patchPurchaseOrderSchema,
	purchaseOrderActorTypes,
	purchaseOrderIdParamsSchema,
	purchaseOrderOrigins,
	purchaseOrderStatuses,
	receivePurchaseOrderSchema as receiveBodySchema,
} from "@fixr/schemas/purchase-orders";
import { paginatedDataSchema } from "@fixr/schemas/utils";
import type { FastifySchema } from "fastify";
import { z } from "zod";
import {
	companyScopedErrors,
	conflictError,
	notFoundError,
	pageOutOfBoundsError,
} from "./responses";
import { zodResponseSchema } from "./types";

const orderNotFound = notFoundError(
	"purchase_order_not_found",
	"Purchase order not found."
);

const summaryShape = {
	id: z.string(),
	number: z.number().int(),
	status: purchaseOrderStatuses,
	origin: purchaseOrderOrigins,
	total: z.number(),
	expectedAt: z.string().nullable(),
	createdAt: z.coerce.date(),
};

const listRecordSchema = z.object({
	...summaryShape,
	supplier: z.object({ id: z.string(), name: z.string() }),
	itemCount: z.number().int(),
});

const detailSchema = z.object({
	...summaryShape,
	notes: z.string().nullable(),
	sentTo: z.string().nullable(),
	trackingCode: z.string().nullable(),
	supplier: z.object({ id: z.string(), name: z.string(), email: z.string() }),
	items: z.array(
		z.object({
			id: z.string(),
			partId: z.string().nullable(),
			sku: z.string(),
			name: z.string(),
			quantity: z.number().int(),
			unitCost: z.number(),
			unavailable: z.boolean(),
			receivedQuantity: z.number().int(),
		})
	),
	history: z.array(
		z.object({
			fromStatus: purchaseOrderStatuses.nullable(),
			toStatus: purchaseOrderStatuses,
			actorType: purchaseOrderActorTypes,
			employee: z.object({ id: z.string(), name: z.string() }).nullable(),
			note: z.string().nullable(),
			createdAt: z.coerce.date(),
		})
	),
});

const orderParams = getCompanyNestedDataSchema.extend(
	purchaseOrderIdParamsSchema.shape
);

const listOpenPurchaseOrdersSchema: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "List open purchase orders by part",
	description: `
**For each part, the orders still waiting to bring some of it, newest first.**

Send up to 100 ids in \`partIds\`, separated by commas. Drafts count; a line that
arrived in full or was marked unavailable does not.

Requires \`purchaseOrders:read\`.
`,
	params: getCompanyNestedDataSchema,
	querystring: getOpenPurchaseOrdersQuerySchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Open purchase orders retrieved successfully.",
			code: "list_open_purchase_orders_success",
			data: z.array(
				z.object({
					partId: z.string(),
					orders: z.array(
						z.object({
							id: z.string(),
							number: z.number().int(),
							status: purchaseOrderStatuses,
						})
					),
				})
			),
		}),
		...companyScopedErrors,
	},
};

const listPurchaseOrdersSchema: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "List purchase orders",
	description: `
**Lists the company's purchase orders, newest first.**

Filter with \`status\` and \`supplierId\`. Each record carries its number of lines and its total.

Requires \`purchaseOrders:read\`.
`,
	params: getCompanyNestedDataSchema,
	querystring: getPurchaseOrdersQuerySchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Purchase orders retrieved successfully.",
			code: "list_purchase_orders_success",
			data: paginatedDataSchema(listRecordSchema),
		}).describe("Purchase orders retrieved successfully."),
		416: pageOutOfBoundsError,
		...companyScopedErrors,
	},
	security: [{ JWT: [] }],
};

const getPurchaseOrderSchema: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Get a purchase order",
	description: `
**Returns an order with its supplier, lines and status history.**

\`receivedQuantity\` of a line is what already entered the stock.

Requires \`purchaseOrders:read\`.
`,
	params: orderParams,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Purchase order retrieved successfully.",
			code: "get_purchase_order_success",
			data: detailSchema,
		}).describe("Purchase order retrieved successfully."),
		...companyScopedErrors,
		404: orderNotFound,
	},
	security: [{ JWT: [] }],
};

const createPurchaseOrderDocs: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Create a purchase order",
	description: `
**Creates a draft order for a supplier**, numbered sequentially in the company.

Each line copies the part's SKU and name. \`unitCost\` is optional: without it the part's cost price is copied. A part appears once per order.

Requires \`purchaseOrders:create\`.
`,
	params: getCompanyNestedDataSchema,
	body: createPurchaseOrderSchema,
	response: {
		201: zodResponseSchema({
			status: 201,
			error: null,
			message: "Purchase order created successfully.",
			code: "create_purchase_order_success",
			data: z.object({ id: z.string(), number: z.number().int() }),
		}).describe("Purchase order created successfully."),
		...companyScopedErrors,
		404: z.union([
			notFoundError("supplier_not_found", "Supplier not found."),
			notFoundError("part_not_found", "Part not found."),
		]),
	},
	security: [{ JWT: [] }],
};

const patchPurchaseOrderDocs: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Edit a draft purchase order",
	description: `
**Changes the notes and lines of a draft.** \`items\` replaces the whole list.

Requires \`purchaseOrders:update\`.
`,
	params: orderParams,
	body: patchPurchaseOrderSchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Purchase order updated successfully.",
			code: "patch_purchase_order_success",
			data: detailSchema,
		}).describe("Purchase order updated successfully."),
		409: conflictError(
			"purchase_order_not_draft",
			"Only a draft purchase order can be edited."
		),
		...companyScopedErrors,
		404: z.union([
			orderNotFound,
			notFoundError("part_not_found", "Part not found."),
		]),
	},
	security: [{ JWT: [] }],
};

const receivePurchaseOrderDocs: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Receive the parts of a purchase order",
	description: `
**Registers what arrived** of an order that is \`sent\`, \`confirmed\`, \`shipped\` or \`partially_received\`. The units enter the stock as \`purchase_order\` movements.

\`quantity\` is what arrived now, at most what is still missing on the line. The order becomes \`received\` once every line the supplier has available arrived in full, and \`partially_received\` until then.

Requires \`purchaseOrders:receive\`.
`,
	params: orderParams,
	body: receiveBodySchema,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Parts received successfully.",
			code: "receive_purchase_order_success",
			data: z.object({
				status: purchaseOrderStatuses,
				items: z.array(
					z.object({ id: z.string(), receivedQuantity: z.number().int() })
				),
			}),
		}).describe("Parts received successfully."),
		409: z.union([
			conflictError(
				"purchase_order_invalid_transition",
				"The order's current status doesn't allow this."
			),
			conflictError(
				"purchase_order_receipt_exceeds_ordered",
				"More units than are still to arrive."
			),
			conflictError(
				"purchase_order_item_part_deleted",
				"The part of this line was deleted, so it can't enter the stock."
			),
		]),
		...companyScopedErrors,
		404: z.union([
			orderNotFound,
			notFoundError(
				"purchase_order_item_not_found",
				"This line isn't part of the order."
			),
		]),
	},
	security: [{ JWT: [] }],
};

const cancelPurchaseOrderDocs: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Cancel a purchase order",
	description: `
**Cancels an order** that is \`draft\`, \`sent\` or \`confirmed\`. An optional \`note\` is kept in the history.

A supplier that already got the order is emailed that it was cancelled. \`supplierNotified\` is false for drafts, or if the email could not be queued.

Requires \`purchaseOrders:update\`.
`,
	params: orderParams,
	body: cancelPurchaseOrderSchema.nullish(),
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Purchase order cancelled successfully.",
			code: "cancel_purchase_order_success",
			data: detailSchema.extend({ supplierNotified: z.boolean() }),
		}).describe("Purchase order cancelled successfully."),
		409: conflictError(
			"purchase_order_invalid_transition",
			"The order's current status doesn't allow this."
		),
		...companyScopedErrors,
		404: orderNotFound,
	},
	security: [{ JWT: [] }],
};

const getPurchaseOrderPdfSchema: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Get the purchase order PDF",
	description: `
**Returns the order as a PDF** (\`application/pdf\`), in the language of \`Accept-Language\`.

Requires \`purchaseOrders:read\`.
`,
	params: orderParams,
	response: {
		...companyScopedErrors,
		404: orderNotFound,
	},
	security: [{ JWT: [] }],
};

const sendPurchaseOrderDocs: FastifySchema = {
	tags: ["Purchase orders"],
	summary: "Send a purchase order to the supplier",
	description: `
**Emails the order to the supplier's address with the PDF attached.**

A \`draft\` becomes \`sent\`. A \`sent\` order can be sent again. Replies go to the company's email, when it has one.

Requires \`purchaseOrders:send\`.
`,
	params: orderParams,
	response: {
		200: zodResponseSchema({
			status: 200,
			error: null,
			message: "Purchase order sent to the supplier.",
			code: "send_purchase_order_success",
			data: z.object({ status: z.literal("sent"), sentTo: z.string() }),
		}).describe("Purchase order sent to the supplier."),
		409: conflictError(
			"purchase_order_invalid_transition",
			"The order's current status doesn't allow this."
		),
		...companyScopedErrors,
		404: orderNotFound,
	},
	security: [{ JWT: [] }],
};

export const purchaseOrdersDocs = {
	getPurchaseOrderPdfSchema,
	sendPurchaseOrderSchema: sendPurchaseOrderDocs,
	listOpenPurchaseOrdersSchema,
	listPurchaseOrdersSchema,
	getPurchaseOrderSchema,
	createPurchaseOrderSchema: createPurchaseOrderDocs,
	patchPurchaseOrderSchema: patchPurchaseOrderDocs,
	cancelPurchaseOrderSchema: cancelPurchaseOrderDocs,
	receivePurchaseOrderSchema: receivePurchaseOrderDocs,
};
