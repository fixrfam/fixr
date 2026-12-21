import { defineErrors } from "../../../core/utils/errors";

/** @description Error definitions for the purchase orders module */
export const purchaseOrdersErrors = defineErrors({
	PURCHASE_ORDER_COMPANY_NOT_FOUND: {
		code: "company_not_found",
		message: "There's no companies bound to your account",
		status: 404,
	},
	PURCHASE_ORDER_NOT_ALLOWED: {
		code: "not_allowed",
		message: "You are not authorized to access this company.",
		status: 403,
	},
	PURCHASE_ORDER_NOT_FOUND: {
		code: "purchase_order_not_found",
		message: "Purchase order not found.",
		status: 404,
	},
	PURCHASE_ORDER_SUPPLIER_NOT_FOUND: {
		code: "supplier_not_found",
		message: "Supplier not found.",
		status: 404,
	},
	PURCHASE_ORDER_PART_NOT_FOUND: {
		code: "part_not_found",
		message: "Part not found.",
		status: 404,
	},
	PURCHASE_ORDER_PART_OTHER_SUPPLIER: {
		code: "purchase_order_part_other_supplier",
		message: "A part of the order comes from another supplier.",
		status: 409,
	},
	PURCHASE_ORDER_NOT_DRAFT: {
		code: "purchase_order_not_draft",
		message: "Only a draft purchase order can be edited.",
		status: 409,
	},
	PURCHASE_ORDER_INVALID_TRANSITION: {
		code: "purchase_order_invalid_transition",
		message: "The order's current status doesn't allow this.",
		status: 409,
	},
	PURCHASE_ORDER_ITEM_NOT_FOUND: {
		code: "purchase_order_item_not_found",
		message: "This line isn't part of the order.",
		status: 404,
	},
	PURCHASE_ORDER_RECEIPT_EXCEEDS_ORDERED: {
		code: "purchase_order_receipt_exceeds_ordered",
		message: "More units than are still to arrive.",
		status: 409,
	},
	PURCHASE_ORDER_ITEM_PART_DELETED: {
		code: "purchase_order_item_part_deleted",
		message: "The part of this line was deleted, so it can't enter the stock.",
		status: 409,
	},
	PURCHASE_ORDER_PAGE_OUT_OF_BOUNDS: {
		code: "page_out_of_bounds",
		message: "The requested page exceeds the total number of pages.",
		status: 416,
	},
});
