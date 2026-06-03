import type { Category, ParsedTransaction, SubscriptionType } from "./types";

// Rule-based categorizer. Order matters: more specific rules first. Each rule
// is `[category, regex_against_lowercased_text]`. We test against the merchant
// AND the raw description so things like "Recurring Card Purchase ..." still
// match subscription rules.

type Rule = { category: Category; pattern: RegExp };

const RULES: Rule[] = [
  // Transfers / income — checked first so we don't accidentally categorize
  // peer Zelles as dining.
  { category: "Income", pattern: /chips credit|incoming wire|wire transfer in|payroll|direct dep/i },
  { category: "Transfers", pattern: /zelle payment|wire transfer|chase\s+savings|transfer to|transfer from/i },

  // Education / tuition (checked early so e.g. CMU tuition doesn't get caught by "post office")
  { category: "Education", pattern: /\bcarnegie mellon\b|\bcmu\b|\btuition\b|\buniversity\b|\bcollege\b|\bstud(?:ent)? acct\b|\bjobright\b|\blinkedin learning\b|\bcoursera\b|\budemy\b|\bedx\b/i },

  // Subscriptions
  { category: "Subscriptions", pattern: /^recurring card purchase|\bnetflix\b|\bsling tv\b|\bspotify\b|\bhulu\b|\bdisney\b|\bappletv|\bappletv\+|\bapple\s+(?:music|tv)\b|\bclaude\.ai\b|\banthropic\b|\bopenai\b|\bchatgpt\b|\baws\b|\bgoogle\s+(?:storage|cloud|workspace)\b|\bicloud\b|\bdropbox\b|\bnotion\b|\b1password\b|\blastpass\b|\bnytimes\b|\bnyt\b|\bwsj\b|\bsubstack\b|\bpatreon\b|\bgithub\b|\bvercel\b|\bonepeloton\b|\bmasterclass\b|\bclassdojo\b|\btogether computer\b|\btogether\.ai\b/i },

  // Cash / ATM
  { category: "Cash & ATM", pattern: /\batm\b|atm withdraw|non.?chase atm|cash withdrawal/i },

  // Coffee / tea / boba (specific names — checked before broad "Dining" so cafes don't get pulled into dining)
  { category: "Coffee", pattern: /\bstarbucks\b|coffee|caf[eé]\b|\bespresso\b|\blatte\b|\bmatcha\b|\bgong cha\b|\bmeetcha\b|\byifang\b|\bboba\b|\btea\s|\b\s+tea\b|\bzombierunner\b|\bcommonplace\b|\bberry fresh\b|\bafters cafe\b|\b61c\b|\breveille\b|\brivian cafe\b|\brivan\b|\bbarron park\b|\bada's cafe\b|\bhappy donuts\b|\bbunny bakes\b|\ballegro hearth\b|\bdunkin\b|\bkung fu tea\b|\bwaffee\b|\bwafels\b/i },

  // Alcohol (specific — wines, liquor stores, tequila bars)
  { category: "Alcohol", pattern: /\bwine\b|\bspirits\b|\bliquor\b|\btequila\b|\bbrewery\b|\bbrewing\b|\bvineyard\b|\bbar\s*&|\bsmoke shop\b|\bvape\b|\bvapors?\b/i },

  // Groceries
  { category: "Groceries", pattern: /\baldi\b|\bgiant.?eagle\b|\bmarket district\b|\btrader joe\b|\bsafeway\b|\bwhole foods\b|\bsprouts\b|\bcostco\b|\bsam'?s club\b|\bkroger\b|\bwegmans\b|\binstacart\b|\bgopuff\b|\bh.?e.?b\b|\bmorton williams\b|\blincoln market\b|\bgroceries?\b/i },

  // Dining (broad — restaurants, fast food, bakeries)
  { category: "Dining", pattern: /\brestaurant\b|\bpizza\b|\bpizzeria\b|\bdiner\b|\bsubway\b|\bmcdonalds?\b|\bchipotle\b|\bchick.?fil.?a\b|\bjimmy johns\b|\btaqueria\b|\btst\*|\bburger\b|\bsushi\b|\bramen\b|\bbbq\b|\bthai\b|\bpho\b|\bbakery\b|\bbakehouse\b|\bgrill\b|\bgrills\b|\bgrullense\b|\bdonuts?\b|\bjuice\b|\bchipotle\b|\bpanda\b|\bchicken\b|\bdeli\b|\bkitchen\b|\bgrubhub\b|\buber.?eats\b|\bdoordash\b|\bpostmates\b|\bcaviar\b|\bin.?n.?out\b|\bshawarma\b|\bgreek\b|\bhawaiian\b|\bmediterranean\b|\bnapoli|\bbwi peri\b|\bcoldstone\b|\bichicken\b|\bchicken gs\b|\bkitelee\b|\bhongkong\b|\bzareen|\bzareens?\b|\bepicurean\b|\bfanoos\b|\bfoodieland\b|\bportside\b|\bfreshii\b|\beats?\b|\bcrab station\b|\bmcd\b|\bkfc\b|\bwendy|\btaco bell|\bstarbird\b|\burban tap\b|\bgreen pepper\b|\bdessert\b|\bperi.?peri\b|\bpusadees\b|\bearthbar\b|\bturkish kabob\b|\braising canes\b|\bshake shack\b|\bfive guys\b|\bcrepes\b|\bbonjourcrepes\b|\bcasa del tequila\b|\bbecks\b|\bnayax\b|\bwawa\b|\b7.?eleven\b|\bsheetz\b|\bquiktrip\b|\bricebal|\bdogg.?n\b|\bspo\*bonjour\b|\bbjs?\b|\bibhouse\b|\bibcrowd|\bichoyster|\bhuh\b|\bkabob\b|\bibz\b|\bwafels\b|\bfresh|\bbrew\b/i },

  // Transport (rideshare, transit, gas)
  { category: "Transport", pattern: /\buber technologies|uber \*gopuff|\buber\s|\blyft\b|\bsfmta\b|\bbart\b|\bmuni\b|\bcaltrain\b|\bamtrak\b|\bportauthority\b|\bport authority\b|\bmta\b|\bnyct\b|\bnyc paygo\b|\bpaygo\b|\bgas station\b|\bgasoline\b|\bshell\b|\bchevron\b|\bexxon\b|\barco\b|\bmobil\b|\bbp gas\b|\b76 gas\b|\bspeedway\b|\bparking\b|\bpayrange\b/i },

  // Travel (airlines, hotels, airfare)
  { category: "Travel", pattern: /\bsouthwes|\bairlines?\b|\bdelta\b|\bunited\b|\bamerican air|\bjetblue\b|\bspirit\b|\bfrontier\b|\balaska air|\bairbnb\b|\bhilton\b|\bmarriott\b|\bhyatt\b|\bhotel\b|\bmotel\b|\bbooking\.com|\bexpedia\b|\bswa\*excs|\binflight\b|\bairport\b/i },

  // Bills & utilities
  { category: "Bills & Utilities", pattern: /\bcomcast\b|\bxfinity\b|\bspectrum\b|\bverizon\b|\bat&?t\b|\bt.?mobile\b|\binternet\b|\bphone\b|\bwireless\b|\belectric\b|\bgas company\b|\bppl electric\b|\bduquesne light\b|\bwater\b|\bsewer\b|\bwaste management\b|\bgarbage\b|\bgoogle o web id|\binst xfer google/i },

  // Rent / housing
  { category: "Rent & Housing", pattern: /\brent\b|\bnexus real estate\b|\bproperty\b|\blandlord\b|\brealty\b|\bapartments?\b|\bleasing\b/i },

  // Personal care / health
  { category: "Personal Care", pattern: /\bbarber\b|\bsalon\b|\bspa\b|\bnail\b|\bhaircut\b|\bmcguinn|\bsupercuts\b|\bgreat clips\b|\bfragrance\b|\bsephora\b|\bulta\b|\bcvs\b|\bwalgreens\b|\bbeauty\b/i },
  { category: "Health", pattern: /\bpharmacy\b|\bdoctor\b|\bdentist\b|\bclinic\b|\bhospital\b|\bmedical\b|\bdental\b|\bvision\b|\bgym\b|\bfitness\b|\byoga\b|\bcrossfit\b|\bpeloton\b|\bmovement\b/i },

  // Entertainment (museums, theaters, ticketing, gaming)
  { category: "Entertainment", pattern: /\bfandango\b|\bamc\b|\bregal\b|\bcinemark\b|\bmovie\b|\btheater\b|\btheatre\b|\bticketmaster\b|\bstubhub\b|\btcktweb\b|\belectricfeels\b|\bsteam\b|\bplaystation\b|\bxbox\b|\bnintendo\b|\bspotify\b|\btiqets\b|\bmuseum\b|\bmoma\b|\bdave\s*&\s*busters?\b|\bd&b\b|\bgallery\b|\bcomedy\b|\bclub\b/i },

  // Shopping (broad consumer purchases — vintage, jewelry, gifts)
  { category: "Shopping", pattern: /\bamazon\b|\bamzn\b|\btj maxx\b|\bmarshalls\b|\bwalmart\b|\btarget\b|\bbest buy\b|\bhome depot\b|\blowes\b|\bikea\b|\betsy\b|\bebay\b|\bnewegg\b|\bbookstore\b|\bkinokuniya\b|\buhaul\b|\bavalon exchange\b|\bvintage\b|\bjewels?\b|\bjewelry\b|\bgifts?\b|\bshein\b|\bebisu\b|\bnordstrom\b|\bmacy\b|\buniqlo\b|\bzara\b|\bh&m\b|\bscgift\b|\bayna\b/i },

  // Fees
  { category: "Fees", pattern: /\bfee\b|\bservice charge\b|\boverdraft\b|\binsufficient\b|\bnsf\b|\binterest charge\b/i },
];

export function autoCategorize(merchant: string, description: string): Category {
  const text = `${merchant} ${description}`.toLowerCase();
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.category;
  }
  return "Other";
}

// Sub-classifier for recurring/subscription charges. Used by the Signals
// dashboard to group "what kind of recurring spend is this?" (Netflix vs Claude
// vs AWS). Returns a SubscriptionType for any merchant; falls back to
// "Other Recurring" when nothing matches.
type SubRule = { type: SubscriptionType; pattern: RegExp };
const SUB_RULES: SubRule[] = [
  { type: "Streaming", pattern: /\bnetflix\b|\bhulu\b|\bdisney\+?\b|\bsling tv\b|\bappletv|\bapple\s+tv\b|\byoutube tv\b|\bhbo\b|\bmax\b|\bparamount\b|\bpeacock\b|\bspotify\b|\bapple\s+music\b|\btidal\b|\byoutube premium\b|\bpandora\b/i },
  { type: "AI & Dev Tools", pattern: /\bclaude\.ai\b|\banthropic\b|\bopenai\b|\bchatgpt\b|\bperplexity\b|\bcursor\b|\bgithub\b|\bgitlab\b|\bvercel\b|\bnetlify\b|\bheroku\b|\bjetbrains\b|\bpostman\b|\blinear\.app\b|\btogether computer\b|\btogether\.ai\b|\bhuggingface\b/i },
  { type: "Cloud & Storage", pattern: /\baws\b|\bamazon web services\b|\bgoogle cloud\b|\bgcp\b|\bazure\b|\bdigitalocean\b|\blinode\b|\bicloud\b|\bdropbox\b|\bgoogle\s+(?:storage|workspace|one)\b|\bbackblaze\b|\bonedrive\b/i },
  { type: "News & Reading", pattern: /\bnytimes\b|\bnyt\b|\bwsj\b|\bsubstack\b|\bmedium\b|\beconomist\b|\bnew yorker\b|\bbloomberg\b|\bft\.com\b|\bwashpost\b|\bguardian\b|\bkindle\b|\baudible\b/i },
  { type: "Fitness & Health", pattern: /\bpeloton\b|\bonepeloton\b|\bfitbit\b|\bwhoop\b|\boura\b|\bgym\b|\bclassdojo\b|\bclasspass\b|\bequinox\b|\bplanet fitness\b|\bla fitness\b|\byoga\b|\bcrossfit\b|\bmovement\b|\bheadspace\b|\bcalm\b/i },
  { type: "Productivity", pattern: /\bnotion\b|\bevernote\b|\b1password\b|\blastpass\b|\bbitwarden\b|\bobsidian\b|\btodoist\b|\bsuperhuman\b|\bgrammarly\b|\bcanva\b|\bfigma\b|\bmiro\b|\bairtable\b|\bzapier\b|\bjobright\b/i },
  { type: "Gaming", pattern: /\bsteam\b|\bplaystation\b|\bxbox\b|\bnintendo\b|\briot games\b|\bblizzard\b|\bea\s+games\b|\bsteam games\b|\bepic games\b/i },
];

export function classifySubscription(merchant: string, description: string): SubscriptionType {
  const text = `${merchant} ${description}`.toLowerCase();
  for (const rule of SUB_RULES) {
    if (rule.pattern.test(text)) return rule.type;
  }
  return "Other Recurring";
}

export function categorizeTxn(t: Pick<ParsedTransaction, "merchant" | "description" | "type" | "amount">): Category {
  // Type-driven shortcuts override pattern rules.
  switch (t.type) {
    case "zelle_in":
    case "zelle_out":
      return "Transfers";
    case "wire_in":
      return "Income";
    case "wire_out":
      return "Transfers";
    case "fee":
      return "Fees";
    case "recurring_card":
      return "Subscriptions";
    case "return":
      // Treat returns as the same category as the original purchase would be.
      return autoCategorize(t.merchant, t.description);
    default:
      return autoCategorize(t.merchant, t.description);
  }
}
