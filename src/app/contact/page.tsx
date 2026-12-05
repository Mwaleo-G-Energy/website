import { pageShare } from "@/lib/seo";
import ContactForm from "@/components/ContactForm";
import { CALL_LINKS, KILIFI_ADDRESS, KILIFI_HOURS_NOTE, SHOP_ADDRESS, SHOP_OPENING_HOURS, SUNDAY_HOURS_NOTE, WHATSAPP_URL } from "@/lib/contact";

export const metadata = {
  title: "Contact",
  description: "Contact Mwaleo Green Energy in Nairobi or Kilifi about Felicity Solar equipment, quotes and orders.",
  alternates: { canonical: "/contact" },
  openGraph: pageShare("/contact"),
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 md:px-8 md:py-16">
      <h1 className="font-display text-4xl font-extrabold md:text-5xl">Contact Mwaleo Green Energy</h1>
      <h2 className="mt-6 font-display text-xl font-bold">Visit us</h2>
      <div className="mt-3 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="office-nairobi">
          <h3 id="office-nairobi" className="font-display text-lg font-bold">Nairobi CBD</h3>
          <address className="mt-1 text-lg text-gray-700 not-italic">{SHOP_ADDRESS}</address>
          <h4 className="mt-3 font-medium">Opening hours</h4>
          <ul className="mt-1 space-y-1 text-gray-700">
            {SHOP_OPENING_HOURS.map(({ display, label }) => <li key={label}>{display}</li>)}
            <li>{SUNDAY_HOURS_NOTE}</li>
          </ul>
        </section>
        <section aria-labelledby="office-kilifi">
          <h3 id="office-kilifi" className="font-display text-lg font-bold">Kilifi Town</h3>
          <address className="mt-1 text-lg text-gray-700 not-italic">{KILIFI_ADDRESS}</address>
          <h4 className="mt-3 font-medium">Opening hours</h4>
          <p className="mt-1 text-gray-700">{KILIFI_HOURS_NOTE}</p>
        </section>
      </div>
      {WHATSAPP_URL && (
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 items-center rounded bg-brand-gold px-5 py-3 font-medium text-brand-black hover:bg-brand-gold-dark">
          Chat on WhatsApp
        </a>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        {CALL_LINKS.map(({ href, label }) => (
          <a key={href} href={href} className="inline-flex min-h-11 items-center rounded border border-gray-300 px-5 py-3 font-medium text-gray-900 underline-offset-4 hover:underline">
            {label}
          </a>
        ))}
      </div>
      <section className="mt-10 rounded bg-brand-cream p-6" aria-labelledby="send-message">
        <h2 id="send-message" className="mb-4 font-display text-2xl font-bold">Send us a message</h2>
        <ContactForm />
      </section>
    </main>
  );
}
