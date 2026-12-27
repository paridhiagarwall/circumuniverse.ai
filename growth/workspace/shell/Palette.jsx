import { useEffect, useMemo, useRef, useState } from "react";
import { pagesFor } from "../../route.js";
import { noFilter } from "../common.js";
import { StageMark } from "../StageMark.jsx";
import { Dialog } from "./Dialog.jsx";
import { groupOf } from "./navigation.js";
const none = { q: "", deals: [], contacts: [], error: "" };
export default function Palette({ me, api, move, onClose }) {
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [found, setFound] = useState(none);
  const list = useRef(null),
    call = useRef(api);
  const q = text.trim().slice(0, 100);
  const pages = useMemo(() => pagesFor(me), [me]);
  const sells = pages.includes("Pipeline");
  useEffect(() => {
    if (!sells || q.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const [board, people] = await Promise.all([call.current("crm_board", { q }), call.current("crm_contacts", { q })]);
        if (current) setFound({ q, deals: board.deals.slice(0, 5), contacts: people.contacts.slice(0, 5), error: "" });
      } catch (e) {
        if (current) setFound({ ...none, q, error: e.message });
      }
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, sells]);
  const waiting = sells && q.length >= 2 && found.q !== q;
  const live = found.q === q ? found : none;
  const lower = q.toLowerCase();
  const groups = [
    {
      name: "Pages",
      items: pages
        .filter((name) => name.toLowerCase().includes(lower))
        .map((name) => ({ id: "page-" + name, label: name, note: groupOf(name, me), go: () => move(name) })),
    },
    {
      name: "Marketplace",
      items: q ? [{ id: "market", label: "Search offers for “" + q + "”", go: () => move("Discover", { ...noFilter, q }) }] : [],
    },
    {
      name: "Deals",
      items: live.deals.map((deal) => ({
        id: "deal-" + deal.id,
        label: deal.title,
        note: deal.name,
        stage: deal.stage,
        go: () => move("Pipeline", { ...noFilter, deal: deal.id }),
      })),
    },
    {
      name: "People",
      items: live.contacts.map((person) => ({
        id: "contact-" + person.id,
        label: person.name,
        note: person.company || person.email,
        go: () => move("Contacts", { ...noFilter, q: person.email || person.name }),
      })),
    },
  ].filter((group) => group.items.length);
  const items = groups.flatMap((group) => group.items);
  const active = items[Math.min(at, items.length - 1)];
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active?.id]);
  function choose(item) {
    onClose();
    item.go();
  }
  function key(e) {
    const last = items.length - 1;
    const next = {
      ArrowDown: at >= last ? 0 : at + 1,
      ArrowUp: at <= 0 ? last : Math.min(at, last) - 1,
      PageDown: last,
      PageUp: 0,
    }[e.key];
    if (next !== undefined && items.length) {
      e.preventDefault();
      setAt(next);
    }
    if (e.key === "Enter" && active && !e.nativeEvent.isComposing) {
      e.preventDefault();
      choose(active);
    }
  }
  return (
    <Dialog label="Quick find" className="palette" onClose={onClose}>
      <input
        data-first
        type="text"
        role="combobox"
        aria-label={sells ? "Find a page, offer, deal or person" : "Find a page or offer"}
        placeholder={sells ? "Page, offer, deal or person" : "Page or offer"}
        aria-expanded={items.length > 0}
        aria-controls="palette-list"
        aria-autocomplete="list"
        aria-activedescendant={active ? "palette-" + active.id.replaceAll(" ", "-") : undefined}
        autoComplete="off"
        maxLength={100}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
        }}
        onKeyDown={key}
      />
      <div id="palette-list" role="listbox" aria-label="Results" ref={list}>
        {groups.map((group) => (
          <div role="group" key={group.name} aria-labelledby={"palette-group-" + group.name}>
            <p role="presentation" id={"palette-group-" + group.name}>
              {group.name}
            </p>
            {group.items.map((item) => (
              // The input keeps focus and handles the keys for every option.
              <div
                key={item.id}
                id={"palette-" + item.id.replaceAll(" ", "-")}
                role="option"
                aria-selected={item === active}
                onMouseMove={() => item !== active && setAt(items.indexOf(item))}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                <span>{item.label}</span>
                {item.stage && <StageMark stage={item.stage} />}
                {item.note && <small>{item.note}</small>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="palette-note" role="status">
        {live.error ||
          (waiting
            ? "Looking for deals and people…"
            : q
              ? items.length + (items.length === 1 ? " result" : " results")
              : "Use the arrow keys, then Enter.")}
      </p>
    </Dialog>
  );
}
