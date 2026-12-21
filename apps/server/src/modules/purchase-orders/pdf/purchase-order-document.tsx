import type { Translator } from "@fixr/i18n";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { FixrLogo } from "../../estimates/pdf/fixr-logo";
import { PDF_FONT_FAMILY } from "../../estimates/pdf/fonts";
import { formatCnpj, formatPhone } from "../../estimates/pdf/format";
import type { PurchaseOrderPdfData } from "./types";

// Same look as the estimate PDF.
const colors = {
	text: "#111827",
	muted: "#6B7280",
	faint: "#a8a8a8",
	border: "#e0e0e0",
	stripe: "#f9fafb",
};

const label = {
	fontSize: 10,
	fontWeight: 600,
	letterSpacing: -0.25,
} as const;

const heading = {
	fontSize: 14,
	fontWeight: 600,
	letterSpacing: -0.5,
} as const;

const headerCell = {
	fontWeight: 600,
	color: colors.muted,
	textTransform: "uppercase",
} as const;

export const orderNumber = (number: number) => String(number).padStart(4, "0");

function Party({
	title,
	name,
	lines,
	align,
}: {
	title: string;
	name: string;
	lines: (string | null)[];
	align: "left" | "right";
}) {
	return (
		<View style={{ flex: 1, gap: 6, textAlign: align }}>
			<View style={{ gap: 2 }}>
				<Text style={label}>{title}</Text>
				<Text style={heading}>{name}</Text>
			</View>
			<View style={{ gap: 1 }}>
				{lines
					.filter((line): line is string => Boolean(line))
					.map((line) => (
						<Text key={line} style={{ fontSize: 8.5 }}>
							{line}
						</Text>
					))}
			</View>
		</View>
	);
}

/** A4 purchase order: header, shop and supplier, lines, notes and total. */
export function PurchaseOrderDocument({
	data,
	translator,
}: {
	data: PurchaseOrderPdfData;
	translator: Translator;
}) {
	const { t, format } = translator;
	const { company, supplier } = data;
	const cnpj = (value: string) =>
		t("purchaseOrders.pdf.cnpj", { cnpj: formatCnpj(value) });

	return (
		<Document
			language={translator.locale}
			title={t("purchaseOrders.pdf.fileName", {
				number: orderNumber(data.number),
			})}
		>
			<Page
				size="A4"
				style={{
					padding: 54,
					paddingBottom: 64,
					color: colors.text,
					fontFamily: PDF_FONT_FAMILY,
				}}
			>
				<View style={{ flexDirection: "row", paddingHorizontal: 10 }}>
					<View style={{ flex: 1 }}>
						<Text
							style={{ fontSize: 21, fontWeight: 600, letterSpacing: -0.75 }}
						>
							{t("purchaseOrders.pdf.title")}
						</Text>
						<View
							style={{
								marginTop: 16,
								fontSize: 8.5,
								color: colors.muted,
								gap: 2,
							}}
						>
							<View style={{ flexDirection: "row" }}>
								<Text style={{ flex: 1 }}>
									{t("purchaseOrders.pdf.number")}
								</Text>
								<Text style={{ color: "#000", flex: 1.5 }}>
									{orderNumber(data.number)}
								</Text>
							</View>
							<View style={{ flexDirection: "row" }}>
								<Text style={{ flex: 1 }}>
									{t("purchaseOrders.pdf.issuedAt")}
								</Text>
								<Text style={{ color: "#000", flex: 1.5, fontWeight: 600 }}>
									{format.date(data.createdAt)}
								</Text>
							</View>
						</View>
					</View>
					{company.logo ? (
						<Image
							src={company.logo}
							style={{ maxWidth: 128, maxHeight: 68, objectFit: "contain" }}
						/>
					) : (
						<FixrLogo style={{ width: 128 }} />
					)}
				</View>

				<View
					style={{
						flexDirection: "row",
						marginTop: 20,
						paddingHorizontal: 10,
						gap: 20,
					}}
				>
					<Party
						align="left"
						lines={[
							cnpj(company.cnpj),
							company.address,
							company.email,
							company.phone ? formatPhone(company.phone) : null,
							company.website,
						]}
						name={company.name}
						title={t("purchaseOrders.pdf.buyer")}
					/>
					<Party
						align="right"
						lines={[
							cnpj(supplier.cnpj),
							supplier.contact,
							supplier.email,
							formatPhone(supplier.phone),
						]}
						name={supplier.name}
						title={t("purchaseOrders.pdf.supplier")}
					/>
				</View>

				<View style={{ marginVertical: 20 }}>
					<View
						fixed
						style={{
							flexDirection: "row",
							borderBottom: `1px solid ${colors.border}`,
							padding: 10,
							gap: 12,
							fontSize: 7.5,
						}}
					>
						<Text style={{ ...headerCell, flex: 1.2 }}>
							{t("purchaseOrders.pdf.headers.sku")}
						</Text>
						<Text style={{ ...headerCell, flex: 3 }}>
							{t("purchaseOrders.pdf.headers.item")}
						</Text>
						<Text style={{ ...headerCell, flex: 0.5, textAlign: "right" }}>
							{t("purchaseOrders.pdf.headers.quantity")}
						</Text>
						<Text style={{ ...headerCell, flex: 1, textAlign: "right" }}>
							{t("purchaseOrders.pdf.headers.unitCost")}
						</Text>
						<Text style={{ ...headerCell, flex: 1, textAlign: "right" }}>
							{t("purchaseOrders.pdf.headers.total")}
						</Text>
					</View>
					{data.items.map((item, index) => (
						<View
							key={item.sku}
							style={{
								flexDirection: "row",
								backgroundColor:
									index % 2 === 0 ? "transparent" : colors.stripe,
								padding: 10,
								gap: 12,
								fontSize: 8.5,
								alignItems: "center",
							}}
							wrap={false}
						>
							<Text style={{ flex: 1.2 }}>{item.sku}</Text>
							<Text style={{ flex: 3 }}>{item.name}</Text>
							<Text style={{ flex: 0.5, textAlign: "right" }}>
								{item.quantity}
							</Text>
							<Text style={{ flex: 1, textAlign: "right" }}>
								{format.currency(item.unitCost)}
							</Text>
							<Text style={{ flex: 1, textAlign: "right", fontWeight: 600 }}>
								{format.currency(item.quantity * item.unitCost)}
							</Text>
						</View>
					))}
				</View>

				<View
					style={{ flexDirection: "row", gap: 25, paddingHorizontal: 10 }}
					wrap={false}
				>
					<View style={{ flex: 1.5, gap: 6, fontSize: 9 }}>
						{data.notes ? (
							<>
								<Text style={{ fontWeight: 600 }}>
									{t("purchaseOrders.pdf.notes")}
								</Text>
								<Text style={{ letterSpacing: -0.15 }}>{data.notes}</Text>
							</>
						) : null}
					</View>
					<View
						style={{
							flex: 1,
							flexDirection: "row",
							fontWeight: 600,
							fontSize: 14,
							gap: 15,
						}}
					>
						<Text style={{ flex: 1 }}>{t("purchaseOrders.pdf.total")}</Text>
						<Text>{format.currency(data.total)}</Text>
					</View>
				</View>

				<View
					fixed
					style={{
						flexDirection: "row",
						position: "absolute",
						left: 54,
						right: 54,
						bottom: 20,
						alignItems: "center",
					}}
				>
					<Text style={{ flex: 1, fontSize: 8.5, color: colors.faint }}>
						{`${company.name} - ${cnpj(company.cnpj)}`}
					</Text>
					<FixrLogo style={{ width: 48 }} />
				</View>
			</Page>
		</Document>
	);
}
