// Rubrique Resources (/resources) : livres, vidéos, plateformes, logiciels et guides, rangés par actif.
//
// - RESOURCE_ASSETS : entrées du menu, dans l'ordre d'affichage (noms toujours en anglais : i18n/menu.js).
// - RESOURCE_FORMATS : sections de chaque page, dans cet ordre ; une section sans ressource n'est pas affichée.
// - RESOURCES : une ligne par ressource. Titre, auteur et lien ne sont pas traduits (comme les données de la feuille) ;
//   la description l'est : clé `resources.items.<id>` dans fr.json, en.json et th.json (tests/resources.test.js
//   vérifie qu'elle existe partout). `assets` : une ou plusieurs entrées du menu ; `lang` : langue de la ressource
//   (en, fr) ; `level` : beginner, intermediate ou advanced (facultatif) ; `group` : sous-partie de la page
//   Alternatives (collectibles, royalties).
// Livres : lien vers leur fiche Open Library (catalogue libre, sans lien d'achat). Aucun lien d'affiliation.

import { MENU_NAMES } from '../i18n/menu.js'

export const RESOURCES_PATH = '/resources'

export const RESOURCE_ASSETS = [
  { key: 'general', slug: '' },
  { key: 'stocks', slug: 'stocks' },
  { key: 'etfs', slug: 'etfs' },
  { key: 'bonds', slug: 'bonds' },
  { key: 'cash', slug: 'cash' },
  { key: 'realEstate', slug: 'real-estate' },
  { key: 'bitcoin', slug: 'bitcoin' },
  { key: 'crypto', slug: 'crypto' },
  { key: 'commodities', slug: 'commodities' },
  { key: 'privateEquity', slug: 'private-equity' },
  { key: 'alternatives', slug: 'alternatives' },
  { key: 'derivatives', slug: 'derivatives' },
  { key: 'taxes', slug: 'taxes' },
].map((asset) => ({
  ...asset,
  to: asset.slug ? `${RESOURCES_PATH}/${asset.slug}` : RESOURCES_PATH,
  title: MENU_NAMES[`res_${asset.key}`],
}))

export const RESOURCE_FORMATS = ['book', 'video', 'platform', 'software', 'guide']
export const RESOURCE_LEVELS = ['beginner', 'intermediate', 'advanced']
export const RESOURCE_LANGS = ['en', 'fr']
// Sous-parties de la page Alternatives, dans cet ordre
export const RESOURCE_GROUPS = ['collectibles', 'royalties']

const book = (title, author) => `https://openlibrary.org/search?q=${encodeURIComponent(`${title} ${author}`)}`

/** @type {{ id: string, assets: string[], format: string, title: string, author?: string, url: string, lang: string, level?: string, group?: string }[]} */
export const RESOURCES = [
  // --- General ---
  { id: 'psychologyOfMoney', assets: ['general'], format: 'book', title: 'The Psychology of Money', author: 'Morgan Housel', lang: 'en', level: 'beginner' },
  { id: 'littleBookCommonSense', assets: ['general', 'etfs'], format: 'book', title: 'The Little Book of Common Sense Investing', author: 'John C. Bogle', lang: 'en', level: 'beginner' },
  { id: 'randomWalk', assets: ['general', 'stocks'], format: 'book', title: 'A Random Walk Down Wall Street', author: 'Burton G. Malkiel', lang: 'en', level: 'intermediate' },
  { id: 'intelligentInvestor', assets: ['general', 'stocks'], format: 'book', title: 'The Intelligent Investor', author: 'Benjamin Graham', lang: 'en', level: 'intermediate' },
  { id: 'yourMoneyOrYourLife', assets: ['general'], format: 'book', title: 'Your Money or Your Life', author: 'Vicki Robin', lang: 'en', level: 'beginner' },
  { id: 'benFelix', assets: ['general', 'etfs'], format: 'video', title: 'Ben Felix', author: 'Common Sense Investing', url: 'https://www.youtube.com/@BenFelixCSI', lang: 'en', level: 'intermediate' },
  { id: 'plainBagel', assets: ['general', 'stocks'], format: 'video', title: 'The Plain Bagel', author: 'Richard Coffin', url: 'https://www.youtube.com/@ThePlainBagel', lang: 'en', level: 'beginner' },
  { id: 'heureka', assets: ['general', 'etfs'], format: 'video', title: 'Heu?reka', author: 'Gilles Mitteau', url: 'https://www.youtube.com/results?search_query=Heu%3Freka+Gilles+Mitteau', lang: 'fr', level: 'beginner' },
  { id: 'khanFinance', assets: ['general'], format: 'video', title: 'Khan Academy : Finance and capital markets', url: 'https://www.khanacademy.org/economics-finance-domain', lang: 'en', level: 'beginner' },
  { id: 'portfolioPerformance', assets: ['general', 'stocks', 'etfs'], format: 'software', title: 'Portfolio Performance', url: 'https://www.portfolio-performance.info', lang: 'en' },
  { id: 'ghostfolio', assets: ['general'], format: 'software', title: 'Ghostfolio', url: 'https://ghostfol.io', lang: 'en' },
  { id: 'googleFinance', assets: ['general'], format: 'software', title: 'Google Sheets : GOOGLEFINANCE', url: 'https://support.google.com/docs/answer/3093281', lang: 'fr' },
  { id: 'amfEpargnants', assets: ['general', 'taxes'], format: 'guide', title: 'AMF : Espace épargnants', url: 'https://www.amf-france.org/fr/espace-epargnants', lang: 'fr', level: 'beginner' },

  // --- Stocks ---
  { id: 'oneUpOnWallStreet', assets: ['stocks'], format: 'book', title: 'One Up On Wall Street', author: 'Peter Lynch', lang: 'en', level: 'beginner' },
  { id: 'commonStocksUncommonProfits', assets: ['stocks'], format: 'book', title: 'Common Stocks and Uncommon Profits', author: 'Philip A. Fisher', lang: 'en', level: 'intermediate' },
  { id: 'littleBookValuation', assets: ['stocks'], format: 'book', title: 'The Little Book of Valuation', author: 'Aswath Damodaran', lang: 'en', level: 'intermediate' },
  { id: 'damodaran', assets: ['stocks'], format: 'guide', title: 'Damodaran Online', author: 'Aswath Damodaran, NYU Stern', url: 'https://pages.stern.nyu.edu/~adamodar/', lang: 'en', level: 'advanced' },
  { id: 'interactiveBrokers', assets: ['stocks', 'etfs', 'bonds', 'derivatives'], format: 'platform', title: 'Interactive Brokers', url: 'https://www.interactivebrokers.com', lang: 'en' },
  { id: 'tradeRepublic', assets: ['stocks', 'etfs'], format: 'platform', title: 'Trade Republic', url: 'https://traderepublic.com', lang: 'fr' },
  { id: 'boursobank', assets: ['stocks', 'etfs', 'taxes'], format: 'platform', title: 'BoursoBank', url: 'https://www.boursobank.com', lang: 'fr' },
  { id: 'fortuneo', assets: ['stocks', 'etfs', 'taxes'], format: 'platform', title: 'Fortuneo', url: 'https://www.fortuneo.fr', lang: 'fr' },

  // --- ETFs & funds ---
  { id: 'bogleheadsGuide', assets: ['etfs'], format: 'book', title: "The Bogleheads' Guide to Investing", author: 'Taylor Larimore, Mel Lindauer, Michael LeBoeuf', lang: 'en', level: 'beginner' },
  { id: 'unconventionalSuccess', assets: ['etfs', 'general'], format: 'book', title: 'Unconventional Success', author: 'David F. Swensen', lang: 'en', level: 'intermediate' },
  { id: 'justEtf', assets: ['etfs'], format: 'guide', title: 'justETF', url: 'https://www.justetf.com', lang: 'fr', level: 'beginner' },

  // --- Bonds ---
  { id: 'bondBook', assets: ['bonds'], format: 'book', title: 'The Bond Book', author: 'Annette Thau', lang: 'en', level: 'intermediate' },
  { id: 'agenceFranceTresor', assets: ['bonds'], format: 'guide', title: 'Agence France Trésor', url: 'https://www.aft.gouv.fr', lang: 'fr', level: 'advanced' },

  // --- Cash & savings ---
  { id: 'servicePublicEpargne', assets: ['cash', 'taxes'], format: 'guide', title: 'Service-Public.fr : épargne', url: 'https://www.service-public.fr', lang: 'fr', level: 'beginner' },
  { id: 'banqueFranceTaux', assets: ['cash'], format: 'guide', title: 'Banque de France : taux des livrets', url: 'https://www.banque-france.fr', lang: 'fr', level: 'beginner' },

  // --- Real estate ---
  { id: 'rentalPropertyInvesting', assets: ['realEstate'], format: 'book', title: 'The Book on Rental Property Investing', author: 'Brandon Turner', lang: 'en', level: 'beginner' },
  { id: 'primaliance', assets: ['realEstate'], format: 'platform', title: 'Primaliance (SCPI)', url: 'https://www.primaliance.com', lang: 'fr' },
  { id: 'aspimSCPI', assets: ['realEstate'], format: 'guide', title: 'ASPIM : fonds immobiliers', url: 'https://www.aspim.fr', lang: 'fr', level: 'intermediate' },

  // --- Bitcoin ---
  { id: 'bitcoinStandard', assets: ['bitcoin'], format: 'book', title: 'The Bitcoin Standard', author: 'Saifedean Ammous', lang: 'en', level: 'beginner' },
  { id: 'masteringBitcoin', assets: ['bitcoin'], format: 'book', title: 'Mastering Bitcoin', author: 'Andreas M. Antonopoulos, David A. Harding', lang: 'en', level: 'advanced' },
  { id: 'brokenMoney', assets: ['bitcoin', 'general'], format: 'book', title: 'Broken Money', author: 'Lyn Alden', lang: 'en', level: 'intermediate' },
  { id: 'internetOfMoney', assets: ['bitcoin'], format: 'book', title: 'The Internet of Money', author: 'Andreas M. Antonopoulos', lang: 'en', level: 'beginner' },
  { id: 'antonopoulos', assets: ['bitcoin', 'crypto'], format: 'video', title: 'Andreas M. Antonopoulos', url: 'https://www.youtube.com/@aantonop', lang: 'en', level: 'intermediate' },
  { id: 'kraken', assets: ['bitcoin', 'crypto'], format: 'platform', title: 'Kraken', url: 'https://www.kraken.com', lang: 'en' },
  { id: 'coinbase', assets: ['bitcoin', 'crypto'], format: 'platform', title: 'Coinbase', url: 'https://www.coinbase.com', lang: 'en' },
  { id: 'sparrow', assets: ['bitcoin'], format: 'software', title: 'Sparrow Wallet', url: 'https://sparrowwallet.com', lang: 'en' },
  { id: 'electrum', assets: ['bitcoin'], format: 'software', title: 'Electrum', url: 'https://electrum.org', lang: 'en' },
  { id: 'bitcoinOrg', assets: ['bitcoin'], format: 'guide', title: 'bitcoin.org', url: 'https://bitcoin.org/fr/', lang: 'fr', level: 'beginner' },
  { id: 'learnMeABitcoin', assets: ['bitcoin'], format: 'guide', title: 'Learn Me A Bitcoin', author: 'Greg Walker', url: 'https://learnmeabitcoin.com', lang: 'en', level: 'advanced' },

  // --- Crypto ---
  { id: 'masteringEthereum', assets: ['crypto'], format: 'book', title: 'Mastering Ethereum', author: 'Andreas M. Antonopoulos, Gavin Wood', lang: 'en', level: 'advanced' },
  { id: 'cryptopians', assets: ['crypto'], format: 'book', title: 'The Cryptopians', author: 'Laura Shin', lang: 'en', level: 'beginner' },
  { id: 'rotki', assets: ['crypto', 'bitcoin'], format: 'software', title: 'rotki', url: 'https://rotki.com', lang: 'en' },
  { id: 'amfCrypto', assets: ['crypto'], format: 'guide', title: 'AMF : acteurs autorisés (crypto)', url: 'https://www.amf-france.org/fr/espace-epargnants', lang: 'fr', level: 'beginner' },

  // --- Commodities ---
  { id: 'powerOfGold', assets: ['commodities'], format: 'book', title: 'The Power of Gold', author: 'Peter L. Bernstein', lang: 'en', level: 'intermediate' },
  { id: 'hotCommodities', assets: ['commodities'], format: 'book', title: 'Hot Commodities', author: 'Jim Rogers', lang: 'en', level: 'intermediate' },
  { id: 'bullionVault', assets: ['commodities'], format: 'platform', title: 'BullionVault', url: 'https://www.bullionvault.com', lang: 'en' },
  { id: 'aucoffre', assets: ['commodities'], format: 'platform', title: 'AuCOFFRE', url: 'https://www.aucoffre.com', lang: 'fr' },

  // --- Private equity ---
  { id: 'ventureDeals', assets: ['privateEquity'], format: 'book', title: 'Venture Deals', author: 'Brad Feld, Jason Mendelson', lang: 'en', level: 'intermediate' },
  { id: 'moonfare', assets: ['privateEquity'], format: 'platform', title: 'Moonfare', url: 'https://www.moonfare.com', lang: 'en' },
  { id: 'wiseed', assets: ['privateEquity', 'realEstate'], format: 'platform', title: 'WiSEED', url: 'https://www.wiseed.com', lang: 'fr' },

  // --- Alternatives : objets de collection ---
  { id: 'psaCard', assets: ['alternatives'], group: 'collectibles', format: 'platform', title: 'PSA', author: 'Professional Sports Authenticator', url: 'https://www.psacard.com', lang: 'en' },
  { id: 'livEx', assets: ['alternatives'], group: 'collectibles', format: 'platform', title: 'Liv-ex', url: 'https://www.liv-ex.com', lang: 'en' },
  { id: 'chrono24', assets: ['alternatives'], group: 'collectibles', format: 'platform', title: 'Chrono24', url: 'https://www.chrono24.fr', lang: 'fr' },
  { id: 'hagerty', assets: ['alternatives'], group: 'collectibles', format: 'platform', title: 'Hagerty', url: 'https://www.hagerty.com', lang: 'en' },
  // --- Alternatives : droits d'auteur ---
  { id: 'royaltyExchange', assets: ['alternatives'], group: 'royalties', format: 'platform', title: 'Royalty Exchange', url: 'https://www.royaltyexchange.com', lang: 'en' },
  { id: 'songVest', assets: ['alternatives'], group: 'royalties', format: 'platform', title: 'SongVest', url: 'https://www.songvest.com', lang: 'en' },

  // --- Derivatives ---
  { id: 'hullOptions', assets: ['derivatives'], format: 'book', title: 'Options, Futures, and Other Derivatives', author: 'John C. Hull', lang: 'en', level: 'advanced' },
  { id: 'natenberg', assets: ['derivatives'], format: 'book', title: 'Option Volatility and Pricing', author: 'Sheldon Natenberg', lang: 'en', level: 'advanced' },
  { id: 'patrickBoyle', assets: ['derivatives', 'stocks'], format: 'video', title: 'Patrick Boyle', url: 'https://www.youtube.com/@PBoyle', lang: 'en', level: 'intermediate' },
  { id: 'optionsEducation', assets: ['derivatives'], format: 'guide', title: 'Options Industry Council', url: 'https://www.optionseducation.org', lang: 'en', level: 'intermediate' },

  // --- Taxes & envelopes ---
  { id: 'impotsGouv', assets: ['taxes'], format: 'guide', title: 'impots.gouv.fr', url: 'https://www.impots.gouv.fr', lang: 'fr', level: 'beginner' },
  { id: 'servicePublicPea', assets: ['taxes', 'stocks'], format: 'guide', title: 'Service-Public.fr : PEA', url: 'https://www.service-public.fr/particuliers/vosdroits/F2385', lang: 'fr', level: 'beginner' },
].map((resource) => ({
  ...resource,
  url: resource.url ?? book(resource.title, resource.author ?? ''),
}))

/** Ressources d'un actif du menu, filtrées ; `filters` : { format, level, lang } ('' : tous). */
export function resourcesFor(assetKey, filters = {}) {
  const { format = '', level = '', lang = '' } = filters
  return RESOURCES.filter(
    (r) =>
      r.assets.includes(assetKey) &&
      (!format || r.format === format) &&
      (!level || r.level === level) &&
      (!lang || r.lang === lang),
  )
}

/**
 * Sections d'une page : une par format (ordre de RESOURCE_FORMATS), et, si la page a des sous-parties (Alternatives),
 * une par sous-partie et par format. Les sections vides sont retirées.
 * @returns {{ group: string, format: string, items: object[] }[]}
 */
export function sectionsFor(assetKey, filters = {}) {
  const items = resourcesFor(assetKey, filters)
  const groups = items.some((r) => r.group) ? RESOURCE_GROUPS : ['']
  const sections = []
  for (const group of groups) {
    for (const format of RESOURCE_FORMATS) {
      const inSection = items.filter((r) => (r.group ?? '') === group && r.format === format)
      if (inSection.length) sections.push({ group, format, items: inSection })
    }
  }
  return sections
}

/** Actif d'une adresse /resources/… (null si inconnue). */
export const assetForPath = (path) => RESOURCE_ASSETS.find((asset) => asset.to === path) ?? null
