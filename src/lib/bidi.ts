// Product names mix Arabic with an English product phrase. Inside a right-to-left
// page the bidi algorithm moves the battery count and splits the English phrase
// across lines, so the phrase is pulled out and shown as written —
// "6 Rack-mounted high-voltage Energy storage battery" — in the catalog, the
// quote table, the exported PDF and any pasted text.
const LRI = "\u2066"; // first strong isolate
const PDI = "\u2069"; // pop directional isolate

// One or more printable-ASCII tokens separated by spaces, e.g.
// "6 Rack-mounted high-voltage Energy storage battery 51.2"
const RUN = "[\\x21-\\x7E\\u00d7]+(?: +[\\x21-\\x7E\\u00d7]+)*";
const ALL_RUNS = new RegExp(RUN, "g");
const HAS_LETTER = /[A-Za-z]/;
const NUMBER = /^[0-9]+(?:[.,][0-9]+)?$/;

// A run's real phrase: the count and the words around it, without the stray
// punctuation left over from the Arabic text — e.g. the ")" of "(6بطاريات)" —
// and without a trailing bare number such as "51.2", which belongs to the
// Arabic unit that follows it.
const trimmed = (run: string) => {
  const tokens = run.split(" ");
  let lastWord = -1;
  tokens.forEach((t, i) => { if (HAS_LETTER.test(t)) lastWord = i; });
  if (lastWord < 0) return null;
  let firstWord = 0;
  while (firstWord < lastWord) {
    const t = tokens[firstWord];
    if (!t || HAS_LETTER.test(t) || NUMBER.test(t)) break;
    firstWord++;
  }
  return {
    before: tokens.slice(0, firstWord).join(" "),
    phrase: tokens.slice(firstWord, lastWord + 1).join(" "),
    after: tokens.slice(lastWord + 1).join(" "),
  };
};

export type NameParts = { head: string; phrase: string; tail: string };

// The first ASCII run that is an actual phrase. Earlier runs are often stray
// punctuation from the Arabic text — the "(6" of "(6بطاريات)" — which carries no
// letters and must be skipped rather than ending the search.
export const nameParts = (name: string): NameParts => {
  for (const m of name.matchAll(ALL_RUNS)) {
    const t = trimmed(m[0]);
    if (!t) continue;
    const start = m.index + (t.before ? t.before.length + 1 : 0);
    return {
      head: name.slice(0, start).trimEnd(),
      phrase: t.phrase,
      tail: name.slice(start + t.phrase.length).trimStart(),
    };
  }
  return { head: name, phrase: "", tail: "" };
};

// Same phrase wrapped in a Unicode isolate, for places that only take plain
// text (the exported PDF, pasted messages).
export const bidiName = (name: string): string =>
  name.replace(ALL_RUNS, (run) => {
    const t = trimmed(run);
    return t ? [t.before, `${LRI}${t.phrase}${PDI}`, t.after].filter(Boolean).join(" ") : run;
  });
