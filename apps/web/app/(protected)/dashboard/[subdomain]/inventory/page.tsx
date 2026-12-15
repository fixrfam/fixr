import { Heading } from "@/components/dashboard/heading";
import { InventorySummary } from "@/components/dashboard/inventory/inventory-summary";
import { PartsTable } from "@/components/dashboard/parts";
import { getTranslator } from "@/lib/i18n/server";

export default async function InventoryPage() {
	const { t } = await getTranslator();

	return (
		<div className="space-y-4">
			<Heading
				description={t("inventory.page.description")}
				title={t("inventory.page.title")}
			/>

			<InventorySummary />

			<div className="mt-5 rounded-xs">
				<PartsTable variant="stock" />
			</div>
		</div>
	);
}
