import type { CountryPost } from "./countryStatus";

/** An amount of money written in a post, e.g. "USD $1.2 million" → { currency: "USD", amount: 1200000 } */
export type MoneyMention = { currency: string; amount: number };

/** Currency for a mention whose only marker is "$" or "dollars": the post does not say which dollar. */
export const UNSTATED_DOLLAR = "$";

const CODES = "USD|AUD|NZD|FJD|EUR|GBP|JPY|CNY|TOP|WST|VUV|SBD|PGK|XPF";
// "TOP" before a number is too often the English word in all-caps headlines ("TOP 10"), so the
// pa'anga code only counts after the number or as "TOP$"
const CODES_BEFORE = CODES.replace("|TOP", "");

// Longest first, so "US$" is not read as a bare "$"
const SYMBOLS: Record<string, string> = {
  TOP$: "TOP",
  US$: "USD",
  AU$: "AUD",
  A$: "AUD",
  NZ$: "NZD",
  FJ$: "FJD",
  F$: "FJD",
  SI$: "SBD",
  WS$: "WST",
  T$: "TOP",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  $: UNSTATED_DOLLAR,
};

// Words written after the number; matched without regard to case
const WORDS: [RegExp, string][] = [
  [/^us\s+dollars?$/i, "USD"],
  [/^euros?$/i, "EUR"],
  [/^pa['ʻ’]?anga$/i, "TOP"],
  [/^tala$/i, "WST"],
  [/^vatu$/i, "VUV"],
  [/^kina$/i, "PGK"],
  [/^dollars?$/i, UNSTATED_DOLLAR],
];

// Tongan "miliona" sits beside the English scale words because posts are often bilingual
const SCALES: [RegExp, number][] = [
  [/^(?:billion|bn)$/i, 1e9],
  [/^(?:million|miliona|m)$/i, 1e6],
  [/^(?:thousand|k)$/i, 1e3],
];

const escape = (text: string) => text.replace(/[$.*+?()[\]{}|^\\]/g, "\\$&");
const symbolPattern = Object.keys(SYMBOLS).map(escape).join("|");
const wordPattern =
  "(?:[Uu][Ss]\\s+)?[Dd]ollars?|[Ee]uros?|[Pp]a['ʻ’]?anga|[Tt]ala|[Vv]atu|[Kk]ina";

// [code] [symbol] number [scale] [code or word]; at least one currency marker is required (checked below)
const MONEY = new RegExp(
  `(?:\\b(${CODES_BEFORE})\\s*)?(${symbolPattern})?\\s?` +
    `(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)` +
    `(?:\\s*(billion|bn|million|miliona|thousand|[mMkK])\\b)?` +
    `(?:\\s*\\b(${CODES}|${wordPattern})\\b)?`,
  "g",
);

const lookup = <T>(table: [RegExp, T][], text: string) =>
  table.find(([pattern]) => pattern.test(text))?.[1];

/**
 * Amounts of money a post mentions, each once. A bilingual post states every amount twice, so
 * repeats are dropped, as is a bare "$" amount that the post also gives with a named currency.
 */
export function moneyIn(text: string): MoneyMention[] {
  // Facebook posts often use mathematical bold letters and digits, which NFKC turns into ASCII
  const plain = text.normalize("NFKC");
  const found = new Map<string, MoneyMention>();
  for (const [, code, symbol, number, scale, after] of plain.matchAll(MONEY)) {
    if (!code && !symbol && !after) continue;
    const named = code ?? (after && /^[A-Z]{3}$/.test(after) ? after : undefined);
    const fromSymbol = symbol ? SYMBOLS[symbol] : undefined;
    const fromWord = after ? lookup(WORDS, after) : undefined;
    // A named currency wins over "$" in "USD $7,374"
    const currency =
      named ??
      (fromSymbol && fromSymbol !== UNSTATED_DOLLAR ? fromSymbol : undefined) ??
      (fromWord && fromWord !== UNSTATED_DOLLAR ? fromWord : undefined) ??
      UNSTATED_DOLLAR;
    const amount = Number(number.replaceAll(",", "")) * (scale ? (lookup(SCALES, scale) ?? 1) : 1);
    if (!(amount > 0)) continue;
    found.set(`${currency} ${amount}`, { currency, amount });
  }
  const mentions = [...found.values()];
  return mentions.filter(
    (mention) =>
      mention.currency !== UNSTATED_DOLLAR ||
      !mentions.some(
        (other) => other.currency !== UNSTATED_DOLLAR && other.amount === mention.amount,
      ),
  );
}

export type SupportTotal = {
  currency: string;
  total: number;
  /** Each amount added into the total, in post order */
  amounts: number[];
  postIds: number[];
};

/** Amounts below this, in any currency, are prices and fees rather than support, so are left out */
export const MIN_SUPPORT_AMOUNT = 1000;

/** The amounts in a post that count as support: those of MIN_SUPPORT_AMOUNT or more */
export const supportIn = (text: string) =>
  moneyIn(text).filter(({ amount }) => amount >= MIN_SUPPORT_AMOUNT);

/** The same for every post with the same text: such posts are one announcement posted again */
const announcementKey = (text: string) => text.normalize("NFKC").replace(/\s+/g, " ").trim();

/**
 * Ids of posts whose text an earlier post in the list already has. supportTotals leaves their
 * amounts out, so the posts list marks them as not added again.
 */
export function repeatedPostIds(posts: CountryPost[]): Set<number> {
  const seenTexts = new Set<string>();
  const repeats = new Set<number>();
  for (const post of posts) {
    const key = announcementKey(post.text);
    if (seenTexts.has(key)) repeats.add(post.id);
    seenTexts.add(key);
  }
  return repeats;
}

/**
 * Money mentioned across posts, totalled per currency, largest total first. Posts with the same
 * text are the same announcement posted again, so they are counted once. Amounts under
 * MIN_SUPPORT_AMOUNT are not counted.
 */
export function supportTotals(posts: CountryPost[]): SupportTotal[] {
  const seenTexts = new Set<string>();
  const totals = new Map<string, SupportTotal>();
  for (const post of posts) {
    const textKey = announcementKey(post.text);
    if (seenTexts.has(textKey)) continue;
    seenTexts.add(textKey);
    for (const { currency, amount } of supportIn(post.text)) {
      const row = totals.get(currency) ?? { currency, total: 0, amounts: [], postIds: [] };
      row.total += amount;
      row.amounts.push(amount);
      if (!row.postIds.includes(post.id)) row.postIds.push(post.id);
      totals.set(currency, row);
    }
  }
  return [...totals.values()].sort(
    (a, b) =>
      Number(a.currency === UNSTATED_DOLLAR) - Number(b.currency === UNSTATED_DOLLAR) ||
      b.total - a.total,
  );
}

/** 1207374 → "1,207,374"; 4741.3 → "4,741.30" */
export const formatAmount = (amount: number) =>
  amount.toLocaleString(
    "en-US",
    Number.isInteger(amount) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  );

/** "USD 1,207,374", or "$4,741.30" when the post does not name the dollar */
export const formatMoney = (currency: string, amount: number) =>
  currency === UNSTATED_DOLLAR ? `$${formatAmount(amount)}` : `${currency} ${formatAmount(amount)}`;
