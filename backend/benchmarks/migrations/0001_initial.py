from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="BenchmarkPrice",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("symbol", models.CharField(max_length=20)),
                ("date", models.DateField()),
                ("close", models.FloatField()),
                ("currency", models.CharField(max_length=3)),
            ],
            options={
                "verbose_name": "cours d'un ETF de comparaison",
                "verbose_name_plural": "cours des ETF de comparaison",
                "indexes": [models.Index(fields=["symbol", "date"], name="benchmark_symbol_date")],
                "constraints": [models.UniqueConstraint(fields=("symbol", "date"), name="uniq_benchmarkprice_symbol_date")],
            },
        ),
    ]
