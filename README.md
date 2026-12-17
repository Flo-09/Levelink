# Levelink

[Ouvrir Levelink](https://flo-09.github.io/Levelink/)

Levelink transforme les habitudes du quotidien en quêtes. Choisis Solo Levelink ou Sword Art Online et gagne de l’XP en avançant à ton rythme. Les deux univers partagent le même journal.

## Utilisation

- Dans **Quêtes**, choisis l’un des six modèles ou crée ta propre séance. Choisis la durée de chaque série et le temps de repos. Tu peux lancer un chrono ou valider directement une séance déjà faite.
- Le menu d’une quête permet de la modifier, de la raccourcir pour la journée ou de prendre un jour de repos par semaine. Une validation peut être annulée le jour même. L’annulation retire le montant enregistré lors de la validation, même après un changement d’univers.
- Dans **Tâches**, crée et modifie des rappels qui reviennent chaque jour. Les tâches contribuent à l’attribut Intelligence.
- **Stats**, **Palmarès** et **Analyse** rassemblent le calendrier, les séries, les distinctions et les tendances sur 90 jours. Les jours précédant la création d’une quête sont exclus des calculs lorsque sa date de création est connue.
- Le profil affiche ton rang, tes attributs et ton activité de la semaine. Les défis personnels sont accessibles dès 50 XP et les boss se débloquent par paliers de 500 XP.
- Les paramètres permettent de changer de nom ou d’univers, de revoir le guide, de régler le son et de réduire ou couper les animations.

## Garder sa progression

Les quêtes, les tâches, les historiques et l’XP restent dans le stockage local du navigateur. Il n’y a ni compte ni synchronisation entre appareils. Effacer les données du site peut supprimer la progression.

Avant de changer de navigateur ou d’appareil, ouvre **Paramètres → Sauvegarde locale → Exporter**. Conserve le fichier JSON en lieu sûr. Il contient le nom du joueur, l’univers et la progression. Les préférences de l’appareil et les chronos en cours restent sur place.

Pour restaurer le fichier, arrête les chronos puis choisis **Importer**. Vérifie le résumé avant de confirmer. L’application conserve une copie locale du dernier état remplacé, accessible via **Annuler le dernier import**. Si un autre onglet modifie le journal, exporte tes changements avant de recharger la page.

## Sur téléphone et hors connexion

Sur un navigateur compatible, ouvre l’application en ligne et laisse le premier chargement se terminer. Après la mise en cache des ressources, tu peux rouvrir le journal hors connexion. Le menu du navigateur permet aussi d’ajouter Levelink à l’écran d’accueil.

Un chrono réduit ou en pause peut reprendre après rechargement dans le même onglet. Le calcul du temps tient compte des mises en veille. Le navigateur peut suspendre le son et la validation jusqu’au retour sur la page.

## Développement

Le projet utilise du HTML, du CSS et du JavaScript sans compilation. Les illustrations, polices et icônes sont hébergées avec l’application.

Pour le lancer depuis la racine du dépôt, exécute la commande suivante puis ouvre [localhost sur le port 8080](http://localhost:8080/).

```bash
python3 -m http.server 8080
```

Pour exécuter les tests avec Node.js 20 ou plus récent, lance la commande suivante.

```bash
TZ=Europe/Paris node --test tests/*.test.cjs
```

Les tests couvrent les calculs, les sauvegardes, les changements de jour, les chronos, les défis, le guide, les animations et une simulation du cache hors connexion. Complète ces vérifications dans un navigateur à plusieurs largeurs d’écran.

## Publication

GitHub Pages publie la racine de la branche `main`. Les fichiers de l’application, le manifeste et le dossier `assets/` doivent être déployés ensemble. À chaque nouvelle version, mets à jour `release` dans `sw.js` et les paramètres de version dans `index.html`. Ajoute aussi toute nouvelle ressource hors connexion à la liste du cache. Après publication, ferme tous les onglets de Levelink puis rouvre le site pour activer une mise à jour en attente.

Les licences des polices et des icônes Lucide sont conservées dans `assets/` et `assets/fonts/`.
