export const WASTE_TYPE_MAP: Record<string, { pl: string; en: string }> = {
	Bioodpady: { pl: "Bioodpady", en: "Bio Waste" },
	"Metale i tworzywa sztuczne": { pl: "Metale i tworzywa", en: "Metals & Plastics" },
	Papier: { pl: "Papier", en: "Paper" },
	Szkło: { pl: "Szkło", en: "Glass" },
	"Zmieszane - pozostałości po sortowaniu": { pl: "Zmieszane", en: "Mixed Waste" },
	"Odbiór naturalnych drzewek świątecznych (choinki)": { pl: "Choinki", en: "Christmas Trees" },
	"Odpady wielkogabarytowe, odzież, tekstylia, elektroodpady, zużyte opony": {
		pl: "Wielkogabarytowe",
		en: "Bulky Waste",
	},
};

export const MONTH_MAP: Record<string, { pl: string; en: string }> = {
	styczeń: { pl: "Styczeń", en: "January" },
	luty: { pl: "Luty", en: "February" },
	marzec: { pl: "Marzec", en: "March" },
	kwiecień: { pl: "Kwiecień", en: "April" },
	maj: { pl: "Maj", en: "May" },
	czerwiec: { pl: "Czerwiec", en: "June" },
	lipiec: { pl: "Lipiec", en: "July" },
	sierpień: { pl: "Sierpień", en: "August" },
	wrzesień: { pl: "Wrzesień", en: "September" },
	październik: { pl: "Październik", en: "October" },
	listopad: { pl: "Listopad", en: "November" },
	grudzień: { pl: "Grudzień", en: "December" },
};

const WASTE_TYPE_MATCHERS: Array<{
	matches: (name: string) => boolean;
	label: { pl: string; en: string };
}> = [
	{ matches: (name) => name.includes("bioodpad"), label: { pl: "Bioodpady", en: "Bio Waste" } },
	{
		matches: (name) => name.includes("metal") || name.includes("tworzyw"),
		label: { pl: "Metale i tworzywa", en: "Metals & Plastics" },
	},
	{ matches: (name) => name.includes("papier"), label: { pl: "Papier", en: "Paper" } },
	{
		matches: (name) => name.includes("szkło") || name.includes("glass"),
		label: { pl: "Szkło", en: "Glass" },
	},
	{
		matches: (name) => name.includes("zmieszane"),
		label: { pl: "Zmieszane", en: "Mixed Waste" },
	},
	{
		matches: (name) => name.includes("choink"),
		label: { pl: "Choinki", en: "Christmas Trees" },
	},
	{
		matches: (name) => name.includes("wielkogabaryt") || name.includes("bulky"),
		label: { pl: "Wielkogabarytowe", en: "Bulky Waste" },
	},
];

export function translateWasteType(name: string, locale: "pl" | "en"): string {
	const direct = WASTE_TYPE_MAP[name];
	if (direct) return direct[locale];

	const lowerName = name.toLowerCase();
	const partial = WASTE_TYPE_MATCHERS.find((matcher) => matcher.matches(lowerName));
	return partial?.label[locale] ?? name;
}

export function translateMonth(month: string, locale: "pl" | "en"): string {
	return MONTH_MAP[month]?.[locale] || month;
}
