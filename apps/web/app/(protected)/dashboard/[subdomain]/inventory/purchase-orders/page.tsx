import { Heading } from "@/components/dashboard/heading";
import { PurchaseOrdersTable } from "@/components/dashboard/purchase-orders/purchase-orders-table";
import { getTranslator } from "@/lib/i18n/server";

export default async function PurchaseOrdersPage() {
	const { t } = await getTranslator();

	return (
		<div className="space-y-4">
			<Heading
				description={t("purchaseOrders.page.description")}
				title={t("purchaseOrders.page.title")}
			/>
			<PurchaseOrdersTable />
		</div>
	);
}
