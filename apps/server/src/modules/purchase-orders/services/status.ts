import type { purchaseOrderStatusValues } from "@fixr/db/schema";

export type PurchaseOrderStatus = (typeof purchaseOrderStatusValues)[number];

/** Where an order can go from each status. */
const TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
	draft: ["sent", "cancelled"],
	sent: ["confirmed", "refused", "cancelled", "partially_received", "received"],
	confirmed: ["shipped", "cancelled", "partially_received", "received"],
	shipped: ["partially_received", "received"],
	partially_received: ["partially_received", "received"],
	received: [],
	refused: [],
	cancelled: [],
};

/** Statuses in which an order may still bring parts in. */
export const OPEN_STATUSES: PurchaseOrderStatus[] = [
	"draft",
	"sent",
	"confirmed",
	"shipped",
	"partially_received",
];

export function canTransition(
	from: PurchaseOrderStatus,
	to: PurchaseOrderStatus
) {
	return TRANSITIONS[from].includes(to);
}
