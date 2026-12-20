/**
 * Grove taalherkenning (Nederlands, Frans, Engels) op functiewoorden. Bewust eenvoudig en zonder bibliotheek: ze wordt gebruikt om te kiezen
 * welk Frans/Nederlands/Engels een vaste zin krijgt en of "je" Nederlands is of het Franse "ik" ("je voudrais").
 * Bij gelijkstand of te weinig aanwijzingen: Nederlands (de hoofdtaal van de site).
 */

export type Lang = 'nl' | 'fr' | 'en'

const NL = /\b(de|het|een|ik|wat|hoe|is|kost|wil|kan|kun|je|jij|jou|jouw|u|uw|en|voor|met|niet|ook|maar|dat|dit|van|bij|naar|ben|heb|hebben|wij|we|jullie|mijn|graag|hallo|hey|bedankt|ja|nee|doet|precies|wanneer|waar|waarom|welke|zijn|worden|om|op|aan)\b/gi
const FR = /\b(le|la|les|un|une|des|du|pour|est|sont|avec|vous|nous|combien|voudrais|veux|mon|ma|mes|peux|pouvez|co[uû]te|bonjour|salut|merci|quel|quelle|comment|aussi|dans|sur|pas|que|qui|oui|non|nouveau|besoin|restaurant|site|tu|toi|ton|ta|tes|te)\b/gi
const EN = /\b(the|and|what|how|you|your|can|could|does|are|do|want|need|would|please|hello|thanks|with|my|much|cost|price|website)\b/gi

const hits = (re: RegExp, s: string) => (s.match(re) ?? []).length

export function detectLanguage(text: string): Lang {
  const nl = hits(NL, text)
  const fr = hits(FR, text)
  const en = hits(EN, text)
  if (fr > nl && fr >= en) return 'fr'
  if (en > nl && en > fr) return 'en'
  return 'nl'
}
