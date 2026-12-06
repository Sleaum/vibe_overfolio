from .models import Profile


def current_profile(request):
    """
    Profil de la personne qui appelle l'API.

    C'est celui du compte connecté, créé au premier appel s'il manque : l'API exige une session (core/access.py).
    """
    profile, _ = Profile.objects.get_or_create(user=request.user)
    return profile
