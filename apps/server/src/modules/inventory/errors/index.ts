import { defineErrors } from "../../../core/utils/errors";

/** @description Error definitions for the inventory module */
export const inventoryErrors = defineErrors({
	INVENTORY_COMPANY_NOT_FOUND: {
		code: "company_not_found",
		message: "There's no companies bound to your account",
		status: 404,
	},
	INVENTORY_NOT_ALLOWED: {
		code: "not_allowed",
		message: "You are not authorized to access this company.",
		status: 403,
	},
	INVENTORY_PART_NOT_FOUND: {
		code: "part_not_found",
		message: "Part not found.",
		status: 404,
	},
	INVENTORY_SERVICE_ORDER_NOT_FOUND: {
		code: "service_order_not_found",
		message: "Service order not found.",
		status: 404,
	},
	INVENTORY_SERVICE_ORDER_NOT_APPROVED: {
		code: "service_order_not_approved",
		message:
			"The order's parts are only taken from the stock once it is approved.",
		status: 409,
	},
	INVENTORY_STOCK_INSUFFICIENT: {
		code: "part_stock_insufficient",
		message: "The adjustment would leave the stock below zero.",
		status: 409,
	},
	INVENTORY_CORRECTION_UNCHANGED: {
		code: "stock_correction_unchanged",
		message: "The counted stock is the same as the current stock.",
		status: 409,
	},
	INVENTORY_PAGE_OUT_OF_BOUNDS: {
		code: "page_out_of_bounds",
		message: "The requested page exceeds the total number of pages.",
		status: 416,
	},
});
