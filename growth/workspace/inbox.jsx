// Page components by registry name. Props: { me, api, run, busy, move, plans, data, filter }.
import { Inbox } from "./inbox/Inbox.jsx";
import { Preferences } from "./inbox/Preferences.jsx";
// The key opens another conversation when a notice points to one while the inbox is already open.
export const pages = { Inbox: (props) => <Inbox key={props.filter?.thread || "all"} {...props} />, Preferences };
