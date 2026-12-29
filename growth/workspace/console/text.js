export const words = (value) => {
  const text = String(value).replaceAll("_", " ");
  return text[0].toUpperCase() + text.slice(1);
};
export const time = (value) => (value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Never");
// The identity checks that approval_request() in 034.sql accepts.
export const identity = {
  signed_in_owner: "The signed-in owner asked for this colleague in a ticket",
  registry_callback: "I called the number in the public business register",
  known_person: "I know this colleague and spoke in person or by video",
};
// Days since a date, for a waiting time.
export const waited = (value) => {
  const days = Math.floor((Date.now() - Date.parse(value)) / 86400000);
  return days < 1 ? "less than a day" : days === 1 ? "1 day" : days + " days";
};
