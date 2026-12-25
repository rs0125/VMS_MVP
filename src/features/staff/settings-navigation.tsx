import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  CircleUserRound,
  Clock3,
  QrCode,
  Users,
  Warehouse,
} from "lucide-react";
import type { Staff } from "@/domain/property";

const sections = {
  "gate-sign": { title: "Gate sign", icon: QrCode },
  property: { title: "Property details", icon: Warehouse },
  team: { title: "Team", icon: Users },
  retention: { title: "Record retention", icon: Clock3 },
  account: { title: "Account", icon: CircleUserRound },
};
type Section = keyof typeof sections;
const keys = Object.keys(sections) as Section[];

export function sectionFromHash() {
  return keys.find((key) => location.hash === "#" + key);
}

// The same fragment links open a mobile detail screen or jump to the desktop form.
export function useSettingsSection() {
  const [active, setActive] = useState<Section>();
  const last = useRef<Section>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const menu = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    function sync() {
      setActive(sectionFromHash());
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  useLayoutEffect(() => {
    if (active) {
      if (heading.current?.offsetHeight) {
        heading.current.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      } else {
        document.getElementById(active)?.scrollIntoView({ block: "start" });
      }
    } else if (last.current) {
      menu.current?.querySelector<HTMLAnchorElement>(`a[href="#${last.current}"]`)?.focus();
    }
    last.current = active;
  }, [active]);

  function open(key: Section) {
    window.history.pushState({ fromSettings: true }, "", "#" + key);
    setActive(key);
  }
  function back() {
    if (history.state?.fromSettings) return history.back();
    // A direct link (for example, from setup) has no settings index behind it.
    window.history.replaceState(null, "", location.pathname + location.search);
    setActive(undefined);
  }
  return { active, heading, menu, open, back };
}

export function SettingsNavigation({
  staff,
  navigation,
}: {
  staff: Staff;
  navigation: ReturnType<typeof useSettingsSection>;
}) {
  const { active, heading, menu, open, back } = navigation;
  const { workspace, email } = staff;
  const summaries = {
    "gate-sign": "Print or share the QR code",
    property: [workspace.street, workspace.city].filter(Boolean).join(", "),
    team: "Manage staff and invitations",
    retention: workspace.retention + " days for completed visits",
    account: email,
  };
  return (
    <>
      <div className="row settings-overview">
        <h1>Settings</h1>
        <nav className="settings-links" aria-label="Settings sections" ref={menu}>
          {keys.map((key) => {
            const { title, icon: Icon } = sections[key];
            return (
              <a
                key={key}
                href={"#" + key}
                aria-label={title}
                aria-describedby={"summary-" + key}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  open(key);
                }}
              >
                <span className="setting-icon">
                  <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="setting-label">
                  {title}
                  <small id={"summary-" + key}>{summaries[key]}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </a>
            );
          })}
        </nav>
      </div>
      {active && (
        <div className="settings-detail-title">
          <button className="quiet" aria-label="Back to settings" onClick={back}>
            <ArrowLeft size={23} aria-hidden="true" />
          </button>
          <h1 ref={heading} tabIndex={-1}>
            {sections[active].title}
          </h1>
        </div>
      )}
    </>
  );
}
