import { pageShare } from "@/lib/seo";
import ContactForm from "@/components/ContactForm";
import { PHONE_URL, SHOP_ADDRESS, SHOP_OPENING_HOURS, SUNDAY_HOURS_NOTE, WHATSAPP_URL } from "@/lib/contact";

export const metadata = {
  title: "Contact",
  description: "Contact Mwaleo Green Energy in Nairobi about Felicity Solar equipment, quotes and orders.",
  alternates: { canonical: "/contact" },
  openGraph: pageShare("/contact"),
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 md:px-8 md:py-16">
      <h1 className="font-display text-4xl font-extrabold md:text-5xl">Contact Mwaleo Green Energy</h1>
      <h2 className="mt-6 font-display text-xl font-bold">Visit us</h2>
      <address className="mt-2 text-lg text-gray-700 not-italic">{SHOP_ADDRESS}</address>
      <section className="mt-5" aria-labelledby="opening-hours">
        <h2 id="opening-hours" className="font-display text-xl font-bold">Opening hours</h2>
        <ul className="mt-2 space-y-1 text-gray-700">
          {SHOP_OPENING_HOURS.map(({ display, label }) => <li key={label}>{display}</li>)}
          <li>{SUNDAY_HOURS_NOTE}</li>
        </ul>
      </section>
      {WHATSAPP_URL && (
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 items-center rounded bg-brand-gold px-5 py-3 font-medium text-brand-black hover:bg-brand-gold-dark">
          Chat on WhatsApp
        </a>
      )}
      {PHONE_URL && (
        <a href={PHONE_URL} className="mt-3 inline-flex min-h-11 items-center rounded border border-gray-300 px-5 py-3 font-medium text-gray-900 underline-offset-4 hover:underline">
          Call Mwaleo
        </a>
      )}
      <section className="mt-10 rounded bg-brand-cream p-6" aria-labelledby="send-message">
        <h2 id="send-message" className="mb-4 font-display text-2xl font-bold">Send us a message</h2>
        <ContactForm />
      </section>
    </main>
  );
}
