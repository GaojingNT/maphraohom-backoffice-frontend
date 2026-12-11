import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AgreementOnboarding from "@/components/agreement/agreement-onboarding";
import { getMyAgreement } from "@/lib/api/agreement";
import { getCurrentProfile } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "ข้อตกลงการทำงาน · มะพร้าวหอม Backoffice",
};

// The agent agreement form an agent fills in on first sign-in (and again
// when an admin reopens it). Outside the (app) group: no bottom nav — the
// rest of the app is closed to them until they sign.
export default async function AgreementPage() {
  const profile = await getCurrentProfile();
  if (!profile.agreementRequired) redirect("/");
  const agreement = await getMyAgreement();
  if (!agreement.required) redirect("/");
  return <AgreementOnboarding initial={agreement} email={profile.email} />;
}
