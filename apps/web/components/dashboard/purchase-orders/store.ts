"use client";

import { createAbility } from "@fixr/permissions";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { inventoryKeys } from "@/components/dashboard/parts/store";
import { useSession } from "@/lib/hooks/use-session";
import {
	type PurchaseOrderListParams,
	purchaseOrdersApi,
} from "@/lib/services/purchase-orders";

export const purchaseOrderKeys = {
	all: (subdomain: string) => ["purchase-orders", subdomain] as const,
	list: (subdomain: string, params: PurchaseOrderListParams) =>
		["purchase-orders", subdomain, "list", params] as const,
	detail: (subdomain: string, id: string) =>
		["purchase-orders", subdomain, "detail", id] as const,
};

export function usePurchaseOrderAbility() {
	const { session } = useSession();
	return createAbility(session?.company?.role ?? "guest");
}

export function usePurchaseOrdersPage(params: PurchaseOrderListParams) {
	const { subdomain } = useParams<{ subdomain: string }>();
	return useQuery({
		queryKey: purchaseOrderKeys.list(subdomain, params),
		queryFn: () => purchaseOrdersApi.list(subdomain, params),
		placeholderData: keepPreviousData,
	});
}

/** The open orders of the parts on screen, by part id. */
export function useOpenPurchaseOrders(partIds: string[], enabled: boolean) {
	const { subdomain } = useParams<{ subdomain: string }>();
	return useQuery({
		queryKey: [...purchaseOrderKeys.all(subdomain), "open", partIds],
		queryFn: () => purchaseOrdersApi.openByPart(subdomain, partIds),
		enabled: enabled && partIds.length > 0,
		select: (data) =>
			new Map(data.map((part) => [part.partId, part.orders] as const)),
	});
}

export function usePurchaseOrder(id: string) {
	const { subdomain } = useParams<{ subdomain: string }>();
	return useQuery({
		queryKey: purchaseOrderKeys.detail(subdomain, id),
		queryFn: () => purchaseOrdersApi.get(subdomain, id),
		retry: false,
	});
}

/**
 * A write on purchase orders. Refreshes them, and the inventory, since receiving
 * changes the stock. Also after a failure: sending commits the status before the
 * email is queued.
 */
export function usePurchaseOrderMutation<TVariables, TResult>(
	mutationFn: (subdomain: string, variables: TVariables) => Promise<TResult>
) {
	const { subdomain } = useParams<{ subdomain: string }>();
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: (variables: TVariables) => mutationFn(subdomain, variables),
		onSettled: () =>
			Promise.all([
				queryClient.invalidateQueries({
					queryKey: purchaseOrderKeys.all(subdomain),
				}),
				queryClient.invalidateQueries({
					queryKey: inventoryKeys.all(subdomain),
				}),
			]),
	});
}

/** `#0042`: how orders are numbered across the app, the email and the PDF. */
export function formatPurchaseOrderNumber(number: number) {
	return `#${String(number).padStart(4, "0")}`;
}
