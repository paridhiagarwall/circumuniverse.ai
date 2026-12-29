// Page components by registry name. Props: { me, api, run, busy, move, plans, data }.
import { Accounts } from "./console/accounts.jsx";
import { Approvals } from "./console/approvals.jsx";
import { FeatureFlags } from "./console/flags.jsx";
import { Overview, SystemHealth } from "./console/overview.jsx";
import { Staff } from "./console/staff.jsx";
import { Help, SupportDesk } from "./console/support.jsx";
export const pages = {
  Overview,
  Accounts,
  "Support desk": SupportDesk,
  Approvals,
  "Feature flags": FeatureFlags,
  Staff,
  "System health": SystemHealth,
  Help,
};
