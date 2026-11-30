import type { Starter } from "./types";
import { announce, band, button, carousel, cta, features, gallery, heading, hero, imageText, products, testimonials } from "./helpers";

export const FASHION_STARTERS: Starter[] = [
  {
    id: "fashion-editorial",
    name: "Fashion: Editorial",
    description: "Big seasonal hero, new arrivals, a brand story and customer love.",
    niche: "fashion",
    kind: "home",
    accent: "#e08a6b",
    tags: ["fashion", "clothing", "editorial", "bold"],
    build: () => [
      announce("Free shipping on orders over 999 (edit this offer)"),
      hero({ heading: "Your brand name: the new season is here", sub: "Effortless pieces made to be worn on repeat. Replace this with your own tagline.", img: "hero-warm", alt: "Warm abstract fashion banner", ctas: [["Shop new arrivals", "/products"], ["Our story", "/pages/about"]], align: "left" }),
      band("none", [products("New arrivals", "4", 8), button("See everything", "/products", { buttonStyle: "outline", align: "center" })]),
      imageText({ img: "product-bag", alt: "Leather tote bag", title: "Made to last, made to love", body: "Tell shoppers why your clothes are different: the fabric, the fit, the people who make them. Two or three short sentences work best.", link: ["Read our story", "/pages/about"], side: "right" }),
      band("muted", [heading("Shop by collection", "h2", { align: "center" }), carousel("", 8)]),
      band("none", [testimonials("Loved by our customers", [["The fit is perfect and the fabric feels amazing.", "Customer name", "Verified buyer"], ["Fast delivery and beautiful packaging.", "Customer name", "Verified buyer"], ["My go-to store for gifts now.", "Customer name", "Verified buyer"]])]),
      cta("Join the club", "Get early access to new drops. Add your sign-up link below.", ["Create an account", "/account"], ["Browse the store", "/products"], "dark"),
    ],
  },
  {
    id: "fashion-lookbook",
    name: "Fashion: Lookbook",
    description: "Lighter layout built around a photo gallery and benefit icons.",
    niche: "fashion",
    kind: "home",
    accent: "#c2417a",
    tags: ["fashion", "lookbook", "gallery", "clean"],
    build: () => [
      hero({ heading: "Dress the way you feel", sub: "Your brand name. A short, friendly line about your style.", img: "hero-sunset", alt: "Sunset colored banner", ctas: [["Shop the collection", "/products"]], height: "medium" }),
      features("Why you will love it", [["truck", "Free delivery", "On orders over 999."], ["refresh", "Easy returns", "30 days, no questions asked."], ["shield", "Secure checkout", "Your details stay safe."]]),
      band("none", [gallery("The lookbook", [["product-bag", "Tote bag"], ["product-sneaker", "Sneakers"], ["portrait", "Portrait"], ["pattern-dots", "Pattern"], ["product-watch", "Watch"], ["product-bottle", "Accessory"]], 3, "1:1")], 48),
      band("secondary", [heading("Best sellers", "h2", { align: "center" }), products("", "3", 6)], 64),
      cta("Free shipping this week", "Use this space for your current offer.", ["Shop now", "/products"]),
    ],
  },
];
