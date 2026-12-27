import { noFilter } from "../common.js";
import { currentName, pagesFor } from "../../route.js";
// What each notice means and which page answers it. The page or target on the notice itself comes first.
const kinds = {
  inquiry: { title: "New inquiry", page: "Leads" },
  quote: { title: "Quotation", page: "Requests" },
  request: { title: "Request", page: "Requests" },
  order: { title: "Order", page: "Orders" },
  message: { title: "New message", page: "Inbox" },
  verification: { title: "Verification" },
  billing: { title: "Billing", page: "Membership" },
  team: { title: "Team", page: "Team" },
  campaign: { title: "Advertising", page: "Advertising" },
  security: { title: "Security", page: "Account security" },
  guidance: { title: "Guidance" },
};
// A target such as "order:7" opens that one record.
const records = { request: "Requests", order: "Orders", thread: "Inbox" };
// A new kind still reads well before it has a line above. `page` is empty when this person has no page for it.
export function readNotice(notice, me) {
  const kind = Object.hasOwn(kinds, notice.kind) ? kinds[notice.kind] : { title: "Update" };
  const open = pagesFor(me);
  const [, name, id] = /^([a-z]+):([0-9]{1,9})$/.exec(notice.target || "") || [];
  if (Object.hasOwn(records, name || "") && open.includes(records[name])) return { title: kind.title, page: records[name], filter: { ...noFilter, [name]: Number(id) } };
  return { title: kind.title, page: [currentName(notice.page), kind.page].find((page) => open.includes(page)) || "", filter: noFilter };
}
