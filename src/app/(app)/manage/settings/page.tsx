import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import { BackHeader } from "@/components/BackHeader";
import { SettingsForm } from "@/components/SettingsForm";

export default async function SettingsPage() {
  await requireOwner();
  const settings = await getSettings();
  return (
    <main className="p-4">
      <BackHeader title="Thông tin quán" />
      <SettingsForm settings={settings} />
    </main>
  );
}
