"use client";

import { useTranslation } from "@fixr/i18n/react";
import { Pencil } from "lucide-react";
import { notFound, useParams, useRouter } from "next/navigation";
import { BackButton } from "@/components/dashboard/back-button";
import { Heading } from "@/components/dashboard/heading";
import { PurchaseOrderForm } from "@/components/dashboard/purchase-orders/purchase-order-form";
import { usePurchaseOrder } from "@/components/dashboard/purchase-orders/store";
import { CardsShape } from "@/components/skeleton/shapes";

export default function EditPurchaseOrderPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const { subdomain, id } = useParams<{ subdomain: string; id: string }>();
	const { data: order, isPending } = usePurchaseOrder(id);

	if (!(isPending || order)) {
		return notFound();
	}

	const detail = `/dashboard/${subdomain}/inventory/purchase-orders/${id}`;

	return (
		<div className="space-y-6">
			<BackButton className="-translate-x-3" />
			<Heading
				description={t("purchaseOrders.form.editDescription")}
				Icon={Pencil}
				title={t("purchaseOrders.form.editTitle")}
			/>
			{!order && <CardsShape cards={2} />}
			{order?.status === "draft" && (
				<PurchaseOrderForm
					className="max-w-2xl"
					onSuccess={() => router.replace(detail)}
					order={order}
				/>
			)}
			{order && order.status !== "draft" && (
				<p className="text-muted-foreground text-sm">
					{t("purchaseOrders.form.notDraft")}
				</p>
			)}
		</div>
	);
}
