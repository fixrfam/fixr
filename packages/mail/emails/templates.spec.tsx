import { createTranslator, type Locale } from "@fixr/i18n";
import { describe, expect, it } from "vitest";
import { renderEmail as renderDeletion } from "./account-deletion";
import { renderEmail as renderEstimate } from "./estimate";
import { renderEmail as renderInvite } from "./invite";
import { renderEmail as renderPasswordReset } from "./password-reset";
import { renderEmail as renderPortalAccess } from "./portal-access";
import { renderEmail as renderPurchaseOrder } from "./purchase-order";
import { renderEmail as renderPurchaseOrderCancelled } from "./purchase-order-cancelled";
import { renderEmail as renderVerification } from "./verification";

const linkProps = {
	displayName: "maria",
	appName: "Fixr",
	verificationUrl: "https://fixr.test/confirm?token=abc123",
};

describe.each([
	["verification", renderVerification, "emails.verification.cta"],
	["account deletion", renderDeletion, "emails.accountDeletion.cta"],
	["password reset", renderPasswordReset, "emails.passwordReset.cta"],
] as const)("%s email", (_name, render, ctaKey) => {
	it("renders HTML with the name and the action link", async () => {
		const html = await render(linkProps);

		expect(html).toContain("<html");
		expect(html).toContain("maria");
		expect(html).toContain("https://fixr.test/confirm?token=abc123");
	});

	it.each([
		"en",
		"pt-BR",
	] as Locale[])("renders the call to action in %s", async (locale) => {
		const html = await render({ ...linkProps, locale });

		expect(html).toContain(createTranslator(locale).t(ctaKey));
	});

	it("defaults to English when no locale is given", async () => {
		const html = await render(linkProps);

		expect(html).toContain(createTranslator("en").t(ctaKey));
		expect(html).not.toContain(createTranslator("pt-BR").t(ctaKey));
	});

	it("escapes interpolated values", async () => {
		const html = await render({
			...linkProps,
			displayName: "<script>x</script>",
		});

		expect(html).not.toContain("<script>x</script>");
	});

	it("never prints 'undefined' when a prop is missing", async () => {
		const html = await render({
			...linkProps,
			displayName: undefined as never,
		});

		expect(html).not.toContain("undefined");
	});
});

describe("invite email", () => {
	const props = {
		displayName: "João",
		companyName: "Assistência Central",
		appName: "Fixr",
		password: "Gen3rated!Pw",
		ctaUrl: "https://fixr.test/auth/login",
	};

	it("renders the company, the temporary password and the login link", async () => {
		const html = await renderInvite(props);

		expect(html).toContain("Assistência Central");
		expect(html).toContain("Gen3rated!Pw");
		expect(html).toContain("https://fixr.test/auth/login");
	});

	it("renders in Portuguese for a pt-BR recipient", async () => {
		const html = await renderInvite({ ...props, locale: "pt-BR" });

		expect(html).toContain(
			createTranslator("pt-BR").t("emails.invite.cta", { app: "Fixr" })
		);
	});
});

describe("estimate email", () => {
	const props = {
		customerName: "Maria",
		companyName: "Assistência Central",
		number: "0042",
		device: "Galaxy S21",
		total: "R$ 450,00",
		validUntil: "23/11/2026",
		ctaUrl: "https://fixr.test/estimate/tok3n",
	};

	it("renders the estimate summary and the approval link", async () => {
		const html = await renderEstimate(props);

		expect(html).toContain("Assistência Central");
		expect(html).toContain("0042");
		expect(html).toContain("R$ 450,00");
		expect(html).toContain("https://fixr.test/estimate/tok3n");
	});

	it("escapes values that carry markup", async () => {
		const html = await renderEstimate({
			...props,
			customerName: "<script>x</script>",
		});

		expect(html).not.toContain("<script>x</script>");
	});

	it("renders in Portuguese for a pt-BR recipient", async () => {
		const html = await renderEstimate({ ...props, locale: "pt-BR" });

		expect(html).toContain(
			createTranslator("pt-BR").t("emails.estimate.cta", { number: "0042" })
		);
	});
});

describe("portal access email", () => {
	const props = {
		customerName: "Maria",
		companyName: "Assistência Central",
		ctaUrl: "https://fixr.test/portal/tok3n",
	};

	it("renders the portal link", async () => {
		const html = await renderPortalAccess(props);

		expect(html).toContain("https://fixr.test/portal/tok3n");
		expect(html).toContain("Maria");
	});

	it("renders in Portuguese for a pt-BR recipient", async () => {
		const html = await renderPortalAccess({ ...props, locale: "pt-BR" });

		expect(html).toContain(
			createTranslator("pt-BR").t("emails.portalAccess.cta")
		);
	});
});

const purchaseOrder = {
	supplierName: "Distribuidora X",
	companyName: "Central",
	number: "0012",
	itemCount: 3,
	total: "R$ 840,00",
};

describe("cancelled purchase order email", () => {
	it.each([
		"compras@central.dev",
		null,
	])("says how to reach the shop (%s)", async (companyContact) => {
		const html = await renderPurchaseOrderCancelled({
			supplierName: "Distribuidora X",
			companyName: "Central",
			number: "0012",
			total: "R$ 840,00",
			companyContact,
		});

		expect(html).toContain("0012");
		expect(html).toContain("R$ 840,00");
		expect(html.includes("compras@central.dev")).toBe(Boolean(companyContact));
		expect(html).toContain("/emails/process/purchase-order-cancelled.png");
	});
});

describe("purchase order email", () => {
	it("renders the order summary and how to reach the shop", async () => {
		const html = await renderPurchaseOrder({
			...purchaseOrder,
			companyContact: "compras@central.dev",
		});

		expect(html).toContain("0012");
		expect(html).toContain("R$ 840,00");
		expect(html).toContain("compras@central.dev");
		expect(html).toContain("/emails/process/purchase-order.png");
	});

	it("renders in Portuguese for a pt-BR recipient", async () => {
		const html = await renderPurchaseOrder({
			...purchaseOrder,
			locale: "pt-BR",
		});

		expect(html).toContain(
			createTranslator("pt-BR").t("emails.purchaseOrder.numberLabel")
		);
	});
});

describe("every email", () => {
	const renders = [
		["verification", () => renderVerification(linkProps)],
		["account deletion", () => renderDeletion(linkProps)],
		["password reset", () => renderPasswordReset(linkProps)],
		[
			"invite",
			() =>
				renderInvite({
					displayName: "João",
					companyName: "Central",
					appName: "Fixr",
					password: "Gen3rated!Pw",
					ctaUrl: "https://fixr.test/auth/login",
				}),
		],
		[
			"estimate",
			() =>
				renderEstimate({
					customerName: "Maria",
					companyName: "Central",
					number: "0042",
					device: "Galaxy S21",
					total: "R$ 450,00",
					validUntil: "23/11/2026",
					ctaUrl: "https://fixr.test/estimate/tok3n",
				}),
		],
		[
			"portal access",
			() =>
				renderPortalAccess({
					customerName: "Maria",
					companyName: null,
					ctaUrl: "https://fixr.test/portal/tok3n",
				}),
		],
	] as const;

	it.each(
		renders
	)("%s carries the logo and a plain link to its action", async (_name, render) => {
		const html = await render();

		expect(html).toContain("/emails/logo.png");
		// The fallback sentence has an apostrophe, which the HTML escapes.
		expect(html).toContain("open this link:");
	});

	it.each(
		renders
	)("%s opens on the drawing of its process", async (_name, render) => {
		const html = await render();

		expect(html).toMatch(/\/emails\/process\/[a-z-]+\.png/);
		expect(html).not.toMatch(/\/emails\/(?!logo)[a-z-]+\.png/);
		expect(html).not.toContain("Instrument Serif");
	});
});

describe("password reset email", () => {
	it("warns not to forward the link", async () => {
		const html = await renderPasswordReset({ ...linkProps, locale: "pt-BR" });

		expect(html).toContain(
			createTranslator("pt-BR").t("emails.passwordReset.note")
		);
	});
});
