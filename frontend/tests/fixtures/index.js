// Tables inventées, au format de GET /api/data/<onglet>/. Chaque appel renvoie une copie : un test peut la modifier
// sans toucher aux autres.
import portfolio from './portfolio.json'
import history from './history.json'
import inout from './inout.json'
// Les mêmes, lues par le serveur (GET …?values=clean) : produites par normalize_rows de backend/googlesheet/schema.py
import historyClean from './history.clean.json'
import portfolioClean from './portfolio.clean.json'
import inoutClean from './inout.clean.json'

export const portfolioTable = () => structuredClone(portfolio)
export const historyTable = () => structuredClone(history)
export const inoutTable = () => structuredClone(inout)
export const historyCleanTable = () => structuredClone(historyClean)
export const inoutCleanTable = () => structuredClone(inoutClean)
export const portfolioCleanTable = () => structuredClone(portfolioClean)
