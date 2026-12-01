// Offline India PIN -> state lookup using the first 2-3 digits (longest prefix wins). Approximate by design:
// a handful of border pincodes can belong to a neighbouring state; the checkout form should let customers correct it.

const MAP: Record<string, string> = {};
const add = (state: string, ...prefixes: string[]) => {
  for (const p of prefixes) MAP[p] = state;
};
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

add("Delhi", "11");
add("Haryana", "12", "13");
add("Punjab", "14", "15", "16");
add("Chandigarh", "160");
add("Himachal Pradesh", "17");
add("Jammu and Kashmir", "18", "19");
add("Ladakh", "194");
add("Uttar Pradesh", ...range(20, 28));
add("Uttarakhand", "244", "246", "247", "248", "249", "262", "263");
add("Rajasthan", ...range(30, 34));
add("Gujarat", ...range(36, 39));
add("Maharashtra", ...range(40, 44));
add("Goa", "403");
add("Madhya Pradesh", ...range(45, 48));
add("Chhattisgarh", "49");
add("Telangana", "50");
add("Andhra Pradesh", "51", "52", "53");
add("Karnataka", ...range(56, 59));
add("Tamil Nadu", ...range(60, 64));
add("Puducherry", "605");
add("Kerala", ...range(67, 69));
add("West Bengal", ...range(70, 74));
add("Sikkim", "737");
add("Andaman and Nicobar Islands", "744");
add("Odisha", ...range(75, 77));
add("Assam", "78");
add("Arunachal Pradesh", "790", "791", "792");
add("Meghalaya", "793", "794");
add("Manipur", "795");
add("Mizoram", "796");
add("Nagaland", "797", "798");
add("Tripura", "799");
add("Bihar", ...range(80, 85));
add("Jharkhand", "814", "815", "816", ...range(825, 835));

/** Valid Indian PIN: 6 digits, first digit 1-9. */
export function isValidPincode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

/** Returns the state/UT name for a PIN, or null when the format is invalid or the prefix is unknown. */
export function lookupState(pincode: string): string | null {
  const pin = pincode.replace(/\s+/g, "");
  if (!isValidPincode(pin)) return null;
  return MAP[pin.slice(0, 3)] ?? MAP[pin.slice(0, 2)] ?? null;
}
