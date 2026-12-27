import { currentName, pagesFor } from "../../route.js";
// What each notice means and which page answers it. A page on the notice itself comes first.
const kinds = {
  inquiry: { title: "New inquiry", page: "Leads" },
  quote: { title: "New quotation", page: "Requests" },
  order: { title: "Quotation accepted", page: "Orders" },
  message: { title: "New message", page: "Leads" },
  guidance: { title: "Guidance" },
};
// A new kind still reads well before it has a line above. `page` is empty when this person has no page for it.
export function readNotice(notice, me) {
  const kind = Object.hasOwn(kinds, notice.kind) ? kinds[notice.kind] : { title: "Update" };
  const open = pagesFor(me);
  return { title: kind.title, page: [currentName(notice.page), kind.page].find((page) => open.includes(page)) || "" };
}
