import type {
	purchaseOrderActorTypes,
	purchaseOrderOrigins,
	purchaseOrderStatuses,
} from "@fixr/schemas/purchase-orders";
import type { ApiResponse, PaginatedData } from "@fixr/schemas/utils";
import type { z } from "zod";
import { axios } from "../auth/axios";

export type PurchaseOrderStatus = z.infer<typeof purchaseOrderStatuses>;

interface PurchaseOrderBase {
	id: string;
	number: number;
	status: PurchaseOrderStatus;
	origin: z.infer<typeof purchaseOrderOrigins>;
	expectedAt: string | null;
	createdAt: string;
	total: number;
}

export interface PurchaseOrderRow extends PurchaseOrderBase {
	supplier: { id: string; name: string };
	itemCount: number;
}

export interface PurchaseOrderItem {
	id: string;
	/** Null when the part was deleted: the line keeps its own SKU and name. */
	partId: string | null;
	sku: string;
	name: string;
	quantity: number;
	unitCost: number;
	/** The supplier said they can't send it. */
	unavailable: boolean;
	receivedQuantity: number;
}

export interface PurchaseOrderEvent {
	fromStatus: PurchaseOrderStatus | null;
	toStatus: PurchaseOrderStatus;
	actorType: z.infer<typeof purchaseOrderActorTypes>;
	employee: { id: string; name: string } | null;
	note: string | null;
	createdAt: string;
}

export interface PurchaseOrderDetail extends PurchaseOrderBase {
	notes: string | null;
	sentTo: string | null;
	trackingCode: string | null;
	supplier: { id: string; name: string; email: string };
	items: PurchaseOrderItem[];
	/** Newest first. */
	history: PurchaseOrderEvent[];
}

export interface PurchaseOrderListParams {
	page: number;
	perPage: number;
	status?: PurchaseOrderStatus;
}

const base = (subdomain: string) => `/companies/${subdomain}/purchase-orders`;

async function data<T>(request: Promise<{ data: ApiResponse<T> }>) {
	const response = await request;
	return response.data.data as T;
}

export const purchaseOrdersApi = {
	list: (subdomain: string, params: PurchaseOrderListParams) =>
		data<PaginatedData<PurchaseOrderRow>>(
			axios.get(base(subdomain), { params })
		),
	get: (subdomain: string, id: string) =>
		data<PurchaseOrderDetail>(axios.get(`${base(subdomain)}/${id}`)),
};
