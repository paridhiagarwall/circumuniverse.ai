import { Field } from "../ui.jsx";
import { priorities } from "./stages.js";
export function OwnerField({ team, value, required = false }) {
  return (
    <Field
      name="owner"
      label="Owner"
      defaultValue={value ?? ""}
      options={[...(required ? [] : [{ value: "", label: "Nobody" }]), ...team.map((m) => ({ value: m.id, label: m.email }))]}
    />
  );
}
export function DealFields({ deal, team }) {
  return (
    <>
      <Field name="title" label="Deal title" defaultValue={deal?.title} />
      <Field
        name="value"
        label="Value (₹, optional)"
        type="number"
        min={0}
        max={2147483647}
        required={false}
        defaultValue={deal?.value ?? ""}
      />
      <Field name="priority" label="Priority" options={priorities} defaultValue={deal?.priority || "normal"} />
      <OwnerField team={team} value={deal?.owner} />
      <Field
        name="tags"
        label="Tags, separated by commas (optional)"
        required={false}
        maxLength={320}
        defaultValue={deal?.tags?.join(", ")}
      />
    </>
  );
}
export function Problem({ children }) {
  return children ? <p role="alert">{children}</p> : null;
}
