import ProfileEditView from "@/components/admin/profile-edit-view";
import { getAccess } from "@/lib/auth/access";
import { PERM } from "@/lib/permissions";

export default async function ProfileEditPage() {
  const { profile, access } = await getAccess();
  // Email, address and national ID are editable only for admins; agents
  // change name, phone, picture, signature and password.
  return (
    <ProfileEditView
      profile={profile}
      canEditIdentity={access.can(PERM.profileIdentity)}
    />
  );
}
