"use client";

import { useTranslation } from "@fixr/i18n/react";
import { Pencil } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { PurchaseOrderForm } from "@/components/dashboard/purchase-orders/purchase-order-form";
import { usePurchaseOrder } from "@/components/dashboard/purchase-orders/store";
import { Reveal } from "@/components/skeleton";
import { FormShape } from "@/components/skeleton/shapes";
import { ResponsiveDialogDrawer } from "@/components/ui/responsive-dialog-drawer";

export default function EditPurchaseOrderModal() {
	const router = useRouter();
	const { t } = useTranslation();
	const { id } = useParams<{ id: string }>();
	const { data: order, isPending } = usePurchaseOrder(id);

	let body = (
		<p className="text-muted-foreground text-sm">
			{t("purchaseOrders.form.notDraft")}
		</p>
	);
	if (isPending || order?.status === "draft") {
		body = (
			<Reveal id="purchase-order-form" loading={isPending}>
				{order ? (
					<PurchaseOrderForm onSuccess={() => router.back()} order={order} />
				) : (
					<FormShape fields={3} />
				)}
			</Reveal>
		);
	}

	return (
		<ResponsiveDialogDrawer
			description={t("purchaseOrders.form.editDescription")}
			icon={<Pencil />}
			title={t("purchaseOrders.form.editTitle")}
		>
			{body}
		</ResponsiveDialogDrawer>
	);
}
