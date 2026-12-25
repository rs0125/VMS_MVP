import { Brand, Footer } from "@/components/brand";
import { product, support } from "@/domain/config";
export const metadata = { title: "Pilot privacy policy" };
export default function Page() {
  return (
    <>
      <main className="narrow stack policy-page">
        <Brand />
        <h1>Pilot privacy policy</h1>
        <p>
          The property operating this gate uses {product} to manage arrivals, approval and physical
          access records.
        </p>
        <h2>Visitor records</h2>
        <p>
          We record the details you or gate staff provide, including your name, purpose, company,
          vehicle and reference where applicable. Staff can add directions and internal notes. We
          record the times of requests, decisions, entry and departure. We don’t ask for identity
          documents, signatures or photographs.
        </p>
        <h2>Access and storage</h2>
        <p>
          Property staff can see current visits. Owners and managers can review completed visits and
          export records. Vercel hosts the web app. Supabase provides accounts, data storage and
          live notifications. Staff accounts use email addresses. The app stores a temporary request
          key and secret in your tab for retries and a receipt cookie to recover your visit. The
          receipt stops working 15 minutes after the visit closes.
        </p>
        <p>
          We use short-lived counters with hashed network identifiers to limit requests. We don’t
          add advertising trackers. Camera access for scanning vendor passes is optional and frames
          stay on the device.
        </p>
        <h2>Retention and requests</h2>
        <p>
          Completed visits and their activity are deleted during daily cleanup after 90 days by
          default. Owners can choose 30 or 180 days. Active visits remain until closed. Staff
          accounts, vendor passes, administration logs and separately downloaded files are managed
          separately from visit cleanup.
        </p>
        <p>
          For questions or deletion requests, contact the gate operator or{" "}
          <a href={"mailto:" + support}>{support}</a>. Include the property and visit date.
        </p>
      </main>
      <Footer />
    </>
  );
}
