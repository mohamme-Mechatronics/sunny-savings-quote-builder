import { nameParts } from "@/lib/bidi";

// An Arabic name that carries an English product phrase renders in the wrong
// visual order inside a right-to-left page: the count moves and the phrase
// splits across lines. A long phrase (three words or more) gets a line of its
// own so it reads exactly as written, e.g.
// "6 Rack-mounted high-voltage Energy storage battery".
export function ItemName({ name }: { name: string }) {
  const { head, phrase, tail } = nameParts(name);
  if (!phrase || phrase.split(" ").length < 3) return <>{name}</>;
  return (
    <>
      {head}
      {" "}<bdi dir="ltr">{phrase}</bdi>{tail ? " " : ""}
      {tail}
    </>
  );
}
