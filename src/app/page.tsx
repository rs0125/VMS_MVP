import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CirclePlay, Plus } from "lucide-react";
import { cookies } from "next/headers";
import { Brand, Footer } from "@/components/brand";
import { Navigation } from "@/features/home/navigation";
import Demo from "@/features/home/demo";
import { visitorExample } from "@/domain/examples.mjs";
import { showcase } from "@/server/wag-config.mjs";
import "@/features/home/home.css";

const faq = [
  [
    "Do drivers need to install an app?",
    "No. The QR code opens a short form in their browser. Staff can add the dashboard to their home screen.",
  ],
  [
    "What if a visitor has no phone?",
    "A guard can register the arrival from the live queue. The same approval and entry rules apply.",
  ],
  [
    "Can regular vendors use the same pass?",
    "Yes. A manager can issue a reusable pass with start and end dates. A guard verifies the match and records each entry and departure.",
  ],
  [
    "Does it work without internet?",
    "You need a connection to confirm changes. Follow your property’s backup procedure until the live queue reconnects.",
  ],
  [
    "Who opens the gate?",
    "Your staff. The QR code starts a request. A guard verifies the visitor and controls physical entry.",
  ],
];

export default async function Home() {
  const jar = await cookies();
  const staffDemo = showcase();
  const sample = process.env.VMS_DEMO_ONLY === "1" && !staffDemo;
  const signedIn = staffDemo
    ? jar.has("gr-demo")
    : !sample && (jar.has("gr-access") || jar.has("gr-refresh"));
  const cta = sample ? (
    <a className="button" href="#sample">
      Try the demo
      <ArrowRight size={17} aria-hidden="true" />
    </a>
  ) : (
    <Link className="button" href={signedIn ? "/app" : staffDemo ? "/login" : "/signup"}>
      {signedIn ? "Open dashboard" : staffDemo ? "Staff sign in" : "Set up my gate"}
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  );
  return (
    <div className="home">
      <header className="home-header">
        <div className="wrap home-bar">
          <Brand />
          <Navigation />
          <div className="home-access">
            {!staffDemo && !sample && !signedIn && <Link href="/login">Sign in</Link>}
            {cta}
          </div>
        </div>
      </header>
      <main>
        <div className="wrap home-hero">
          <div className="hero-copy">
            <h1>See who’s waiting at the gate and who’s still on site.</h1>
            <p>
              Replace your paper register with a printed QR code and the phones your staff already
              carry.
            </p>
            <div className="hero-actions">
              {cta}
              <a className="demo-link" href={sample ? "#log" : "#sample"}>
                <CirclePlay size={21} strokeWidth={1.8} aria-hidden="true" />
                {sample ? "View shift log" : "See a sample visit"}
              </a>
            </div>
          </div>
          <div className="gate-model">
            <Image
              src="/home/gate.png"
              width={1448}
              height={1086}
              preload
              sizes="(max-width: 800px) 95vw, (max-width: 1320px) 49vw, 660px"
              alt="A freight truck waiting at a staffed gate"
            />
            <Image
              src="/home/arrival.png"
              width={852}
              height={252}
              unoptimized
              className="arrival-preview"
              alt={`Sample arrival at 8:02 AM for ${visitorExample.name}, vehicle ${visitorExample.vehicle}`}
            />
          </div>
        </div>
        <Demo />
        <section className="wrap home-block questions" id="faq">
          <h2>Frequently asked questions</h2>
          <div>
            {faq.map(([title, text], index) => (
              <details key={title} name="questions" open={index === 0}>
                <summary>
                  {title}
                  <Plus size={21} strokeWidth={1.6} aria-hidden="true" />
                </summary>
                <p>{text}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="wrap final-cta">
          <div>
            <h2>
              {staffDemo
                ? "Explore the staff dashboard"
                : sample
                  ? "Try a visit from start to finish"
                  : signedIn
                    ? "Back to your gate"
                    : "Ready to set up your gate?"}
            </h2>
            {cta}
          </div>
          <Image
            src="/home/depot.png"
            width={1672}
            height={941}
            sizes="(max-width: 800px) 90vw, (max-width: 1320px) 46vw, 610px"
            alt=""
          />
        </section>
      </main>
      <Footer />
    </div>
  );
}
