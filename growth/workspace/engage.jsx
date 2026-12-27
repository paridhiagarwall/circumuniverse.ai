// Page components by registry name. Props: { me, api, run, busy, move, plans, data }.
import "./engage/engage.css";
import { Customers } from "./engage/Customers.jsx";
import { Segments } from "./engage/Segments.jsx";
import { Journeys } from "./engage/Journeys.jsx";
import { Analytics } from "./engage/Analytics.jsx";
// The frame keeps these styles away from other modules.
const framed = (Page) => (props) => <div className="engage"><Page {...props} /></div>;
export const pages = { Customers: framed(Customers), Segments: framed(Segments), Journeys: framed(Journeys), Analytics: framed(Analytics) };
