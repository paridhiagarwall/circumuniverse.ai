export const words = (value) => {
  const text = String(value).replaceAll("_", " ");
  return text[0].toUpperCase() + text.slice(1);
};
export const time = (value) => (value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Never");
