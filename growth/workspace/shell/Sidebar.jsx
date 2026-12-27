import {
  BarChart3,
  Bell,
  BookUser,
  Boxes,
  Building2,
  ClipboardList,
  Columns3,
  FileSearch,
  Filter,
  Flag,
  HeartPulse,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  Mail,
  ShoppingCart,
  SlidersHorizontal,
  Target,
  Megaphone,
  PackageCheck,
  Scale,
  ScrollText,
  ShieldCheck,
  SquareCheckBig,
  Store,
  Tag,
  UserCog,
  Users,
  WalletCards,
  Waypoints,
} from "lucide-react";
import { groupsFor } from "./navigation.js";
const icons = {
  Inbox: Mail,
  Procurement: ShoppingCart,
  Preferences: SlidersHorizontal,
  Advertising: Target,
  Dashboard: LayoutDashboard,
  Discover: FileSearch,
  Notifications: Bell,
  Leads: Inbox,
  Pipeline: Columns3,
  Contacts: BookUser,
  Tasks: SquareCheckBig,
  Requests: ClipboardList,
  Orders: PackageCheck,
  Storefront: Store,
  Products: Boxes,
  Compare: Scale,
  Campaigns: Megaphone,
  Membership: WalletCards,
  Team: Users,
  "Account security": KeyRound,
  Help: LifeBuoy,
  Review: ShieldCheck,
  Audit: ScrollText,
  Overview: LayoutDashboard,
  Accounts: Building2,
  "Support desk": LifeBuoy,
  Approvals: ListChecks,
  "Feature flags": Flag,
  Staff: UserCog,
  "System health": HeartPulse,
  Customers: Users,
  Segments: Filter,
  Journeys: Waypoints,
  Analytics: BarChart3,
};
export function Navigation({ me, page, unread, open, collapsed }) {
  return (
    <nav aria-label="Workspace">
      {groupsFor(me).map((group) => (
        <div className="nav-group" key={group.name}>
          <p id={"nav-" + group.name}>{group.name}</p>
          <ul aria-labelledby={"nav-" + group.name}>
            {group.pages.map((name) => {
              const Icon = icons[name] || Tag;
              return (
                <li key={name}>
                  <button
                    type="button"
                    data-first={name === page || undefined}
                    title={collapsed ? name : undefined}
                    aria-current={name === page ? "page" : undefined}
                    onClick={() => open(name)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span className="label">
                      {name}
                      {name === "Notifications" && unread ? <span className="count"> ({unread})</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
