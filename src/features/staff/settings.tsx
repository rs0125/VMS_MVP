"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronRight, KeyRound, Mail } from "lucide-react";
import { gateUrl, support } from "@/domain/config";
import { PropertyForm } from "../setup/property-form";
import { Sign } from "../setup/sign";
import { api, explanation } from "../api";
import { useStaff } from "./shell";
import { SettingsNavigation, useSettingsSection } from "./settings-navigation";
import { Team } from "./team";
import "./settings.css";

export function Settings({ demo = false }: { demo?: boolean } = {}) {
  const { staff, refresh } = useStaff();
  const { workspace: w, email } = staff;
  const navigation = useSettingsSection();
  const { active } = navigation;
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [choice, setChoice] = useState<number>();
  const [section, setSection] = useState("");
  const feedback = (key: string) =>
    section === key &&
    (error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : (
      notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )
    ));

  async function save(op: "rotate" | "retention", data: object = {}) {
    setSection(op);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(op, data);
      await refresh();
      setNotice(
        op === "rotate" ? "Gate code replaced. Print the new sign." : "Retention period saved.",
      );
      if (op === "retention") setChoice(undefined);
    } catch (e) {
      setError(explanation(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-page stack" data-section={active}>
      <SettingsNavigation staff={staff} navigation={navigation} />
      <div className="grid settings-property">
        <section id="property" className="card stack settings-pane">
          <h2>Property details</h2>
          <PropertyForm
            initial={w}
            done={() => {
              void refresh();
              setSection("property");
              setError("");
              setNotice("Property saved.");
            }}
          />
          {feedback("property")}
        </section>
        <section className="stack settings-pane" id="gate-sign">
          <Sign value={gateUrl(w.code!)} title={w.name} />
          {feedback("rotate")}
          <div className="card stack replace-code">
            <h2>Replace QR code</h2>
            <p>Printed signs and old links will stop working. Current visits stay active.</p>
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Replace this QR code? Existing signs will stop working immediately. Current visits will remain accessible.",
                  )
                )
                  void save("rotate");
              }}
            >
              Rotate gate code
            </button>
          </div>
        </section>
      </div>
      <section id="team" className="stack settings-pane">
        <h2>Team</h2>
        <Team demo={demo} />
      </section>
      <section id="retention" className="card stack settings-pane">
        <h2>Record retention</h2>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (!choice || choice === w.retention || busy) return;
            if (
              choice > w.retention ||
              confirm(
                "Permanently delete completed records older than " +
                  choice +
                  " days at the next cleanup?",
              )
            )
              void save("retention", { days: choice });
          }}
        >
          <fieldset>
            <legend>Keep completed visits for</legend>
            {[30, 90, 180].map((days) => (
              <label key={days}>
                <input
                  type="radio"
                  name="days"
                  checked={days === (choice ?? w.retention)}
                  value={days}
                  onChange={() => {
                    setChoice(days);
                    setNotice("");
                  }}
                />
                {days} days
                {w.retention === days && <small>Current</small>}
              </label>
            ))}
          </fieldset>
          <p>
            Daily cleanup permanently deletes older visits and their activity. Active visits stay
            open.
          </p>
          <button disabled={busy || !choice || choice === w.retention}>
            Save retention period
          </button>
        </form>
        {feedback("retention")}
      </section>
      <section id="account" className="card stack settings-pane">
        <h2>Account</h2>
        <div>
          <small>Signed in as</small>
          <p>{email}</p>
        </div>
        {demo ? (
          <p>Demo accounts use fixed passwords.</p>
        ) : (
          <Link href="/reset-password">
            <KeyRound size={19} aria-hidden="true" />
            Change password
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        )}
        <a href={"mailto:" + support}>
          <Mail size={19} aria-hidden="true" />
          Contact support about data deletion
          <ChevronRight size={17} aria-hidden="true" />
        </a>
      </section>
    </div>
  );
}
