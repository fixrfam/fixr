"use client";

import { createAbility } from "@fixr/permissions";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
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

export function usePurchaseOrder(id: string) {
	const { subdomain } = useParams<{ subdomain: string }>();
	return useQuery({
		queryKey: purchaseOrderKeys.detail(subdomain, id),
		queryFn: () => purchaseOrdersApi.get(subdomain, id),
		retry: false,
	});
}

/** `#0042`: how orders are numbered across the app, the email and the PDF. */
export function formatPurchaseOrderNumber(number: number) {
	return `#${String(number).padStart(4, "0")}`;
}
