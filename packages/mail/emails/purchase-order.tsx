import { createTranslator, defaultLocale, type Locale } from "@fixr/i18n";
import { render } from "@react-email/render";
// biome-ignore lint/correctness/noUnusedImports: <Need that for the email to render :P>
import React from "react";
import {
	EmailDetails,
	EmailHeading,
	EmailLayout,
	EmailNote,
	EmailText,
} from "../components/email-layout";

export interface EmailProps {
	supplierName: string;
	companyName: string;
	/** Order number as people see it, e.g. `0012`. */
	number: string;
	/** How many different parts are on the order. */
	itemCount: number;
	/** Total already formatted in the recipient's currency. */
	total: string;
	/** How the supplier reaches the shop, if it left an email or a phone. */
	companyContact?: string | null;
	/** Language of the recipient. Defaults to the app's default locale. */
	locale?: Locale;
}

/**
 * Sends a shop's order to its supplier, with the PDF attached. There is nothing
 * to click: the supplier answers the shop directly.
 */
export const PurchaseOrder = ({
	supplierName,
	companyName,
	number,
	itemCount,
	total,
	companyContact,
	locale = defaultLocale,
}: EmailProps) => {
	const { t } = createTranslator(locale);
	const values = {
		name: supplierName,
		company: companyName,
		number,
		total,
		contact: companyContact ?? "",
	};

	return (
		<EmailLayout
			company={companyName}
			footer={t("emails.purchaseOrder.footer", values)}
			illustration="purchase-order"
			preview={t("emails.purchaseOrder.preview", values)}
		>
			<EmailHeading>{t("emails.purchaseOrder.heading")}</EmailHeading>
			<EmailText>{t("emails.purchaseOrder.lead", values)}</EmailText>
			<EmailDetails
				rows={[
					{
						label: t("emails.purchaseOrder.numberLabel"),
						value: `#${number}`,
					},
					{
						label: t("emails.purchaseOrder.itemsLabel"),
						value: String(itemCount),
					},
					{
						label: t("emails.purchaseOrder.totalLabel"),
						value: total,
						strong: true,
					},
				]}
			/>
			<EmailNote>
				{companyContact
					? t("emails.purchaseOrder.noteWithContact", values)
					: t("emails.purchaseOrder.note", values)}
			</EmailNote>
		</EmailLayout>
	);
};

PurchaseOrder.PreviewProps = {
	supplierName: "Distribuidora X",
	companyName: "CONTEEX",
	number: "0012",
	itemCount: 3,
	total: "R$ 840,00",
	companyContact: "compras@conteex.com.br",
	locale: "pt-BR",
} as EmailProps;

export default PurchaseOrder;

export async function renderEmail({ ...props }: EmailProps): Promise<string> {
	try {
		return await render(<PurchaseOrder {...props} />);
	} catch (error) {
		console.error("Failed to render email", error);
		throw new Error(`Failed to render email ${error}`);
	}
}
