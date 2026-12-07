"""
Relevé du mois : recopie le tableau de l'onglet `portfolio` à la suite de l'onglet `history`, dans la feuille Google
elle-même (page GoogleSheet > Monthly copy, GET et POST /api/data/history-copy/).

C'est le geste fait à la main chaque mois : copier les lignes de `portfolio` sous l'en-tête, **sans la colonne A**, et
les coller **en valeurs seulement** (Ctrl+Maj+V) sous la dernière ligne remplie de `history`, à partir de sa colonne A.
Le serveur fait la même chose avec l'API Google Sheets (requête copyPaste, PASTE_VALUES) : formats, formules et
validations de `history` ne bougent pas, et les cellules collées gardent les valeurs calculées de `portfolio`.

- Seulement en mode « compte Google » (feuille choisie dans le sélecteur, droit drive.file : lecture et écriture de ce
  fichier). Lien public et fichier Excel ne permettent pas d'écrire dans la feuille.
- Aperçu d'abord (preview) : lignes et colonnes copiées, première ligne de destination, en-têtes qui ne se
  correspondent pas (même colonne sous deux noms connus : pas un écart), relevé déjà présent à la même date.
- Relevé déjà présent à la même date : refusé (409 history_copy_duplicate) sauf confirmation explicite.
"""
from dataclasses import dataclass, field
from typing import Any, List, Optional

import gspread

from . import schema
from .services import SheetError, SheetNotFound, detect_header_index, google_errors, open_spreadsheet, _read_values

SOURCE_TAB = "portfolio"
TARGET_TAB = "history"
FIRST_COLUMN = 1  # colonne B : la colonne A de portfolio n'est pas recopiée


class HistoryCopyError(SheetError):
    status = 400


def _filled(cell: Any) -> bool:
    return str(cell if cell is not None else "").strip() != ""


def _canonical(table: str, header: Any) -> str:
    """Nom canonique d'un en-tête (« Enveloppe » et « Envelope » se valent), sinon le nom normalisé."""
    normalized = schema.normalize_name(header)
    for column in schema.table_schema(table):
        if normalized in {schema.normalize_name(name) for name in column.names}:
            return column.name
    return normalized


def _letter(index: int) -> str:
    """0 -> A, 25 -> Z, 26 -> AA."""
    letters = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


@dataclass
class Plan:
    source_id: int
    target_id: int
    target_rows: int  # lignes de la grille de history
    target_columns: int
    first: int  # première ligne de données de portfolio (index 0)
    last: int  # dernière ligne remplie de portfolio (index 0, incluse)
    width: int  # colonnes copiées (B jusqu'à la dernière colonne nommée de portfolio)
    start: int  # première ligne libre de history (index 0)
    dates: List[str] = field(default_factory=list)
    duplicates: int = 0
    mismatches: List[dict] = field(default_factory=list)

    @property
    def rows(self) -> int:
        return self.last - self.first + 1

    def as_dict(self) -> dict:
        return {
            "rows": self.rows,
            "columns": self.width,
            "source_range": f"{SOURCE_TAB}!{_letter(FIRST_COLUMN)}{self.first + 1}:{_letter(FIRST_COLUMN + self.width - 1)}{self.last + 1}",
            "target_row": self.start + 1,
            "dates": self.dates,
            "duplicates": self.duplicates,
            "mismatches": self.mismatches,
        }


def _worksheet(spreadsheet, title: str):
    try:
        return spreadsheet.worksheet(title)
    except gspread.exceptions.WorksheetNotFound:
        raise SheetNotFound(f"Onglet '{title}' introuvable.", "tab_not_found", tab=title)


def plan_copy(spreadsheet) -> Plan:
    """Lit portfolio et history (sans rien écrire) et prépare la copie. Lève SheetError si elle est impossible."""
    with google_errors():
        source = _worksheet(spreadsheet, SOURCE_TAB)
        target = _worksheet(spreadsheet, TARGET_TAB)
        source_values = _read_values(source)
        target_values = _read_values(target)

    # portfolio : en-tête, colonnes nommées à partir de B, lignes jusqu'à la dernière remplie (de B à la fin)
    header_index = detect_header_index(source_values) if source_values else 0
    header = source_values[header_index] if source_values else []
    named = [index for index, cell in enumerate(header) if index >= FIRST_COLUMN and _filled(cell)]
    if not named:
        raise HistoryCopyError("L'onglet portfolio n'a pas de colonne après la colonne A.", "history_copy_no_columns")
    width = named[-1] - FIRST_COLUMN + 1
    last = None
    for index in range(len(source_values) - 1, header_index, -1):
        if any(_filled(cell) for cell in source_values[index][FIRST_COLUMN : FIRST_COLUMN + width]):
            last = index
            break
    if last is None:
        raise HistoryCopyError("L'onglet portfolio n'a aucune ligne à recopier.", "history_copy_no_rows")

    # history : première ligne libre sous la dernière remplie (et jamais au-dessus de l'en-tête)
    target_header_index = detect_header_index(target_values) if target_values else 0
    target_header = target_values[target_header_index] if target_values else []
    filled = [index for index, row in enumerate(target_values) if any(_filled(cell) for cell in row)]
    start = max(filled[-1] + 1 if filled else 0, target_header_index + 1 if target_values else 0)

    # En-têtes : la colonne B de portfolio va dans la colonne A de history, et ainsi de suite
    mismatches = []
    for offset in range(width):
        source_name = header[FIRST_COLUMN + offset] if FIRST_COLUMN + offset < len(header) else ""
        target_name = target_header[offset] if offset < len(target_header) else ""
        if _canonical(SOURCE_TAB, source_name) != _canonical(TARGET_TAB, target_name):
            mismatches.append(
                {
                    "source": f"{_letter(FIRST_COLUMN + offset)} · {source_name}".strip(" ·"),
                    "target": f"{_letter(offset)} · {target_name}".strip(" ·"),
                }
            )

    # Relevé déjà là : des lignes de history datées comme celles de portfolio
    source_date = schema.sheet_column(SOURCE_TAB, [str(cell) for cell in header], "Date")
    target_date = schema.sheet_column(TARGET_TAB, [str(cell) for cell in target_header], "Date")
    dates, duplicates = [], 0
    if source_date is not None and target_date is not None:
        source_col = [str(cell) for cell in header].index(source_date)
        target_col = [str(cell) for cell in target_header].index(target_date)
        days = {
            day
            for row in source_values[header_index + 1 : last + 1]
            if source_col < len(row) and (day := schema.to_date(row[source_col])) is not None
        }
        dates = sorted(day.isoformat() for day in days)
        duplicates = sum(
            1
            for row in target_values[target_header_index + 1 :]
            if target_col < len(row) and schema.to_date(row[target_col]) in days
        )

    return Plan(
        source_id=source.id,
        target_id=target.id,
        target_rows=target.row_count,
        target_columns=target.col_count,
        first=header_index + 1,
        last=last,
        width=width,
        start=start,
        dates=dates,
        duplicates=duplicates,
        mismatches=mismatches,
    )


def copy_requests(plan: Plan) -> List[dict]:
    """Requêtes batchUpdate : agrandir history si besoin, puis coller les valeurs de portfolio sous sa dernière ligne."""
    requests = []
    end = plan.start + plan.rows
    if end > plan.target_rows:
        requests.append({"appendDimension": {"sheetId": plan.target_id, "dimension": "ROWS", "length": end - plan.target_rows}})
    if plan.width > plan.target_columns:
        requests.append(
            {"appendDimension": {"sheetId": plan.target_id, "dimension": "COLUMNS", "length": plan.width - plan.target_columns}}
        )
    requests.append(
        {
            "copyPaste": {
                "source": {
                    "sheetId": plan.source_id,
                    "startRowIndex": plan.first,
                    "endRowIndex": plan.last + 1,
                    "startColumnIndex": FIRST_COLUMN,
                    "endColumnIndex": FIRST_COLUMN + plan.width,
                },
                "destination": {
                    "sheetId": plan.target_id,
                    "startRowIndex": plan.start,
                    "endRowIndex": end,
                    "startColumnIndex": 0,
                    "endColumnIndex": plan.width,
                },
                "pasteType": "PASTE_VALUES",
                "pasteOrientation": "NORMAL",
            }
        }
    )
    return requests


def open_google_document(settings):
    if settings.mode != "google":
        raise HistoryCopyError(
            "La copie écrit dans ta feuille : elle n'est possible qu'avec une feuille lue avec ton compte Google.",
            "history_copy_google_only",
        )
    return open_spreadsheet(settings)


def preview(settings) -> dict:
    return plan_copy(open_google_document(settings)).as_dict()


def copy(settings, confirm_duplicate: bool = False, expected_rows: Optional[int] = None) -> dict:
    """
    Recopie portfolio à la suite de history. Relit tout juste avant (la feuille a pu changer depuis l'aperçu) ;
    `expected_rows` (le nombre vu dans l'aperçu) : refus si portfolio n'a plus le même nombre de lignes.
    """
    spreadsheet = open_google_document(settings)
    plan = plan_copy(spreadsheet)
    if expected_rows is not None and expected_rows != plan.rows:
        error = HistoryCopyError("L'onglet portfolio a changé depuis l'aperçu : relis-le avant de copier.", "history_copy_changed")
        error.status = 409
        raise error
    if plan.duplicates and not confirm_duplicate:
        error = HistoryCopyError(
            "history a déjà un relevé à cette date.", "history_copy_duplicate", count=plan.duplicates
        )
        error.status = 409
        raise error
    with google_errors():
        spreadsheet.batch_update({"requests": copy_requests(plan)})
    return plan.as_dict()
