import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/app-shell";
import { PassageForm, type PassageFormValues } from "@/components/passage-form";
import { getPassageSource, updatePassage } from "@/functions/passages";
import { useI18n } from "@/lib/i18n/context";

export const Route = createFileRoute("/_app/passages/$passageId/edit")({
	loader: ({ params }) => getPassageSource({ data: { id: params.passageId } }),
	// Always open with the stored text rather than a cached copy.
	gcTime: 0,
	component: EditPassagePage,
});

function EditPassagePage() {
	const { t } = useI18n();
	const passage = Route.useLoaderData();
	const router = useRouter();
	const updateFn = useServerFn(updatePassage);

	const handleSubmit = async (values: PassageFormValues) => {
		await updateFn({ data: { id: passage.id, ...values } });
		// Drop what the passage page loaded before the edit.
		await router.invalidate();
		await router.navigate({
			to: "/passages/$passageId",
			params: { passageId: passage.id },
		});
	};

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title={t.editPassage.title}
				description={
					passage.shared
						? `${t.editPassage.description}. ${t.editPassage.sharedNote}`
						: t.editPassage.description
				}
			/>
			<PassageForm
				// A different passage gets a fresh form.
				key={passage.id}
				initial={{ title: passage.title, content: passage.content }}
				submitLabel={t.editPassage.save}
				failedMessage={t.editPassage.saveFailed}
				cancel={
					<Link to="/passages/$passageId" params={{ passageId: passage.id }}>
						{t.newPassage.cancel}
					</Link>
				}
				onSubmit={handleSubmit}
			/>
		</div>
	);
}
