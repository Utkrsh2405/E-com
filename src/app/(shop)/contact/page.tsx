import type { Metadata } from "next";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = { title: "Contact us", description: "Get in touch with us." };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-2 text-3xl font-semibold">Contact us</h1>
      <p className="mb-6 text-neutral-600">Have a question? Send us a message and we will get back to you.</p>
      <ContactForm />
    </div>
  );
}
