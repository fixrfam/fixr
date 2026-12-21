import { HttpResponse, http } from "msw";
import type { PurchaseOrderDetail } from "@/lib/services/purchase-orders";
import { apiUrl, envelope } from "./handlers";
import { server } from "./server";

export function purchaseOrder(
	overrides: Partial<PurchaseOrderDetail> = {}
): PurchaseOrderDetail {
	return {
		id: "order1",
		number: 7,
		status: "sent",
		origin: "manual",
		expectedAt: null,
		createdAt: "2026-12-10T14:00:00.000Z",
		total: 250,
		notes: null,
		sentTo: "vendas@pecas.test",
		trackingCode: null,
		supplier: {
			id: "supplier1",
			name: "Peças BR",
			email: "vendas@pecas.test",
		},
		items: [
			{
				id: "item1",
				partId: "part1",
				sku: "TEL-A20",
				name: "Tela A20",
				quantity: 10,
				unitCost: 25,
				unavailable: false,
				receivedQuantity: 6,
			},
		],
		history: [
			{
				fromStatus: "draft",
				toStatus: "sent",
				actorType: "employee",
				employee: { id: "emp1", name: "Ana" },
				note: null,
				createdAt: "2026-12-11T14:00:00.000Z",
			},
		],
		...overrides,
	};
}

/** Serve the company's purchase orders from memory and record every write. */
export function servePurchaseOrders(
	subdomain: string,
	orders: PurchaseOrderDetail[]
) {
	const writes: { method: string; path: string; body: unknown }[] = [];
	const base = apiUrl(`/companies/${subdomain}/purchase-orders`);
	const record = async (request: Request) => {
		writes.push({
			method: request.method,
			path: new URL(request.url).pathname,
			body: await request.json().catch(() => null),
		});
	};

	server.use(
		http.get(base, ({ request }) => {
			const status = new URL(request.url).searchParams.get("status");
			const records = orders
				.filter((order) => !status || order.status === status)
				.map(({ items, ...order }) => ({ ...order, itemCount: items.length }));
			return HttpResponse.json(
				envelope({
					records,
					pagination: {
						total_records: records.length,
						total_pages: 1,
						current_page: 1,
						next_page: null,
						prev_page: null,
					},
				})
			);
		}),
		http.get(`${base}/open`, ({ request }) => {
			const ids = new URL(request.url).searchParams.get("partIds")?.split(",");
			return HttpResponse.json(
				envelope(
					(ids ?? []).map((partId) => ({
						partId,
						orders: orders.filter((order) =>
							order.items.some((item) => item.partId === partId)
						),
					}))
				)
			);
		}),
		http.get(`${base}/:id`, ({ params }) => {
			const order = orders.find((one) => one.id === params.id);
			return order
				? HttpResponse.json(envelope(order))
				: HttpResponse.json(
						{ status: 404, code: "purchase_order_not_found" },
						{ status: 404 }
					);
		}),
		http.post(base, async ({ request }) => {
			await record(request);
			return HttpResponse.json(envelope({ id: "created1" }, { status: 201 }));
		}),
		http.patch(`${base}/:id`, async ({ request }) => {
			await record(request);
			return HttpResponse.json(envelope(orders[0]));
		}),
		http.post(`${base}/:id/:action`, async ({ request, params }) => {
			await record(request);
			return HttpResponse.json(
				envelope({ supplierNotified: params.action === "cancel" })
			);
		})
	);

	return writes;
}
