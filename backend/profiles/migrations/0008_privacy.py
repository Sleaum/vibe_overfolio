# Bouton Privacy (montants masqués) gardé sur le profil d'un compte connecté

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0007_cible_models"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="privacy",
            field=models.BooleanField(default=False),
        ),
    ]
