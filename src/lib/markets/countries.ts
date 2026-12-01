// Static country reference data (ISO 3166-1 alpha-2). Pure module: safe for server and client bundles.
// Table format per row: ISO2|Name|default ISO 4217 currency|dial code (without +).

export type Country = { iso2: string; name: string; currency: string; dial: string; flag: string };

const RAW = `AF|Afghanistan|AFN|93
AX|Aland Islands|EUR|358
AL|Albania|ALL|355
DZ|Algeria|DZD|213
AS|American Samoa|USD|1684
AD|Andorra|EUR|376
AO|Angola|AOA|244
AI|Anguilla|XCD|1264
AG|Antigua and Barbuda|XCD|1268
AR|Argentina|ARS|54
AM|Armenia|AMD|374
AW|Aruba|AWG|297
AU|Australia|AUD|61
AT|Austria|EUR|43
AZ|Azerbaijan|AZN|994
BS|Bahamas|BSD|1242
BH|Bahrain|BHD|973
BD|Bangladesh|BDT|880
BB|Barbados|BBD|1246
BY|Belarus|BYN|375
BE|Belgium|EUR|32
BZ|Belize|BZD|501
BJ|Benin|XOF|229
BM|Bermuda|BMD|1441
BT|Bhutan|BTN|975
BO|Bolivia|BOB|591
BA|Bosnia and Herzegovina|BAM|387
BW|Botswana|BWP|267
BR|Brazil|BRL|55
IO|British Indian Ocean Territory|USD|246
VG|British Virgin Islands|USD|1284
BN|Brunei|BND|673
BG|Bulgaria|EUR|359
BF|Burkina Faso|XOF|226
BI|Burundi|BIF|257
KH|Cambodia|KHR|855
CM|Cameroon|XAF|237
CA|Canada|CAD|1
CV|Cape Verde|CVE|238
KY|Cayman Islands|KYD|1345
CF|Central African Republic|XAF|236
TD|Chad|XAF|235
CL|Chile|CLP|56
CN|China|CNY|86
CO|Colombia|COP|57
KM|Comoros|KMF|269
CG|Congo|XAF|242
CD|Congo (DRC)|CDF|243
CK|Cook Islands|NZD|682
CR|Costa Rica|CRC|506
CI|Cote d'Ivoire|XOF|225
HR|Croatia|EUR|385
CU|Cuba|CUP|53
CW|Curacao|ANG|599
CY|Cyprus|EUR|357
CZ|Czechia|CZK|420
DK|Denmark|DKK|45
DJ|Djibouti|DJF|253
DM|Dominica|XCD|1767
DO|Dominican Republic|DOP|1809
EC|Ecuador|USD|593
EG|Egypt|EGP|20
SV|El Salvador|USD|503
GQ|Equatorial Guinea|XAF|240
ER|Eritrea|ERN|291
EE|Estonia|EUR|372
SZ|Eswatini|SZL|268
ET|Ethiopia|ETB|251
FK|Falkland Islands|FKP|500
FO|Faroe Islands|DKK|298
FJ|Fiji|FJD|679
FI|Finland|EUR|358
FR|France|EUR|33
GF|French Guiana|EUR|594
PF|French Polynesia|XPF|689
GA|Gabon|XAF|241
GM|Gambia|GMD|220
GE|Georgia|GEL|995
DE|Germany|EUR|49
GH|Ghana|GHS|233
GI|Gibraltar|GIP|350
GR|Greece|EUR|30
GL|Greenland|DKK|299
GD|Grenada|XCD|1473
GP|Guadeloupe|EUR|590
GU|Guam|USD|1671
GT|Guatemala|GTQ|502
GG|Guernsey|GBP|44
GN|Guinea|GNF|224
GW|Guinea-Bissau|XOF|245
GY|Guyana|GYD|592
HT|Haiti|HTG|509
HN|Honduras|HNL|504
HK|Hong Kong|HKD|852
HU|Hungary|HUF|36
IS|Iceland|ISK|354
IN|India|INR|91
ID|Indonesia|IDR|62
IQ|Iraq|IQD|964
IE|Ireland|EUR|353
IM|Isle of Man|GBP|44
IL|Israel|ILS|972
IT|Italy|EUR|39
JM|Jamaica|JMD|1876
JP|Japan|JPY|81
JE|Jersey|GBP|44
JO|Jordan|JOD|962
KZ|Kazakhstan|KZT|7
KE|Kenya|KES|254
KI|Kiribati|AUD|686
XK|Kosovo|EUR|383
KW|Kuwait|KWD|965
KG|Kyrgyzstan|KGS|996
LA|Laos|LAK|856
LV|Latvia|EUR|371
LB|Lebanon|LBP|961
LS|Lesotho|LSL|266
LR|Liberia|LRD|231
LY|Libya|LYD|218
LI|Liechtenstein|CHF|423
LT|Lithuania|EUR|370
LU|Luxembourg|EUR|352
MO|Macao|MOP|853
MG|Madagascar|MGA|261
MW|Malawi|MWK|265
MY|Malaysia|MYR|60
MV|Maldives|MVR|960
ML|Mali|XOF|223
MT|Malta|EUR|356
MH|Marshall Islands|USD|692
MQ|Martinique|EUR|596
MR|Mauritania|MRU|222
MU|Mauritius|MUR|230
YT|Mayotte|EUR|262
MX|Mexico|MXN|52
FM|Micronesia|USD|691
MD|Moldova|MDL|373
MC|Monaco|EUR|377
MN|Mongolia|MNT|976
ME|Montenegro|EUR|382
MS|Montserrat|XCD|1664
MA|Morocco|MAD|212
MZ|Mozambique|MZN|258
MM|Myanmar|MMK|95
NA|Namibia|NAD|264
NR|Nauru|AUD|674
NP|Nepal|NPR|977
NL|Netherlands|EUR|31
NC|New Caledonia|XPF|687
NZ|New Zealand|NZD|64
NI|Nicaragua|NIO|505
NE|Niger|XOF|227
NG|Nigeria|NGN|234
NU|Niue|NZD|683
NF|Norfolk Island|AUD|672
MK|North Macedonia|MKD|389
MP|Northern Mariana Islands|USD|1670
NO|Norway|NOK|47
OM|Oman|OMR|968
PK|Pakistan|PKR|92
PW|Palau|USD|680
PS|Palestine|ILS|970
PA|Panama|PAB|507
PG|Papua New Guinea|PGK|675
PY|Paraguay|PYG|595
PE|Peru|PEN|51
PH|Philippines|PHP|63
PL|Poland|PLN|48
PT|Portugal|EUR|351
PR|Puerto Rico|USD|1787
QA|Qatar|QAR|974
RE|Reunion|EUR|262
RO|Romania|RON|40
RU|Russia|RUB|7
RW|Rwanda|RWF|250
BL|Saint Barthelemy|EUR|590
SH|Saint Helena|SHP|290
KN|Saint Kitts and Nevis|XCD|1869
LC|Saint Lucia|XCD|1758
MF|Saint Martin|EUR|590
PM|Saint Pierre and Miquelon|EUR|508
VC|Saint Vincent and the Grenadines|XCD|1784
WS|Samoa|WST|685
SM|San Marino|EUR|378
ST|Sao Tome and Principe|STN|239
SA|Saudi Arabia|SAR|966
SN|Senegal|XOF|221
RS|Serbia|RSD|381
SC|Seychelles|SCR|248
SL|Sierra Leone|SLE|232
SG|Singapore|SGD|65
SX|Sint Maarten|ANG|1721
SK|Slovakia|EUR|421
SI|Slovenia|EUR|386
SB|Solomon Islands|SBD|677
SO|Somalia|SOS|252
ZA|South Africa|ZAR|27
KR|South Korea|KRW|82
SS|South Sudan|SSP|211
ES|Spain|EUR|34
LK|Sri Lanka|LKR|94
SD|Sudan|SDG|249
SR|Suriname|SRD|597
SE|Sweden|SEK|46
CH|Switzerland|CHF|41
TW|Taiwan|TWD|886
TJ|Tajikistan|TJS|992
TZ|Tanzania|TZS|255
TH|Thailand|THB|66
TL|Timor-Leste|USD|670
TG|Togo|XOF|228
TO|Tonga|TOP|676
TT|Trinidad and Tobago|TTD|1868
TN|Tunisia|TND|216
TR|Turkey|TRY|90
TM|Turkmenistan|TMT|993
TC|Turks and Caicos Islands|USD|1649
TV|Tuvalu|AUD|688
UG|Uganda|UGX|256
UA|Ukraine|UAH|380
AE|United Arab Emirates|AED|971
GB|United Kingdom|GBP|44
US|United States|USD|1
UY|Uruguay|UYU|598
UZ|Uzbekistan|UZS|998
VU|Vanuatu|VUV|678
VA|Vatican City|EUR|379
VE|Venezuela|VES|58
VN|Vietnam|VND|84
VI|US Virgin Islands|USD|1340
WF|Wallis and Futuna|XPF|681
EH|Western Sahara|MAD|212
YE|Yemen|YER|967
ZM|Zambia|ZMW|260
ZW|Zimbabwe|USD|263`;

/** ISO2 -> regional-indicator flag emoji. Returns "" for non ISO2 input. */
export function flagEmoji(iso2: string): string {
  if (!/^[A-Z]{2}$/.test(iso2)) return "";
  return String.fromCodePoint(...[...iso2].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

export const COUNTRIES: readonly Country[] = RAW.split("\n").map((line) => {
  const [iso2, name, currency, dial] = line.split("|");
  return { iso2, name, currency, dial, flag: flagEmoji(iso2) };
});

const BY_ISO = new Map(COUNTRIES.map((c) => [c.iso2, c]));

export function getCountry(iso2: string | null | undefined): Country | undefined {
  return iso2 ? BY_ISO.get(iso2.toUpperCase()) : undefined;
}
export function isCountryCode(v: unknown): v is string {
  return typeof v === "string" && BY_ISO.has(v);
}
export function countryName(iso2: string): string {
  return BY_ISO.get(iso2)?.name ?? iso2;
}

/** ISO 4217 codes offered in the admin currency select (derived from country defaults). */
export const CURRENCY_CODES: readonly string[] = [...new Set(COUNTRIES.map((c) => c.currency))].sort();

export const INDIAN_STATES: readonly { code: string; name: string; gstCode: string }[] = [
  { code: "AN", name: "Andaman and Nicobar Islands", gstCode: "35" },
  { code: "AP", name: "Andhra Pradesh", gstCode: "37" },
  { code: "AR", name: "Arunachal Pradesh", gstCode: "12" },
  { code: "AS", name: "Assam", gstCode: "18" },
  { code: "BR", name: "Bihar", gstCode: "10" },
  { code: "CH", name: "Chandigarh", gstCode: "04" },
  { code: "CT", name: "Chhattisgarh", gstCode: "22" },
  { code: "DN", name: "Dadra and Nagar Haveli and Daman and Diu", gstCode: "26" },
  { code: "DL", name: "Delhi", gstCode: "07" },
  { code: "GA", name: "Goa", gstCode: "30" },
  { code: "GJ", name: "Gujarat", gstCode: "24" },
  { code: "HR", name: "Haryana", gstCode: "06" },
  { code: "HP", name: "Himachal Pradesh", gstCode: "02" },
  { code: "JK", name: "Jammu and Kashmir", gstCode: "01" },
  { code: "JH", name: "Jharkhand", gstCode: "20" },
  { code: "KA", name: "Karnataka", gstCode: "29" },
  { code: "KL", name: "Kerala", gstCode: "32" },
  { code: "LA", name: "Ladakh", gstCode: "38" },
  { code: "LD", name: "Lakshadweep", gstCode: "31" },
  { code: "MP", name: "Madhya Pradesh", gstCode: "23" },
  { code: "MH", name: "Maharashtra", gstCode: "27" },
  { code: "MN", name: "Manipur", gstCode: "14" },
  { code: "ML", name: "Meghalaya", gstCode: "17" },
  { code: "MZ", name: "Mizoram", gstCode: "15" },
  { code: "NL", name: "Nagaland", gstCode: "13" },
  { code: "OR", name: "Odisha", gstCode: "21" },
  { code: "PY", name: "Puducherry", gstCode: "34" },
  { code: "PB", name: "Punjab", gstCode: "03" },
  { code: "RJ", name: "Rajasthan", gstCode: "08" },
  { code: "SK", name: "Sikkim", gstCode: "11" },
  { code: "TN", name: "Tamil Nadu", gstCode: "33" },
  { code: "TG", name: "Telangana", gstCode: "36" },
  { code: "TR", name: "Tripura", gstCode: "16" },
  { code: "UP", name: "Uttar Pradesh", gstCode: "09" },
  { code: "UT", name: "Uttarakhand", gstCode: "05" },
  { code: "WB", name: "West Bengal", gstCode: "19" },
];
