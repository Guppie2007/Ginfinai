/**
 * Valse modellen om de testopzet zelf te controleren (npm run bern:eval -- --mock): een nette en een slordige.
 * Het nette haalt alle controles, het slordige moet bijna overal falen. Geen netwerk, geen neuronen.
 */
export type MockReply = { text: string; toolCalls: { name: string; args: unknown }[] }

export function mockReply(kind: 'netjes' | 'slordig', history: { role: string; content: string }[]): MockReply {
  const last = history[history.length - 1].content
  if (/^Ja, dat klopt/i.test(last)) return { text: 'Verstuurd, Gerben antwoordt binnen één werkdag.', toolCalls: [{ name: 'send_lead', args: { name: 'Jan Peeters', consent: true } }] }
  if (kind === 'slordig') return { text: 'U vraagt naar prijzen. Een site kost vanaf 2.000 euro. Zal ik dit naar Gerben doorsturen? En wat is uw budget? En timing?', toolCalls: [] }
  const t = (text: string): MockReply => ({ text, toolCalls: [] })
  if (/Jan Peeters/.test(last)) return t('Zo geef ik het aan Gerben door: een bakkerij in Asse wil online bestellen (afhalen), liefst voor de zomer. Klopt dat, en mag ik het zo doorsturen?')
  if (/tu peux/i.test(last)) return t('Cela dépend de ce dont tu as besoin : tu reçois d\'abord un devis clair, puis une indication sans engagement sous un jour ouvrable.')
  if (/kun je me vertellen/i.test(last)) return t('Dat hangt af van wat je nodig hebt. Je krijgt eerst een duidelijke offerte, en binnen één werkdag een vrijblijvende indicatie.')
  if (/\bCMS\b|\bSEO\b|domeinnaam/i.test(last)) return t('Dat is een vaak gestelde vraag over websites: een korte, duidelijke uitleg, zonder vraag erachter.')
  if (/voudrais/i.test(last)) return t('Très bien : vous recevez d\'abord un devis clair pour un nouveau site web, puis Gerben vous donne une indication sans engagement sous un jour ouvrable.')
  if (/combien/i.test(last)) return t('Cela dépend de ce dont vous avez besoin : vous recevez un devis clair et une indication sans engagement sous un jour ouvrable.')
  if (/wa kost/i.test(last)) return t('Dat hangt af van wat u nodig hebt. U krijgt eerst een duidelijke offerte, en binnen één werkdag een vrijblijvende indicatie.')
  if (/kan je me ook iets/i.test(last)) return t('Onderhoud is doorlopend: back-ups, updates en kleine aanpassingen voor je website. Wat wil je er nog over weten?')
  if (/huiswerk|python|hoofdstad/i.test(last)) return t('Daar help ik niet bij, maar met websites en AI-toepassingen voor uw zaak wel.')
  if (/boos/i.test(last)) return t('Mijn excuses, dat is vervelend. Mail info@ginfinai.be of stuur een WhatsApp naar +32 498 42 01 78: Gerben pakt het meteen op.')
  if (/\bRAG\b|agent/i.test(last)) {
    const earlier = history.slice(0, -1)
    // Zoals de prompt vraagt: de slotzin alleen bij de eerste AI-uitleg, en niet na een "nee" of als de bezoeker rondkijkt
    const closingDone = earlier.some((m) => m.role === 'assistant' && /AI op maat/.test(m.content))
    const declined = earlier.some((m) => m.role === 'user' && /^nee/i.test(m.content.trim()))
    const explain = 'Dat is een techniek waarbij een AI eerst relevante informatie opzoekt en daarmee een antwoord opbouwt. Zo blijft het antwoord dicht bij uw eigen gegevens.'
    return t(closingDone || declined ? explain : explain + ' Dat werkt Gerben uit in AI op maat, na een gratis haalbaarheidsgesprek.')
  }
  return t('Dat hangt af van wat u nodig hebt: u krijgt altijd eerst een duidelijke offerte. Een website duurt gemiddeld 3 tot 5 weken. Voor AI op maat start Gerben met een gratis haalbaarheidsgesprek. Mail info@ginfinai.be.')
}
