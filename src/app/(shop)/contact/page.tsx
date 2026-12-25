import type { Metadata } from "next";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = { title: "Contact us", description: "Get in touch with us." };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <h1 className="mb-3 text-3xl font-semibold sm:text-4xl">Contact us</h1>
      <p className="mb-8 text-muted">Have a question? Send us a message and we will get back to you.</p>
      <ContactForm />
    </div>
  );
}
