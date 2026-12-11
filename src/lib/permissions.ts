import type { Profile } from "@/lib/types";

// Permission names checked by the backend (src/models/rbac.go) — keep in
// sync. Format resource:action[:scope]; field-level ones are
// resource.field:action. The backend enforces every one of these; the
// frontend only uses them to decide what to show.
export const PERM = {
  billViewAny: "bill:view:any",
  billViewOwn: "bill:view:own",
  billCreate: "bill:create",
  billUpdateAny: "bill:update:any",
  billUpdateOwn: "bill:update:own",
  billDeleteAny: "bill:delete:any",
  billDeleteOwn: "bill:delete:own",
  billViewDeleted: "bill:view_deleted",
  billStoreUpdate: "bill.store:update",
  billPlatformUpdate: "bill.platform:update",
  billTypeUpdate: "bill.type:update",
  billCreatorFilter: "bill.creator:filter",
  reportView: "report:view",
  dashboardViewAny: "dashboard:view:any",
  dashboardViewOwn: "dashboard:view:own",
  targetManage: "target:manage",
  targetViewOwn: "target:view:own",
  storeManage: "store:manage",
  customerViewAny: "customer:view:any",
  customerUpdate: "customer:update",
  platformManage: "platform:manage",
  userView: "user:view",
  userCreate: "user:create",
  userUpdate: "user:update",
  profileIdentity: "profile.identity:update",
  productManage: "product:manage",
  stockManage: "stock:manage",
  billFulfillment: "bill.fulfillment:update",
  billApprove: "bill:approve",
  deliveryManage: "delivery:manage",
} as const;

export type Permission = (typeof PERM)[keyof typeof PERM];

// What the signed-in user may see, derived once from their profile. A
// profile without a role (older backend) is treated as full access, which
// is what every user had before roles existed.
export interface Access {
  can: (p: Permission) => boolean;
  // Picks a store on bills, sees store names / store filters.
  showStore: boolean;
  // Picks/sees the sales platform.
  showPlatform: boolean;
  // Chooses receipt vs payment; otherwise every new bill is a receipt.
  showType: boolean;
  // Filters bills by who issued them ("ออกโดย").
  canFilterCreator: boolean;
  canViewDeleted: boolean;
  isAgent: boolean;
}

export function accessOf(profile: Profile): Access {
  const names = new Set((profile.role?.permissions ?? []).map((p) => p.name));
  const legacy = !profile.role;
  const can = (p: Permission) => legacy || names.has(p);
  return {
    can,
    showStore: can(PERM.billStoreUpdate),
    showPlatform: can(PERM.billPlatformUpdate),
    showType: can(PERM.billTypeUpdate),
    canFilterCreator: can(PERM.billCreatorFilter),
    canViewDeleted: can(PERM.billViewDeleted),
    isAgent: profile.role?.name === "agent",
  };
}

// Menu keys the user's role may open (GET /auth/profile role.menus,
// flattened). An older backend without menus allows everything.
export function menuKeysOf(profile: Profile): Set<string> | null {
  const menus = profile.role?.menus;
  if (!menus || menus.length === 0) return null;
  const keys = new Set<string>();
  for (const m of menus) {
    keys.add(m.keyName);
    for (const s of m.subMenus ?? []) keys.add(s.keyName);
  }
  return keys;
}

export function hasMenu(keys: Set<string> | null, key: string): boolean {
  return keys == null || keys.has(key);
}

// Which tabs the รายงาน menu has: the shop overview (/report) and agent
// performance (/dashboard). The bottom nav shows one รายงาน button when
// either is available.
export function reportMenuOf(access: Access, menuKeys: Set<string> | null) {
  const showOverview = hasMenu(menuKeys, "report") && access.can(PERM.reportView);
  const showAgents =
    hasMenu(menuKeys, "dashboard") &&
    (access.can(PERM.dashboardViewAny) || access.can(PERM.dashboardViewOwn));
  return {
    showOverview,
    showAgents,
    agentsLabel: access.can(PERM.dashboardViewAny) ? "ตัวแทน · เป้า" : "เป้าของฉัน",
    // Where the รายงาน button goes.
    href: showOverview ? "/report" : showAgents ? "/dashboard" : null,
  };
}
