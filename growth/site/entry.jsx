import React from "react";
import { hydrateRoot } from "react-dom/client";
import "@fontsource-variable/anybody/wdth.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./site.css";
import { Site } from "./Site.jsx";

// Workspace links used to live on the home address.
if (location.pathname === "/" && location.hash.startsWith("#/")) location.replace("/app/" + location.hash);
else {
  const host = document.getElementById("site");
  hydrateRoot(host, <Site page={host.dataset.page} />);
}
