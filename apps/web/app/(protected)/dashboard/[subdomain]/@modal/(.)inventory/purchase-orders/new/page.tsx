"use client";

import { useTranslation } from "@fixr/i18n/react";
import { ShoppingCart } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { PurchaseOrderForm } from "@/components/dashboard/purchase-orders/purchase-order-form";
import { ResponsiveDialogDrawer } from "@/components/ui/responsive-dialog-drawer";

export default function NewPurchaseOrderModal() {
	const router = useRouter();
	const { t } = useTranslation();
	const { subdomain } = useParams<{ subdomain: string }>();

	return (
		<ResponsiveDialogDrawer
			description={t("purchaseOrders.form.newDescription")}
			icon={<ShoppingCart />}
			title={t("purchaseOrders.form.newTitle")}
		>
			<PurchaseOrderForm
				onSuccess={(id) =>
					router.replace(
						`/dashboard/${subdomain}/inventory/purchase-orders/${id}`
					)
				}
			/>
		</ResponsiveDialogDrawer>
	);
}
