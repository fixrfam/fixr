"use client";

import { useLocale, useTranslation } from "@fixr/i18n/react";
import {
	ArrowLeftRight,
	CircleOff,
	PackageSearch,
	TrendingDown,
	TrendingUp,
	Wallet,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import { Area, AreaChart, XAxis, YAxis } from "recharts";
import { Reveal } from "@/components/skeleton";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import { Card } from "@/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@/components/ui/chart";
import type {
	InventoryTrendDay,
	InventorySummary as Summary,
} from "@/lib/services/inventory";
import { cn } from "@/lib/utils";
import { useInventorySummary } from "../parts/store";

/**
 * One hue for every sparkline: each card draws a single series, so color
 * carries no identity. Contrast checked against the card in both modes.
 */
const SPARK_COLOR = { light: "#2563eb", dark: "#5b8def" };

const SAMPLE_SUMMARY: Summary = {
	lowStock: 0,
	outOfStock: 0,
	totalValue: 0,
	totalParts: 0,
	ordersWaitingParts: 0,
	lowestParts: [],
	daily: Array.from({ length: 30 }, (_, index) => ({
		date: `2026-01-${String(index + 1).padStart(2, "0")}`,
		value: 0,
		entries: 0,
		exits: 0,
		lowStock: 0,
		outOfStock: 0,
	})),
};

/** Whether going up is good news for this number (colors the delta). */
type Polarity = "upIsGood" | "upIsBad" | "neutral";

interface Delta {
	/** Signed, already formatted: "+2", "−4,6%". */
	text: string;
	change: number;
	polarity: Polarity;
}

/** Slower than the counter's default (0.6s, made for stepping in the adjust dialog): here the roll is meant to be watched. */
const COUNT_UP_SECONDS = 1.6;

/**
 * The number rolls up from zero to its value when the card appears (and
 * rolls to the new value when it changes), with the locale's separators and
 * currency sign. Screen readers get the formatted value at once.
 */
function CountUp({
	value,
	currency = false,
}: {
	value: number;
	currency?: boolean;
}) {
	const locale = useLocale();
	const { format } = useTranslation();
	// Starts at zero and moves to the value after the first paint, so the
	// counter has something to roll from.
	const [shown, setShown] = useState(0);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setShown(value));
		return () => cancelAnimationFrame(frame);
	}, [value]);

	const parts = useMemo(() => {
		const sample = new Intl.NumberFormat(
			locale,
			currency ? { style: "currency", currency: "BRL" } : undefined
		).formatToParts(-1234.5);
		const first = sample.findIndex((part) => part.type === "integer");
		const last =
			sample.length -
			1 -
			[...sample]
				.reverse()
				.findIndex((part) => ["integer", "fraction"].includes(part.type));
		const affix = (from: number, to: number) =>
			sample
				.slice(from, to)
				.filter((part) => part.type !== "minusSign")
				.map((part) => part.value)
				.join("");
		return {
			group: sample.find((part) => part.type === "group")?.value ?? "",
			decimal: sample.find((part) => part.type === "decimal")?.value ?? ".",
			prefix: affix(0, first),
			suffix: affix(last + 1, sample.length),
		};
	}, [locale, currency]);

	return (
		<>
			<span className="sr-only">
				{currency ? format.currency(value) : format.number(value)}
			</span>
			<span aria-hidden>
				<AnimatedCounter
					decimalSeparator={parts.decimal}
					decimals={currency ? 2 : 0}
					duration={COUNT_UP_SECONDS}
					prefix={parts.prefix || undefined}
					separator={parts.group}
					suffix={parts.suffix || undefined}
					value={shown}
				/>
			</span>
		</>
	);
}

/** A `YYYY-MM-DD` day at noon, so no time zone moves it to the day before. */
const atNoon = (date: string) => `${date}T12:00:00`;

function deltaTone({ change, polarity }: Delta) {
	if (polarity === "neutral" || change === 0) {
		return "text-foreground";
	}
	const good = polarity === "upIsGood" ? change > 0 : change < 0;
	return good
		? "text-emerald-600 dark:text-emerald-400"
		: "text-red-600 dark:text-red-400";
}

function DeltaLine({ delta, title }: { delta: Delta; title?: string }) {
	const { t } = useTranslation();

	if (delta.change === 0) {
		return (
			<p className="text-muted-foreground text-xs" title={title}>
				{t("inventory.summary.noChange")}
			</p>
		);
	}

	const Icon = delta.change > 0 ? TrendingUp : TrendingDown;
	return (
		<p className="flex items-center gap-1 text-xs" title={title}>
			<span
				className={cn(
					"inline-flex items-center gap-1 font-medium",
					deltaTone(delta)
				)}
			>
				<Icon className="size-3.5" />
				{delta.text}
			</span>
			<span className="text-muted-foreground">
				· {t("inventory.summary.comparedTo")}
			</span>
		</p>
	);
}

/** The card's last 30 days, edge to edge at the bottom, with a hover crosshair. */
function Sparkline({
	days,
	dataKey,
	label,
	formatValue,
	fromZero,
}: {
	days: InventoryTrendDay[];
	dataKey: "value" | "lowStock" | "outOfStock" | "moved";
	label: string;
	formatValue: (value: number) => string;
	/** Counts start at zero; money floats around its own range. */
	fromZero: boolean;
}) {
	const { format } = useTranslation();
	const gradientId = useId();
	const config = {
		[dataKey]: { label, theme: SPARK_COLOR },
	} satisfies ChartConfig;
	const data = days.map((day) => ({
		...day,
		moved: day.entries + day.exits,
	}));

	return (
		<ChartContainer className="aspect-auto h-16 w-full" config={config}>
			<AreaChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 0 }}>
				<defs>
					<linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
						<stop
							offset="0%"
							stopColor={`var(--color-${dataKey})`}
							stopOpacity={0.22}
						/>
						<stop
							offset="100%"
							stopColor={`var(--color-${dataKey})`}
							stopOpacity={0}
						/>
					</linearGradient>
				</defs>
				<XAxis dataKey="date" hide />
				<YAxis
					domain={
						fromZero
							? [0, (max: number) => Math.max(max, 1) * 1.15]
							: ([min = 0, max = 0]: readonly number[]) => {
									const pad = (max - min) * 0.15 || Math.max(max * 0.05, 1);
									return [min - pad, max + pad];
								}
					}
					hide
				/>
				<ChartTooltip
					content={
						<ChartTooltipContent
							formatter={(value) => (
								<span className="flex w-full justify-between gap-3">
									<span className="text-muted-foreground">{label}</span>
									<span className="font-medium tabular-nums">
										{formatValue(Number(value))}
									</span>
								</span>
							)}
							hideIndicator
							labelFormatter={(_, payload) =>
								format.date(
									atNoon((payload?.[0]?.payload as InventoryTrendDay).date)
								)
							}
						/>
					}
				/>
				<Area
					activeDot={{ r: 3.5, strokeWidth: 2, stroke: "var(--card)" }}
					dataKey={dataKey}
					dot={false}
					fill={`url(#${gradientId})`}
					isAnimationActive={false}
					stroke={`var(--color-${dataKey})`}
					strokeWidth={2}
					type="monotone"
				/>
			</AreaChart>
		</ChartContainer>
	);
}

/** Label, number, how it moved, one line of context, and its last 30 days. */
function KpiCard({
	label,
	icon,
	value,
	delta,
	deltaTitle,
	note,
	detail,
	chart,
}: {
	label: string;
	icon: ReactNode;
	value: ReactNode;
	delta?: Delta;
	deltaTitle?: string;
	/** Shown where the delta goes, for a number without a comparison. */
	note?: ReactNode;
	detail?: ReactNode;
	chart: ReactNode;
}) {
	return (
		<Card className="gap-0 overflow-hidden p-0">
			<div className="flex flex-1 flex-col gap-1 px-4 pt-4">
				<div className="flex items-center justify-between gap-2">
					<h3 className="font-medium text-muted-foreground text-xs">{label}</h3>
					<span className="text-muted-foreground/70 [&_svg]:size-4">
						{icon}
					</span>
				</div>
				<p className="mt-1 font-semibold text-3xl tabular-nums tracking-tight">
					{value}
				</p>
				{delta ? (
					<DeltaLine delta={delta} title={deltaTitle} />
				) : (
					<p className="text-muted-foreground text-xs">{note}</p>
				)}
				{/* Always one line tall, so every card's chart starts at the same height. */}
				<div className="min-h-4 truncate text-muted-foreground text-xs">
					{detail}
				</div>
			</div>
			<div aria-hidden className="mt-2">
				{chart}
			</div>
		</Card>
	);
}

function countDelta(today: number, before: number): Delta {
	const change = today - before;
	return {
		change,
		text: change > 0 ? `+${change}` : `−${Math.abs(change)}`,
		polarity: "upIsBad",
	};
}

/**
 * The top of the inventory page: what the stock is worth, how many parts need
 * restocking, how many are gone, and how much moved, each with its last 30
 * days.
 */
export function InventorySummary() {
	const { t, format } = useTranslation();
	const query = useInventorySummary();
	const summary = query.data ?? SAMPLE_SUMMARY;

	if (query.isError) {
		return null;
	}

	const { daily } = summary;
	const first = daily[0];
	const urgent = summary.lowestParts[0];
	const entries = daily.reduce((sum, day) => sum + day.entries, 0);
	const exits = daily.reduce((sum, day) => sum + day.exits, 0);

	const valueChange =
		first && first.value > 0
			? (summary.totalValue - first.value) / first.value
			: 0;
	const valueDelta: Delta = {
		change: Math.abs(valueChange) < 0.0005 ? 0 : valueChange,
		text: `${valueChange > 0 ? "+" : "−"}${format.number(
			Math.abs(valueChange),
			{
				style: "percent",
				maximumFractionDigits: 1,
			}
		)}`,
		polarity: "neutral",
	};

	const count = (value: number) => format.number(value);

	return (
		<Reveal id="inventory-summary" loading={query.isPending}>
			<section
				aria-label={t("inventory.summary.label")}
				className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
			>
				<KpiCard
					chart={
						<Sparkline
							dataKey="value"
							days={daily}
							formatValue={format.currency}
							fromZero={false}
							label={t("inventory.summary.totalValue")}
						/>
					}
					delta={valueDelta}
					deltaTitle={t("inventory.summary.valueEstimate")}
					icon={<Wallet />}
					label={t("inventory.summary.totalValue")}
					value={<CountUp currency value={summary.totalValue} />}
				/>
				<KpiCard
					chart={
						<Sparkline
							dataKey="lowStock"
							days={daily}
							formatValue={count}
							fromZero
							label={t("inventory.summary.lowStock")}
						/>
					}
					delta={countDelta(summary.lowStock, first?.lowStock ?? 0)}
					detail={
						urgent &&
						t("inventory.summary.mostUrgent", {
							name: urgent.name,
							stock: urgent.stock,
							min: urgent.minStock,
						})
					}
					icon={<PackageSearch />}
					label={t("inventory.summary.lowStock")}
					value={<CountUp value={summary.lowStock} />}
				/>
				<KpiCard
					chart={
						<Sparkline
							dataKey="outOfStock"
							days={daily}
							formatValue={count}
							fromZero
							label={t("inventory.summary.outOfStock")}
						/>
					}
					delta={countDelta(summary.outOfStock, first?.outOfStock ?? 0)}
					detail={
						summary.ordersWaitingParts > 0 &&
						t("inventory.summary.ordersWaiting", {
							count: summary.ordersWaitingParts,
						})
					}
					icon={<CircleOff />}
					label={t("inventory.summary.outOfStock")}
					value={<CountUp value={summary.outOfStock} />}
				/>
				<KpiCard
					chart={
						<Sparkline
							dataKey="moved"
							days={daily}
							formatValue={count}
							fromZero
							label={t("inventory.summary.movements")}
						/>
					}
					icon={<ArrowLeftRight />}
					label={t("inventory.summary.movements")}
					note={`${t("inventory.summary.entries", { count: entries })} · ${t(
						"inventory.summary.exits",
						{ count: exits }
					)}`}
					value={<CountUp value={entries + exits} />}
				/>
			</section>
		</Reveal>
	);
}
