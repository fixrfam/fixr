import { i18nMessage } from "@fixr/i18n";
import { z } from "zod";
import { getPaginatedDataSchema } from "./utils";

export const serviceOrderStatuses = z.enum([
	"pending",
	"diagnosing",
	"waiting_approval",
	"approved",
	"fixing",
	"ready",
	"delivered",
]);

type ServiceOrderStatus = z.infer<typeof serviceOrderStatuses>;

/** From approval on, an order's parts are taken from the stock. */
export const serviceOrderStatusesUsingParts: readonly ServiceOrderStatus[] = [
	"approved",
	"fixing",
	"ready",
	"delivered",
];

/** Whether an order in this status already took (or should have taken) its parts from the stock. */
export function serviceOrderUsesParts(status: ServiceOrderStatus) {
	return serviceOrderStatusesUsingParts.includes(status);
}

export const createServiceOrderPhotoSchema = z.object({
	uploadId: z
		.string({ error: i18nMessage("validation.upload.idRequired") })
		.min(1, { message: i18nMessage("validation.upload.idRequired") }),
	description: z
		.string()
		.max(255, {
			message: i18nMessage("validation.serviceOrder.photoDescriptionMax", {
				count: 255,
			}),
		})
		.optional()
		.nullable(),
});

const reportedDefect = z
	.string({ error: i18nMessage("validation.serviceOrder.issueRequired") })
	.trim()
	.min(1, { message: i18nMessage("validation.serviceOrder.issueRequired") })
	.max(65_535, { message: i18nMessage("validation.serviceOrder.issueMax") });

const observations = z
	.string()
	.max(65_535, { message: i18nMessage("validation.serviceOrder.notesMax") })
	.optional()
	.nullable();

/**
 * @description Body schema for opening a service order for a customer's
 * device. The customer is the device's owner.
 */
export const createServiceOrderSchema = z.object({
	deviceId: z
		.string()
		.cuid2({ message: i18nMessage("validation.serviceOrder.deviceRequired") }),
	reportedDefect,
	observations,
	photos: z
		.array(createServiceOrderPhotoSchema)
		.max(20, {
			message: i18nMessage("validation.serviceOrder.photosMax", { count: 20 }),
		})
		.default([]),
});

/** @description Body schema for editing the reported issue and the notes */
export const patchServiceOrderSchema = z.object({
	reportedDefect: reportedDefect.optional(),
	observations,
});

/**
 * @description Body schema for moving a service order to another status. The
 * note shows next to the change in the order's history.
 */
export const changeServiceOrderStatusSchema = z.object({
	status: serviceOrderStatuses,
	note: z
		.string()
		.trim()
		.max(500, {
			message: i18nMessage("validation.serviceOrder.statusNoteMax", {
				count: 500,
			}),
		})
		.optional()
		.nullable(),
});

/**
 * @description Body schema for reassigning a service order: the department whose
 * pool it is in and the employee responsible for it (either can be cleared).
 */
export const assignServiceOrderSchema = z.object({
	departmentId: z
		.string()
		.cuid2({ message: i18nMessage("validation.department.invalid") })
		.nullable(),
	assigneeId: z
		.string()
		.cuid2({ message: i18nMessage("validation.serviceOrder.assigneeInvalid") })
		.nullable(),
});

/** Which orders a list shows: all of them, the caller's own or their department's pool. */
export const serviceOrderScopes = z.enum(["all", "mine", "department"]);

/** @description Body schema for attaching photos to an open service order */
export const addServiceOrderPhotosSchema = z.object({
	photos: z
		.array(createServiceOrderPhotoSchema)
		.min(1, { message: i18nMessage("validation.serviceOrder.photosRequired") })
		.max(20, {
			message: i18nMessage("validation.serviceOrder.photosMax", { count: 20 }),
		}),
});

/**
 * How people refer to an order: the company's subdomain and the order's
 * number, e.g. `ACME-12`.
 */
export function formatServiceOrderCode(subdomain: string, number: number) {
	return `${subdomain.toUpperCase()}-${number}`;
}

const ORDER_CODE = /^#?(?:[a-z0-9-]+-)?#?(\d{1,9})$/i;

/**
 * The order number in a search like `ACME-12`, `#12` or `12`, so typing the
 * code someone read out finds the order. Null for anything else.
 */
export function parseServiceOrderNumber(search: string) {
	const match = ORDER_CODE.exec(search.trim());
	return match ? Number(match[1]) : null;
}

/** @description Kind of catalog item used on a service order */
export const serviceOrderItemTypes = z.enum(["part", "service"]);

const itemQuantity = z
	.number({
		error: i18nMessage("validation.serviceOrder.itemQuantityRequired"),
	})
	.int(i18nMessage("validation.serviceOrder.itemQuantityInteger"))
	.min(1, i18nMessage("validation.serviceOrder.itemQuantityMin"))
	.max(
		999,
		i18nMessage("validation.serviceOrder.itemQuantityMax", { count: 999 })
	);

const itemUnitPrice = z
	.number({ error: i18nMessage("validation.serviceOrder.itemPriceRequired") })
	.min(0, i18nMessage("validation.serviceOrder.itemPriceMin"));

/**
 * @description Body schema for adding a catalog part or service to a service
 * order. `unitPrice` defaults to the catalog price at the time it is added.
 */
export const addServiceOrderItemSchema = z.object({
	type: serviceOrderItemTypes,
	itemId: z.string().cuid2(i18nMessage("validation.serviceOrder.itemInvalid")),
	quantity: itemQuantity.default(1),
	unitPrice: itemUnitPrice.optional(),
});

/** @description Body schema for changing an item's quantity or price */
export const patchServiceOrderItemSchema = z.object({
	quantity: itemQuantity.optional(),
	unitPrice: itemUnitPrice.optional(),
});

/** @description Params schema for routes that target a service order */
export const serviceOrderIdParamsSchema = z.object({
	serviceOrderId: z.string().cuid2(),
});

/** @description Params schema for routes that target a photo of a service order */
export const serviceOrderPhotoParamsSchema = serviceOrderIdParamsSchema.extend({
	photoId: z.string().cuid2(),
});

/** @description Params schema for routes that target an item of a service order */
export const serviceOrderItemParamsSchema = serviceOrderIdParamsSchema.extend({
	itemId: z.string().cuid2(),
});

export const getServiceOrdersQuerySchema = getPaginatedDataSchema
	.extend({
		deviceCategoryId: z
			.string()
			.cuid2({
				message: i18nMessage("validation.serviceOrder.categoryInvalid"),
			})
			.optional(),
		employeeId: z
			.string()
			.cuid2({
				message: i18nMessage("validation.serviceOrder.assigneeInvalid"),
			})
			.optional(),
		scope: serviceOrderScopes.optional(),
		departmentId: z
			.string()
			.cuid2({ message: i18nMessage("validation.department.invalid") })
			.optional(),
		status: serviceOrderStatuses.optional(),
		dateFrom: z.coerce
			.date({ message: i18nMessage("validation.serviceOrder.dateFromInvalid") })
			.optional(),
		dateTo: z.coerce
			.date({ message: i18nMessage("validation.serviceOrder.dateToInvalid") })
			.optional(),
	})
	.refine(
		(data) => {
			if (data.dateFrom && data.dateTo) {
				return data.dateFrom <= data.dateTo;
			}
			return true;
		},
		{
			message: i18nMessage("validation.serviceOrder.dateRange"),
			path: ["dateTo"],
		}
	);
