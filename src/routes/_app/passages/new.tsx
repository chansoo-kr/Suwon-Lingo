import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/app-shell";
import { PassageForm, type PassageFormValues } from "@/components/passage-form";
import { createPassage } from "@/functions/passages";
import { useI18n } from "@/lib/i18n/context";

export const Route = createFileRoute("/_app/passages/new")({
	component: NewPassagePage,
});

function NewPassagePage() {
	const { t } = useI18n();
	const router = useRouter();
	const createFn = useServerFn(createPassage);

	const handleSubmit = async (values: PassageFormValues) => {
		const { id } = await createFn({ data: values });
		await router.navigate({
			to: "/passages/$passageId",
			params: { passageId: id },
		});
	};

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title={t.newPassage.title}
				description={t.newPassage.description}
			/>
			<PassageForm
				submitLabel={t.newPassage.save}
				failedMessage={t.newPassage.saveFailed}
				cancel={<Link to="/">{t.newPassage.cancel}</Link>}
				onSubmit={handleSubmit}
			/>
		</div>
	);
}
