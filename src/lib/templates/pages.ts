import { heading, n, text } from "@/components/blocks/starters/helpers";
import type { Block } from "@/components/blocks/tree";
import { band, body, btn, close, cols, faqList, hero, news, onWide, perks, pic, row, say, section, stack, steps, story, title, wide } from "./kit";
import type { Surface, TemplatePage, TemplateSpec } from "./types";

const values = (t: TemplateSpec, s: Surface): Block[] => [
  band(s, [title(t.copy.about.valuesTitle, "h2", "2xl")], { bottom: 32, label: "Title" }),
  cols(s, 3, t.copy.about.values.map(([a, b]) => stack([n("Divider", { thickness: 2, width: 100 }), heading(a, "h3", { size: "md" }), text(b)], { gap: 12, label: a })), { top: 0, bottom: 88, gap: 40, align: "stretch", label: t.copy.about.valuesTitle }),
];
const bodyText = (t: TemplateSpec, s: Surface) => cols(s, 2, [title(t.copy.about.bodyTitle, "h2", "2xl"), body(t.copy.about.body.join("\n\n"))], { align: "start", label: "Our approach" });
const visit = (t: TemplateSpec, s: Surface) => close(t, s, { title: "Have a question for us?", text: "Write to us. We're happy to help.", cta: "Contact us" }, "/pages/contact");

const ABOUT: Record<TemplateSpec["about"], (t: TemplateSpec) => Block[]> = {
  a: (t) => [
    band("paper", [title(t.copy.about.title, "h1", "4xl", "center"), body(t.copy.about.intro, { align: "center", width: "narrow" })], { top: 88, bottom: 8, label: "Intro", style: onWide(t) }),
    wide(t, 460),
    bodyText(t, "paper"),
    ...values(t, "tint"),
    visit(t, "pop"),
  ],
  b: (t) => [
    cols("tint", 2, [stack([title(t.copy.about.title, "h1", "3xl"), body(t.copy.about.intro)]), pic(t, "story", `Illustration: ${t.copy.tiles[0][0].toLowerCase()} and ${t.copy.tiles[1][0].toLowerCase()}`, { aspect: "4:3", lazy: false })], { label: "Intro" }),
    say(t, "deep"),
    bodyText(t, "paper"),
    ...values(t, "paper"),
    news(t, "tint"),
  ],
  c: (t) => [
    band("pop", [title(t.copy.about.title, "h1", "4xl"), body(t.copy.about.intro)], { top: 112, label: "Intro" }),
    ...section(t, "tiles:bleed"),
    bodyText(t, "paper"),
    ...values(t, "tint"),
    story(t, "paper", true, { title: t.copy.close.title, text: t.copy.close.text }, [t.copy.close.cta, "/products"]),
  ],
};

const form = (style = {}) => n("ContactForm", { heading: "", text: "", style });
const QUICK = "- [Track or cancel an order](/account/orders)\n- [Start a return](/returns)\n- [Read common questions](/pages/faq)\n- [Shipping and returns](/pages/shipping-returns)";
const quick = [heading("Quicker answers", "h2", { size: "md" }), text(QUICK)];
const helpCards = (s: Surface) =>
  cols(
    s,
    3,
    (
      [
        ["Your orders", "See where an order is, or cancel it before it ships.", "My orders", "/account/orders"],
        ["Returns", "Find your order and tell us what went wrong.", "Start a return", "/returns"],
        ["Common questions", "Ordering, delivery and returns, explained.", "Read the FAQ", "/pages/faq"],
      ] as const
    ).map(([a, b, l, h]) => stack([heading(a, "h2", { size: "md" }), text(b), btn(l, h, s, { size: "md" })], { gap: 12, label: a })),
    { top: 72, gap: 40, align: "start", label: "Help" },
  );

const CONTACT: Record<TemplateSpec["contact"], (t: TemplateSpec) => Block[]> = {
  a: (t) => [cols("tint", 2, [stack([title(t.copy.contact.title, "h1", "3xl"), body(t.copy.contact.text), ...quick], { gap: 24 }), form()], { align: "start", label: "Contact" }), perks("paper")],
  b: (t) => [
    band("deep", [title(t.copy.contact.title, "h1", "3xl", "center"), body(t.copy.contact.text, { align: "center", width: "narrow" })], { top: 80, bottom: 80, label: "Intro" }),
    band("tint", [form({ maxWidth: 760 })], { top: 64, label: "Message" }),
    helpCards("paper"),
  ],
  c: (t) => [
    cols("paper", 2, [stack([title(t.copy.contact.title, "h1", "3xl"), body(t.copy.contact.text), pic(t, "story", `Illustration: ${t.copy.tiles[0][0].toLowerCase()}`, { aspect: "4:3", lazy: false })], { gap: 24 }), stack([form(), ...quick], { gap: 24 })], { align: "start", label: "Contact" }),
    perks("tint"),
  ],
};

const ORDERING: [string, string][] = [
  ["How do I place an order?", "Add what you like to your cart, open the cart and choose checkout. You'll see the full price, including delivery, before you pay."],
  ["Can I change or cancel my order?", "You can cancel from [My orders](/account/orders) as long as the order hasn't shipped. To change something else, [write to us](/pages/contact) as soon as you can."],
  ["How do I know my order went through?", "You'll see a confirmation page right after payment, and the order appears in [My orders](/account/orders) when you're signed in."],
  ["Can I save things for later?", "Yes. Tap the heart on any product and it's kept in your [wishlist](/wishlist)."],
];
const DELIVERY: [string, string][] = [
  ["What does delivery cost?", "It depends on your address and your order. The price is shown at checkout before you pay."],
  ["Where is my order?", "Open [My orders](/account/orders) and choose the order to see its latest status and tracking."],
  ["How do I return something?", "Go to [Returns](/returns), enter your order number and email, and choose the items. We'll review it and email you."],
  ["Something arrived damaged. What now?", "Keep the packaging, take a photo and [write to us](/pages/contact) with your order number."],
];

const FAQS: Record<TemplateSpec["help"], (t: TemplateSpec) => Block[]> = {
  a: (t) => [
    band("deep", [title("Questions, answered", "h1", "3xl", "center"), body("The common questions, in one place.", { align: "center" })], { top: 80, label: "Intro" }),
    ...([[`About our ${t.sells.toLowerCase()}`, t.copy.faq], ["Ordering", ORDERING], ["Delivery and returns", DELIVERY]] as [string, [string, string][]][]).map(([h, items], i) =>
      cols(i % 2 ? "tint" : "paper", 2, [title(h, "h2", "2xl"), faqList(items)], { top: 72, align: "start", label: h }),
    ),
    visit(t, "pop"),
  ],
  b: (t) => [
    cols("tint", 2, [stack([title("How can we help?", "h1", "3xl"), body("Find a quick answer here, or write to us if yours is missing."), btn("Contact us", "/pages/contact", "tint")], { gap: 24 }), pic(t, "story", `Illustration: ${t.copy.tiles[1][0].toLowerCase()}`, { aspect: "4:3", lazy: false })], { top: 64, label: "Intro" }),
    ...([[`About our ${t.sells.toLowerCase()}`, t.copy.faq], ["Ordering", ORDERING], ["Delivery and returns", DELIVERY]] as [string, [string, string][]][]).map(([h, items], i) =>
      band("paper", [title(h, "h2", "xl", "center"), faqList(items, 800)], { top: i ? 24 : 72, bottom: i === 2 ? 88 : 24, label: h }),
    ),
    news(t, "deep"),
  ],
};

const TO_DOOR: [string, string][] = [
  ["You order", "Delivery options and their price are shown at checkout, before you pay."],
  ["We pack", "You can still cancel from My orders until the order ships."],
  ["It's on the way", "Follow the status and tracking from your account."],
];
const BACK: [string, string][] = [
  ["Find your order", "Open the returns page and enter your order number and email."],
  ["Choose the items", "Pick what you're sending back and tell us why."],
  ["We take it from there", "We review the request and email you the next step."],
];
const returnsClose = (t: TemplateSpec, s: Surface) => close(t, s, { title: "Need to send something back?", text: "Have your order number and email ready. The page tells you if your order can still be returned.", cta: "Start a return" }, "/returns");
const SHIPPING: Record<TemplateSpec["help"], (t: TemplateSpec) => Block[]> = {
  a: (t) => [
    band("tint", [title("Shipping and returns", "h1", "3xl"), body("How your order gets to you, and how to send something back.", { width: "wide" })], { top: 88, label: "Intro" }),
    ...steps("paper", "From cart to door", TO_DOOR),
    ...steps("tint", "Sending something back", BACK),
    returnsClose(t, "deep"),
  ],
  b: (t) => [
    band("deep", [title("Shipping and returns", "h1", "3xl", "center"), body("How your order gets to you, and how to send something back.", { align: "center" }), row([btn("Track an order", "/account/orders", "deep"), btn("Start a return", "/returns", "deep")])], { top: 88, label: "Intro" }),
    ...([["From cart to door", TO_DOOR], ["Sending something back", BACK]] as [string, [string, string][]][]).map(([h, items], i) =>
      cols(i ? "tint" : "paper", 2, [title(h, "h2", "2xl"), n("Timeline", { heading: "", items: items.map(([a, b]) => ({ label: "", title: a, text: b })) })], { align: "start", label: h }),
    ),
    band("paper", [title("Delivery questions", "h2", "xl", "center"), faqList(DELIVERY, 800)], { top: 72, label: "Questions" }),
    visit(t, "pop"),
  ],
};

export function buildPage(t: TemplateSpec, page: TemplatePage): Block[] {
  switch (page) {
    case "home":
      return [...hero(t), ...t.home.flatMap((k) => section(t, k))];
    case "about":
      return ABOUT[t.about](t);
    case "contact":
      return CONTACT[t.contact](t);
    case "faq":
      return FAQS[t.help](t);
    case "shipping-returns":
      return SHIPPING[t.help](t);
  }
}
