"use client";

import { useTranslation } from "@fixr/i18n/react";
import { ShoppingCart } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { BackButton } from "@/components/dashboard/back-button";
import { Heading } from "@/components/dashboard/heading";
import { PurchaseOrderForm } from "@/components/dashboard/purchase-orders/purchase-order-form";

export default function NewPurchaseOrderPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();

	return (
		<div className="space-y-6">
			<BackButton className="-translate-x-3" />
			<Heading
				description={t("purchaseOrders.form.newDescription")}
				Icon={ShoppingCart}
				title={t("purchaseOrders.form.newTitle")}
			/>
			<PurchaseOrderForm
				className="max-w-2xl"
				onSuccess={(id) =>
					router.replace(
						`/dashboard/${subdomain}/inventory/purchase-orders/${id}`
					)
				}
			/>
		</div>
	);
}
