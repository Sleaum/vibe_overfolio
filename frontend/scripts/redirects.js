// Redirections permanentes (301) des anciennes adresses, dans la configuration nginx, tirées de
// src/router/legacyPaths.js (seule source). `npm run redirects` réécrit le bloc entre les deux repères dans
// nginx/default.conf (Docker Compose) et frontend/nginx.conf (image du frontend seule) ;
// tests/redirects.test.js vérifie qu'il est à jour.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEGACY_CHART_SLUGS, LEGACY_PAGES, LEGACY_VOLATILITY } from '../src/router/legacyPaths.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const CONFIG_FILES = [path.resolve(here, '../../nginx/default.conf'), path.resolve(here, '../nginx.conf')]

const START = '# Début des redirections des anciennes adresses'
const END = '# Fin des redirections des anciennes adresses'

// absolute_redirect off : en-tête Location relatif (/charts), qui garde le nom de domaine et le https du visiteur
const exact = (from, to) => `location = ${from} { absolute_redirect off; return 301 ${to}$is_args$args; }`
const regex = (from, to) => `location ~ ${from} { absolute_redirect off; return 301 ${to}$is_args$args; }`

/** Lignes du bloc, sans indentation. Les `location =` passent avant les expressions régulières, dans cet ordre. */
export function redirectLines() {
  return [
    START + ' : généré par `npm run redirects` depuis frontend/src/router/legacyPaths.js, ne pas modifier ici',
    ...Object.entries(LEGACY_PAGES).map(([from, to]) => exact(from, to)),
    ...Object.entries(LEGACY_CHART_SLUGS).map(([from, to]) => exact(`/graphiques/${from}`, `/charts/${to}`)),
    ...LEGACY_VOLATILITY.map(({ from, to }) => regex(`^/graphiques/${from.source.replace(/^\^/, '')}`, `/charts/${to}`)),
    regex('^/graphiques/(.+)$', '/charts/$1'), // autre graphique : même nom, la nouvelle rubrique dira s'il existe
    END,
  ]
}

/** Configuration `text` avec le bloc à jour, à l'indentation du repère de début. */
export function withRedirects(text) {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => line.trim().startsWith(START))
  const end = lines.findIndex((line) => line.trim() === END)
  if (start < 0 || end < start) throw new Error(`Repères « ${START} » et « ${END} » introuvables`)
  const indent = lines[start].match(/^\s*/)[0]
  return [...lines.slice(0, start), ...redirectLines().map((line) => indent + line), ...lines.slice(end + 1)].join('\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  for (const file of CONFIG_FILES) {
    const text = fs.readFileSync(file, 'utf8')
    const next = withRedirects(text)
    if (next !== text) fs.writeFileSync(file, next)
    console.log(`${next !== text ? 'mis à jour' : 'déjà à jour'} : ${path.relative(process.cwd(), file)}`)
  }
}
