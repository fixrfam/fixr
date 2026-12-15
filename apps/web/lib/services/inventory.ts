import type {
	stockAdjustmentSchema,
	stockMovementTypes,
} from "@fixr/schemas/inventory";
import type { createPartSchema, patchPartSchema } from "@fixr/schemas/parts";
import type {
	createServiceSchema,
	patchServiceSchema,
} from "@fixr/schemas/services";
import type { createSupplierSchema } from "@fixr/schemas/suppliers";
import type { ApiResponse, PaginatedData } from "@fixr/schemas/utils";
import type { z } from "zod";
import { axios } from "../auth/axios";

/** Fields of a part the dashboard works with (the API also sends ids and timestamps). */
export interface PartRow {
	id: string;
	sku: string;
	name: string;
	description?: string | null;
	category: string;
	costPrice: number;
	salePrice: number;
	stock: number;
	minStock: number;
	supplierId: string;
	/** Summary the API embeds, so the supplier shows even without `suppliers:read`. */
	supplier?: { id: string; name: string };
}

export interface ServiceRow {
	id: string;
	name: string;
	description: string;
	estimatedDurationMinutes: number;
	/** Labor only. */
	price: number;
	/** Current sale price of the linked parts, summed by the API. */
	partsPrice: number;
	/** `price + partsPrice`: what an order charges for the service. */
	totalPrice: number;
	partIds: string[];
	deviceCategories: string[];
	testInstructions: string[];
	testParameters: string[];
}

export interface SupplierRow {
	id: string;
	name: string;
	/** Digits only. */
	cnpj: string;
	contact: string;
	/** Digits only for records created through the API. */
	phone: string;
	email: string;
}

export type StockMovementType = z.infer<typeof stockMovementTypes>;
export type StockAdjustment = z.input<typeof stockAdjustmentSchema>;

/** One change to a part's stock, as the movement history lists it. */
export interface StockMovement {
	id: string;
	type: StockMovementType;
	/** Signed: positive entered the stock, negative left it. */
	quantity: number;
	balanceAfter: number;
	reason: string | null;
	createdAt: string;
	part: { id: string; sku: string; name: string };
	/** Null when the system made it (e.g. an estimate approved by the customer). */
	employee: { id: string; name: string } | null;
	serviceOrder: { id: string; number: number } | null;
	purchaseOrder: { id: string; number: number } | null;
}

export interface StockMovementListParams {
	page: number;
	perPage?: number;
	partId?: string;
	type?: StockMovementType;
}

export interface InventoryTrendDay {
	/** `YYYY-MM-DD`, São Paulo time. */
	date: string;
	/** Stock value at the end of the day, estimated at today's cost prices. */
	value: number;
	entries: number;
	exits: number;
	/** Parts at or below their minimum at the end of the day (today's minimums). */
	lowStock: number;
	outOfStock: number;
}

export interface InventorySummary {
	/** Parts with a minimum above zero, at or below it. */
	lowStock: number;
	outOfStock: number;
	/** Stock × cost price, in BRL. */
	totalValue: number;
	totalParts: number;
	/** Orders being worked on with a part line still short of stock. */
	ordersWaitingParts: number;
	/** Up to 5 parts furthest below their minimum, most urgent first. */
	lowestParts: { id: string; name: string; stock: number; minStock: number }[];
	/** The last 30 days, oldest first, ending today. */
	daily: InventoryTrendDay[];
}

/** Sort orders every catalog list accepts. */
export type CatalogSort = "name" | "newer" | "older";

interface ListParams {
	page: number;
	perPage: number;
	/** Free text search; each list decides which fields it matches. */
	query?: string;
	sort?: CatalogSort;
}

export interface PartListParams extends ListParams {
	category?: string;
	supplierId?: string;
	/** Only parts at or below their minimum stock (out of stock included). */
	lowStock?: boolean;
}

export interface ServiceListParams extends ListParams {
	deviceCategory?: string;
}

export type SupplierListParams = ListParams;

/** Drops empty values so they never reach the query string. */
function toQuery(params: object) {
	return Object.fromEntries(
		Object.entries(params)
			.filter(
				([, value]) => value !== undefined && value !== "" && value !== false
			)
			.map(([key, value]) => [key, String(value)])
	);
}

const CNPJ_LIKE = /^[\d./\s-]+$/;
const NON_DIGITS = /\D/g;

/** CNPJs are stored as digits, so a typed "12.345.678/" searches "12345678". */
function toCnpjSearch(query: string) {
	return CNPJ_LIKE.test(query) ? query.replace(NON_DIGITS, "") : query;
}

async function fetchPage<T>(path: string, params: object) {
	const response = await axios.get<ApiResponse<PaginatedData<T>>>(path, {
		params: toQuery(params),
	});
	return response.data.data as PaginatedData<T>;
}

async function send<T>(request: Promise<{ data: ApiResponse<T> }>) {
	const response = await request;
	return response.data.data as T;
}

/**
 * The catalog API. Lists are paginated, searched, filtered and sorted by the
 * server; the dashboard only asks for the page it shows.
 */
export const inventoryApi = {
	listParts: (subdomain: string, params: PartListParams) =>
		fetchPage<PartRow>(`/companies/${subdomain}/parts`, params),
	listServices: (subdomain: string, params: ServiceListParams) =>
		fetchPage<ServiceRow>(`/companies/${subdomain}/services`, params),
	listSuppliers: (subdomain: string, params: SupplierListParams) =>
		fetchPage<SupplierRow>(`/companies/${subdomain}/suppliers`, {
			...params,
			query: params.query && toCnpjSearch(params.query),
		}),

	getPart: (subdomain: string, id: string) =>
		send<PartRow>(axios.get(`/companies/${subdomain}/parts/${id}`)),
	getService: (subdomain: string, id: string) =>
		send<ServiceRow>(axios.get(`/companies/${subdomain}/services/${id}`)),

	createPart: (subdomain: string, values: z.input<typeof createPartSchema>) =>
		send<PartRow>(axios.post(`/companies/${subdomain}/parts`, values)),
	updatePart: (
		subdomain: string,
		id: string,
		values: z.input<typeof patchPartSchema>
	) =>
		send<PartRow>(axios.patch(`/companies/${subdomain}/parts/${id}`, values)),
	/** Record an entry, an exit or a correction (counted stock). Answers the part with its new stock. */
	adjustPartStock: (
		subdomain: string,
		id: string,
		adjustment: StockAdjustment
	) =>
		send<PartRow>(
			axios.post(
				`/companies/${subdomain}/parts/${id}/stock-adjustments`,
				adjustment
			)
		),
	listStockMovements: (subdomain: string, params: StockMovementListParams) =>
		fetchPage<StockMovement>(
			`/companies/${subdomain}/inventory/movements`,
			params
		),
	getInventorySummary: (subdomain: string) =>
		send<InventorySummary>(
			axios.get(`/companies/${subdomain}/inventory/summary`)
		),
	/** Take from the stock the part lines of an approved order that were short. */
	consumeServiceOrderParts: (subdomain: string, serviceOrderId: string) =>
		send<{ consumed: string[]; short: string[] }>(
			axios.post(
				`/companies/${subdomain}/inventory/service-orders/${serviceOrderId}/consume`
			)
		),

	createService: (
		subdomain: string,
		values: z.input<typeof createServiceSchema>
	) => send<ServiceRow>(axios.post(`/companies/${subdomain}/services`, values)),
	updateService: (
		subdomain: string,
		id: string,
		values: z.input<typeof patchServiceSchema>
	) =>
		send<ServiceRow>(
			axios.patch(`/companies/${subdomain}/services/${id}`, values)
		),

	createSupplier: (
		subdomain: string,
		values: z.input<typeof createSupplierSchema>
	) =>
		send<SupplierRow>(axios.post(`/companies/${subdomain}/suppliers`, values)),
};
