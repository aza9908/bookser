/** The tale's last painted scene, or its cover when the pages have no pictures of their own. */
import { useContext, useState } from "react";
import { BookJacket } from "@/components/BookJacket";
import { IllustrationAge } from "../components/IllustrationAge";
import { agePicture } from "@/lib/ageIllustrations";
import type { PageIllustration } from "@/lib/pageIllustrations";
import type { Book } from "@/lib/types";

export function TalePicture({ book, illustrations }: { book: Book; illustrations: PageIllustration[] }) {
  const band = useContext(IllustrationAge);
  const [failed, setFailed] = useState(false);
  let src: string | undefined;
  for (let i = illustrations.length - 1; i >= 0 && !src; i--) {
    const { originals, art } = illustrations[i];
    src = originals[0] ?? (art.kind === "initial" ? undefined : agePicture(art, band) ?? art.page);
  }
  return src && !failed ? <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <BookJacket book={book} sizes="100vw" />;
}
