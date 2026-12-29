// Vercel entry. Express receives the untouched request stream, which webhook signatures need.
// Set NODEJS_HELPERS=0 in the project so the platform does not parse the body first.
import { transport } from "../../backend/growth/app.js";
export default transport.handler;
