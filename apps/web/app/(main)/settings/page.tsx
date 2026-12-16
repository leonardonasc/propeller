import { redirect } from "next/navigation";

export default function LegacySettingsPage() {
  redirect("/account?tab=general");
}
