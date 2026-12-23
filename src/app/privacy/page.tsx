import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main id="main" className="shell" style={{ paddingTop: "3rem", paddingBottom: "4rem" }}>
      <Link href="/" className="btn">Back to SportsTrade OS</Link>
      <h1 style={{ marginTop: "1rem" }}>Privacy &amp; Cookie Policy</h1>
      <p>
        SportsTrade OS is a synthetic reference platform. It does not collect personal data, does not sell or share user profiles, and uses zero third-party tracking cookies in demo mode.
      </p>
      <p>
        Optional Supabase authentication stores strictly essential session cookies only when you explicitly sign in via <code>/login</code>.
      </p>
    </main>
  );
}
