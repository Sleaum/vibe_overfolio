// Tables inventées, telles que GET /api/data/<onglet>/ les renvoie : lues par le serveur (normalize_rows de
// backend/googlesheet/schema.py : noms canoniques, nombres, dates ISO). Chaque appel renvoie une copie : un test
// peut la modifier sans toucher aux autres.
import historyClean from './history.clean.json'
import portfolioClean from './portfolio.clean.json'
import inoutClean from './inout.clean.json'

export const historyCleanTable = () => structuredClone(historyClean)
export const inoutCleanTable = () => structuredClone(inoutClean)
export const portfolioCleanTable = () => structuredClone(portfolioClean)
