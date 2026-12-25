import { Brand, Footer } from "@/components/brand";
import { product, support } from "@/domain/config";
export const metadata = { title: "Pilot terms" };
export default function Page() {
  return (
    <>
      <main className="narrow stack policy-page">
        <Brand />
        <h1>Pilot terms</h1>
        <p>
          {product} helps staff at participating properties manage visitor requests and keep a gate
          register. The property operator decides who enters and operates the physical gate.
        </p>
        <h2>Visitors</h2>
        <p>
          Park safely before using your phone. Provide accurate details for your own visit. A scan,
          a pass or an approval does not verify identity or open the gate. Wait for a guard and
          follow the posted rules. Check out before leaving.
        </p>
        <h2>Staff</h2>
        <p>
          Use your own account, protect invitations and keep visitor information and exports
          private. Verify people in person, record actual crossings and report mistakes. Owners are
          responsible for staff access and retention settings.
        </p>
        <h2>Availability</h2>
        <p>
          The pilot requires connectivity. Follow your site’s backup procedure if the service is
          unavailable. Check with staff before acting on an old status.
        </p>
        <p>
          Contact the property operator at the gate or email{" "}
          <a href={"mailto:" + support}>{support}</a> for support.
        </p>
      </main>
      <Footer />
    </>
  );
}
