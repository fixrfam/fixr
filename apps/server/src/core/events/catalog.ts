import type { deviceStatuses } from "@fixr/schemas/devices";
import type { serviceOrderStatuses } from "@fixr/schemas/service-orders";
import type { z } from "zod";

type ServiceOrderStatus = z.infer<typeof serviceOrderStatuses>;
export type DeviceStatus = z.infer<typeof deviceStatuses>;

/**
 * Every domain event, by name, with its payload.
 *
 * An event is a fact that already happened (past tense), described by the
 * module that owns the data. It carries ids and the values effects need, not
 * whole records: effects load anything else themselves, in the same
 * transaction. See `README.md` next to this file before adding one.
 */
export interface DomainEvents {
	/** A service order was opened for a customer's device (the device was dropped off). */
	"serviceOrder.opened": {
		serviceOrderId: string;
		companyId: string;
		deviceId: string;
		employeeId: string;
	};
	/** An estimate was sent to the customer (by email, or marked as sent by the staff). */
	"estimate.sent": {
		estimateId: string;
		serviceOrderId: string;
		companyId: string;
		/** Who did it; null when the customer did (the public link). */
		employeeId: string | null;
	};
	/**
	 * The estimate's emailed link stopped working: it was sent again (a new
	 * link replaces it) or taken back to draft.
	 */
	"estimate.linkRevoked": {
		estimateId: string;
		companyId: string;
	};
	/** The customer (or the staff on their behalf) approved an estimate. */
	"estimate.approved": {
		estimateId: string;
		serviceOrderId: string;
		companyId: string;
		/** Who did it; null when the customer did (the public link). */
		employeeId: string | null;
	};
	/** A part was added to the catalog, possibly with units already on hand. */
	"part.created": {
		partId: string;
		companyId: string;
		/** Units on hand when it was created; the inventory records them as its first movement. */
		initialStock: number;
		/** Who did it; null for an integration key without an employee. */
		employeeId: string | null;
	};
	/** Parts of a purchase order arrived at the shop. */
	"purchaseOrder.received": {
		purchaseOrderId: string;
		companyId: string;
		/** Who received them; null for an integration key without an employee. */
		employeeId: string | null;
		/** What arrived now, not what arrived so far. */
		lines: {
			purchaseOrderItemId: string;
			partId: string;
			quantity: number;
		}[];
	};
	/** A service order moved from one status to another. */
	"serviceOrder.statusChanged": {
		serviceOrderId: string;
		companyId: string;
		deviceId: string;
		from: ServiceOrderStatus;
		to: ServiceOrderStatus;
		/** Who moved it; null when the system did (e.g. an approved estimate). */
		employeeId: string | null;
	};
}

export type EventName = keyof DomainEvents;
