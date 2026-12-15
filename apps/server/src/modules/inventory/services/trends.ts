/** Days the inventory summary's series cover, ending today. */
export const TREND_DAYS = 30;

/**
 * Shops are in Brazil: a movement at 22:00 belongs to that day, not to the next
 * one in UTC. Brazil has had no daylight saving since 2019.
 */
export const SHOP_TIME_ZONE = "America/Sao_Paulo";

const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
	timeZone: SHOP_TIME_ZONE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** `YYYY-MM-DD` of an instant, in the shop's time zone. */
export function dayKey(date: Date) {
	return dayKeyFormat.format(date);
}

export interface TrendMovement {
	partId: string;
	quantity: number;
	createdAt: Date;
	/** The part's current cost: past costs aren't stored, so the value is an estimate. */
	costPrice: number;
}

export interface TrendDay {
	/** `YYYY-MM-DD`, in the shop's time zone. */
	date: string;
	/** Stock value at the end of the day, at current cost prices. */
	value: number;
	/** Units that entered the stock that day. */
	entries: number;
	/** Units that left the stock that day (positive). */
	exits: number;
	/** Parts with a minimum above zero at or below it, at the end of the day. */
	lowStock: number;
	/** Parts with no units at the end of the day. */
	outOfStock: number;
}

export interface TrendPart {
	id: string;
	stock: number;
	/** Today's minimum: past minimums aren't stored either. */
	minStock: number;
	/** A part only counts from the day it was created. */
	createdAt: Date;
}

const isLow = (part: TrendPart, stock: number) =>
	part.minStock > 0 && stock <= part.minStock;

const toCents = (value: number) => Math.round(value * 100);

/**
 * The first instant to read movements from: the start of the oldest day of the
 * series, give or take the time zone (a few hours too early is harmless: those
 * movements fall on a day outside the series and are ignored).
 */
export function trendsStart(now: Date, days = TREND_DAYS) {
	const start = new Date(now);
	start.setUTCDate(start.getUTCDate() - days);
	return start;
}

interface DayTotals {
	valueDeltaCents: number;
	entries: number;
	exits: number;
	/** Net units per part that day. */
	partDeltas: Map<string, number>;
}

/** The `YYYY-MM-DD` keys of the last `days` days, oldest first, ending today. */
function dayKeys(now: Date, days: number) {
	const keys: string[] = [];
	for (let offset = days - 1; offset >= 0; offset--) {
		const day = new Date(now);
		day.setUTCDate(day.getUTCDate() - offset);
		keys.push(dayKey(day));
	}
	return keys;
}

/** What each day of the window added up to; movements outside it are ignored. */
function totalsByDay(keys: string[], movements: TrendMovement[]) {
	const byDay = new Map<string, DayTotals>(
		keys.map((key) => [
			key,
			{ valueDeltaCents: 0, entries: 0, exits: 0, partDeltas: new Map() },
		])
	);
	for (const movement of movements) {
		const day = byDay.get(dayKey(movement.createdAt));
		if (!day) {
			continue;
		}
		day.partDeltas.set(
			movement.partId,
			(day.partDeltas.get(movement.partId) ?? 0) + movement.quantity
		);
		day.valueDeltaCents += toCents(movement.quantity * movement.costPrice);
		if (movement.quantity > 0) {
			day.entries += movement.quantity;
		} else {
			day.exits -= movement.quantity;
		}
	}
	return byDay;
}

/** Low and empty parts on `key`, given each part's stock at the end of that day. */
function countLevels(
	parts: TrendPart[],
	key: string,
	balance: Map<string, number>,
	createdOn: Map<string, string>
) {
	let lowStock = 0;
	let outOfStock = 0;
	for (const part of parts) {
		// `YYYY-MM-DD` strings compare as dates: a part counts from its creation day.
		if ((createdOn.get(part.id) ?? key) > key) {
			continue;
		}
		const stock = balance.get(part.id) ?? 0;
		if (isLow(part, stock)) {
			lowStock++;
		}
		if (stock <= 0) {
			outOfStock++;
		}
	}
	return { lowStock, outOfStock };
}

/**
 * One entry per day for the last `days` days, oldest first, ending today.
 *
 * Everything walks back from today: each day's value is the next day's minus
 * what entered (at cost) plus what left, and each part's stock likewise, to
 * count the parts that were low or empty. Days before any movement keep what
 * they started with, so a new history draws a flat line, not a drop.
 */
export function buildDailyTrend({
	movements,
	parts = [],
	currentValue,
	now,
	days = TREND_DAYS,
}: {
	movements: TrendMovement[];
	/** Every part of the company, with today's stock. */
	parts?: TrendPart[];
	currentValue: number;
	now: Date;
	days?: number;
}): TrendDay[] {
	const keys = dayKeys(now, days);
	const byDay = totalsByDay(keys, movements);
	// Each part's stock at the end of the day being built.
	const balance = new Map(parts.map((part) => [part.id, part.stock]));
	const createdOn = new Map(
		parts.map((part) => [part.id, dayKey(part.createdAt)])
	);

	const series: TrendDay[] = [];
	let valueCents = toCents(currentValue);
	for (const key of [...keys].reverse()) {
		const day = byDay.get(key) as DayTotals;
		series.unshift({
			date: key,
			value: Math.max(valueCents, 0) / 100,
			entries: day.entries,
			exits: day.exits,
			...countLevels(parts, key, balance, createdOn),
		});

		// Step to the end of the day before.
		valueCents -= day.valueDeltaCents;
		for (const [partId, delta] of day.partDeltas) {
			if (balance.has(partId)) {
				balance.set(partId, (balance.get(partId) ?? 0) - delta);
			}
		}
	}
	return series;
}
