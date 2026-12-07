from django.db import models


class BenchmarkPrice(models.Model):
    """
    Cours de clôture ajusté (dividendes réinvestis) d'un ETF de comparaison, un jour de bourse, dans la devise de
    cotation de l'ETF (`currency`). Données publiques, communes à tout le site : aucune ligne n'appartient à un compte.
    """

    symbol = models.CharField(max_length=20)
    date = models.DateField()
    close = models.FloatField()
    currency = models.CharField(max_length=3)

    class Meta:
        verbose_name = "cours d'un ETF de comparaison"
        verbose_name_plural = "cours des ETF de comparaison"
        constraints = [models.UniqueConstraint(fields=["symbol", "date"], name="uniq_benchmarkprice_symbol_date")]
        indexes = [models.Index(fields=["symbol", "date"], name="benchmark_symbol_date")]

    def __str__(self):
        return f"{self.symbol} {self.date} {self.close} {self.currency}"
