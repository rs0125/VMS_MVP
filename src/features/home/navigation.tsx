"use client";
import { Menu, X } from "lucide-react";
import { useRef, useState } from "react";

const links = [
  ["#how", "How it works"],
  ["#log", "Shift log"],
  ["#faq", "FAQs"],
];

export function Navigation() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <nav
      aria-label="Main"
      className="home-nav"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="quiet nav-trigger"
        aria-expanded={open}
        aria-controls="home-links"
        ref={trigger}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      <div id="home-links" className={open ? "nav-links expanded" : "nav-links"}>
        {links.map(([href, title]) => (
          <a key={href} href={href} onClick={() => setOpen(false)}>
            {title}
          </a>
        ))}
      </div>
    </nav>
  );
}
