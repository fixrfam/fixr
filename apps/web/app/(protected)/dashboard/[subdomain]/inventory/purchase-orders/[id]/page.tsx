"use client";

import { useTranslation } from "@fixr/i18n/react";
import { notFound, useParams } from "next/navigation";
import { BackButton } from "@/components/dashboard/back-button";
import { Heading } from "@/components/dashboard/heading";
import { PurchaseOrderActions } from "@/components/dashboard/purchase-orders/purchase-order-actions";
import { PurchaseOrderDetails } from "@/components/dashboard/purchase-orders/purchase-order-details";
import {
	formatPurchaseOrderNumber,
	usePurchaseOrder,
} from "@/components/dashboard/purchase-orders/store";
import { Reveal } from "@/components/skeleton";
import { CardsShape } from "@/components/skeleton/shapes";
import { Skeleton } from "@/components/ui/skeleton";

export default function PurchaseOrderPage() {
	const { t } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const { data: order, isPending } = usePurchaseOrder(id);

	if (!(isPending || order)) {
		return notFound();
	}

	return (
		<div className="space-y-6">
			<BackButton className="-translate-x-3" />
			<Heading
				description={t("purchaseOrders.detail.description")}
				title={
					order ? (
						t("purchaseOrders.detail.title", {
							number: formatPurchaseOrderNumber(order.number),
						})
					) : (
						<Skeleton className="h-8 w-56" />
					)
				}
			/>
			<Reveal id="purchase-order-details" loading={isPending}>
				{order ? (
					<div className="space-y-4">
						<PurchaseOrderActions order={order} />
						<PurchaseOrderDetails order={order} />
					</div>
				) : (
					<CardsShape cards={4} />
				)}
			</Reveal>
		</div>
	);
}
