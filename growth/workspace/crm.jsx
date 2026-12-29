import "./crm/crm.css";
import { Contacts } from "./crm/Contacts.jsx";
import { Pipeline } from "./crm/Pipeline.jsx";
import { Tasks } from "./crm/Tasks.jsx";
// Page components by registry name. Props: { me, api, run, busy, move, plans, data, filter }.
export const pages = { Pipeline, Contacts, Tasks };
