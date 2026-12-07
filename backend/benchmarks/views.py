import datetime

from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes

from core.access import SignedIn
from core.errors import error_response
from fx.rates import ISO_CODES, RateBook

from .models import BenchmarkPrice
from .yahoo import BENCHMARKS, update_benchmarks

LOOKBACK_DAYS = 10  # avant `from` : le cours du premier relevé, même un lundi ou après un jour férié


@api_view(["GET"])
@permission_classes([SignedIn])  # données publiques, aussi pour Charts en démo (membres) : core/member_routes.json
def benchmarks(request):
    """
    GET /api/benchmarks/?ids=sp500,cac40&currency=EUR&from=2024-01-31 : cours ajustés des ETF de comparaison,
    convertis dans `currency` avec les taux BCE (jour sans taux : écarté), depuis `from`. Sans `ids` : la liste des ETF
    proposés seulement. Cours mis à jour au passage (au plus une fois par heure). Communs à tous : rien du compte.
    """
    raw_ids = [item for item in request.GET.get("ids", "").split(",") if item]
    if any(item not in BENCHMARKS for item in raw_ids):
        return error_response("ETF de comparaison inconnu.", "invalid_benchmark", 400)
    currency = request.GET.get("currency", "EUR").upper()
    if currency not in ISO_CODES:
        return error_response("Devise inconnue.", "invalid_benchmark_currency", 400)
    since = None
    if request.GET.get("from"):
        try:
            since = datetime.date.fromisoformat(request.GET["from"]) - datetime.timedelta(days=LOOKBACK_DAYS)
        except ValueError:
            return error_response("Date de début illisible.", "invalid_benchmark_date", 400)

    ids = list(dict.fromkeys(raw_ids))
    update = update_benchmarks(ids)
    book = RateBook(since=since) if ids else None
    series = []
    for key in ids:
        symbol = BENCHMARKS[key]["symbol"]
        prices = BenchmarkPrice.objects.filter(symbol=symbol).order_by("date")
        if since is not None:
            prices = prices.filter(date__gte=since)
        points = []
        for day, close, native in prices.values_list("date", "close", "currency"):
            source, target = book.rate(native, day), book.rate(currency, day)
            if source and target:
                points.append([day.isoformat(), round(close / source * target, 6)])
        series.append({"id": key, **BENCHMARKS[key], "points": points})
    return JsonResponse(
        {
            "currency": currency,
            "available": [{"id": key, **value} for key, value in BENCHMARKS.items()],
            "series": series,
            "error": update.error,
        }
    )
