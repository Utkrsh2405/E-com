import Script from "next/script";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

const RE = {
  pixel: /^[0-9]{5,20}$/,
  ga4: /^G-[A-Z0-9]{6,12}$/,
  ads: /^AW-[0-9]{6,12}$/,
  label: /^[A-Za-z0-9_-]{6,40}$/,
  clarity: /^[a-z0-9]{6,20}$/,
};
const MASKING = ["balanced", "strict", "relaxed"] as const;

async function loadAdsRows(): Promise<{ provider: string; category: string; settingsJson: unknown }[]> {
  "use cache";
  cacheTag("ads-config");
  cacheLife("minutes");
  // Non-secret settings only (ids, flags). Clarity lives in category ANALYTICS.
  return db.integrationConfig.findMany({
    where: { isActive: true, OR: [{ category: "ADS" }, { category: "ANALYTICS", provider: "clarity" }] },
    select: { provider: true, category: true, settingsJson: true },
  });
}

/**
 * Server component. Reads only non-secret settings of ACTIVE ADS integrations and renders a consent-gated loader.
 * Libraries load only if cookie consent_marketing=1 (and not Do-Not-Track); otherwise they load when a
 * "consent:marketing" event is dispatched on window after the user opts in (see announceMarketingConsent).
 */
export default async function TrackingScripts() {
  let rows: { provider: string; category: string; settingsJson: unknown }[] = [];
  try {
    rows = await loadAdsRows();
  } catch {
    return null;
  }
  const s = (p: string, c = "ADS") => (rows.find((r) => r.provider === p && r.category === c)?.settingsJson as Record<string, unknown> | null) ?? null;

  const metaRaw = String(s("meta")?.pixel_id ?? "");
  const ga4Raw = String(s("ga4")?.measurement_id ?? "");
  const ga = s("google_ads");
  let adsRaw = String(ga?.conversion_id ?? "");
  if (/^[0-9]{6,12}$/.test(adsRaw)) adsRaw = `AW-${adsRaw}`;
  const labelRaw = String(ga?.purchase_label ?? "");

  const pixel = RE.pixel.test(metaRaw) ? metaRaw : null;
  const ga4 = RE.ga4.test(ga4Raw) ? ga4Raw : null;
  const ads = RE.ads.test(adsRaw) ? adsRaw : null;
  const label = ads && RE.label.test(labelRaw) ? labelRaw : null;
  const enhanced = ga?.enhanced_conversions === "on";

  const cl = s("clarity", "ANALYTICS");
  const clarityRaw = String(cl?.project_id ?? "");
  const clarityId = RE.clarity.test(clarityRaw) ? clarityRaw : null;
  const maskRaw = String(cl?.masking ?? "balanced");
  const masking = (MASKING as readonly string[]).includes(maskRaw) ? maskRaw : "balanced";
  const clarityNeedsConsent = cl?.requireConsent !== "false"; // default: consent required

  if (!pixel && !ga4 && !ads && !clarityId) return null;

  // Every interpolated value passed a strict regex above; JSON.stringify emits quoted literals.
  const cfg = JSON.stringify({ pixel, ga4, ads, adsSendTo: ads && label ? `${ads}/${label}` : null, enhanced, clarity: clarityId, masking, clarityConsent: clarityNeedsConsent });

  const code = `(function(){
var C=${cfg};
window.__trk={meta:!!C.pixel,ga4:C.ga4||undefined,adsSendTo:C.adsSendTo||undefined};
var loaded=false;
function dnt(){try{return navigator.doNotTrack==="1"||window.doNotTrack==="1";}catch(e){return false;}}
function ok(){try{return /(?:^|;\\s*)consent_marketing=1(?:;|$)/.test(document.cookie)&&navigator.doNotTrack!=="1"&&window.doNotTrack!=="1";}catch(e){return false;}}
function load(){
if(loaded||!ok())return;loaded=true;
if(C.pixel){
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
fbq("init",C.pixel);fbq("track","PageView");
}
if(C.ga4||C.ads){
window.dataLayer=window.dataLayer||[];
window.gtag=function(){window.dataLayer.push(arguments);};
gtag("js",new Date());
if(C.ga4)gtag("config",C.ga4);
if(C.ads)gtag("config",C.ads,C.enhanced?{allow_enhanced_conversions:true}:{});
var g=document.createElement("script");g.async=true;g.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(C.ga4||C.ads);document.head.appendChild(g);
}
}
// Microsoft Clarity. Strict masking sets the documented data-clarity-mask attribute on <html> (masks all content);
// balanced/relaxed rely on Clarity's default masking of sensitive inputs (further tuning is in the Clarity dashboard).
var clarityLoaded=false;
function loadClarity(){
if(!C.clarity||clarityLoaded||dnt())return;
if(C.clarityConsent&&!ok())return;
clarityLoaded=true;
if(C.masking==="strict"){try{document.documentElement.setAttribute("data-clarity-mask","True");}catch(e){}}
(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",C.clarity);
if(C.clarityConsent){try{window.clarity("consent");}catch(e){}}
}
function loadAll(){load();loadClarity();}
loadAll();
window.addEventListener("consent:marketing",loadAll);
})();`;

  return (
    <Script id="marketing-loader" strategy="afterInteractive">
      {code}
    </Script>
  );
}
