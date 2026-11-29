# Mode « compte de service » retiré : il ne reste que le lien public et le compte Google.
# Le compte de service chiffré (clé privée comprise) est effacé de la base. Le nom du document ne sert plus à le
# chercher (cela demandait un compte de service) : il reste seulement le nom affiché de la feuille choisie avec le
# compte Google, et il est vidé ailleurs. Une configuration qui avait un compte de service et un lien est lue
# désormais par son lien : la feuille doit être partagée « Tous les utilisateurs disposant du lien », sinon la
# synchronisation le dit (sheet_not_public) ; le mode compte Google la lit sans la rendre publique.

from django.db import migrations


def clear_names(apps, schema_editor):
    """Nom du document : gardé seulement pour la feuille choisie avec le compte Google (nom affiché)."""
    SheetConfig = apps.get_model("googlesheet", "SheetConfig")
    SheetConfig.objects.exclude(method="google").update(doc_name="")


class Migration(migrations.Migration):

    dependencies = [
        ("googlesheet", "0009_portfolioday_vers_wealth"),
    ]

    operations = [
        migrations.RemoveField(model_name="sheetconfig", name="service_account"),
        migrations.RunPython(clear_names, migrations.RunPython.noop),
    ]
