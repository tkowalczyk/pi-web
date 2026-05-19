import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "react-i18next";
import {
	createMyNotificationSource,
	updateMyNotificationSource,
} from "@/core/functions/notification-sources";
import {
	SourceFormInput,
	SOURCE_TYPES,
	getAlertBeforeHoursDefault,
} from "@repo/data-ops/zod-schema/source-form-schema";
import { WasteConfigFields } from "./waste-config-fields";
import { BirthdayConfigFields } from "./birthday-config-fields";

type JsonRecord = Record<string, unknown>;

interface WasteScheduleEntry {
	id?: string;
	type: string;
	dates: string[];
}

interface BirthdayEntry {
	id?: string;
	name: string;
	date: string;
}

interface SourceFormProps {
	mode: "create" | "edit";
	initialData?: {
		id: number;
		name: string;
		type: string;
		config: JsonRecord;
		alertBeforeHours: number | null;
	};
}

function isRecord(value: unknown): value is JsonRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function initialWasteAddress(config: JsonRecord | undefined): string {
	return typeof config?.address === "string" ? config.address : "";
}

function initialWasteSchedule(config: JsonRecord | undefined): WasteScheduleEntry[] {
	return Array.isArray(config?.schedule)
		? (config.schedule as WasteScheduleEntry[])
		: [{ id: crypto.randomUUID(), type: "", dates: [""] }];
}

function initialBirthdays(config: JsonRecord | undefined): BirthdayEntry[] {
	return Array.isArray(config?.birthdays)
		? (config.birthdays as BirthdayEntry[])
		: [{ id: crypto.randomUUID(), name: "", date: "" }];
}

function fieldErrorsFrom(input: unknown): {
	data?: SourceFormInput;
	errors: Record<string, string>;
} {
	const parsed = SourceFormInput.safeParse(input);
	if (parsed.success) return { data: parsed.data, errors: {} };

	const flat = parsed.error.flatten();
	const fieldErrors: Record<string, string> = {};
	for (const [key, msgs] of Object.entries(flat.fieldErrors)) {
		const first = msgs?.[0];
		if (first) fieldErrors[key] = first;
	}
	const formErr = flat.formErrors[0];
	if (formErr) fieldErrors._form = formErr;
	return { errors: fieldErrors };
}

function NameField({
	name,
	error,
	onChange,
}: {
	name: string;
	error?: string;
	onChange: (name: string) => void;
}) {
	const { t } = useTranslation();
	return (
		<div>
			<Label htmlFor="name">{t("sources.name", "Nazwa")}</Label>
			<Input
				id="name"
				value={name}
				onChange={(e) => onChange(e.target.value)}
				placeholder={t("sources.namePlaceholder", "np. Wywóz — ul. Kwiatowa")}
				aria-invalid={!!error}
			/>
			{error && <p className="text-sm text-destructive mt-1">{error}</p>}
		</div>
	);
}

function TypeField({
	type,
	error,
	onChange,
}: {
	type: string;
	error?: string;
	onChange: (type: string) => void;
}) {
	const { t } = useTranslation();
	return (
		<div>
			<Label>{t("sources.type", "Typ")}</Label>
			<Select value={type} onValueChange={onChange}>
				<SelectTrigger>
					<SelectValue placeholder={t("sources.selectType", "Wybierz typ")} />
				</SelectTrigger>
				<SelectContent>
					{SOURCE_TYPES.map((st) => (
						<SelectItem key={st.value} value={st.value}>
							{st.icon} {st.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{error && <p className="text-sm text-destructive mt-1">{error}</p>}
		</div>
	);
}

function AlertBeforeField({
	value,
	error,
	onChange,
}: {
	value: string;
	error?: string;
	onChange: (value: string) => void;
}) {
	const { t } = useTranslation();
	return (
		<div>
			<Label htmlFor="alertBeforeHours">
				{t("sources.alertBeforeHours", "Alert przed (godziny)")}
			</Label>
			<Input
				id="alertBeforeHours"
				type="number"
				min="1"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				aria-invalid={!!error}
			/>
			{error && <p className="text-sm text-destructive mt-1">{error}</p>}
		</div>
	);
}

function FormActions({
	isPending,
	mode,
	canSubmit,
	onCancel,
}: {
	isPending: boolean;
	mode: "create" | "edit";
	canSubmit: boolean;
	onCancel: () => void;
}) {
	const { t } = useTranslation();
	const submitLabel = isPending
		? t("common.saving", "Zapisywanie...")
		: mode === "create"
			? t("sources.create", "Utwórz")
			: t("sources.save", "Zapisz");

	return (
		<div className="flex gap-3 justify-end">
			<Button type="button" variant="outline" onClick={onCancel}>
				{t("common.cancel", "Anuluj")}
			</Button>
			<Button type="submit" disabled={isPending || !canSubmit}>
				{submitLabel}
			</Button>
		</div>
	);
}

export function SourceForm({ mode, initialData }: SourceFormProps) {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const initialConfig = isRecord(initialData?.config) ? initialData.config : undefined;

	const [name, setName] = React.useState(initialData?.name ?? "");
	const [type, setType] = React.useState(initialData?.type ?? "");
	const [alertBeforeHours, setAlertBeforeHours] = React.useState<string>(
		initialData?.alertBeforeHours?.toString() ?? "",
	);
	const [errors, setErrors] = React.useState<Record<string, string>>({});

	// Waste collection config state
	const [wasteAddress, setWasteAddress] = React.useState(initialWasteAddress(initialConfig));
	const [wasteSchedule, setWasteSchedule] = React.useState(initialWasteSchedule(initialConfig));

	// Birthday config state
	const [birthdays, setBirthdays] = React.useState(initialBirthdays(initialConfig));

	const createMutation = useMutation({
		mutationFn: createMyNotificationSource,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["notification-sources"] });
			navigate({ to: "/app/sources" });
		},
	});

	const updateMutation = useMutation({
		mutationFn: updateMyNotificationSource,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["notification-sources"] });
			navigate({ to: "/app/sources" });
		},
	});

	const isPending = createMutation.isPending || updateMutation.isPending;

	const buildConfig = () => {
		if (type === "waste_collection") {
			return { address: wasteAddress, schedule: wasteSchedule };
		}
		if (type === "birthday") {
			return { birthdays };
		}
		return {};
	};

	const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setErrors({});

		const config = buildConfig();
		const alertHours = alertBeforeHours ? Number(alertBeforeHours) : undefined;

		const input = { name, type, config, alertBeforeHours: alertHours };
		const parsed = fieldErrorsFrom(input);

		if (!parsed.data) {
			setErrors(parsed.errors);
			return;
		}

		if (mode === "create") {
			createMutation.mutate({ data: parsed.data });
		} else if (initialData) {
			updateMutation.mutate({
				data: {
					id: initialData.id,
					data: {
						name: parsed.data.name,
						config: parsed.data.config,
						alertBeforeHours: alertHours,
					},
				},
			});
		}
	};

	const handleTypeChange = (newType: string) => {
		setType(newType);
		if (!alertBeforeHours) {
			setAlertBeforeHours(String(getAlertBeforeHoursDefault(newType)));
		}
	};

	return (
		<Card className="max-w-2xl mx-auto">
			<CardHeader>
				<CardTitle>
					{mode === "create"
						? t("sources.createTitle", "Nowe źródło powiadomień")
						: t("sources.editTitle", "Edytuj źródło")}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-6">
					<NameField name={name} error={errors.name} onChange={setName} />

					{mode === "create" && (
						<TypeField type={type} error={errors.type} onChange={handleTypeChange} />
					)}

					{type === "waste_collection" && (
						<WasteConfigFields
							address={wasteAddress}
							schedule={wasteSchedule}
							onAddressChange={setWasteAddress}
							onScheduleChange={setWasteSchedule}
							errors={errors}
						/>
					)}

					{type === "birthday" && (
						<BirthdayConfigFields
							birthdays={birthdays}
							onBirthdaysChange={setBirthdays}
							errors={errors}
						/>
					)}

					{type && (
						<AlertBeforeField
							value={alertBeforeHours}
							error={errors.alertBeforeHours}
							onChange={setAlertBeforeHours}
						/>
					)}

					{errors._form && <p className="text-sm text-destructive">{errors._form}</p>}

					{(createMutation.error || updateMutation.error) && (
						<p className="text-sm text-destructive">
							{(createMutation.error || updateMutation.error)?.message}
						</p>
					)}

					<FormActions
						isPending={isPending}
						mode={mode}
						canSubmit={!!type}
						onCancel={() => navigate({ to: "/app/sources" })}
					/>
				</form>
			</CardContent>
		</Card>
	);
}
