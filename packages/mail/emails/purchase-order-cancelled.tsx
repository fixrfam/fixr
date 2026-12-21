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
	/** Total already formatted in the recipient's currency. */
	total: string;
	/** How the supplier reaches the shop, if it left an email or a phone. */
	companyContact?: string | null;
	/** Language of the recipient. Defaults to the app's default locale. */
	locale?: Locale;
}

/** Tells a supplier that an order it was sent is no longer wanted. */
export const PurchaseOrderCancelled = ({
	supplierName,
	companyName,
	number,
	total,
	companyContact,
	locale = defaultLocale,
}: EmailProps) => {
	const { t } = createTranslator(locale);
	const values = {
		name: supplierName,
		company: companyName,
		number,
		contact: companyContact ?? "",
	};

	return (
		<EmailLayout
			company={companyName}
			footer={t("emails.purchaseOrderCancelled.footer", values)}
			illustration="purchase-order-cancelled"
			preview={t("emails.purchaseOrderCancelled.preview", values)}
		>
			<EmailHeading>{t("emails.purchaseOrderCancelled.heading")}</EmailHeading>
			<EmailText>{t("emails.purchaseOrderCancelled.lead", values)}</EmailText>
			<EmailDetails
				rows={[
					{
						label: t("emails.purchaseOrderCancelled.numberLabel"),
						value: `#${number}`,
					},
					{
						label: t("emails.purchaseOrderCancelled.totalLabel"),
						value: total,
						strong: true,
					},
				]}
			/>
			<EmailNote>
				{companyContact
					? t("emails.purchaseOrderCancelled.noteWithContact", values)
					: t("emails.purchaseOrderCancelled.note", values)}
			</EmailNote>
		</EmailLayout>
	);
};

PurchaseOrderCancelled.PreviewProps = {
	supplierName: "Distribuidora X",
	companyName: "CONTEEX",
	number: "0012",
	total: "R$ 840,00",
	companyContact: "compras@conteex.com.br",
	locale: "pt-BR",
} as EmailProps;

export default PurchaseOrderCancelled;

export async function renderEmail({ ...props }: EmailProps): Promise<string> {
	try {
		return await render(<PurchaseOrderCancelled {...props} />);
	} catch (error) {
		console.error("Failed to render email", error);
		throw new Error(`Failed to render email ${error}`);
	}
}
