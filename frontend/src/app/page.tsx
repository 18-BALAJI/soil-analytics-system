import Link from "next/link";

export default function Home() {
  return (
    <main>
      <p>
        Opening the dashboard. If you are not redirected,{" "}
        <Link href="/dashboard">continue to SoilSense AI</Link>.
      </p>
    </main>
  );
}
